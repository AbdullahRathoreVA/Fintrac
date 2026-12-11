# 🏗️ FinTrac architecture

FinTrac has three parts that share one Python package:

1. **Offline pipeline** (`fintrac/`): simulates transactions, builds features, trains and evaluates models,
   and exports them to plain JSON.
2. **API** (`backend/app/`): FastAPI service that scores transactions with a NumPy re-implementation of the
   exported models, explains each score, and runs the investigation workflow.
3. **Web app** (`web/`): Next.js dashboard for analysts and supervisors, plus a public link checker.

```mermaid
flowchart TB
    subgraph P["fintrac/ (offline, scikit-learn + XGBoost)"]
        S[data/synth.py<br/>simulator] --> F[features.py<br/>build_features]
        F --> T[train.py<br/>temporal split, 4 models,<br/>isotonic calibration, thresholds]
        T --> J[(artifacts/models/*.json)]
        T --> R[(artifacts/reports/*.json<br/>artifacts/figures/*.png)]
        T --> D[(artifacts/data/<br/>demo_transactions.csv.gz)]
        U[data/urls.py] --> L[train_links.py] --> J
    end
    subgraph A["backend/app/ (runtime: NumPy, pandas, FastAPI)"]
        SEED[seed.py] --> DB[(SQLite / PostgreSQL)]
        SC[services/scoring.py<br/>features_for → online_features] --> E[engine/models.py<br/>GradientBoostedTrees, TreeSHAP,<br/>IsolationForestModel, LogisticModel]
        RC[routers/cases.py<br/>dashboard, alerts, workflow] --> SC
        RA[routers/analysis.py<br/>score, links, model card] --> SC
        RA --> LK[links.py]
        AU[routers/auth.py + security.py<br/>bcrypt, JWT, roles]
    end
    J --> E
    D --> SEED
    R --> RA
    DB <--> SC
    W[web/ Next.js] -->|HTTPS + Bearer token| A
```

## Design decisions

| Decision | Why |
|---|---|
| **One feature function for training and serving** | `features.customer_sequence` computes every per-customer feature from earlier rows only. `build_features` runs it over the whole history; `online_features` runs it over the customer's stored history plus one new row. Tests assert both give identical vectors, including via the API's database path. |
| **(timestamp, id) ordering everywhere** | Training sorts by `(ts, txn_id)`; the API's history query uses the same ordering, so two transactions in the same minute are treated identically online and offline. |
| **NumPy serving engine** | XGBoost and scikit-learn are large. The API reads the exported trees and runs prediction and exact TreeSHAP (Lundberg et al., 2018) in NumPy, small enough for a free serverless host. Parity with the libraries is tested (margin < 1e-4, Isolation Forest < 1e-9). |
| **Thresholds from analyst capacity** | Risk bands are not arbitrary probability cut-offs. They are the validation-period scores that would produce 5 (critical), 25 (high) and 100 (medium) reviews per day. |
| **Temporal split** | Train on days 0–79, tune thresholds and calibration on 80–99, report on 100–119. Nothing from the future reaches training. |
| **Self-contained demo slice** | The API holds only the demo customers. Their stored scores are computed from features rebuilt on that slice, so every score in the alert queue is reproduced exactly when the case is opened. |
| **Link checker reads text only** | `links.py` never resolves or fetches a URL, so checking a link cannot visit a malicious page or tip off the sender. A test disables sockets to prove it. |

## Data model

```mermaid
erDiagram
    USER ||--o{ ALERT : "assigned"
    USER ||--o{ CASE_NOTE : writes
    USER ||--o{ ALERT_EVENT : "acts in"
    CUSTOMER ||--o{ TRANSACTION : makes
    TRANSACTION ||--o| ALERT : raises
    ALERT ||--o{ CASE_NOTE : has
    ALERT ||--o{ ALERT_EVENT : "audit trail"
    USER ||--o{ LINK_CHECK : runs
    USER { int id string email string name string role string password_hash bool active }
    CUSTOMER { string id string home_city datetime account_opened }
    TRANSACTION { string id string customer_id datetime ts string category string channel float amount string device_id string city string payee_id float score float risk float anomaly_pct string source }
    ALERT { int id string txn_id string band string status int assignee_id datetime created_at datetime updated_at }
    CASE_NOTE { int id int alert_id int author_id text body datetime created_at }
    ALERT_EVENT { int id int alert_id int actor_id string action string detail datetime at }
    LINK_CHECK { int id string kind text input float risk string verdict datetime created_at }
```

`label_synthetic` (ground truth) is stored on transactions for evaluation only; it is never returned by
the alert endpoints and never used for scoring.

## Investigation workflow

```mermaid
stateDiagram-v2
    [*] --> new: score crosses a band
    new --> in_review
    new --> escalated
    in_review --> new
    in_review --> escalated
    escalated --> in_review
    new --> cleared: note required
    new --> referred: note required
    in_review --> cleared: note required
    in_review --> referred: note required
    escalated --> cleared: note required
    escalated --> referred: note required
    cleared --> in_review: supervisor only
    referred --> in_review: supervisor only
```

- A transition not in the diagram returns **409**.
- Closing (`cleared`, `referred`) without a note returns **422**.
- Reopening a closed case as an analyst returns **403**.
- Analysts may take a case themselves; only supervisors may assign to someone else (**403** otherwise).
- Every change writes an `AlertEvent`; the first status change also assigns the case to whoever made it.

## Request path: scoring one transaction

1. `POST /score` builds the transaction (defaults: customer's last device, home city, category channel).
2. `features_for` loads the customer's earlier transactions and counts other customers seen earlier on
   the same device or payee.
3. `online_features` appends the new row and runs the same code as training.
4. The engine returns the raw score, the isotonic-calibrated probability, the band, the Isolation Forest
   anomaly percentile and the logistic baseline.
5. `explain` returns the top TreeSHAP factors with human-readable values and the customer's typical value.
6. With `persist=true`, the transaction is stored and, if it reaches a band, an alert is opened.

## Configuration

All settings are environment variables (or `.env`), see `backend/app/config.py` and `.env.example`:

| Variable | Default | Purpose |
|---|---|---|
| `SECRET_KEY` | development value (logs a warning) | signs JWTs; set a long random value in production |
| `DATABASE_URL` | `sqlite:///data/fintrac.db` | e.g. `postgresql+psycopg://user:pass@host:5432/fintrac` |
| `CORS_ORIGINS` | `*` | comma-separated allowed origins |
| `TOKEN_MINUTES` | 720 | session length |
| `SEED_DEMO` | `true` | load demo transactions on first start |

## Deployment

- **Docker Compose:** `docker-compose.yml` runs PostgreSQL 16, the API (`docker/Dockerfile.api`, non-root,
  runtime requirements only) and the web app (`docker/Dockerfile.web`).
- **Serverless:** the API needs only `requirements.txt`; on a read-only host it falls back to a SQLite
  file in the temp directory (`VERCEL` environment variable), re-seeded on cold start.
