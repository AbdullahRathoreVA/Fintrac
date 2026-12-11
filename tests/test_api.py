"""End-to-end API tests over the seeded demo database (TestClient, no network)."""
from datetime import datetime, timedelta

import pytest


@pytest.fixture(scope="module")
def new_alerts(client, tokens):
    """Ids of untouched alerts, handed out one per workflow test."""
    r = client.get("/alerts", params=dict(status="new", sort="newest", limit=60), headers=tokens["analyst"])
    return [a["id"] for a in r.json()["items"]]


@pytest.fixture(scope="module")
def ids(client, tokens):
    return {u["role"]: u["id"] for u in client.get("/users", headers=tokens["analyst"]).json()}


@pytest.fixture(scope="module")
def customer(client, tokens):
    return client.get("/customers", params=dict(limit=1), headers=tokens["analyst"]).json()["customers"][0]


def patch(client, headers, alert_id, **body):
    return client.patch(f"/alerts/{alert_id}", json=body, headers=headers)


def test_health(client):
    """GET /health answers ok without authentication."""
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["status"] == "ok"


def test_login_success(client):
    """Valid demo credentials return a bearer token and the user's role."""
    r = client.post("/auth/login", json={"email": "Analyst@FinTrac.app ", "password": "Analyst@123"})
    assert r.status_code == 200
    body = r.json()
    assert body["token_type"] == "bearer" and body["access_token"] and body["user"]["role"] == "analyst"


def test_login_failure(client):
    """A wrong password is rejected with 401 and no token."""
    r = client.post("/auth/login", json={"email": "analyst@fintrac.app", "password": "wrong"})
    assert r.status_code == 401 and "access_token" not in r.json()


def test_me_returns_current_user(client, tokens):
    """GET /auth/me returns the signed-in user's profile."""
    assert client.get("/auth/me", headers=tokens["supervisor"]).json()["role"] == "supervisor"


@pytest.mark.parametrize("method,path", [("get", "/dashboard"), ("get", "/alerts"), ("get", "/alerts/1"),
                                         ("patch", "/alerts/1"), ("get", "/transactions"),
                                         ("get", "/customers"), ("post", "/score"), ("get", "/model"),
                                         ("get", "/users"), ("get", "/links/history")])
def test_protected_routes_need_token(client, method, path):
    """Investigation routes return 401 without a token or with a forged one."""
    assert getattr(client, method)(path).status_code == 401
    bad = {"Authorization": "Bearer not-a-real-token"}
    assert getattr(client, method)(path, headers=bad).status_code == 401


def test_dashboard_shape(client, tokens):
    """Dashboard returns totals, status/band breakdowns, daily alert counts and exposure."""
    d = client.get("/dashboard", headers=tokens["analyst"]).json()
    assert {"totals", "by_status", "by_band", "by_category", "by_channel", "alerts_per_day",
            "exposure_pkr", "period"} <= set(d)
    t = d["totals"]
    assert t["transactions"] > t["scored"] > 0 and t["alerts"] >= t["open"] > 0
    assert set(d["by_band"]) == {"critical", "high", "medium"}
    assert sum(d["by_status"].values()) == t["alerts"]


def test_alert_list_filters_and_sort(client, tokens):
    """Alert queue filters by band and sorts by risk score, newest time and amount."""
    h = tokens["analyst"]
    crit = client.get("/alerts", params=dict(band="critical", limit=50), headers=h).json()
    assert crit["total"] > 0 and {a["band"] for a in crit["items"]} == {"critical"}
    scores = [a["txn"]["score"] for a in client.get("/alerts", params=dict(sort="risk"), headers=h).json()["items"]]
    assert scores == sorted(scores, reverse=True)
    amounts = [a["txn"]["amount"] for a in client.get("/alerts", params=dict(sort="amount"), headers=h).json()["items"]]
    assert amounts == sorted(amounts, reverse=True)
    times = [a["txn"]["ts"] for a in client.get("/alerts", params=dict(sort="newest"), headers=h).json()["items"]]
    assert times == sorted(times, reverse=True)
    first = crit["items"][0]["txn"]["customer_id"]
    hits = client.get("/alerts", params=dict(q=first), headers=h).json()["items"]
    assert hits and all(a["txn"]["customer_id"] == first for a in hits)


def test_alert_detail_has_explanation_and_disclaimer(client, tokens, new_alerts):
    """Alert detail carries scores, TreeSHAP factors, the disclaimer, customer context and allowed transitions."""
    d = client.get(f"/alerts/{new_alerts[0]}", headers=tokens["analyst"]).json()
    ex = d["explanation"]
    assert ex["method"].startswith("TreeSHAP") and ex["factors"] and ex["baseline_factors"]
    assert "not proof" in ex["disclaimer"]
    assert {"feature", "label", "value", "typical", "impact", "direction"} <= set(ex["factors"][0])
    assert 0 <= d["scores"]["risk"] <= 1 and d["scores"]["band"] in {"critical", "high", "medium"}
    assert d["customer"]["prior_transactions"] >= 0 and d["events"][0]["action"] == "created"
    assert set(d["allowed_transitions"]) == {"in_review", "escalated", "cleared", "referred"}


def test_unknown_alert_is_404(client, tokens):
    """Requesting an alert that does not exist returns 404."""
    assert client.get("/alerts/999999", headers=tokens["analyst"]).status_code == 404


def test_invalid_transition_conflict(client, tokens, new_alerts):
    """Escalated -> New is not an allowed transition and returns 409."""
    a, h = new_alerts[1], tokens["analyst"]
    assert patch(client, h, a, status="escalated").status_code == 200
    assert patch(client, h, a, status="new").status_code == 409


def test_close_without_note_rejected(client, tokens, new_alerts):
    """Clearing or referring a case without a note returns 422 and leaves the status unchanged."""
    a, h = new_alerts[2], tokens["analyst"]
    for status in ("cleared", "referred"):
        assert patch(client, h, a, status=status).status_code == 422
        assert patch(client, h, a, status=status, note="   ").status_code == 422
    assert client.get(f"/alerts/{a}", headers=h).json()["alert"]["status"] == "new"


def test_close_with_note_records_audit_trail(client, tokens, new_alerts):
    """Closing with a note returns 200, saves the note, assigns the case and logs status + note events."""
    a, h = new_alerts[3], tokens["analyst"]
    r = patch(client, h, a, status="cleared", note="Customer confirmed the purchase by phone.")
    assert r.status_code == 200
    d = r.json()
    assert d["alert"]["status"] == "cleared" and d["alert"]["assignee"]["name"]
    assert d["notes"][-1]["body"] == "Customer confirmed the purchase by phone."
    actions = [e["action"] for e in d["events"]]
    assert actions[0] == "created" and "status" in actions and "note" in actions
    assert any("Cleared" in e["detail"] for e in d["events"] if e["action"] == "status")


def test_analyst_cannot_reopen_but_supervisor_can(client, tokens, new_alerts):
    """Only a supervisor may reopen a closed case: analyst gets 403, supervisor 200."""
    a = new_alerts[4]
    assert patch(client, tokens["analyst"], a, status="referred", note="Payee linked to 3 other alerts.").status_code == 200
    assert patch(client, tokens["analyst"], a, status="in_review").status_code == 403
    r = patch(client, tokens["supervisor"], a, status="in_review")
    assert r.status_code == 200 and r.json()["alert"]["status"] == "in_review"


def test_analyst_cannot_assign_to_others(client, tokens, new_alerts, ids):
    """An analyst may take a case but not assign it to someone else (403); a supervisor may."""
    a = new_alerts[5]
    assert patch(client, tokens["analyst"], a, assignee_id=ids["supervisor"]).status_code == 403
    assert patch(client, tokens["analyst"], a, assignee_id=ids["analyst"]).status_code == 200
    r = patch(client, tokens["supervisor"], a, assignee_id=ids["supervisor"])
    assert r.status_code == 200 and r.json()["alert"]["assignee"]["id"] == ids["supervisor"]


def test_add_note_endpoint(client, tokens, new_alerts):
    """POST /alerts/{id}/notes adds a note (201) and rejects an empty body (422)."""
    a, h = new_alerts[6], tokens["analyst"]
    r = client.post(f"/alerts/{a}/notes", json={"body": "Called the branch."}, headers=h)
    assert r.status_code == 201 and r.json()["notes"][-1]["body"] == "Called the branch."
    assert client.post(f"/alerts/{a}/notes", json={"body": ""}, headers=h).status_code == 422


def _next_day(customer, hour, minute=0):
    last = datetime.fromisoformat(customer["last_ts"])
    return (last + timedelta(days=1)).replace(hour=hour, minute=minute).isoformat()


def test_score_normal_purchase_has_no_band(client, tokens, customer):
    """A routine daytime grocery purchase on the usual device and city scores below every alert band."""
    r = client.post("/score", headers=tokens["analyst"],
                    json=dict(customer_id=customer["id"], amount=2500, category="grocery", ts=_next_day(customer, 14)))
    assert r.status_code == 200
    body = r.json()
    assert body["band"] is None and body["alert_id"] is None and body["risk"] < 0.05
    assert body["transaction"]["device_id"] == customer["main_device"]


def test_score_account_takeover_raises_band_and_alert(client, tokens, customer):
    """New device + other city + large night-time electronics buy gets a band; persist=true opens an alert."""
    city = "Quetta" if customer["home_city"] != "Quetta" else "Peshawar"
    body = dict(customer_id=customer["id"], amount=180000, category="electronics", device_id="D-TEST-ATO",
                city=city, ts=_next_day(customer, 3, 10), persist=True)
    r = client.post("/score", headers=tokens["analyst"], json=body).json()
    assert r["band"] in {"critical", "high", "medium"} and r["alert_id"]
    assert "new_device" in [f["feature"] for f in r["explanation"]["factors"]]
    d = client.get(f"/alerts/{r['alert_id']}", headers=tokens["analyst"]).json()
    assert d["alert"]["txn"]["source"] == "scenario" and d["alert"]["band"] == r["band"]


def test_score_validation(client, tokens, customer):
    """Unknown customers (404), unknown categories (422) and non-positive amounts (422) are rejected."""
    h = tokens["analyst"]
    assert client.post("/score", headers=h, json=dict(customer_id="C99999", amount=10, category="grocery")).status_code == 404
    assert client.post("/score", headers=h, json=dict(customer_id=customer["id"], amount=10, category="yachts")).status_code == 422
    assert client.post("/score", headers=h, json=dict(customer_id=customer["id"], amount=0, category="grocery")).status_code == 422


def test_transactions_and_customers(client, tokens, customer):
    """Transaction explorer filters by customer; customer list exposes categories, channels and cities."""
    h = tokens["analyst"]
    rows = client.get("/transactions", params=dict(customer_id=customer["id"], limit=20), headers=h).json()
    assert rows and {r["customer_id"] for r in rows} == {customer["id"]}
    c = client.get("/customers", headers=h).json()
    assert c["categories"] and c["channels"] and c["cities"]


def test_link_endpoints_work_without_token(client):
    """Link and message checks are public, return verdicts and reasons, and omit raw features."""
    r = client.post("/links/check", json={"url": "http://hbl-verify-account.xyz/login"})
    assert r.status_code == 200 and r.json()["verdict"] == "dangerous" and "features" not in r.json()
    m = client.post("/links/message", json={"text": "Mubarak! Rs 25000 inaam. OTP bhejein bisp8171.xyz/claim"})
    assert m.status_code == 200 and m.json()["links"] and "features" not in m.json()["links"][0]
    assert client.post("/links/check", json={"url": "x"}).status_code == 422


def test_link_history_requires_token(client, tokens):
    """Link-check history needs a token and lists only the signed-in user's own checks."""
    assert client.get("/links/history").status_code == 401
    client.post("/links/check", json={"url": "https://hbl.com"}, headers=tokens["analyst"])
    client.post("/links/check", json={"url": "http://other-user.xyz"}, headers=tokens["supervisor"])
    rows = client.get("/links/history", headers=tokens["analyst"]).json()
    assert all("other-user" not in r["input"] for r in rows)
    assert rows and {"kind", "input", "risk", "verdict", "at"} <= set(rows[0])


def test_model_card_returns_metrics(client, tokens):
    """GET /model returns training metrics, link metrics, curves, thresholds and the feature list."""
    d = client.get("/model", headers=tokens["analyst"]).json()
    assert "XGBoost" in d["metrics"]["models"] and d["links"]["test"]["pr_auc"] > 0
    assert set(d["thresholds"]) == {"critical", "high", "medium"}
    assert len(d["features"]) == 32 and "pr" in d["curves"]
    assert d["analyst_decisions"]["total"] >= 1      # the case cleared above


def test_link_history_masks_pasted_numbers(client, tokens):
    """Pasted CNIC, phone and OTP digits are masked before a checked message is stored."""
    client.post("/links/message", json={"text": "Send CNIC 35202-1234567-1 and OTP 482913 to 03001234567"},
                headers=tokens["analyst"])
    stored = client.get("/links/history", headers=tokens["analyst"]).json()[0]["input"]
    assert "1234567" not in stored and "482913" not in stored and "03001234567" not in stored
    assert "#####-#######-1" in stored


def test_pagination_parameters_are_validated(client, tokens):
    """Negative offsets and out-of-range limits are rejected with 422 instead of reaching the database."""
    h = tokens["analyst"]
    assert client.get("/alerts", params=dict(offset=-1), headers=h).status_code == 422
    assert client.get("/alerts", params=dict(limit=0), headers=h).status_code == 422
    assert client.get("/customers", params=dict(limit=10_000), headers=h).status_code == 422
