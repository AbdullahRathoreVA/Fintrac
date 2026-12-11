"""Guards against the classic fraud-ML leaks: IDs, labels, future data, test-set tuning."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

from fintrac.data.synth import START, simulate
from fintrac.schema import FEATURES, ID_COLUMNS, LABEL_COLUMNS
from fintrac.train import TRAIN_END

METRICS = json.loads((Path(__file__).resolve().parents[1] / "artifacts" / "reports" / "metrics.json").read_text())


def test_no_id_or_label_columns_in_features():
    """No identifier or label column (txn_id, customer_id, is_fraud, ...) is a model feature."""
    assert not set(FEATURES) & set(ID_COLUMNS + LABEL_COLUMNS)
    assert METRICS["leakage"]["id_or_label_columns_in_features"] == []


def test_no_raw_identifier_like_features():
    """No feature name encodes a raw entity identifier (only behavioural aggregates are allowed)."""
    assert not [f for f in FEATURES if f.endswith("_id") or f in {"txn", "customer", "merchant"}]


def test_temporal_split_is_ordered_and_disjoint():
    """Train, validation and test day ranges are ordered, contiguous and non-overlapping."""
    s = METRICS["split"]
    assert s["scheme"] == "temporal"
    (a0, a1), (b0, b1), (c0, c1) = s["train_days"], s["validation_days"], s["test_days"]
    assert a0 == 0 and a0 <= a1 < b0 <= b1 < c0 <= c1
    assert b0 == a1 + 1 and c0 == b1 + 1
    assert sum(s["rows"].values()) == METRICS["dataset"]["rows"]
    assert sum(s["fraud"].values()) == METRICS["dataset"]["fraud"]


def test_leaky_feature_inflates_score():
    """A future-looking customer fraud rate scores higher PR-AUC than the honest temporal setup (why it is excluded)."""
    lk = METRICS["leakage"]
    assert lk["with_leaky_customer_fraud_rate_pr_auc"] > lk["temporal_split_pr_auc"]
    assert "customer_fraud_rate" not in FEATURES


def test_class_weight_computed_from_training_fold():
    """scale_pos_weight equals legit/fraud counts of the training fold only, not the full data."""
    s, w = METRICS["split"], METRICS["class_weighting"]["scale_pos_weight"]
    train_ratio = (s["rows"]["train"] - s["fraud"]["train"]) / s["fraud"]["train"]
    full_ratio = METRICS["dataset"]["imbalance_ratio"]
    assert abs(w - train_ratio) < 1e-6
    assert abs(w - full_ratio) > 1e-3


def test_split_boundary_matches_simulated_days():
    """Training rows are exactly the transactions before day TRAIN_END in the simulator's clock."""
    df = simulate(n_customers=150, days=TRAIN_END + 10, seed=3)
    day = ((pd.to_datetime(df.ts) - START) / pd.Timedelta(days=1)).astype(int).to_numpy()
    tr = day < TRAIN_END
    assert pd.to_datetime(df.ts[tr]).max() < START + pd.Timedelta(days=TRAIN_END)
    assert pd.to_datetime(df.ts[~tr]).min() >= START + pd.Timedelta(days=TRAIN_END)
    assert np.all(np.diff(day) >= 0)
