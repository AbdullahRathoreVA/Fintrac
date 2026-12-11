# 🛡️ FinTrac

![Python](https://img.shields.io/badge/python-3.12%20%7C%203.13-blue)
![FastAPI](https://img.shields.io/badge/API-FastAPI-009688)
![Next.js](https://img.shields.io/badge/web-Next.js-black)
![Tests](https://img.shields.io/badge/tests-pytest-brightgreen)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**Explainable fraud-risk scoring, an investigation dashboard and a scam-link checker for digital payments in Pakistan.**

FinTrac scores every transaction with a gradient-boosted model, explains each score with exact TreeSHAP
values in plain language, and routes the riskiest ones into an alert queue where an analyst reviews the
evidence, writes case notes and records a decision. A separate checker rates links and SMS/WhatsApp
messages for common scam techniques (look-alike bank domains, BISP/8171 prize bait, OTP requests)
without ever opening the link.

> FinTrac is **decision support**. It never blocks a payment and never labels a person a fraudster:
> a human makes every decision, and every decision is logged.

> Final-year project, Department of Computer Science, University of Karachi.
> All data is **synthetic**; see the limitations below and [docs/ETHICS.md](docs/ETHICS.md).

---

## 🎬 Live demo

| | Link |
|---|---|
| **Web app** | https://fintrac-dun.vercel.app |
| **API (OpenAPI docs at `/docs`)** | https://fintrac-api.vercel.app |

Sign in with a demo account (synthetic data only):

| Role | Email | Password | Can |
|---|---|---|---|
| Analyst | `analyst@fintrac.app` | `Analyst@123` | review alerts, add notes, take cases, clear / refer / escalate |
| Supervisor | `supervisor@fintrac.app` | `Supervisor@123` | everything above, plus reopen closed cases and assign work to others |

The link and message checker works without signing in.

---

## ✨ Features

| # | Module | What it does |
|---|--------|--------------|
| 1 | **Transaction risk scoring** | XGBoost on 32 causal behavioural features (spend vs. usual, velocity, new device/city/payee, shared devices, mule payees). Served by a NumPy engine that matches XGBoost to < 1e-5. |
| 2 | **TreeSHAP explanations** | Exact per-transaction SHAP values, shown as "raises / lowers risk" factors with the customer's typical value beside each, plus a logistic-regression baseline for comparison. |
| 3 | **Alert queue** | Critical / high / medium bands set by analyst capacity (5, 25 and 100 reviews per day). Filter by status, band or any ID; sort by risk, time or amount. |
| 4 | **Case notes & audit trail** | Notes on every case; every status change, assignment and note is recorded with who and when. |
| 5 | **Workflow statuses with role rules** | New → In review → Escalated → Cleared / Referred. Closing needs a written reason; only a supervisor can reopen a closed case or assign work to others. |
| 6 | **Scenario lab** | Build a what-if transaction for a real (synthetic) customer and see the score, band and explanation instantly; optionally raise it as an alert. |
| 7 | **Scam link & SMS checker** | Offline lexical model for URLs plus cue detection for Roman-Urdu and English messages (urgency, prize, OTP/CNIC request, impersonation). Pasted numbers are masked before storage. |
| 8 | **Model lab** | Precision-recall and calibration curves, workload trade-off, leakage study, feature influence, and how analyst decisions compare with ground truth. |
| 9 | **Dataset card** | Provenance, typologies, imbalance and limits of the synthetic data: summary served by `GET /model`, full card in [docs/DATASET_CARD.md](docs/DATASET_CARD.md). |

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Offline["Offline: python -m fintrac.train"]
        SIM[Transaction simulator<br/>5 fraud typologies] --> FE[Causal feature builder]
        FE --> TR[Train LR / RF / XGBoost / IForest<br/>temporal split, isotonic calibration]
        TR --> EXP[Export to JSON<br/>trees, thresholds, calibration]
        URLS[Synthetic URL corpus] --> TL[Link model<br/>domain-grouped split]
    end
    subgraph API["FastAPI service"]
        ENG[NumPy engine<br/>XGBoost + TreeSHAP + IForest]
        FEO[Same feature code,<br/>history from the database]
        WF[Alerts, notes, audit,<br/>role rules]
        LC[Link & message checker]
    end
    EXP --> ENG
    TL --> LC
    DB[(SQLite / PostgreSQL)] <--> FEO
    FEO --> ENG
    ENG --> WF
    WF <--> DB
    WEB[Next.js dashboard] -->|JWT| API
```

Training needs scikit-learn and XGBoost; serving does not. The API reads the exported JSON and
re-implements prediction and exact TreeSHAP in NumPy, so it runs on a free serverless host.
Online features are computed by the same function used in training, which removes train/serve skew
(checked by tests). Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 📊 Results

> ⚠️ Every number below comes from `artifacts/reports/metrics.json` and `artifacts/reports/links_metrics.json`,
> produced by `python -m fintrac.train` and `python -m fintrac.train_links` on **synthetic data**.
> They show that the pipeline learns the simulated fraud patterns; **real-world performance is unproven**.

### Dataset (FinTrac-Synth v1)

| Transactions | Customers | Merchants | Devices | Days | Fraud | Fraud rate | Imbalance |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 322,546 | 3,000 | 600 | 4,878 | 120 | 683 | 0.212% | 471 : 1 |

Fraud by typology: card testing 234 · mule transfer 149 · account takeover 148 · merchant breach 101 · social engineering 51.

Temporal split: train days 0–79 (214,983 rows, 450 fraud), validation days 80–99 (53,984 rows, 143 fraud),
test days 100–119 (53,579 rows, 90 fraud). Thresholds and calibration are fitted on validation only.

### Model comparison (test period, threshold set for 25 analyst reviews per day)

| Model | PR-AUC | ROC-AUC | Precision | Recall | F1 | FPR | Alerts/day |
|---|---:|---:|---:|---:|---:|---:|---:|
| **XGBoost** (served) | **0.898** | **0.9995** | 0.218 | 0.978 | 0.357 | 0.59% | 20.15 |
| Random Forest | 0.880 | 0.9994 | 0.213 | 0.967 | 0.349 | 0.60% | 20.45 |
| Logistic Regression | 0.698 | 0.9949 | 0.162 | 0.800 | 0.270 | 0.70% | 22.20 |
| Isolation Forest (unsupervised) | 0.428 | 0.9488 | 0.124 | 0.644 | 0.208 | 0.77% | 23.40 |

A no-skill model would score a PR-AUC equal to the test fraud rate (90 / 53,579 ≈ 0.0017).

### Workload trade-off (XGBoost)

| Reviews/day | Alerts/day (test) | True alerts | False alerts | Missed fraud | Precision | Recall | FPR |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 7.50 | 81 | 69 | 9 | 0.540 | 0.900 | 0.13% |
| 25 | 20.15 | 88 | 315 | 2 | 0.218 | 0.978 | 0.59% |
| 50 | 44.95 | 90 | 809 | 0 | 0.100 | 1.000 | 1.51% |
| 100 | 92.45 | 90 | 1,759 | 0 | 0.049 | 1.000 | 3.29% |

At 25 reviews/day, recall by typology: account takeover 1.00 · card testing 1.00 · merchant breach 1.00 ·
mule transfer 1.00 · social engineering 0.89 (the victim's own phone and city make it the hardest case).

### Leakage study (XGBoost, 150 trees, trained on days 0–99)

| Setup | PR-AUC |
|---|---:|
| Temporal split (honest) | 0.921 |
| Random split | 0.920 |
| Customer-disjoint split | 0.897 |
| Temporal split + leaky "customer fraud rate over all time" feature | **0.973** |

The leaky feature uses future labels and inflates the score, so it is excluded; no ID or label column is
a feature (enforced by `tests/test_leakage.py`). On this data a random split was not easier than the
temporal one, so we report the temporal split as the honest default rather than claiming a gap.

### Calibration, parity and latency

| Check | Value |
|---|---|
| XGBoost expected calibration error, raw → isotonic | 0.0029 → 1.4e-6 (Brier 0.00041) |
| NumPy engine vs. XGBoost, max margin difference | 7.0e-6 |
| NumPy engine vs. scikit-learn Isolation Forest, max difference | 1.1e-16 |
| Engine score, one transaction | 0.35 ms |
| Exact TreeSHAP, one transaction | 27.4 ms |
| Isolation Forest, one transaction | 0.71 ms |

Latency was measured on the training machine's CPU (single thread, pure Python/NumPy); it varies by host.

### Scam-link checker

| URLs | Legit | Scam | Train / test | Split | PR-AUC | ROC-AUC | Precision | Recall | F1 | FPR |
|---:|---:|---:|---|---|---:|---:|---:|---:|---:|---:|
| 10,073 | 6,262 | 3,811 | 7,715 / 2,358 | grouped by registered domain (0 shared) | 0.994 | 0.995 | 0.986 | 0.956 | 0.971 | 0.95% |

Both URL classes come from a generator, so this measures how well the checker learns documented scam
techniques, not its accuracy on live phishing.

![Precision-recall curves](artifacts/figures/pr_curves.png)

---

## 🚀 Quick start

### 1. Install

```bash
python3 -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements-ml.txt                     # API + training + tests
cp .env.example .env                                   # then set SECRET_KEY
```

### 2. (Optional) Re-train

Trained models and reports are already in `artifacts/`. To regenerate everything (~1 minute):

```bash
bash scripts/train_all.sh
```

### 3. Run the API

```bash
bash scripts/run_api.sh          # http://localhost:8000, docs at /docs
```

On first start it creates the database and loads the demo accounts and demo transactions.

### 4. Run the web app

```bash
cd web
npm install
NEXT_PUBLIC_API_URL=http://localhost:8000 npm run dev  # http://localhost:3000
```

### 5. Tests

```bash
pytest -q
```

The suite covers engine parity, feature causality and train/serve parity, leakage guards, the simulator,
the link checker (with sockets disabled), the full API workflow and the committed metrics. A run writes
`artifacts/reports/test_results.json`.

### 6. Docker (PostgreSQL + API + web)

```bash
cp .env.example .env             # set SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build        # web on :3000, API on :8000
```

---

## 🛠 Tech stack

- **ML:** scikit-learn · XGBoost · isotonic calibration · exact TreeSHAP · Isolation Forest
- **Serving:** FastAPI · NumPy inference engine (no ML libraries at runtime) · Pydantic
- **Data:** SQLAlchemy 2.0 · SQLite locally → PostgreSQL with one environment variable
- **Security:** bcrypt password hashing · JWT · role-based rules · CORS allow-list
- **Web:** Next.js · React · TypeScript · Tailwind CSS · Recharts
- **Ops:** pytest · GitHub Actions · Docker Compose

---

## 📁 Project structure

```
fintrac/
├── fintrac/                 # ML package
│   ├── schema.py            # categories, channels, cities, feature list (single source of truth)
│   ├── features.py          # causal feature builder (training and serving)
│   ├── links.py             # scam-link and message checker
│   ├── train.py             # data → EDA → models → evaluation → export
│   ├── train_links.py       # link model training and evaluation
│   ├── data/synth.py        # synthetic transaction simulator (5 typologies)
│   ├── data/urls.py         # synthetic URL corpus
│   └── engine/models.py     # NumPy XGBoost + TreeSHAP, Isolation Forest, logistic model
├── backend/app/             # FastAPI service
│   ├── main.py · config.py · db.py · security.py · seed.py
│   ├── routers/             # auth, cases (alerts, workflow, dashboard), analysis (score, links, model)
│   └── services/scoring.py  # online features, scores, explanations
├── web/                     # Next.js dashboard
├── artifacts/               # models/*.json, reports/*.json, figures/*.png, demo data
├── tests/                   # pytest suite
├── docs/                    # architecture, dataset & model cards, API, ethics
├── docker/                  # Dockerfile.api, Dockerfile.web
├── scripts/                 # run_api.sh, train_all.sh
├── requirements.txt         # runtime API
└── requirements-ml.txt      # + training and tests
```

---

## 🖼️ Screenshots

![Landing page](docs/screenshots/landing.png)

| Dashboard | Alert investigation |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Alert](docs/screenshots/alert.png) |

| Scenario lab | Link & SMS checker |
|---|---|
| ![Scenario lab](docs/screenshots/scenario.png) | ![Link checker](docs/screenshots/links.png) |

| Model lab |
|---|
| ![Model lab](docs/screenshots/model.png) |

Model figures generated by training:

| Calibration | Workload | Feature influence |
|---|---|---|
| ![Calibration](artifacts/figures/calibration.png) | ![Workload](artifacts/figures/workload.png) | ![SHAP importance](artifacts/figures/shap_importance.png) |

---

## ⚖️ Responsible use & limitations

- **Synthetic data only.** No real customer, account or bank is represented. Results show the method
  works on simulated patterns; they do not show how it would perform on real payments.
- **Decision support, not a verdict.** A score is a statistical association. FinTrac does not block
  payments, does not contact customers and does not accuse anyone. Closing a case requires a written reason.
- **Explanations describe the model, not the world.** SHAP factors show what moved the score; they are not
  evidence of intent.
- **Calibration is coarse at the top.** Isotonic calibration was fitted on 143 validation frauds, so
  calibrated probabilities above the high band move in large steps.
- **Link checks are lexical.** The checker reads only the URL text; a clean-looking scam domain can pass,
  and a legitimate but unusual link can be flagged.
- **No regulatory claim.** FinTrac has not been reviewed by the State Bank of Pakistan or any regulator
  and does not claim compliance with any regulation.

More in [docs/ETHICS.md](docs/ETHICS.md) and [docs/MODEL_CARD.md](docs/MODEL_CARD.md).

---

## 📚 Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Dataset card](docs/DATASET_CARD.md)
- [Model card](docs/MODEL_CARD.md)
- [API reference](docs/API.md)
- [Ethics & responsible use](docs/ETHICS.md)

---

## 👥 Team

| Name | Role |
|---|---|
| Muhammad Bilal Atique | Team Lead |
| Muhammad Wasay Noman | Team member |
| Muhammad Waqar Ali Rathore | Team member |
| Muhammad Nehal | Team member |

**Supervisor:** Dr. Nadeem Mahmood
**Department of Computer Science, University of Karachi**

## 📄 License

[MIT](LICENSE) © 2026 FinTrac FYP Team, University of Karachi.
