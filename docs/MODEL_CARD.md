# 🧾 Model card: FinTrac transaction risk model v1.0.0

## Model details

| | |
|---|---|
| Model | XGBoost binary classifier (250 trees, depth 4, learning rate 0.08, `scale_pos_weight` 476.74 from the training fold) |
| Baselines | Logistic Regression (balanced), Random Forest (300 trees), Isolation Forest (unsupervised) |
| Inputs | 32 behavioural features, all computed from earlier activity only (`fintrac/schema.py`) |
| Output | raw score, isotonic-calibrated probability, band (critical / high / medium / none), anomaly percentile, TreeSHAP factors |
| Serving | NumPy re-implementation of the exported trees (`fintrac/engine/models.py`) |
| Training data | FinTrac-Synth v1, synthetic (see `DATASET_CARD.md`) |
| Developed by | FinTrac FYP Team, Department of Computer Science, University of Karachi (2026) |
| Licence | MIT |

All figures below are quoted from `artifacts/reports/metrics.json`.

## Intended use

- Ranking transactions for **human review** by fraud analysts, within a fixed daily review capacity.
- Showing an analyst *why* a transaction was ranked high, so they know what to check first.
- Teaching and research on imbalanced, explainable fraud detection.

## Out-of-scope uses

- **Automatically blocking, reversing or delaying payments.**
- Deciding that a person committed fraud, or denying anyone a service, credit or account.
- Credit scoring, KYC/identity decisions, or any use on people rather than transactions.
- Deployment on real payments without re-training and re-validating on that institution's own data,
  with its own legal, compliance and fairness review.

## Evaluation

Temporal split: train days 0–79, validation days 80–99 (threshold and calibration), test days 100–119
(53,579 transactions, 90 fraud). Metrics on the test period:

| Model | PR-AUC | ROC-AUC | Brier (calibrated) |
|---|---:|---:|---:|
| **XGBoost** | **0.898** | **0.9995** | 0.00041 |
| Random Forest | 0.880 | 0.9994 | 0.00046 |
| Logistic Regression | 0.698 | 0.9949 | 0.00078 |
| Isolation Forest (unsupervised) | 0.428 | 0.9488 | 0.00130 |

PR-AUC is the headline metric because fraud is 0.17% of the test period; ROC-AUC looks high for every
model at this imbalance and separates them poorly.

### Thresholds and workload

Thresholds are the validation scores that would produce a target number of reviews per day:

| Band | Reviews/day it targets | Raw-score threshold |
|---|---:|---:|
| critical | 5 | 0.9945 |
| high | 25 (default operating point) | 0.0964 |
| medium | 100 | 0.0074 |

Outcome on the test period at each capacity:

| Reviews/day | Alerts/day | True alerts | False alerts | Missed | Precision | Recall | F1 | FPR |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 7.50 | 81 | 69 | 9 | 0.540 | 0.900 | 0.675 | 0.13% |
| 25 | 20.15 | 88 | 315 | 2 | 0.218 | 0.978 | 0.357 | 0.59% |
| 50 | 44.95 | 90 | 809 | 0 | 0.100 | 1.000 | 0.182 | 1.51% |
| 100 | 92.45 | 90 | 1,759 | 0 | 0.049 | 1.000 | 0.093 | 3.29% |

At the default point roughly four of every five alerts are legitimate transactions. That is normal for
fraud review and is why the system only *queues* transactions for a person to check.

Recall by typology at 25 reviews/day: account takeover 1.00, card testing 1.00, merchant breach 1.00,
mule transfer 1.00, social engineering 0.89.

### Leakage study

| Setup (XGBoost, 150 trees, days 0–99 vs. 100–119) | PR-AUC |
|---|---:|
| Temporal split | 0.921 |
| Random split | 0.920 |
| Customer-disjoint split | 0.897 |
| Temporal split + leaky all-time customer fraud rate | 0.973 |

The leaky feature uses future labels and inflates PR-AUC, which is why it is excluded. These runs use a
smaller model trained on train + validation, so their numbers differ from the headline table.

### Calibration

Class weighting pushes raw scores up, so raw XGBoost scores are not probabilities. An isotonic map fitted
on the validation period converts them: expected calibration error on the test period falls from 0.0029
(raw) to 1.4e-6 (calibrated).

Caveats: the map is fitted on 143 validation frauds, so it is a coarse step function at the top (a
transaction can jump from 0.5 to 1.0). The very low ECE is dominated by the many near-zero scores and says
little about the high-risk region. Bands are therefore defined on the raw score, and the calibrated value
is shown as an approximate rate, not a precise probability.

## Explainability

Each score comes with exact TreeSHAP values computed by the serving engine (parity with XGBoost's
`pred_contribs` is tested to < 1e-4). The interface shows the six largest factors with the transaction's
value and the median value among legitimate training transactions, plus the five largest logistic-regression
contributions as an independent check.

Caveats:

- SHAP values explain **the model**, in log-odds, relative to the average training score. They do not
  explain the customer's intent and are not evidence.
- Correlated features (e.g. amount and amount vs. usual) share credit in ways that can look arbitrary.
- "Typical" values are medians across all legitimate customers, not this customer's own habits.

Global influence (mean |SHAP| over all test-period frauds plus 3,000 test-period legitimate transactions): transaction amount 2.50, time since previous
transaction 1.94, amount vs. usual spend 1.12, new device 0.98, other customers on this device 0.77,
hour of day 0.72.

## Serving engine checks

| Check | Value |
|---|---|
| Max margin difference vs. XGBoost (500 test rows) | 7.0e-6 |
| Max score difference vs. scikit-learn Isolation Forest (200 rows) | 1.1e-16 |
| Score one transaction | 0.35 ms |
| Exact TreeSHAP for one transaction | 27.4 ms |

Latency was measured on the training machine; it varies by host.

## Ethical considerations

- **Who could be harmed.** A false alert costs a legitimate customer delay or an intrusive call if it is
  acted on carelessly; a missed fraud costs a victim money. The design keeps a human between the score and
  any action, requires a written reason to close a case, and logs every step.
- **Proxy features.** City and time of day are inputs. On real data they could correlate with region,
  income or occupation, so a real deployment must test error rates across customer groups. The synthetic
  data has no demographic attributes, so this was **not** tested here.
- **Drift and feedback loops.** Fraud adapts. Analyst decisions are recorded (and compared with ground truth
  on the model page) so a real deployment could monitor drift, but retraining on analyst decisions alone
  would teach the model its own blind spots.
- **Security.** Exported thresholds and features reveal how the model scores. In production they should not
  be public.

## Limitations

- Trained and tested only on synthetic data; real-world performance is unknown.
- 90 test frauds: metrics have wide confidence intervals; differences between XGBoost and Random Forest are small.
- Social engineering (victim on their own device) remains the weakest typology.
- Needs a customer history; brand-new customers get weaker features.
