"""Dopamine Loading Protocol — backend API tests.

Covers: auth (/auth/me, /auth/session, /auth/logout), day flow (today/commit/advance/
complete-task), AI (prime/recovery), history, and _id leak guard.
"""
import os
import time
import subprocess
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://dopamine-lock-1.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"


# ---------- helpers ----------
def _mongosh(script: str) -> str:
    out = subprocess.check_output(["mongosh", "--quiet", "--eval", script], timeout=20)
    return out.decode().strip()


def _create_session() -> tuple[str, str]:
    """Create a fresh user + session, return (session_token, user_id)."""
    ts = int(time.time() * 1000)
    script = f"""
    use('test_database');
    var userId = 'test-user-{ts}';
    var sessionToken = 'test_session_{ts}';
    db.users.insertOne({{user_id:userId,email:'test.operator.{ts}@example.com',name:'Test Operator',picture:null,challenge_start_date:new Date().toISOString().slice(0,10),created_at:new Date().toISOString()}});
    db.user_sessions.insertOne({{user_id:userId,session_token:sessionToken,expires_at:new Date(Date.now()+7*24*60*60*1000).toISOString(),created_at:new Date().toISOString()}});
    print(sessionToken+'|'+userId);
    """
    out = _mongosh(script)
    # last non-empty line
    line = [ln for ln in out.splitlines() if "|" in ln][-1]
    token, uid = line.split("|", 1)
    return token.strip(), uid.strip()


def _cleanup(user_id: str):
    _mongosh(f"use('test_database'); db.users.deleteMany({{user_id:'{user_id}'}}); db.user_sessions.deleteMany({{user_id:'{user_id}'}}); db.days.deleteMany({{user_id:'{user_id}'}});")


@pytest.fixture
def api():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture
def authed():
    token, uid = _create_session()
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    s._uid = uid  # type: ignore[attr-defined]
    s._token = token  # type: ignore[attr-defined]
    yield s
    _cleanup(uid)


# ---------- health ----------
class TestHealth:
    def test_root(self, api):
        r = api.get(f"{API}/")
        assert r.status_code == 200
        assert "message" in r.json()


# ---------- auth ----------
class TestAuth:
    def test_me_requires_auth(self, api):
        r = api.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_with_bearer(self, authed):
        r = authed.get(f"{API}/auth/me")
        assert r.status_code == 200
        data = r.json()
        assert data["user_id"] == authed._uid
        assert data["email"].startswith("test.operator.")
        assert data["name"] == "Test Operator"
        assert "_id" not in data

    def test_session_missing_session_id(self, api):
        r = api.post(f"{API}/auth/session", json={})
        assert r.status_code == 400

    def test_session_invalid_session_id(self, api):
        r = api.post(f"{API}/auth/session", json={"session_id": "invalid_xyz_nope"})
        assert r.status_code == 401

    def test_logout_clears(self, authed):
        # logout using cookie
        s = requests.Session()
        s.cookies.set("session_token", authed._token)
        r = s.post(f"{API}/auth/logout")
        assert r.status_code == 200
        assert r.json().get("ok") is True
        # session should now be invalid
        r2 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {authed._token}"})
        assert r2.status_code == 401


# ---------- day flow ----------
class TestDayFlow:
    def test_today_creates_record(self, authed):
        r = authed.get(f"{API}/day/today")
        assert r.status_code == 200
        d = r.json()
        assert d["user_id"] == authed._uid
        assert d["phase"] == "NOT_STARTED"
        assert d["committed"] is False
        assert d["tasks"] == []
        assert "phase_remaining" in d
        assert "_id" not in d

    def test_commit_rejects_not_three(self, authed):
        r = authed.post(f"{API}/day/commit", json={"tasks": [{"text": "x", "energy": "HIGH"}]})
        assert r.status_code == 400

    def test_commit_success_and_double_commit_rejected(self, authed):
        payload = {"tasks": [
            {"text": "Write hard doc", "energy": "HIGH"},
            {"text": "Review PR", "energy": "MED"},
            {"text": "Inbox zero", "energy": "LOW"},
        ]}
        r = authed.post(f"{API}/day/commit", json=payload)
        assert r.status_code == 200
        d = r.json()
        assert d["committed"] is True
        assert d["phase"] == "DEPRIVATION"
        assert d["phase_started_at"] is not None
        assert len(d["tasks"]) == 3
        for t in d["tasks"]:
            assert "id" in t and t["id"]
            assert t["completed"] is False
        assert d["phase_duration"] == 30 * 60
        assert "_id" not in d

        # Double commit rejected
        r2 = authed.post(f"{API}/day/commit", json=payload)
        assert r2.status_code == 400

    def test_advance_rejects_when_not_complete(self, authed):
        authed.post(f"{API}/day/commit", json={"tasks": [
            {"text": "A", "energy": "HIGH"},
            {"text": "B", "energy": "MED"},
            {"text": "C", "energy": "LOW"},
        ]})
        r = authed.post(f"{API}/day/advance")
        assert r.status_code == 400

    def test_complete_task_advances_to_priming(self, authed):
        authed.post(f"{API}/day/commit", json={"tasks": [
            {"text": "A", "energy": "HIGH"},
            {"text": "B", "energy": "MED"},
            {"text": "C", "energy": "LOW"},
        ]})
        r = authed.post(f"{API}/day/complete-task")
        assert r.status_code == 200
        d = r.json()
        assert d["current_task_index"] == 1
        assert d["phase"] == "PRIMING"
        assert d["tasks"][0]["completed"] is True
        assert d["tasks"][0]["completed_at"] is not None

    def test_complete_all_tasks_sets_complete(self, authed):
        authed.post(f"{API}/day/commit", json={"tasks": [
            {"text": "A", "energy": "HIGH"},
            {"text": "B", "energy": "MED"},
            {"text": "C", "energy": "LOW"},
        ]})
        for _ in range(3):
            r = authed.post(f"{API}/day/complete-task")
            assert r.status_code == 200
        d = r.json()
        assert d["phase"] == "COMPLETE"
        assert all(t["completed"] for t in d["tasks"])


# ---------- AI ----------
class TestAI:
    def test_prime_returns_text(self, authed):
        # commit first so cache/day exists
        authed.post(f"{API}/day/commit", json={"tasks": [
            {"text": "Write hard doc", "energy": "HIGH"},
            {"text": "Review PR", "energy": "MED"},
            {"text": "Inbox zero", "energy": "LOW"},
        ]})
        r = authed.post(f"{API}/ai/prime", json={"task_text": "Write hard doc"}, timeout=45)
        assert r.status_code == 200
        text = r.json().get("text", "")
        assert isinstance(text, str) and len(text) > 20

    def test_recovery_returns_text(self, authed):
        r = authed.post(f"{API}/ai/recovery", timeout=45)
        assert r.status_code == 200
        text = r.json().get("text", "")
        assert isinstance(text, str) and len(text) > 10


# ---------- history ----------
class TestHistory:
    def test_history_structure(self, authed):
        r = authed.get(f"{API}/history")
        assert r.status_code == 200
        d = r.json()
        assert "days" in d
        assert "streak" in d
        assert isinstance(d["days"], list)
        assert isinstance(d["streak"], int)
        for day in d["days"]:
            assert "_id" not in day
