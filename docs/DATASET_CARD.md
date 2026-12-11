# 🗂️ Dataset card: FinTrac-Synth v1

## Summary

| Property | Value |
|---|---|
| Name | FinTrac-Synth v1 (synthetic) |
| Generator | `fintrac/data/synth.py`, `simulate(n_customers=3000, days=120, seed=7)` |
| Transactions | 322,546 |
| Customers / merchants / devices | 3,000 / 600 / 4,878 |
| Period | 120 days from 2026-01-01 (simulated clock) |
| Fraud transactions | 683 (0.212%) |
| Class imbalance | 471 legitimate per fraud |
| Missing values | none (empty `payee_id` means "not a transfer") |
| Currency | PKR |
| Licence | MIT, with the code |

All numbers come from `artifacts/reports/metrics.json` (`dataset` section).

## Provenance

The data is **entirely synthetic**. No real person, account, card, bank, merchant or device is
represented, and no real transaction data was used to fit the generator. Customer, merchant, device and
payee identifiers are random strings. City names and spending categories are chosen to resemble
digital payments in Pakistan; typical amounts per category are hand-set assumptions, not statistics
from any institution.

Real labelled fraud data is rarely available to students because of privacy and banking secrecy. A
transparent simulator lets every alert carry a known ground-truth story, makes the experiment fully
reproducible, and avoids any privacy risk. The trade-off is that results cannot be read as real-world
performance.

## How it is generated

**Legitimate behaviour.** Each customer has a home city, one or two devices, a spending rate, an amount
scale, category preferences, a typical time of day (10% are night owls), an account age and a set of
regular payees. Realism knobs add *legitimate* anomalies so the model cannot simply flag anything unusual:

- 6% of customers travel often; anyone can occasionally transact in another city;
- 15% of customers switch to a new phone during the period;
- 8% of customers share a phone with another household member;
- 1% of purchases are one-off large buys (4–10× usual);
- 15% of transfers go to a new payee.

**Fraud typologies.** The simulator injects 225 fraud episodes (0.075 per customer), each on a randomly chosen customer:

| Typology | Pattern | Fraud rows |
|---|---|---:|
| `account_takeover` | fraud-ring device, often another city and night hours, 1–4 large buys (electronics, gift cards, crypto, transfers to mule payees) | 148 |
| `card_testing` | 3–7 tiny online charges two minutes apart, then a large purchase | 234 |
| `mule_transfer` | 2–5 rapid wallet transfers just under PKR 50,000 to shared mule payees | 149 |
| `social_engineering` | the victim pays a new payee from their own phone in their own city (hard case) | 51 |
| `merchant_breach` | card reused at breached online merchants, or cloned-card ATM withdrawals in another city at night | 101 |

Fraud devices and mule payees are reused across episodes, which creates entity links the model can learn
(e.g. "other customers seen on this device"). In the last 30 days social engineering becomes more common,
a simple form of drift.

## Fields

| Field | Type | Description | Used as a model input? |
|---|---|---|---|
| `txn_id` | string | unique id, in time order | no (identifier) |
| `customer_id` | string | synthetic customer | no (identifier) |
| `ts` | datetime | minute resolution | only through derived features (hour, weekend, gaps) |
| `category` | string | one of 13 categories | one-hot |
| `channel` | string | `pos`, `ecommerce`, `wallet_transfer`, `atm` | one-hot |
| `amount` | float | PKR | log amount, z-score vs. the customer's history |
| `device_id` | string | device or ATM | no; used for "new device" and "other customers on device" |
| `city` | string | one of 10 cities | no; used for "new city" |
| `payee_id` | string | transfer recipient, empty otherwise | no; used for "new counterparty" and "distinct senders to payee" |
| `merchant_id` | string | merchant | no; used for "new counterparty" |
| `account_opened` | date | account opening date | account age |
| `home_city` | string | customer's home city | no |
| `is_fraud` | 0/1 | ground truth | **label only** |
| `scenario` | string | typology or `legit` | **never** (would leak the label) |

The 32 model features are listed in `fintrac/schema.py`; every one is computed from earlier activity only.

## Splits

| Split | Days | Rows | Fraud |
|---|---|---:|---:|
| Train | 0–79 | 214,983 | 450 |
| Validation (thresholds, calibration) | 80–99 | 53,984 | 143 |
| Test (all reported metrics) | 100–119 | 53,579 | 90 |

2,978 customers appear in both train and test, as they would in a live system; a customer-disjoint split
is reported separately in the leakage study (`MODEL_CARD.md`).

## Files

| File | Contents | In the repository? |
|---|---|---|
| `artifacts/data/transactions.csv.gz` | the full dataset | no (≈8 MB; regenerate with `python -m fintrac.train`) |
| `artifacts/data/demo_transactions.csv.gz` | every test-period fraud victim plus 260 random customers, full history, with stored scores | yes (seeds the demo database) |

## Privacy

There is no personal data. Identifiers are random; no attribute was derived from a real person. The
dataset can be shared and published freely.

## Known limitations

- Behaviour and fraud patterns are designed by the authors from public descriptions of fraud typologies,
  so the model is partly learning the simulator's rules. Real fraud is more varied and adapts to defences.
- Amount distributions, rates and category mixes are assumptions, not measured values.
- No seasonality (e.g. Eid, salary days), no merchant-side fraud, no chargeback delays and no label noise:
  in reality many frauds are discovered late or never.
- The test period contains only 90 fraud transactions, so metrics have wide uncertainty.
- Social engineering has the fewest examples (51) and is the hardest case; conclusions about it are weakest.
