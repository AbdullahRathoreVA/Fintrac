"""Feature engineering — causal by construction.

Every feature of a transaction is computed only from that customer's *earlier*
transactions (and, for the two entity features, from other customers' earlier
activity). The same function serves training (whole history) and the live API
(history + one new transaction), so there is no train/serve skew; the parity is
asserted in tests/test_features.py.
"""
from __future__ import annotations

from bisect import bisect_left

import numpy as np
import pandas as pd

from .schema import CATEGORIES, CHANNELS, FEATURES


def customer_sequence(ts: np.ndarray, amount: np.ndarray, device, city, cpty,
                      opened: np.ndarray) -> np.ndarray:
    """Features for each row of one customer's time-ordered transactions,
    each using rows before it only. ts in epoch seconds. Returns (n, 11)."""
    n = len(ts)
    la = np.log1p(amount)
    cs, cs2, camt = np.cumsum(la), np.cumsum(la * la), np.cumsum(amount)
    out = np.zeros((n, 11))
    seen_dev, seen_city, seen_cp = set(), set(), set()
    for i in range(n):
        t = ts[i]
        if i >= 3:
            m = cs[i - 1] / i
            sd = np.sqrt(max(cs2[i - 1] / i - m * m, 0.0))
            z = (la[i] - m) / max(sd, 0.25)
        else:
            z = 0.0
        j1 = bisect_left(ts, t - 3600, 0, i)
        j24 = bisect_left(ts, t - 86400, 0, i)
        s24 = (camt[i - 1] - (camt[j24 - 1] if j24 > 0 else 0.0)) if i > j24 else 0.0
        gap = (t - ts[i - 1]) / 60 if i else 60 * 24 * 30
        out[i] = (
            float(np.clip(z, -5, 10)),
            float(i > 0 and device[i] not in seen_dev),
            float(i > 0 and city[i] not in seen_city),
            float(i > 0 and cpty[i] not in seen_cp),
            i - j1, i - j24, np.log1p(s24), np.log1p(gap),
            np.log1p(max((t - opened[i]) / 86400, 0)), 0, 0,
        )
        seen_dev.add(device[i]); seen_city.add(city[i]); seen_cp.add(cpty[i])
    return out


def _epoch(s: pd.Series) -> np.ndarray:
    t = pd.to_datetime(s)
    return ((t - pd.Timestamp("1970-01-01")) // pd.Timedelta(seconds=1)).to_numpy(np.int64)


def build_features(df: pd.DataFrame) -> pd.DataFrame:
    """Model matrix for a transactions frame (any order; index preserved)."""
    d = df.copy()
    d["_t"] = _epoch(d["ts"])
    d["_o"] = _epoch(d["account_opened"])
    d["payee_id"] = d["payee_id"].fillna("")
    d["_cp"] = np.where(d["payee_id"] != "", d["payee_id"], d["merchant_id"])
    d = d.sort_values(["_t", "txn_id"], kind="stable")
    seq = np.zeros((len(d), 11))
    pos = {ix: k for k, ix in enumerate(d.index)}
    for _, g in d.groupby("customer_id", sort=False):
        f = customer_sequence(g["_t"].to_numpy(), g["amount"].to_numpy(float),
                              g["device_id"].to_numpy(), g["city"].to_numpy(),
                              g["_cp"].to_numpy(), g["_o"].to_numpy())
        seq[[pos[i] for i in g.index]] = f
    # entity links: distinct *other* customers seen earlier on device / payee
    dev_seen: dict[str, set] = {}
    pay_seen: dict[str, set] = {}
    dc, ps = np.zeros(len(d)), np.zeros(len(d))
    for k, (c, dv, py) in enumerate(zip(d["customer_id"], d["device_id"], d["payee_id"])):
        s = dev_seen.setdefault(dv, set()); dc[k] = len(s - {c}); s.add(c)
        if py:
            s = pay_seen.setdefault(py, set()); ps[k] = len(s - {c}); s.add(c)
    seq[:, 9], seq[:, 10] = np.minimum(dc, 20), np.minimum(ps, 20)
    return assemble(d, seq).loc[df.index]


def assemble(d: pd.DataFrame, seq: np.ndarray) -> pd.DataFrame:
    ts = pd.to_datetime(d["ts"])
    X = pd.DataFrame(index=d.index)
    X["amount_log"] = np.log1p(d["amount"].astype(float))
    X["amount_z"] = seq[:, 0]
    X["hour"] = ts.dt.hour
    X["is_night"] = (ts.dt.hour < 6).astype(float)
    X["is_weekend"] = (ts.dt.dayofweek >= 5).astype(float)
    for k, name in enumerate(["new_device", "new_city", "new_counterparty", "txn_count_1h",
                              "txn_count_24h", "amount_sum_24h_log", "mins_since_prev_log",
                              "account_age_days_log", "device_customers_prior",
                              "payee_senders_prior"], start=1):
        X[name] = seq[:, k]
    for c in CHANNELS:
        X[f"ch_{c}"] = (d["channel"] == c).astype(float)
    for c in CATEGORIES:
        X[f"cat_{c}"] = (d["category"] == c).astype(float)
    return X[FEATURES].astype(float)


def online_features(txn: dict, history: pd.DataFrame, device_customers: int,
                    payee_senders: int) -> pd.Series:
    """Features for one new transaction given the customer's prior rows."""
    d = pd.concat([history, pd.DataFrame([txn])], ignore_index=True)
    d["payee_id"] = d["payee_id"].fillna("")
    cp = np.where(d["payee_id"] != "", d["payee_id"], d["merchant_id"])
    seq = customer_sequence(_epoch(d["ts"]), d["amount"].to_numpy(float),
                            d["device_id"].to_numpy(), d["city"].to_numpy(), cp,
                            _epoch(d["account_opened"]))
    seq[-1, 9], seq[-1, 10] = min(device_customers, 20), min(payee_senders, 20)
    return assemble(d.iloc[[-1]], seq[[-1]]).iloc[0]
