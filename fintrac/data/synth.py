"""FinTrac transaction simulator — a clearly labelled SYNTHETIC dataset.

No real person, account or bank is represented. Customers, merchants, devices
and payees are random identifiers. Fraud is injected from five documented
typologies so every alert has a known ground-truth story:

  account_takeover   new device, often a new city and night hours, large spend
  card_testing       a burst of tiny online charges, then a large purchase
  mule_transfer      rapid wallet transfers just under 50,000 PKR to mule payees
  social_engineering the victim pays a new payee from their own phone (hard case)
  merchant_breach    stolen card details reused online at high-risk merchants

Realism knobs: legitimate anomalies (travel, new phones, big one-off buys),
shared fraud devices and mule payees across episodes (entity links), and drift
(social engineering grows in the last 30 days), so a time-based split is harder
than a random one.

Run:  python -m fintrac.data.synth --out artifacts/data/transactions.csv
"""
from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import pandas as pd

from ..schema import CATEGORIES, CITIES

CATS = list(CATEGORIES)
START = pd.Timestamp("2026-01-01")


def _hour(rng, night_owl: bool, size: int) -> np.ndarray:
    peaks = [21, 2] if night_owl else [13, 19]
    h = rng.normal(rng.choice(peaks, size), 3.0, size)
    return np.mod(np.round(h), 24).astype(int)


def simulate(n_customers: int = 3000, days: int = 120, seed: int = 7) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    n_merch = 600
    merch_cat = rng.choice(CATS, n_merch, p=_cat_prior())
    merch_by_cat = {c: np.flatnonzero(merch_cat == c) for c in CATS}
    fraud_devices = [f"D-X{i:03d}" for i in range(40)]      # reused by fraud rings
    mule_payees = [f"P-M{i:03d}" for i in range(25)]        # mule accounts
    breached = rng.choice(merch_by_cat["online_marketplace"], 3, replace=False)

    rows: list[tuple] = []
    customers = []
    for c in range(n_customers):
        cid = f"C{c:05d}"
        prof = dict(
            cid=cid, home=rng.choice(CITIES, p=_city_prior()),
            devices=[f"D{c:05d}{k}" for k in range(rng.integers(1, 3))],
            rate=rng.gamma(2.0, 0.45), scale=float(rng.lognormal(0, 0.45)),
            prefs=rng.dirichlet(np.full(len(CATS), 0.6)) * 0.5 + _cat_prior() * 0.5,
            owl=rng.random() < 0.1, traveler=rng.random() < 0.06,
            age0=int(rng.integers(20, 3000)),
            payees=[f"P{c:05d}{k}" for k in range(4)] + [f"P-B{rng.integers(0, 300):03d}"],
        )
        if c > 0 and rng.random() < 0.08:      # household sharing a phone
            prof["devices"].append(customers[int(rng.integers(max(0, c - 40), c))]["devices"][0])
        prof["prefs"] = prof["prefs"] / prof["prefs"].sum()
        customers.append(prof)
        n = rng.poisson(prof["rate"] * days)
        if n == 0:
            continue
        day = np.sort(rng.integers(0, days, n))
        hour = _hour(rng, prof["owl"], n)
        cat = rng.choice(CATS, n, p=prof["prefs"])
        travel = rng.random(n) < (0.12 if prof["traveler"] else 0.02)
        new_phone_day = rng.integers(0, days) if rng.random() < 0.15 else -1
        for i in range(n):
            ts = START + pd.Timedelta(days=int(day[i]), hours=int(hour[i]),
                                      minutes=int(rng.integers(0, 60)))
            k = cat[i]
            base, ch = CATEGORIES[k]
            amt = base * prof["scale"] * rng.lognormal(0, 0.55)
            if rng.random() < 0.01:                      # wedding, laptop, fees
                amt *= rng.uniform(4, 10)
            dev = prof["devices"][0] if rng.random() < 0.8 else prof["devices"][-1]
            if new_phone_day >= 0 and day[i] >= new_phone_day:
                dev = f"{prof['devices'][0]}n"
            city = rng.choice(CITIES) if travel[i] else prof["home"]
            payee = ""
            if k == "p2p_transfer":
                payee = (rng.choice(prof["payees"]) if rng.random() < 0.85
                         else f"P{c:05d}x{rng.integers(0, 50)}")
            rows.append((cid, ts, int(rng.choice(merch_by_cat[k])), k, ch,
                         round(float(amt), 2), dev, city, payee, 0, "legit"))

    # --- fraud episodes -------------------------------------------------------
    def emit(p, ts, k, amt, dev, city, payee="", scen="", merch=None):
        base, ch = CATEGORIES[k]
        m = int(rng.choice(merch_by_cat[k])) if merch is None else int(merch)
        rows.append((p["cid"], ts, m, k, ch, round(float(amt), 2), dev, city,
                     payee, 1, scen))

    n_episodes = int(n_customers * 0.075)
    for _ in range(n_episodes):
        p = customers[rng.integers(n_customers)]
        d = int(rng.integers(5, days))
        late = d >= days - 30
        w = [0.28, 0.2, 0.2, 0.12, 0.2] if not late else [0.2, 0.15, 0.17, 0.3, 0.18]
        scen = rng.choice(["account_takeover", "card_testing", "mule_transfer",
                           "social_engineering", "merchant_breach"], p=w)
        t0 = START + pd.Timedelta(days=d, hours=int(rng.integers(0, 24)),
                                  minutes=int(rng.integers(0, 60)))
        sc = p["scale"]
        if scen == "account_takeover":
            dev = rng.choice(fraud_devices)
            city = rng.choice(CITIES) if rng.random() < 0.6 else p["home"]
            if rng.random() < 0.6:
                t0 = t0.normalize() + pd.Timedelta(hours=int(rng.integers(0, 6)))
            for j in range(rng.integers(1, 5)):
                k = rng.choice(["electronics", "gift_cards", "p2p_transfer", "crypto_exchange"])
                amt = CATEGORIES[k][0] * sc * rng.uniform(1.5, 6)
                payee = rng.choice(mule_payees) if k == "p2p_transfer" else ""
                emit(p, t0 + pd.Timedelta(minutes=int(7 * j + rng.integers(1, 9))),
                     k, amt, dev, city, payee, scen)
        elif scen == "card_testing":
            dev = rng.choice(fraud_devices)
            for j in range(rng.integers(3, 8)):
                emit(p, t0 + pd.Timedelta(minutes=2 * j), rng.choice(["online_marketplace", "mobile_topup"]),
                     rng.uniform(50, 300), dev, p["home"], scen=scen)
            emit(p, t0 + pd.Timedelta(minutes=30), rng.choice(["electronics", "gift_cards"]),
                 CATEGORIES["electronics"][0] * rng.uniform(0.8, 3), dev, p["home"], scen=scen)
        elif scen == "mule_transfer":
            dev = rng.choice(fraud_devices) if rng.random() < 0.7 else p["devices"][0]
            for j in range(rng.integers(2, 6)):
                emit(p, t0 + pd.Timedelta(minutes=int(4 * j + rng.integers(0, 4))), "p2p_transfer",
                     rng.uniform(42000, 49900), dev, p["home"], rng.choice(mule_payees), scen)
        elif scen == "social_engineering":   # victim's own phone and city
            for j in range(rng.integers(1, 3)):
                emit(p, t0 + pd.Timedelta(minutes=int(25 * j)), "p2p_transfer",
                     CATEGORIES["p2p_transfer"][0] * sc * rng.uniform(1.5, 8),
                     p["devices"][0], p["home"], f"P-S{rng.integers(0, 400):03d}", scen)
        elif rng.random() < 0.4:  # merchant_breach, cloned card at an ATM elsewhere
            city = rng.choice([c for c in CITIES if c != p["home"]])
            t0 = t0.normalize() + pd.Timedelta(hours=int(rng.integers(0, 5)))
            for j in range(rng.integers(1, 4)):
                emit(p, t0 + pd.Timedelta(minutes=int(6 * j)), "atm_cash",
                     rng.uniform(15000, 25000), f"ATM-{city[:3].upper()}{rng.integers(0, 9)}",
                     city, scen=scen)
        else:  # merchant_breach: card reused at a breached merchant
            dev = rng.choice(fraud_devices)
            for j in range(rng.integers(1, 4)):
                emit(p, t0 + pd.Timedelta(hours=int(j * rng.integers(1, 6))), "online_marketplace",
                     CATEGORIES["online_marketplace"][0] * sc * rng.uniform(1, 5), dev,
                     rng.choice(CITIES), scen=scen, merch=rng.choice(breached))

    df = pd.DataFrame(rows, columns=["customer_id", "ts", "merchant_idx", "category", "channel",
                                     "amount", "device_id", "city", "payee_id", "is_fraud", "scenario"])
    df["merchant_id"] = "M" + df.pop("merchant_idx").astype(str).str.zfill(4)
    age0 = {p["cid"]: p["age0"] for p in customers}
    home = {p["cid"]: p["home"] for p in customers}
    df["account_opened"] = df["customer_id"].map(lambda c: START - pd.Timedelta(days=age0[c]))
    df["home_city"] = df["customer_id"].map(home)
    df = df[df["ts"] < START + pd.Timedelta(days=days)]
    df = df.sort_values(["ts", "customer_id"], kind="stable").reset_index(drop=True)
    df.insert(0, "txn_id", [f"T{i:07d}" for i in range(len(df))])
    return df


def _cat_prior() -> np.ndarray:
    p = np.array([18, 10, 12, 6, 6, 2, 1, 10, 9, 1.5, 0.5, 14, 10], float)
    return p / p.sum()


def _city_prior() -> np.ndarray:
    p = np.array([22, 18, 9, 7, 8, 6, 6, 4, 5, 3], float)
    return p / p.sum()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="artifacts/data/transactions.csv")
    ap.add_argument("--customers", type=int, default=3000)
    ap.add_argument("--days", type=int, default=120)
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()
    out = simulate(a.customers, a.days, a.seed)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(a.out, index=False)
    print(f"{len(out):,} transactions, {out.is_fraud.sum():,} fraud "
          f"({out.is_fraud.mean():.3%}) -> {a.out}")
