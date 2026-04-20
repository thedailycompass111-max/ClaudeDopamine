"""Go-live features backend tests:
- Onboarding Quiz (/api/quiz/questions, /api/quiz/submit)
- Daily Reflection (/api/reflection, /api/reflection/history)
- Razorpay subscription (/api/subscription/me, /api/payment/create-order, /api/payment/verify)
- Premium Report (/api/report/me)
- MongoDB _id leak guard on new collections
"""
import hashlib
import hmac
import os
import subprocess
import time
import uuid

import pytest
import requests

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL", "https://dopamine-lock-1.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"

# Razorpay test secret used by backend (from /app/backend/.env)
RZP_KEY_ID = "rzp_test_SfmD4kfhPkdLa7"
RZP_KEY_SECRET = "S2LzzPxMGT1XTlXc5Zj0JfEu"


# ---------- session helpers ----------
def _mongosh(script: str) -> str:
    return subprocess.check_output(
        ["mongosh", "--quiet", "--eval", script], timeout=20
    ).decode().strip()


def _create_session() -> tuple[str, str]:
    ts = int(time.time() * 1000) + uuid.uuid4().int % 10_000
    script = f"""
    use('test_database');
    var userId = 'test-user-{ts}';
    var sessionToken = 'test_session_{ts}';
    db.users.insertOne({{user_id:userId,email:'test.operator.{ts}@example.com',name:'Test Operator',picture:null,challenge_start_date:new Date().toISOString().slice(0,10),created_at:new Date().toISOString()}});
    db.user_sessions.insertOne({{user_id:userId,session_token:sessionToken,expires_at:new Date(Date.now()+7*24*60*60*1000).toISOString(),created_at:new Date().toISOString()}});
    print(sessionToken+'|'+userId);
    """
    out = _mongosh(script)
    line = [ln for ln in out.splitlines() if "|" in ln][-1]
    token, uid = line.split("|", 1)
    return token.strip(), uid.strip()


def _cleanup(user_id: str):
    _mongosh(
        f"use('test_database');"
        f"db.users.deleteMany({{user_id:'{user_id}'}});"
        f"db.user_sessions.deleteMany({{user_id:'{user_id}'}});"
        f"db.quiz_results.deleteMany({{user_id:'{user_id}'}});"
        f"db.reflections.deleteMany({{user_id:'{user_id}'}});"
        f"db.subscriptions.deleteMany({{user_id:'{user_id}'}});"
        f"db.payment_orders.deleteMany({{user_id:'{user_id}'}});"
        f"db.days.deleteMany({{user_id:'{user_id}'}});"
    )


@pytest.fixture
def authed():
    token, uid = _create_session()
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    s._uid = uid  # type: ignore[attr-defined]
    s._token = token  # type: ignore[attr-defined]
    yield s
    _cleanup(uid)


# ==================== QUIZ ====================
class TestQuiz:
    def test_questions_returns_15_with_types(self, authed):
        r = authed.get(f"{API}/quiz/questions")
        assert r.status_code == 200, r.text
        data = r.json()
        assert "questions" in data
        qs = data["questions"]
        assert len(qs) == 15
        types = {q["type"] for q in qs}
        assert {"choice3", "likert5", "multi"}.issubset(types)
        # every question has id + text
        for q in qs:
            assert q.get("id")
            assert q.get("text")
            assert q["type"] in ("choice3", "likert5", "multi")
        assert data["already_completed"] is False
        assert data["result"] is None
        assert "_id" not in data

    def test_submit_rejects_under_10_answers(self, authed):
        r = authed.post(f"{API}/quiz/submit", json={"answers": {"q1": "OFTEN", "q2": 3}})
        assert r.status_code == 400

    def test_submit_full_returns_reset_plan(self, authed):
        answers = {
            "q1": "OFTEN", "q2": 4, "q3": "OFTEN", "q4": "OFTEN", "q5": "YES",
            "q6": 5, "q7": 4, "q8": 4, "q9": 3, "q10": 5, "q11": 4, "q12": 4,
            "q13": ["Chronic procrastination", "Inability to follow through"],
            "q14": ["Self-worth", "Sleep quality"],
            "q15": ["Focused", "Calm", "In control"],
        }
        r = authed.post(f"{API}/quiz/submit", json={"answers": answers}, timeout=60)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "_id" not in data
        assert isinstance(data.get("drift_score"), int)
        assert data["drift_score"] > 0
        rp = data.get("reset_plan")
        assert rp and isinstance(rp, dict)
        for k in (
            "potential_realization", "idea_execution", "self_esteem",
            "headline", "diagnosis", "recommendations",
        ):
            assert k in rp, f"reset_plan missing {k}"
        assert isinstance(rp["recommendations"], list) and len(rp["recommendations"]) >= 1
        # Second call should mark already_completed = True
        r2 = authed.get(f"{API}/quiz/questions")
        d2 = r2.json()
        assert d2["already_completed"] is True
        assert d2["result"] is not None
        assert "_id" not in d2["result"]


# ==================== REFLECTION ====================
class TestReflection:
    def test_invalid_rating(self, authed):
        r = authed.post(f"{API}/reflection", json={"feeling_rating": 7, "text": "bad rating should fail"})
        assert r.status_code == 400
        r = authed.post(f"{API}/reflection", json={"feeling_rating": 0, "text": "bad rating should fail"})
        assert r.status_code == 400

    def test_text_too_short(self, authed):
        r = authed.post(f"{API}/reflection", json={"feeling_rating": 3, "text": "ab"})
        assert r.status_code == 400

    def test_create_and_history(self, authed):
        payload = {"feeling_rating": 4, "text": "Felt sharper after deprivation today.", "day_number": 1, "context": "DAY_COMPLETE"}
        r = authed.post(f"{API}/reflection", json=payload)
        assert r.status_code == 200, r.text
        entry = r.json()
        assert "_id" not in entry
        assert entry["feeling_rating"] == 4
        assert entry["text"].startswith("Felt sharper")
        assert entry["reflection_id"].startswith("ref_")

        # second entry
        r2 = authed.post(f"{API}/reflection", json={"feeling_rating": 2, "text": "Struggled to start."})
        assert r2.status_code == 200

        r3 = authed.get(f"{API}/reflection/history")
        assert r3.status_code == 200
        h = r3.json()
        assert h["total"] == 2
        assert h["avg_rating"] == 3.0
        assert isinstance(h["avg_rating_7d"], (int, float))
        assert len(h["reflections"]) == 2
        for ref in h["reflections"]:
            assert "_id" not in ref


# ==================== SUBSCRIPTION / RAZORPAY ====================
class TestSubscription:
    def test_me_inactive_for_new_user(self, authed):
        r = authed.get(f"{API}/subscription/me")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["active"] is False
        assert d["price_inr"] == 199
        assert d["price_per_day_inr"] == round(199 / 90, 2)  # 2.21
        assert d["duration_days"] == 90
        assert "_id" not in d

    def test_create_order_returns_real_razorpay_order(self, authed):
        r = authed.post(f"{API}/payment/create-order", json={}, timeout=30)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["order_id"].startswith("order_"), f"Unexpected order_id: {d['order_id']}"
        assert d["amount"] == 19900
        assert d["currency"] == "INR"
        assert d["key_id"] == RZP_KEY_ID
        assert d["plan"] == "PRO_QUARTERLY"
        assert "_id" not in d

    def test_verify_bad_signature_rejected(self, authed):
        # create order first
        order_resp = authed.post(f"{API}/payment/create-order", json={}, timeout=30)
        assert order_resp.status_code == 200
        order_id = order_resp.json()["order_id"]

        r = authed.post(f"{API}/payment/verify", json={
            "razorpay_order_id": order_id,
            "razorpay_payment_id": "pay_FAKE123456",
            "razorpay_signature": "deadbeef" * 8,
        })
        assert r.status_code == 400, r.text

        # Subscription must NOT be activated
        sub = authed.get(f"{API}/subscription/me").json()
        assert sub["active"] is False

    def test_verify_valid_signature_activates_subscription(self, authed):
        # Use synthetic ids — server only validates HMAC not Razorpay order existence
        fake_order = f"order_TEST{uuid.uuid4().hex[:14]}"
        fake_payment = f"pay_TEST{uuid.uuid4().hex[:14]}"
        body = f"{fake_order}|{fake_payment}".encode()
        signature = hmac.new(RZP_KEY_SECRET.encode(), body, hashlib.sha256).hexdigest()

        r = authed.post(f"{API}/payment/verify", json={
            "razorpay_order_id": fake_order,
            "razorpay_payment_id": fake_payment,
            "razorpay_signature": signature,
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["ok"] is True
        assert d["plan"] == "PRO_QUARTERLY"
        assert d["expires_at"]

        # subscription/me must now be active
        sub = authed.get(f"{API}/subscription/me").json()
        assert sub["active"] is True
        assert sub["plan"] == "PRO_QUARTERLY"
        assert sub["expires_at"]
        # ~90 days from now
        from datetime import datetime, timezone
        exp = datetime.fromisoformat(sub["expires_at"])
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        delta_days = (exp - datetime.now(timezone.utc)).days
        assert 88 <= delta_days <= 91, f"expires_at ~90 days out expected, got {delta_days}"


# ==================== REPORT ====================
class TestReport:
    def test_free_user_paywall(self, authed):
        # seed one reflection so totals populate
        authed.post(f"{API}/reflection", json={"feeling_rating": 4, "text": "Good focus today."})
        r = authed.get(f"{API}/report/me")
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["is_paid"] is False
        assert d["paywall"] is not None
        assert d["paywall"]["price_inr"] == 199
        assert d["paywall"]["duration_days"] == 90
        totals = d["totals"]
        for k in ("pomodoros", "focus_minutes", "deposits", "clean_days", "avg_feeling"):
            assert k in totals
        assert totals["avg_feeling"] == 4.0
        assert isinstance(d["days_sample"], list)
        assert len(d["days_sample"]) <= 7
        assert "ai_narrative" not in d  # free user should NOT get AI narrative
        assert "_id" not in d


# ==================== REGRESSION: EXISTING FLOWS ====================
class TestExistingFlows:
    def test_day_today(self, authed):
        r = authed.get(f"{API}/day/today")
        assert r.status_code == 200
        d = r.json()
        assert d["phase"] == "NOT_STARTED"
        assert "_id" not in d

    def test_day_commit(self, authed):
        r = authed.post(f"{API}/day/commit", json={"tasks": [
            {"text": "A", "energy": "HIGH"},
            {"text": "B", "energy": "MED"},
            {"text": "C", "energy": "LOW"},
        ]})
        assert r.status_code == 200
        assert r.json()["committed"] is True

    def test_history(self, authed):
        r = authed.get(f"{API}/history")
        assert r.status_code == 200
        d = r.json()
        assert "days" in d and "streak" in d
