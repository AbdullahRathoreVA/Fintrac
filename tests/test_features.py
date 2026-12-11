"""Feature pipeline: causal, deterministic, and identical offline and online."""
import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from fintrac.engine.models import GradientBoostedTrees
from fintrac.features import build_features, online_features
from fintrac.schema import FEATURES

DEMO = Path(__file__).resolve().parents[1] / "artifacts" / "data" / "demo_transactions.csv.gz"


@pytest.fixture(scope="module")
def demo():
    return pd.read_csv(DEMO, parse_dates=["ts", "account_opened"])


@pytest.fixture(scope="module")
def demo_X(demo):
    return build_features(demo)


@pytest.fixture(scope="module")
def small(demo):
    keep = demo.customer_id.drop_duplicates().sample(60, random_state=1)
    return demo[demo.customer_id.isin(keep)].reset_index(drop=True)


def test_columns_match_schema(demo_X):
    """Feature matrix columns are exactly schema.FEATURES, in the same order."""
    assert list(demo_X.columns) == FEATURES


def test_no_missing_or_infinite_values(demo_X):
    """Feature matrix contains no NaN or infinite values."""
    assert np.isfinite(demo_X.to_numpy()).all()


def test_index_preserved_for_any_row_order(small):
    """build_features returns rows aligned to the input index even when the input is shuffled."""
    shuffled = small.sample(frac=1, random_state=3)
    pd.testing.assert_frame_equal(build_features(shuffled).loc[small.index], build_features(small))


def test_future_rows_do_not_change_past_features(small):
    """Causality: appending later transactions never changes features of earlier rows."""
    cut = small.ts.quantile(0.6)
    past = small[small.ts < cut]
    pd.testing.assert_frame_equal(build_features(past), build_features(small).loc[past.index])


def test_future_anomaly_does_not_leak_backwards(small):
    """Causality: a future fraud-like burst on another customer's device leaves earlier rows untouched."""
    last = small.ts.max()
    burst = small.groupby("customer_id").tail(1).copy()
    burst["txn_id"] = [f"Z{i:07d}" for i in range(len(burst))]
    burst["ts"] = last + pd.Timedelta(hours=1)
    burst[["device_id", "city", "amount"]] = ["D-X999", "Quetta", 400000.0]
    both = pd.concat([small, burst], ignore_index=True)
    pd.testing.assert_frame_equal(build_features(both).loc[small.index], build_features(small))


def test_online_features_equal_offline(small):
    """online_features (one new row + history) equals build_features for sampled rows."""
    X = build_features(small)
    rng = np.random.default_rng(0)
    for i in rng.choice(small.index, 40, replace=False):
        row = small.loc[i]
        hist = small[(small.customer_id == row.customer_id) &
                     ((small.ts < row.ts) | ((small.ts == row.ts) & (small.txn_id < row.txn_id)))]
        hist = hist.sort_values(["ts", "txn_id"])
        x = online_features(row.to_dict(), hist, int(X.loc[i, "device_customers_prior"]),
                            int(X.loc[i, "payee_senders_prior"]))
        np.testing.assert_allclose(x.to_numpy(), X.loc[i].to_numpy(), atol=1e-9)


def test_api_features_equal_training_features(client, demo, demo_X):
    """API path (features_for on the seeded database) equals build_features for test-period rows."""
    from backend.app.db import SessionLocal, Transaction
    from backend.app.services.scoring import features_for, txn_dict

    rng = np.random.default_rng(42)
    rows = rng.choice(demo.index[demo.score.notna()], 120, replace=False)
    with SessionLocal() as db:
        for i in rows:
            t = db.get(Transaction, demo.txn_id[i])
            np.testing.assert_allclose(features_for(db, txn_dict(t))[0], demo_X.loc[i].to_numpy(),
                                       atol=1e-9, err_msg=t.id)


def test_stored_demo_scores_are_reproducible(demo, demo_X):
    """Scores stored in the demo dataset equal the serving engine's score on features rebuilt from it."""
    spec = json.loads((DEMO.parents[1] / "models" / "xgb.json").read_text())
    te = demo.score.notna().to_numpy()
    p = GradientBoostedTrees(spec).predict_proba(demo_X.to_numpy()[te][:1500])
    np.testing.assert_allclose(p, demo.score.to_numpy()[te][:1500], atol=1e-9)
