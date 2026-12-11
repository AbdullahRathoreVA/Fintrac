"""The synthetic transaction simulator is reproducible and well-formed."""
import pandas as pd
import pytest

from fintrac.data.synth import simulate

TYPOLOGIES = {"account_takeover", "card_testing", "mule_transfer", "social_engineering", "merchant_breach"}


@pytest.fixture(scope="module")
def sim():
    return simulate(n_customers=400, days=60, seed=5)


def test_deterministic_for_seed(sim):
    """The same seed gives an identical dataset; a different seed gives a different one."""
    pd.testing.assert_frame_equal(sim, simulate(n_customers=400, days=60, seed=5))
    assert not sim.equals(simulate(n_customers=400, days=60, seed=6))


def test_fraud_rate_in_sane_band(sim):
    """Fraud is rare but present: between 0.05% and 2% of transactions."""
    assert 0.0005 < sim.is_fraud.mean() < 0.02


def test_all_typologies_present(sim):
    """All five documented fraud typologies are injected, and only fraud rows carry them."""
    assert set(sim.loc[sim.is_fraud == 1, "scenario"]) == TYPOLOGIES
    assert set(sim.loc[sim.is_fraud == 0, "scenario"]) == {"legit"}


def test_ids_unique_and_sorted(sim):
    """Transaction ids are unique and rows are sorted by timestamp."""
    assert sim.txn_id.is_unique
    assert pd.to_datetime(sim.ts).is_monotonic_increasing


def test_schema_and_value_ranges(sim):
    """Amounts are positive, no required field is missing, and every row lies inside the simulated window."""
    assert (sim.amount > 0).all()
    assert not sim.drop(columns=["payee_id"]).isna().any().any()
    ts = pd.to_datetime(sim.ts)
    assert ts.min() >= pd.Timestamp("2026-01-01") and ts.max() < pd.Timestamp("2026-01-01") + pd.Timedelta(days=60)
    assert (pd.to_datetime(sim.account_opened) < ts).all()
