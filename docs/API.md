# 🔌 FinTrac API reference

Base URL: `http://localhost:8000` locally, or the deployed API URL. Interactive OpenAPI docs are served at
`/docs` and the schema at `/openapi.json`.

- Request and response bodies are JSON. Timestamps are ISO 8601 without a time zone (simulated clock).
- Protected endpoints need `Authorization: Bearer <access_token>` from `POST /auth/login`.
- Errors use FastAPI's shape: `{"detail": "message"}` (validation errors return a list in `detail`).

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | none | liveness check |
| POST | `/auth/login` | none | sign in, get a token |
| GET | `/auth/me` | token | current user |
| GET | `/dashboard` | token | totals and breakdowns for the overview page |
| GET | `/alerts` | token | alert queue with filters, search, sort, paging |
| GET | `/alerts/{id}` | token | full case: scores, explanation, customer context, timeline, linked activity, notes, audit trail |
| PATCH | `/alerts/{id}` | token | change status, assign, add a note |
| POST | `/alerts/{id}/notes` | token | add a case note |
| GET | `/transactions` | token | transaction explorer |
| GET | `/customers` | token | customers for the scenario lab, plus category/channel/city lists |
| GET | `/users` | token | users for assignment |
| POST | `/score` | token | score a what-if transaction (optionally save it and open an alert) |
| POST | `/links/check` | optional | rate one URL |
| POST | `/links/message` | optional | rate an SMS / WhatsApp message and the links inside it |
| GET | `/links/history` | token | the 25 most recent link checks |
| GET | `/model` | token | metrics, curves, thresholds, features, analyst agreement |

---

## Meta

### `GET /health`

```json
{"status": "ok", "service": "fintrac-api", "version": "1.0.0"}
```

## Authentication

### `POST /auth/login`

```json
{"email": "analyst@fintrac.app", "password": "Analyst@123"}
```

`200`

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer",
  "user": {"id": 1, "email": "analyst@fintrac.app", "name": "Ayesha Khan", "role": "analyst"}
}
```

`401` `{"detail": "Incorrect email or password"}`. Email is trimmed and case-insensitive. Tokens are
HS256 JWTs valid for `TOKEN_MINUTES` (default 12 hours). A missing token gives
`401 {"detail": "Sign in to continue"}`; an invalid or expired one `401 {"detail": "Session expired, please sign in again"}`.

### `GET /auth/me`

```json
{"id": 1, "email": "analyst@fintrac.app", "name": "Ayesha Khan", "role": "analyst"}
```

## Dashboard

### `GET /dashboard`

```json
{
  "totals": {"transactions": 31796, "scored": 5287, "alerts": 240, "open": 240, "customers": 294},
  "by_status": {"new": 240, "in_review": 0, "escalated": 0, "cleared": 0, "referred": 0},
  "by_band": {"critical": 46, "high": 65, "medium": 129},
  "by_category": [["p2p_transfer", 92], ["online_marketplace", 46], ["mobile_topup", 30]],
  "by_channel": [["ecommerce", 122], ["wallet_transfer", 92], ["atm", 22], ["pos", 4]],
  "alerts_per_day": [["2026-04-11", 14], ["2026-04-12", 8], ["2026-04-13", 11]],
  "exposure_pkr": 9406203.47,
  "period": {"start": "2026-01-01T00:10:00", "end": "2026-04-30T23:59:00"}
}
```

`by_band`, `by_category`, `by_channel` and `exposure_pkr` (sum of amounts) count open alerts only.
Values shown are from a fresh demo database.

## Alerts and cases

### `GET /alerts`

| Query | Default | Meaning |
|---|---|---|
| `status` | all | `new`, `in_review`, `escalated`, `cleared`, `referred`, or `open` (not closed) |
| `band` | all | `critical`, `high`, `medium` |
| `q` | – | substring of transaction, customer, device, payee or merchant id |
| `sort` | `risk` | `risk` (score, high first), `newest`, `amount` |
| `limit` | 100 | 1–500 |
| `offset` | 0 | ≥ 0 |

```json
{
  "total": 46,
  "items": [{
    "id": 65, "band": "critical", "status": "new", "status_label": "New",
    "created_at": "2026-04-17T01:07:00", "updated_at": "2026-04-17T01:07:00",
    "assignee": null, "notes": 0,
    "txn": {
      "id": "T0284981", "customer_id": "C02712", "ts": "2026-04-17T01:07:00", "merchant_id": "M0510",
      "category": "online_marketplace", "channel": "ecommerce", "amount": 249.29, "device_id": "D-X024",
      "city": "Multan", "payee_id": null, "score": 0.99998, "risk": 1.0, "anomaly_pct": 100.0,
      "source": "dataset"
    }
  }]
}
```

### `GET /alerts/{id}`

`404 {"detail": "Alert not found"}` if missing. Abridged response:

```json
{
  "alert": {"id": 65, "band": "critical", "status": "new", "...": "..."},
  "scores": {"score": 0.99998, "risk": 1.0, "band": "critical", "anomaly_pct": 100.0, "baseline_lr": 0.99996},
  "explanation": {
    "method": "TreeSHAP (exact) on XGBoost log-odds",
    "expected_log_odds": 0.956,
    "factors": [
      {"feature": "mins_since_prev_log", "label": "Time since previous transaction",
       "value": "2 min", "typical": "16.5 h", "impact": 3.561, "direction": "raises"},
      {"feature": "txn_count_1h", "label": "Transactions in the previous hour",
       "value": "3", "typical": "0", "impact": 2.856, "direction": "raises"}
    ],
    "baseline_factors": [{"feature": "cat_online_marketplace", "label": "Category: online marketplace", "impact": 5.955}],
    "disclaimer": "These factors show what moved the model's score. They are statistical associations in the data, not proof that anyone committed fraud."
  },
  "customer": {"id": "C02712", "home_city": "Multan", "account_opened": "2021-06-13T00:00:00",
               "prior_transactions": 174, "median_amount": 3939.97,
               "known_devices": ["D-X024", "D027120", "D027121"], "known_cities": ["Multan", "Sialkot"]},
  "timeline": [{"id": "T0277514", "ts": "2026-04-14T10:40:00", "category": "utilities", "amount": 6606.94, "...": "..."}],
  "related": [{"id": "T0257930", "customer_id": "C01117", "device_id": "D-X024", "shared": "device",
               "alert_id": null, "...": "..."}],
  "notes": [],
  "events": [{"action": "created", "detail": "Model score crossed the critical threshold",
              "at": "2026-04-17T01:07:00", "actor": "FinTrac"}],
  "allowed_transitions": ["cleared", "escalated", "in_review", "referred"],
  "statuses": {"new": "New", "in_review": "In review", "escalated": "Escalated",
               "cleared": "Cleared (no issue found)", "referred": "Referred for action"}
}
```

- `impact` is the SHAP value in log-odds; positive raises risk.
- `timeline`: the customer's transactions within 3 days either side (up to 25).
- `related`: other customers' transactions within 14 days that share the device or payee (up to 20).

### `PATCH /alerts/{id}`

All fields optional:

```json
{"status": "cleared", "assignee_id": 1, "note": "Customer confirmed the purchase by phone."}
```

`200` returns the same body as `GET /alerts/{id}`. Rules:

| Situation | Response |
|---|---|
| transition not allowed (e.g. `escalated` → `new`) | `409 {"detail": "Cannot move from Escalated to New"}` |
| closing (`cleared` / `referred`) without a non-empty note | `422 {"detail": "Add a note explaining the decision before closing the case"}` |
| analyst reopening a closed case | `403 {"detail": "Only a supervisor can reopen a closed case"}` |
| analyst assigning to someone else | `403 {"detail": "Only a supervisor can assign cases to others"}` |
| unknown assignee | `404 {"detail": "User not found"}` |

Every status change, assignment and note adds an audit event. The first status change assigns an
unassigned case to the user who made it.

### `POST /alerts/{id}/notes`

```json
{"body": "Called the branch; customer travelling."}
```

`201` with the case body. Empty bodies return `422`.

## Explorer and lookups

### `GET /transactions`

Query: `customer_id`, `min_risk` (calibrated, 0–1), `q` (id, customer, device or category substring),
`limit` (1–500, default 100). Newest first.

```json
[{"id": "T0322542", "customer_id": "C00057", "ts": "2026-04-30T23:59:00", "merchant_id": "M0507",
  "category": "travel", "channel": "ecommerce", "amount": 27570.54, "device_id": "D000570",
  "city": "Lahore", "payee_id": null, "score": 0.0000474, "risk": 0.0, "anomaly_pct": 79.0,
  "source": "dataset", "alert_id": null}]
```

### `GET /customers`

Query: `limit` (1–200, default 40). Customers with the most transactions first.

```json
{
  "customers": [{"id": "C01511", "home_city": "Karachi", "transactions": 439,
                 "last_ts": "2026-04-30T23:18:00", "main_device": "D015110"}],
  "categories": ["grocery", "fuel", "restaurant", "utilities", "clothing", "electronics", "travel",
                 "mobile_topup", "online_marketplace", "gift_cards", "crypto_exchange", "p2p_transfer", "atm_cash"],
  "channels": ["pos", "ecommerce", "wallet_transfer", "atm"],
  "cities": ["Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar",
             "Quetta", "Hyderabad", "Sialkot"]
}
```

### `GET /users`

```json
[{"id": 1, "name": "Ayesha Khan", "role": "analyst"}, {"id": 2, "name": "Dr. Supervisor", "role": "supervisor"}]
```

## Scenario scoring

### `POST /score`

| Field | Required | Default |
|---|---|---|
| `customer_id` | yes | – (`404` if unknown) |
| `amount` | yes | – (PKR, > 0, ≤ 50,000,000) |
| `category` | yes | – (`422` if not one of the 13 categories) |
| `channel` | no | the category's usual channel |
| `device_id` | no | the customer's most recent device |
| `city` | no | the customer's home city |
| `payee_id` | no | only used for `p2p_transfer` |
| `merchant_id` | no | derived from the category |
| `ts` | no | `minutes_after_last` after the customer's last transaction |
| `minutes_after_last` | no | 30 |
| `persist` | no | `false`; `true` saves the transaction and opens an alert if it reaches a band |

```json
{"customer_id": "C01511", "amount": 180000, "category": "electronics",
 "device_id": "D-NEW01", "city": "Quetta", "ts": "2026-05-01T03:10:00"}
```

`200` (abridged):

```json
{
  "transaction": {"txn_id": "SAC83E73A58", "customer_id": "C01511", "ts": "2026-05-01T03:10:00",
                  "merchant_id": "M0579", "category": "electronics", "channel": "ecommerce",
                  "amount": 180000.0, "device_id": "D-NEW01", "city": "Quetta", "payee_id": ""},
  "score": 0.9435, "risk": 0.5, "band": "high", "anomaly_pct": 100.0, "baseline_lr": 0.9837,
  "alert_id": null,
  "explanation": {
    "factors": [
      {"feature": "new_device", "label": "Device not seen before for this customer",
       "value": "Yes", "typical": "No", "impact": 4.991, "direction": "raises"},
      {"feature": "amount_log", "label": "Transaction amount",
       "value": "PKR 180,000", "typical": "PKR 5,597", "impact": 1.478, "direction": "raises"}
    ],
    "...": "..."
  }
}
```

`band` is `null` when the score is below the medium threshold (e.g. a daytime PKR 2,500 grocery purchase
on the usual device).

## Link and message checker

These endpoints work without a token. If a valid token is sent, the check is linked to that user. The
stored input is truncated to 2,000 characters and digit runs of five or more (CNIC, card, phone, OTP)
are masked with `#` before saving.

### `POST /links/check`

```json
{"url": "http://hbl-verify-account.xyz/login"}
```

`200`

```json
{
  "url": "http://hbl-verify-account.xyz/login",
  "host": "hbl-verify-account.xyz",
  "domain": "hbl-verify-account.xyz",
  "risk": 1.0,
  "verdict": "dangerous",
  "reasons": [
    "Ends in a domain extension that is cheap and often abused",
    "Mentions HBL but is not on hbl.com",
    "Uses pressure words such as 'login', 'verify', 'account'",
    "Does not use an encrypted (https) connection"
  ]
}
```

`verdict`: `likely_safe` (risk < 0.4), `suspicious` (0.4–0.8), `dangerous` (≥ 0.8). URL length 3–2,000
characters, otherwise `422`.

### `POST /links/message`

```json
{"text": "BISP 8171: Mubarak ho! Rs. 25,000 ki raqam. Foran claim karein bisp8171-online.xyz/claim apna CNIC aur OTP bhejein."}
```

`200`

```json
{
  "risk": 1.0,
  "verdict": "dangerous",
  "links": [{"url": "bisp8171-online.xyz/claim", "host": "bisp8171-online.xyz", "domain": "bisp8171-online.xyz",
             "risk": 1.0, "verdict": "dangerous",
             "reasons": ["Ends in a domain extension that is cheap and often abused",
                         "Mentions BISP but is not on bisp.gov.pk",
                         "Uses pressure words such as 'claim', '8171'"]}],
  "signals": [
    {"kind": "urgency", "label": "Pushes you to act fast", "matched": ["foran"]},
    {"kind": "reward", "label": "Promises money or a prize", "matched": ["mubarak", "rs"]},
    {"kind": "credential_request", "label": "Asks for a code, PIN, CNIC or password", "matched": ["otp", "cnic"]},
    {"kind": "impersonation", "label": "Claims to be from a bank, wallet or government scheme", "matched": ["bisp", "8171"]}
  ]
}
```

Up to 10 links are extracted, with or without `http://`. Message risk combines the riskiest link with
the text cues. Text length 3–5,000 characters.

### `GET /links/history`

```json
[{"kind": "message", "input": "BISP 8171: Mubarak ho! Rs. 25,000 ki raqam. ...", "risk": 1.0,
  "verdict": "dangerous", "at": "2026-12-11T00:50:18"}]
```

## Model card

### `GET /model`

```json
{
  "metrics": {"dataset": {"...": "..."}, "split": {}, "models": {}, "workload": [], "leakage": {},
              "engine_parity": {}, "latency_ms": {}, "global_importance": []},
  "links": {"corpus": {}, "test": {}, "weights": [], "examples": [], "message_example": {}},
  "curves": {"pr": {"XGBoost": [[0.0, 1.0], "..."]}, "calibration": {}},
  "thresholds": {"critical": 0.9945, "high": 0.0964, "medium": 0.0074},
  "features": [{"name": "amount_log", "label": "Transaction amount"}, "..."],
  "version": "1.0.0",
  "trained_at": "2026-12-11",
  "analyst_decisions": {"total": 1, "agree_with_ground_truth": 0}
}
```

`metrics` and `links` are the full contents of `artifacts/reports/metrics.json` and `links_metrics.json`.
`analyst_decisions` compares closed cases (`referred` = fraud, `cleared` = not fraud) with the synthetic
ground truth.
