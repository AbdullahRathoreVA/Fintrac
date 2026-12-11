"""The committed evaluation artifacts are complete and internally consistent."""
import json
from pathlib import Path

import pytest

REPORTS = Path(__file__).resolve().parents[1] / "artifacts" / "reports"
M = json.loads((REPORTS / "metrics.json").read_text())
L = json.loads((REPORTS / "links_metrics.json").read_text())
MODELS = ["Logistic Regression", "Random Forest", "XGBoost", "Isolation Forest (unsupervised)"]


@pytest.mark.parametrize("name", MODELS)
def test_model_metrics_present_and_bounded(name):
    """Every model reports PR-AUC, ROC-AUC and at-capacity precision/recall/F1/FPR inside [0, 1]."""
    m = M["models"][name]
    cap = m["at_capacity"]
    for v in (m["pr_auc"], m["roc_auc"], cap["precision"], cap["recall"], cap["f1"], cap["fpr"]):
        assert 0.0 <= v <= 1.0
    assert cap["tp"] + cap["fn"] == M["split"]["fraud"]["test"]
    assert cap["tp"] + cap["fp"] + cap["fn"] + cap["tn"] == M["split"]["rows"]["test"]


def test_xgboost_beats_baselines():
    """XGBoost PR-AUC is higher than Logistic Regression and Isolation Forest on the test period."""
    pr = {k: v["pr_auc"] for k, v in M["models"].items()}
    assert pr["XGBoost"] > pr["Logistic Regression"]
    assert pr["XGBoost"] > pr["Isolation Forest (unsupervised)"]
    assert min(pr.values()) > M["dataset"]["fraud_rate"]       # all beat the no-skill baseline


def test_workload_table_is_monotonic():
    """More review capacity lowers the threshold, raises recall and never raises precision."""
    w = sorted(M["workload"], key=lambda r: r["capacity_per_day"])
    assert [r["capacity_per_day"] for r in w] == [10, 25, 50, 100]
    for a, b in zip(w, w[1:]):
        assert a["threshold"] > b["threshold"] and a["recall"] <= b["recall"] and a["precision"] >= b["precision"]


def test_engine_parity_numbers_are_tiny():
    """Recorded serving-engine parity with the libraries is below 1e-4 (trees) and 1e-9 (isolation forest)."""
    p = M["engine_parity"]
    assert p["max_abs_margin_diff"] < 1e-4 and p["iforest_max_abs_diff"] < 1e-9


def test_latency_fields_present():
    """Latency of single-transaction scoring, TreeSHAP and the isolation forest is recorded in ms."""
    lat = M["latency_ms"]
    for k in ("engine_score_single", "engine_treeshap_single", "engine_iforest_single",
              "xgboost_library_single", "xgboost_library_batch_1000_per_txn"):
        assert lat[k] > 0


def test_dataset_card_numbers():
    """Dataset summary is consistent: fraud count, rate, imbalance ratio and typology counts agree."""
    d = M["dataset"]
    assert d["fraud"] == sum(d["by_scenario"].values())
    assert abs(d["fraud_rate"] - d["fraud"] / d["rows"]) < 1e-12
    assert abs(d["imbalance_ratio"] - (d["rows"] - d["fraud"]) / d["fraud"]) < 1e-6
    assert d["missing_values"] == {}


def test_link_metrics_present_and_split_clean():
    """Link-checker report has bounded test metrics and no registered domain shared by train and test."""
    assert L["corpus"]["shared_domains_train_test"] == 0
    for k in ("pr_auc", "roc_auc", "precision", "recall", "f1", "fpr"):
        assert 0.0 <= L["test"][k] <= 1.0
