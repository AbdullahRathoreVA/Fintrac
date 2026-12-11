# ⚖️ Ethics and responsible use

FinTrac deals with money and with suspicion, both of which can hurt people when handled carelessly.
These are the principles the design follows, and the limits we want readers and evaluators to keep in mind.

## 1. No automatic blocking

FinTrac never blocks, reverses, delays or declines a payment. It only places transactions in a review
queue. There is no endpoint that acts on a customer's account, and none should be added without a human
approval step and a separate review.

## 2. No accusations

- Alerts are described as "risk" and "review", never as "fraudster" or "fraud confirmed".
- The closed statuses are **Cleared (no issue found)** and **Referred for action**: a referral hands the
  case to people with the authority and the evidence to decide, it is not a finding.
- Every explanation carries the disclaimer that the factors are statistical associations, not proof.
- The link checker says "likely safe", "suspicious" or "dangerous" about a *link*, never about the sender.

## 3. Human in the loop, with accountability

- A person must write a reason before closing any case (enforced by the API, `422` otherwise).
- Only supervisors can reopen a closed case or assign work to someone else.
- Every status change, assignment and note is written to an audit trail with who and when.
- Thresholds are set by review capacity so analysts are not flooded; at the default point roughly four of
  five alerts are legitimate, which the README and model card state openly so reviewers do not assume
  an alert means guilt.
- Analyst decisions are compared with ground truth (`GET /model`), so over-confident patterns of
  clearing or referring are visible.

## 4. Data protection

- **Synthetic data only.** The repository contains no real personal or financial data. The demo accounts
  are fictional.
- **Least data.** The model uses behavioural aggregates; raw identifiers (customer, device, payee, merchant
  ids) are never model inputs, and the ground-truth label is never shown in the alert screens.
- **Pasted text.** People may paste real SMS messages into the link checker. Digit runs of five or more
  (CNIC, card, phone numbers, OTPs) are masked before storage and stored input is capped at 2,000
  characters. The checker never fetches the link, so nothing is sent to the scammer's server.
- **Secrets.** Passwords are hashed with bcrypt; tokens are signed with a key supplied through the
  environment (`.env`, never committed). The API warns at start-up if the development key is in use.
- **A real deployment** would additionally need a data-retention policy, encryption at rest, access
  reviews, a lawful basis for processing and a way for customers to contest decisions. These are outside
  the scope of a student project and are **not** claimed here.

## 5. Fairness

The synthetic data has no gender, age, ethnicity or income attributes, so fairness across groups could
not be measured. Some inputs (city, time of day, transfer behaviour) could act as proxies for region,
occupation or income on real data. Any real use must measure false-alert rates across customer groups
before deployment and monitor them afterwards.

## 6. Pakistan context, without false claims

FinTrac is designed around payment patterns common in Pakistan: mobile wallets, P2P transfers, PKR amounts
just under round limits, and scams that impersonate banks, wallets and the BISP / 8171 programme in English
and Roman Urdu.

We **do not** claim that FinTrac complies with, implements or is endorsed under any State Bank of Pakistan
regulation, circular or guidance, the Prevention of Electronic Crimes Act, or any data-protection law. It has
not been reviewed by any regulator, bank or law-enforcement agency. Brand and agency names appear only so
the link checker can recognise their official domains and look-alikes; FinTrac is not affiliated with any
of them.

## 7. Honest reporting

- Every metric in the README, model card and report is read from `artifacts/reports/*.json`, which training
  regenerates from a fixed seed.
- Results come from synthetic data and show that the method learns the simulated patterns; real-world
  performance is unproven.
- Known weaknesses are reported, not hidden: the weakest typology (social engineering), coarse calibration
  at the top of the score range, and the small number of test frauds (90).

## 8. Misuse we considered

| Risk | Mitigation |
|---|---|
| Scores used to deny service or credit | Model card lists this as out of scope; the API returns no customer-level verdict |
| Fraudsters probing the model through the scenario lab | Scenario scoring requires sign-in; in production the lab and the exported thresholds should not be public |
| Analysts treating SHAP factors as evidence | Disclaimer on every explanation; customer's own history shown beside the factors |
| Sensitive data pasted into the link checker | Digit masking, length cap, no network calls |
