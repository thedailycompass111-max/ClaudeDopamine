"""Dopamine Loading Protocol — FastAPI backend."""
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import httpx

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Protocol timing (seconds)
DEPRIVATION_SECONDS = 30 * 60
PRIMING_SECONDS = 2 * 60
POMODORO_SECONDS = 25 * 60
BREAK_SECONDS = 5 * 60
STRATEGIC_RECOVERY_SECONDS = 15 * 60

RECOVERY_TRIGGER_HOURS = {11, 15}  # 11:00 and 15:00 local hour triggers
POMODOROS_BEFORE_RECOVERY = 2

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


# ---------- MODELS ----------
class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    challenge_start_date: Optional[str] = None  # YYYY-MM-DD string
    onboarding_seen_at: Optional[str] = None
    identity_choice: Optional[str] = None  # "OPERATOR" | "PLANNER"
    created_at: datetime


class Task(BaseModel):
    id: str
    text: str
    energy: str  # HIGH / MED / LOW
    completed: bool = False
    completed_at: Optional[str] = None


class Day(BaseModel):
    user_id: str
    date: str  # YYYY-MM-DD
    day_number: int  # 1..5+
    tasks: List[Task]
    current_task_index: int = 0
    phase: str = "NOT_STARTED"  # NOT_STARTED, DEPRIVATION, PRIMING, POMODORO, BREAK, COMPLETE
    phase_started_at: Optional[str] = None
    priming_text: Optional[str] = None
    committed: bool = False


class CommitRequest(BaseModel):
    tasks: List[dict]  # [{text, energy}, ...] expected length 3


class AIPrimeRequest(BaseModel):
    task_text: str


# ---------- AUTH HELPERS ----------
async def get_current_user(request: Request) -> User:
    """Resolve the current user from cookie or Authorization header."""
    token = request.cookies.get("session_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")

    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        raise HTTPException(status_code=401, detail="Invalid session")

    expires_at = session.get("expires_at")
    if isinstance(expires_at, str):
        expires_at = datetime.fromisoformat(expires_at)
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=401, detail="Session expired")

    user_doc = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="User not found")
    return User(**user_doc)


def _today_str() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


# ---------- AUTH ROUTES ----------
# REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
@api_router.post("/auth/session")
async def create_session(request: Request, response: Response):
    body = await request.json()
    session_id = body.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="session_id required")

    async with httpx.AsyncClient(timeout=15) as client_http:
        r = await client_http.get(
            "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
            headers={"X-Session-ID": session_id},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")
    data = r.json()

    # Upsert user
    existing = await db.users.find_one({"email": data["email"]}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": data["name"], "picture": data.get("picture")}},
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": data["email"],
            "name": data["name"],
            "picture": data.get("picture"),
            "challenge_start_date": _today_str(),
            "created_at": _iso_now(),
            "onboarding_seen_at": None,
            "identity_choice": None,
        })

    session_token = data["session_token"]
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at.isoformat(),
        "created_at": _iso_now(),
    })

    response.set_cookie(
        key="session_token",
        value=session_token,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
        max_age=7 * 24 * 60 * 60,
    )
    user_doc = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    return {"user": user_doc, "session_token": session_token}


@api_router.get("/auth/me")
async def auth_me(user: User = Depends(get_current_user)):
    return user.model_dump()


@api_router.post("/auth/logout")
async def logout(request: Request, response: Response):
    token = request.cookies.get("session_token")
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/")
    return {"ok": True}


class OnboardingRequest(BaseModel):
    identity_choice: str  # "OPERATOR"


@api_router.post("/auth/complete-onboarding")
async def complete_onboarding(req: OnboardingRequest, user: User = Depends(get_current_user)):
    if req.identity_choice != "OPERATOR":
        raise HTTPException(status_code=400, detail="Only Operators proceed")
    await db.users.update_one(
        {"user_id": user.user_id},
        {"$set": {"onboarding_seen_at": _iso_now(), "identity_choice": "OPERATOR"}},
    )
    return {"ok": True}


# ---------- DAY FLOW ----------
def _compute_day_number(challenge_start: Optional[str]) -> int:
    if not challenge_start:
        return 1
    start = datetime.strptime(challenge_start, "%Y-%m-%d").date()
    today = datetime.now(timezone.utc).date()
    return (today - start).days + 1


async def _get_or_create_today(user: User) -> dict:
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    if day:
        # Backfill drift counters for pre-existing day docs
        if "skip_count" not in day or "reset_count" not in day:
            await db.days.update_one(
                {"user_id": user.user_id, "date": today},
                {"$set": {
                    "skip_count": day.get("skip_count", 0),
                    "reset_count": day.get("reset_count", 0),
                }},
            )
            day["skip_count"] = day.get("skip_count", 0)
            day["reset_count"] = day.get("reset_count", 0)
        return day
    new_day = {
        "user_id": user.user_id,
        "date": today,
        "day_number": _compute_day_number(user.challenge_start_date),
        "tasks": [],
        "current_task_index": 0,
        "phase": "NOT_STARTED",
        "phase_started_at": None,
        "priming_text": None,
        "committed": False,
        "skip_count": 0,
        "reset_count": 0,
    }
    await db.days.insert_one(dict(new_day))
    return new_day


def _elapsed(phase_started_at: Optional[str]) -> int:
    if not phase_started_at:
        return 0
    started = datetime.fromisoformat(phase_started_at)
    if started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)
    return int((datetime.now(timezone.utc) - started).total_seconds())


def _phase_duration(phase: str) -> int:
    return {
        "DEPRIVATION": DEPRIVATION_SECONDS,
        "PRIMING": PRIMING_SECONDS,
        "POMODORO": POMODORO_SECONDS,
        "BREAK": BREAK_SECONDS,
        "STRATEGIC_RECOVERY": STRATEGIC_RECOVERY_SECONDS,
    }.get(phase, 0)


def _needs_recovery(day: dict, local_hour: Optional[int]) -> bool:
    """Detect if user should be forced into Strategic Recovery."""
    if not day or not day.get("committed"):
        return False
    # Already in recovery or haven't started execution yet
    if day.get("phase") in ("NOT_STARTED", "DEPRIVATION", "PRIMING", "STRATEGIC_RECOVERY", "COMPLETE"):
        return False
    # Trigger 1: completed >= N pomodoros since last recovery
    if day.get("pomodoros_since_recovery", 0) >= POMODOROS_BEFORE_RECOVERY:
        return True
    # Trigger 2: local-hour energy dip AND at least 1 pomodoro done AND >2h since last recovery
    if local_hour is not None and local_hour in RECOVERY_TRIGGER_HOURS:
        last = day.get("last_recovery_at")
        two_hours_ago = datetime.now(timezone.utc) - timedelta(hours=2)
        cleared = True
        if last:
            try:
                last_dt = datetime.fromisoformat(last)
                if last_dt.tzinfo is None:
                    last_dt = last_dt.replace(tzinfo=timezone.utc)
                cleared = last_dt < two_hours_ago
            except Exception:
                cleared = True
        if cleared and day.get("pomodoros_since_recovery", 0) >= 1:
            return True
    return False


def _serialize_day(day: dict, local_hour: Optional[int] = None) -> dict:
    out = dict(day)
    out.pop("_id", None)
    phase = out.get("phase", "NOT_STARTED")
    duration = _phase_duration(phase)
    elapsed = _elapsed(out.get("phase_started_at"))
    remaining = max(0, duration - elapsed) if duration else 0
    out["phase_duration"] = duration
    out["phase_elapsed"] = elapsed
    out["phase_remaining"] = remaining
    out["phase_complete"] = duration > 0 and elapsed >= duration
    out["skip_count"] = out.get("skip_count", 0)
    out["reset_count"] = out.get("reset_count", 0)
    out["drift_score"] = out["skip_count"] + out["reset_count"]
    out["pomodoros_since_recovery"] = out.get("pomodoros_since_recovery", 0)
    out["pomodoros_completed"] = out.get("pomodoros_completed", 0)
    out["recoveries_completed"] = out.get("recoveries_completed", 0)
    out["focus_minutes"] = out["pomodoros_completed"] * 25
    out["recovery_action"] = out.get("recovery_action")
    out["needs_strategic_recovery"] = _needs_recovery(day, local_hour)
    return out


@api_router.get("/day/today")
async def get_today(local_hour: Optional[int] = None, user: User = Depends(get_current_user)):
    day = await _get_or_create_today(user)
    return _serialize_day(day, local_hour=local_hour)


@api_router.post("/day/commit")
async def commit_day(req: CommitRequest, user: User = Depends(get_current_user)):
    if len(req.tasks) != 3:
        raise HTTPException(status_code=400, detail="Exactly 3 tasks required")
    today = _today_str()
    day = await _get_or_create_today(user)
    if day.get("committed"):
        raise HTTPException(status_code=400, detail="Day already committed — locked in")

    tasks = [{
        "id": uuid.uuid4().hex[:8],
        "text": t.get("text", "").strip(),
        "energy": t.get("energy", "MED"),
        "completed": False,
        "completed_at": None,
    } for t in req.tasks]

    for t in tasks:
        if not t["text"]:
            raise HTTPException(status_code=400, detail="Empty task")

    await db.days.update_one(
        {"user_id": user.user_id, "date": today},
        {"$set": {
            "tasks": tasks,
            "committed": True,
            "phase": "DEPRIVATION",
            "phase_started_at": _iso_now(),
            "current_task_index": 0,
        }},
    )
    updated = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    return _serialize_day(updated)


@api_router.post("/day/advance")
async def advance_phase(user: User = Depends(get_current_user)):
    """Advance to next phase if current phase is complete."""
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    if not day or not day.get("committed"):
        raise HTTPException(status_code=400, detail="Day not committed")

    phase = day["phase"]
    duration = _phase_duration(phase)
    elapsed = _elapsed(day.get("phase_started_at"))
    if duration > 0 and elapsed < duration:
        raise HTTPException(status_code=400, detail="Phase not complete yet")

    transitions = {
        "DEPRIVATION": "PRIMING",
        "PRIMING": "POMODORO",
        "POMODORO": "BREAK",
        "BREAK": "POMODORO",  # loops on same task until user marks task done
        "STRATEGIC_RECOVERY": "POMODORO",
    }
    next_phase = transitions.get(phase, "COMPLETE")

    update = {"phase": next_phase, "phase_started_at": _iso_now()}
    inc = {}
    if phase == "POMODORO":
        # count a completed pomodoro block (both counters)
        inc["pomodoros_since_recovery"] = 1
        inc["pomodoros_completed"] = 1
    elif phase == "STRATEGIC_RECOVERY":
        # finishing recovery resets the counter and records timestamp
        update["pomodoros_since_recovery"] = 0
        update["last_recovery_at"] = _iso_now()
        update["recovery_action"] = None
        inc["recoveries_completed"] = 1

    mongo_update = {"$set": update}
    if inc:
        mongo_update["$inc"] = inc
    await db.days.update_one({"user_id": user.user_id, "date": today}, mongo_update)
    updated = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    return _serialize_day(updated)


@api_router.post("/day/reset")
async def reset_day(user: User = Depends(get_current_user)):
    """Reset today's day — clears tasks, phase, commit status. Destructive. Preserves drift counters."""
    today = _today_str()
    existing = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0}) or {}
    prev_reset = existing.get("reset_count", 0)
    prev_skip = existing.get("skip_count", 0)
    # Only count a reset if the day was actually committed (otherwise it's a no-op)
    new_reset = prev_reset + (1 if existing.get("committed") else 0)
    await db.days.update_one(
        {"user_id": user.user_id, "date": today},
        {"$set": {
            "tasks": [],
            "current_task_index": 0,
            "phase": "NOT_STARTED",
            "phase_started_at": None,
            "priming_text": None,
            "committed": False,
            "skip_count": prev_skip,
            "reset_count": new_reset,
        }},
        upsert=True,
    )
    updated = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    return _serialize_day(updated)


@api_router.post("/day/skip-deprivation")
async def skip_deprivation(user: User = Depends(get_current_user)):
    """Skip the 30-min deprivation phase — advance directly to PRIMING."""
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    if not day or not day.get("committed"):
        raise HTTPException(status_code=400, detail="Day not committed")
    if day["phase"] != "DEPRIVATION":
        raise HTTPException(status_code=400, detail="Not in deprivation phase")
    await db.days.update_one(
        {"user_id": user.user_id, "date": today},
        {
            "$set": {"phase": "PRIMING", "phase_started_at": _iso_now()},
            "$inc": {"skip_count": 1},
        },
    )
    updated = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    return _serialize_day(updated)


RECOVERY_ACTIONS = {
    "BREATHWORK": {
        "title": "BREATHWORK / MEDITATION / LIGHT EXERCISE",
        "instruction": "Inhale 4, hold 4, exhale 6. Stretch, shake out the body, or do slow meditation. No music, no screens.",
    },
    "WALK": {
        "title": "WALK / SUNLIGHT",
        "instruction": "Step away from the desk. Walk outside. Get direct sunlight on your face. No phone in hand.",
    },
    "SILENCE": {
        "title": "ABSOLUTE SILENCE",
        "instruction": "Sit in silence. Observe your own mind without judgment. Thoughts will race — just watch them pass.",
    },
    "MINDFUL_MEAL": {
        "title": "MINDFUL MEAL",
        "instruction": "Eat something. No phone, no TV, no laptop. Chew slowly. Taste the food. Protect your dopamine receptors.",
    },
}


class RecoveryStartRequest(BaseModel):
    action: str


@api_router.get("/recovery/actions")
async def list_recovery_actions(user: User = Depends(get_current_user)):
    return {"actions": [{"key": k, **v} for k, v in RECOVERY_ACTIONS.items()]}


@api_router.post("/day/start-recovery")
async def start_recovery(req: RecoveryStartRequest, user: User = Depends(get_current_user)):
    """Begin a Strategic Recovery session with the chosen replenishment action."""
    if req.action not in RECOVERY_ACTIONS:
        raise HTTPException(status_code=400, detail="Invalid recovery action")
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    if not day or not day.get("committed"):
        raise HTTPException(status_code=400, detail="Day not committed")
    if day["phase"] in ("NOT_STARTED", "DEPRIVATION", "COMPLETE"):
        raise HTTPException(status_code=400, detail="Cannot start recovery in this phase")
    await db.days.update_one(
        {"user_id": user.user_id, "date": today},
        {"$set": {
            "phase": "STRATEGIC_RECOVERY",
            "phase_started_at": _iso_now(),
            "recovery_action": req.action,
        }},
    )
    updated = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    return _serialize_day(updated)


@api_router.post("/day/complete-task")
async def complete_task(user: User = Depends(get_current_user)):
    """Mark current task complete; advance to next task's PRIMING phase or COMPLETE the day."""
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    if not day or not day.get("committed"):
        raise HTTPException(status_code=400, detail="Day not committed")

    idx = day["current_task_index"]
    tasks = day["tasks"]
    if idx >= len(tasks):
        raise HTTPException(status_code=400, detail="No more tasks")

    tasks[idx]["completed"] = True
    tasks[idx]["completed_at"] = _iso_now()
    next_idx = idx + 1

    if next_idx >= len(tasks):
        # All tasks done — complete day
        await db.days.update_one(
            {"user_id": user.user_id, "date": today},
            {"$set": {
                "tasks": tasks,
                "current_task_index": next_idx,
                "phase": "COMPLETE",
                "phase_started_at": _iso_now(),
            }},
        )
    else:
        # Move to next task; skip deprivation (only for Task 1) — go straight to PRIMING
        await db.days.update_one(
            {"user_id": user.user_id, "date": today},
            {"$set": {
                "tasks": tasks,
                "current_task_index": next_idx,
                "phase": "PRIMING",
                "phase_started_at": _iso_now(),
                "priming_text": None,
                "pomodoros_since_recovery": 0,  # fresh task = fresh counter
            }},
        )
    updated = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    return _serialize_day(updated)


# ---------- AI ROUTES ----------
@api_router.post("/ai/prime")
async def ai_prime(req: AIPrimeRequest, user: User = Depends(get_current_user)):
    """Generate a 2-3 sentence priming visualization for a task."""
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})

    # Return cached if same task already primed
    if day and day.get("priming_text"):
        idx = day["current_task_index"]
        if idx < len(day["tasks"]) and day["tasks"][idx]["text"] == req.task_text:
            return {"text": day["priming_text"]}

    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"prime-{user.user_id}-{today}",
            system_message=(
                "You are a ruthless performance coach inside the 'Dopamine Loading Protocol'. "
                "Given a task, write a 2-3 sentence priming visualization in second person "
                "('You see yourself...'). Make it concrete, sensory, and charged. No fluff, no emojis, no preamble. "
                "Stop at 3 sentences max."
            ),
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        msg = UserMessage(text=f"Task: {req.task_text}\n\nWrite the priming visualization now.")
        text = await chat.send_message(msg)
        text = str(text).strip()
    except Exception:
        logger.exception("AI prime failed")
        text = (
            f"You see yourself executing '{req.task_text}' with absolute precision. "
            "Every keystroke, every decision — clean, committed. When it's done, "
            "the win is already yours."
        )

    if day:
        await db.days.update_one(
            {"user_id": user.user_id, "date": today},
            {"$set": {"priming_text": text}},
        )
    return {"text": text}


@api_router.post("/ai/recovery")
async def ai_recovery(user: User = Depends(get_current_user)):
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"recovery-{user.user_id}-{_iso_now()}",
            system_message=(
                "You are a neurochemistry-aware coach. Prescribe a single specific 10-15 minute "
                "active recovery action (walk, breathwork, stretch). 2 sentences only. No emojis."
            ),
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        msg = UserMessage(text="Prescribe the recovery now.")
        text = str(await chat.send_message(msg)).strip()
    except Exception:
        text = "Walk outside for 10 minutes without your phone. Breathe in 4, out 6 — let the neurochemical tank refill."
    return {"text": text}


# ---------- HISTORY ----------
@api_router.get("/history")
async def get_history(user: User = Depends(get_current_user)):
    days_cursor = db.days.find({"user_id": user.user_id}, {"_id": 0}).sort("date", -1).limit(30)
    days = await days_cursor.to_list(30)

    # Compute streak: consecutive days (ending today or yesterday) where all tasks completed
    today = datetime.now(timezone.utc).date()
    streak = 0
    by_date = {d["date"]: d for d in days}
    for i in range(0, 60):
        check = today - timedelta(days=i)
        key = check.strftime("%Y-%m-%d")
        d = by_date.get(key)
        if d and d.get("committed") and d.get("tasks") and all(t["completed"] for t in d["tasks"]):
            streak += 1
        else:
            if i == 0:
                continue  # today might be in progress — don't break streak yet
            break

    # Weekly focus ledger (last 7 days)
    today_date = datetime.now(timezone.utc).date()
    week_cutoff = today_date - timedelta(days=6)
    week_days = [d for d in days if datetime.strptime(d["date"], "%Y-%m-%d").date() >= week_cutoff]
    weekly_pomos = sum(d.get("pomodoros_completed", 0) for d in week_days)
    weekly_focus_min = weekly_pomos * 25
    weekly_deposits = sum(d.get("recoveries_completed", 0) for d in week_days)
    weekly_target_min = 5 * 8 * 60  # 40-hour workweek
    deposits_per_focus_hour = round(weekly_deposits / (weekly_focus_min / 60), 2) if weekly_focus_min > 0 else 0

    return {
        "days": [_serialize_day(d) for d in days],
        "streak": streak,
        "challenge_start_date": user.challenge_start_date,
        "current_day_number": _compute_day_number(user.challenge_start_date),
        "drift_totals": {
            "total_skips": sum(d.get("skip_count", 0) for d in days),
            "total_resets": sum(d.get("reset_count", 0) for d in days),
            "clean_days": sum(1 for d in days if d.get("committed") and not d.get("skip_count") and not d.get("reset_count")),
        },
        "weekly_focus": {
            "focus_minutes": weekly_focus_min,
            "focus_hours": round(weekly_focus_min / 60, 1),
            "pomodoros": weekly_pomos,
            "deposits": weekly_deposits,
            "target_minutes": weekly_target_min,
            "progress_pct": min(100, round((weekly_focus_min / weekly_target_min) * 100)) if weekly_target_min else 0,
            "deposits_per_focus_hour": deposits_per_focus_hour,
        },
    }


# ---------- DIAGNOSTIC TEARDOWN ----------
BUG_FIXES = {
    "IDENTITY_MISMATCH": {
        "title": "IDENTITY MISMATCH",
        "diagnosis": "You see yourself as a thinker. Your brain rejects messy execution because it doesn't match the self-image.",
        "fix": "DROP THE IDENTITY. You are not a thinker right now. You are a builder. Builders ship ugly first drafts. Open the file. Type one bad sentence. Identity follows action — not the reverse.",
    },
    "PERFECT_TIMING": {
        "title": "PERFECT TIMING FALLACY",
        "diagnosis": "You're waiting to feel ready. Readiness is a myth your brain invented to delay discomfort.",
        "fix": "READINESS COMES AFTER ACTION, NEVER BEFORE. Start in the next 60 seconds with the worst possible version. The right moment is now because you said it would be now.",
    },
    "EGO_PROTECTION": {
        "title": "EGO PROTECTION / FEAR OF FAILURE",
        "diagnosis": "You're keeping the dream perfect in your head to protect your unearned self-image from the reality of failing.",
        "fix": "TRADE THE FANTASY FOR EVIDENCE. A real bad attempt beats an imaginary perfect one. Make it visibly imperfect on purpose so the ego loses its grip and your hands take over.",
    },
    "OVERTHINKING": {
        "title": "OVERTHINKING LOOP",
        "diagnosis": "You're burning your mental battery in simulation. Analysis is theft when it replaces the first physical move.",
        "fix": "SHUT THE MIND DOWN. Move the body. Open the tool. Touch the keyboard, the pen, the canvas. The first physical action breaks the loop — there is no thinking your way out of overthinking.",
    },
}


class DiagnosticRequest(BaseModel):
    observation: str
    bug: str
    task_text: Optional[str] = None


@api_router.get("/diagnostic/bugs")
async def list_bugs(user: User = Depends(get_current_user)):
    return {"bugs": [{"key": k, **v} for k, v in BUG_FIXES.items()]}


@api_router.post("/diagnostic")
async def create_diagnostic(req: DiagnosticRequest, user: User = Depends(get_current_user)):
    if req.bug not in BUG_FIXES:
        raise HTTPException(status_code=400, detail="Invalid bug key")
    if not req.observation or len(req.observation.strip()) < 5:
        raise HTTPException(status_code=400, detail="Observation must be at least 5 characters")

    bug_info = BUG_FIXES[req.bug]

    # AI-personalized fix line (1 sentence) — falls back to static fix on failure
    personalized_fix = bug_info["fix"]
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"diag-{user.user_id}-{uuid.uuid4().hex[:6]}",
            system_message=(
                "You are a no-nonsense execution coach. Given a user's observation about why "
                "they're stuck and the diagnosed bug, write ONE direct, second-person sentence "
                "(max 25 words) that overrides the excuse and forces immediate physical action. "
                "No fluff, no preamble, no emojis. Imperative voice."
            ),
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        msg = UserMessage(text=(
            f"Bug diagnosed: {bug_info['title']}\n"
            f"Standard fix: {bug_info['fix']}\n"
            f"Their observation: {req.observation.strip()}\n"
            f"Task they're stuck on: {req.task_text or 'unknown'}\n\n"
            "Write the override sentence now."
        ))
        ai_text = str(await chat.send_message(msg)).strip().strip('"')
        if ai_text and len(ai_text) < 300:
            personalized_fix = ai_text
    except Exception:
        logger.exception("Diagnostic AI fix failed")

    diag_doc = {
        "diagnostic_id": f"diag_{uuid.uuid4().hex[:12]}",
        "user_id": user.user_id,
        "date": _today_str(),
        "task_text": req.task_text,
        "observation": req.observation.strip(),
        "bug": req.bug,
        "bug_title": bug_info["title"],
        "diagnosis": bug_info["diagnosis"],
        "system_fix": bug_info["fix"],
        "personalized_fix": personalized_fix,
        "recovery_completed": False,
        "created_at": _iso_now(),
    }
    await db.diagnostics.insert_one(dict(diag_doc))
    diag_doc.pop("_id", None)
    return diag_doc


@api_router.post("/diagnostic/{diagnostic_id}/recovery-complete")
async def complete_recovery(diagnostic_id: str, user: User = Depends(get_current_user)):
    """Mark the active recovery session as completed and reset current task to PRIMING."""
    diag = await db.diagnostics.find_one(
        {"diagnostic_id": diagnostic_id, "user_id": user.user_id}, {"_id": 0}
    )
    if not diag:
        raise HTTPException(status_code=404, detail="Diagnostic not found")
    await db.diagnostics.update_one(
        {"diagnostic_id": diagnostic_id},
        {"$set": {"recovery_completed": True, "recovery_completed_at": _iso_now()}},
    )
    # Reset today's phase back to PRIMING for the current task so they re-enter the loop
    today = _today_str()
    day = await db.days.find_one({"user_id": user.user_id, "date": today}, {"_id": 0})
    if day and day.get("committed") and day.get("phase") not in ("COMPLETE", "NOT_STARTED"):
        await db.days.update_one(
            {"user_id": user.user_id, "date": today},
            {"$set": {"phase": "PRIMING", "phase_started_at": _iso_now(), "priming_text": None}},
        )
    return {"ok": True}


@api_router.get("/diagnostic/recent")
async def recent_diagnostics(user: User = Depends(get_current_user)):
    cursor = db.diagnostics.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(20)
    items = await cursor.to_list(20)
    # Aggregate by bug type for self-awareness
    counts = {}
    for d in items:
        counts[d["bug"]] = counts.get(d["bug"], 0) + 1
    return {"diagnostics": items, "bug_counts": counts}


@api_router.get("/export")
async def export_my_data(user: User = Depends(get_current_user)):
    """One-click export — returns ALL user data as JSON for backup/migration."""
    days_cursor = db.days.find({"user_id": user.user_id}, {"_id": 0})
    days = await days_cursor.to_list(length=None)
    diags_cursor = db.diagnostics.find({"user_id": user.user_id}, {"_id": 0})
    diagnostics = await diags_cursor.to_list(length=None)
    return {
        "exported_at": _iso_now(),
        "schema_version": 2,
        "user": user.model_dump(),
        "days": days,
        "diagnostics": diagnostics,
        "stats": {
            "total_days": len(days),
            "completed_days": sum(1 for d in days if d.get("tasks") and all(t.get("completed") for t in d["tasks"])),
            "current_day_number": _compute_day_number(user.challenge_start_date),
            "total_diagnostics": len(diagnostics),
        },
    }


# ==================== ONBOARDING QUIZ ====================
QUIZ_QUESTIONS = [
    {"id": "q1", "type": "choice3", "text": "How often do you struggle to focus or stay productive?", "options": ["OFTEN", "SOMETIMES", "RARELY"]},
    {"id": "q2", "type": "likert5", "text": "I know what I need to do but I can't make myself do it"},
    {"id": "q3", "type": "choice3", "text": "I find my mind wandering from tasks that are uninteresting or difficult", "options": ["OFTEN", "SOMETIMES", "RARELY"]},
    {"id": "q4", "type": "choice3", "text": "Do you often lose track of time, caught in endless scrolling?", "options": ["OFTEN", "SOMETIMES", "RARELY"]},
    {"id": "q5", "type": "choice3", "text": "I often feel tired or lack energy, even after rest", "options": ["YES", "HARD TO SAY", "NO"]},
    {"id": "q6", "type": "likert5", "text": "Sometimes my brain feels like it's running in ten directions at once"},
    {"id": "q7", "type": "likert5", "text": "I often struggle to finish what I start"},
    {"id": "q8", "type": "likert5", "text": "I often wait for the perfect moment to start"},
    {"id": "q9", "type": "likert5", "text": "Saying no is harder for me than it should be"},
    {"id": "q10", "type": "likert5", "text": "I often feel like I am wasting my potential"},
    {"id": "q11", "type": "likert5", "text": "I am my own harshest critic when I'm not productive"},
    {"id": "q12", "type": "likert5", "text": "I often try to look like everything is okay, even when it's not"},
    {"id": "q13", "type": "multi", "text": "Do you experience any of these? (Pick all that apply)", "options": ["Chronic procrastination", "Inability to follow through", "Lack of motivation", "Feeling overwhelmed", "Fear of failure", "Scattered thinking", "Anxiety"]},
    {"id": "q14", "type": "multi", "text": "What areas would you like to improve?", "options": ["Relationships", "Self-worth", "Physical health", "Finances", "General wellbeing", "Sleep quality", "Breaking bad habits"]},
    {"id": "q15", "type": "multi", "text": "What do you want to feel like during your journey?", "options": ["Capable", "Focused", "Calm", "Motivated", "Proud of myself", "In control", "Supported"]},
]


class QuizSubmitRequest(BaseModel):
    answers: dict  # {q1: "OFTEN", q2: 4, q13: ["Chronic procrastination", ...], ...}


@api_router.get("/quiz/questions")
async def quiz_questions(user: User = Depends(get_current_user)):
    existing = await db.quiz_results.find_one({"user_id": user.user_id}, {"_id": 0})
    return {"questions": QUIZ_QUESTIONS, "already_completed": bool(existing), "result": existing}


@api_router.post("/quiz/submit")
async def quiz_submit(req: QuizSubmitRequest, user: User = Depends(get_current_user)):
    # Basic validation — require at least 10 answered
    if len([v for v in req.answers.values() if v not in (None, "", [])]) < 10:
        raise HTTPException(status_code=400, detail="Answer at least 10 questions")

    # Compute a simple "dopamine drift" score (higher = more avoidance patterns)
    score = 0
    for q in QUIZ_QUESTIONS:
        v = req.answers.get(q["id"])
        if q["type"] == "likert5" and isinstance(v, (int, float)):
            score += max(0, min(5, int(v)))
        elif q["type"] == "choice3" and v in ("OFTEN", "YES"):
            score += 5
        elif q["type"] == "choice3" and v in ("SOMETIMES", "HARD TO SAY"):
            score += 2
        elif q["type"] == "multi" and isinstance(v, list):
            score += len(v)

    # AI Reset Plan via Claude
    reset_plan = {
        "potential_realization": "BLOCKED",
        "idea_execution": "PARALYZED",
        "self_esteem": "LOW",
        "headline": "HIGH CAPABILITY. LOW OUTPUT. LET'S CLOSE THE GAP.",
        "diagnosis": "Your brain has tagged hard tasks as low-level threats. The protocol teaches it that friction is safe — and ultimately rewarding.",
        "recommendations": [
            "Complete your 5-Day Dopamine Challenge without skipping deprivation",
            "Run the Diagnostic Teardown every time you stall",
            "Hit 2 Strategic Recovery deposits daily to avoid burnout",
        ],
    }
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"quiz-{user.user_id}",
            system_message=(
                "You are a no-fluff performance coach. Given a user's onboarding quiz answers, return STRICT JSON with keys: "
                "potential_realization (one of BLOCKED/PARTIAL/UNLOCKED), "
                "idea_execution (one of PARALYZED/INCONSISTENT/CONSISTENT), "
                "self_esteem (one of LOW/MIXED/HIGH), "
                "headline (max 12 words, uppercase, brutal), "
                "diagnosis (2 sentences, second person), "
                "recommendations (list of exactly 3 short imperatives). "
                "Return ONLY JSON, no markdown, no preamble."
            ),
        ).with_model("anthropic", "claude-sonnet-4-5-20250929")
        prompt = f"Drift score: {score}/60\nAnswers:\n"
        for q in QUIZ_QUESTIONS:
            v = req.answers.get(q["id"])
            prompt += f"- {q['text']}: {v}\n"
        msg = UserMessage(text=prompt + "\nReturn the JSON now.")
        raw = str(await chat.send_message(msg)).strip()
        # Strip ```json fences if present
        if raw.startswith("```"):
            raw = raw.strip("`")
            if raw.startswith("json"):
                raw = raw[4:]
            raw = raw.strip()
        import json as _json
        parsed = _json.loads(raw)
        for k in ("potential_realization", "idea_execution", "self_esteem", "headline", "diagnosis", "recommendations"):
            if k in parsed:
                reset_plan[k] = parsed[k]
    except Exception:
        logger.exception("Quiz AI plan failed")

    doc = {
        "user_id": user.user_id,
        "answers": req.answers,
        "drift_score": score,
        "reset_plan": reset_plan,
        "created_at": _iso_now(),
    }
    await db.quiz_results.replace_one({"user_id": user.user_id}, dict(doc), upsert=True)
    doc.pop("_id", None)
    return doc


# ==================== DAILY REFLECTION ====================
class ReflectionRequest(BaseModel):
    feeling_rating: int  # 1-5
    text: str
    day_number: Optional[int] = None
    context: Optional[str] = None  # e.g., "DAY_COMPLETE", "TASK_1_DONE"


@api_router.post("/reflection")
async def create_reflection(req: ReflectionRequest, user: User = Depends(get_current_user)):
    if not (1 <= req.feeling_rating <= 5):
        raise HTTPException(status_code=400, detail="feeling_rating must be 1-5")
    if not req.text or len(req.text.strip()) < 3:
        raise HTTPException(status_code=400, detail="text too short")
    doc = {
        "reflection_id": f"ref_{uuid.uuid4().hex[:12]}",
        "user_id": user.user_id,
        "date": _today_str(),
        "feeling_rating": req.feeling_rating,
        "text": req.text.strip(),
        "day_number": req.day_number or _compute_day_number(user.challenge_start_date),
        "context": req.context or "DAY_COMPLETE",
        "created_at": _iso_now(),
    }
    await db.reflections.insert_one(dict(doc))
    doc.pop("_id", None)
    return doc


@api_router.get("/reflection/history")
async def reflection_history(user: User = Depends(get_current_user)):
    cursor = db.reflections.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(60)
    items = await cursor.to_list(60)
    avg = 0
    if items:
        avg = round(sum(i["feeling_rating"] for i in items) / len(items), 2)
    # 7-day trend
    week_cutoff = (datetime.now(timezone.utc) - timedelta(days=7)).isoformat()
    last7 = [i for i in items if i["created_at"] >= week_cutoff]
    avg7 = round(sum(i["feeling_rating"] for i in last7) / len(last7), 2) if last7 else 0
    return {"reflections": items, "avg_rating": avg, "avg_rating_7d": avg7, "total": len(items)}


# ==================== SUBSCRIPTION + RAZORPAY ====================
import razorpay as _razorpay  # noqa
import hmac as _hmac
import hashlib as _hashlib

RAZORPAY_KEY_ID = os.environ.get("RAZORPAY_KEY_ID", "")
RAZORPAY_KEY_SECRET = os.environ.get("RAZORPAY_KEY_SECRET", "")
RAZORPAY_WEBHOOK_SECRET = os.environ.get("RAZORPAY_WEBHOOK_SECRET", "")
SUBSCRIPTION_PLAN_AMOUNT = 199 * 100  # paise
SUBSCRIPTION_DURATION_DAYS = 90

_rzp_client = _razorpay.Client(auth=(RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET)) if RAZORPAY_KEY_ID else None


async def _get_active_subscription(user_id: str) -> Optional[dict]:
    sub = await db.subscriptions.find_one({"user_id": user_id, "status": "ACTIVE"}, {"_id": 0})
    if not sub:
        return None
    expires = sub.get("expires_at")
    if isinstance(expires, str):
        expires_dt = datetime.fromisoformat(expires)
        if expires_dt.tzinfo is None:
            expires_dt = expires_dt.replace(tzinfo=timezone.utc)
        if expires_dt < datetime.now(timezone.utc):
            await db.subscriptions.update_one({"user_id": user_id, "status": "ACTIVE"}, {"$set": {"status": "EXPIRED"}})
            return None
    return sub


@api_router.get("/subscription/me")
async def my_subscription(user: User = Depends(get_current_user)):
    sub = await _get_active_subscription(user.user_id)
    return {
        "active": bool(sub),
        "plan": "PRO_QUARTERLY" if sub else None,
        "expires_at": sub.get("expires_at") if sub else None,
        "price_inr": 199,
        "price_per_day_inr": round(199 / 90, 2),
        "duration_days": SUBSCRIPTION_DURATION_DAYS,
    }


class CreateOrderRequest(BaseModel):
    amount: Optional[int] = None  # paise; default = plan


@api_router.post("/payment/create-order")
async def create_order(req: CreateOrderRequest, user: User = Depends(get_current_user)):
    if not _rzp_client:
        raise HTTPException(status_code=500, detail="Razorpay not configured")
    amount = req.amount or SUBSCRIPTION_PLAN_AMOUNT
    if amount < 100:
        raise HTTPException(status_code=400, detail="Minimum amount is 100 paise")
    try:
        receipt = f"dpn_{user.user_id[:16]}_{int(datetime.now(timezone.utc).timestamp())}"[:40]
        order = _rzp_client.order.create({
            "amount": amount,
            "currency": "INR",
            "receipt": receipt,
            "payment_capture": 1,
            "notes": {"user_id": user.user_id, "plan": "PRO_QUARTERLY"},
        })
    except Exception as e:
        logger.exception("Razorpay order create failed")
        raise HTTPException(status_code=500, detail=f"Razorpay error: {str(e)}")

    await db.payment_orders.insert_one({
        "order_id": order["id"],
        "user_id": user.user_id,
        "amount": amount,
        "currency": "INR",
        "status": "CREATED",
        "created_at": _iso_now(),
    })
    return {
        "order_id": order["id"],
        "amount": order["amount"],
        "currency": order["currency"],
        "key_id": RAZORPAY_KEY_ID,
        "plan": "PRO_QUARTERLY",
    }


class VerifyPaymentRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


async def _activate_subscription(user_id: str, order_id: str, payment_id: str, source: str = "CHECKOUT") -> dict:
    """Idempotently activate/extend subscription. Returns (activated: bool, new_expiry_iso: str)."""
    order_record = await db.payment_orders.find_one({"order_id": order_id}, {"_id": 0})
    if order_record and order_record.get("status") == "PAID":
        existing = await _get_active_subscription(user_id)
        return {"already_active": True, "expires_at": existing.get("expires_at") if existing else None}

    await db.payment_orders.update_one(
        {"order_id": order_id},
        {"$set": {
            "status": "PAID",
            "payment_id": payment_id,
            "paid_at": _iso_now(),
            "paid_via": source,
        }},
    )

    now = datetime.now(timezone.utc)
    existing = await _get_active_subscription(user_id)
    if existing:
        current_exp = existing.get("expires_at")
        if isinstance(current_exp, str):
            current_exp = datetime.fromisoformat(current_exp)
            if current_exp.tzinfo is None:
                current_exp = current_exp.replace(tzinfo=timezone.utc)
        base = max(current_exp, now)
    else:
        base = now
    new_expiry = base + timedelta(days=SUBSCRIPTION_DURATION_DAYS)
    await db.subscriptions.update_one(
        {"user_id": user_id, "status": "ACTIVE"},
        {"$set": {
            "user_id": user_id,
            "plan": "PRO_QUARTERLY",
            "status": "ACTIVE",
            "activated_at": _iso_now(),
            "expires_at": new_expiry.isoformat(),
            "latest_order_id": order_id,
            "latest_payment_id": payment_id,
            "activated_via": source,
        }},
        upsert=True,
    )
    return {"already_active": False, "expires_at": new_expiry.isoformat()}


@api_router.post("/payment/verify")
async def verify_payment(req: VerifyPaymentRequest, user: User = Depends(get_current_user)):
    if not RAZORPAY_KEY_SECRET:
        raise HTTPException(status_code=500, detail="Razorpay secret missing")

    # Ownership check — order must belong to this user and be in CREATED state
    order_record = await db.payment_orders.find_one(
        {"order_id": req.razorpay_order_id, "user_id": user.user_id},
        {"_id": 0},
    )
    if not order_record:
        raise HTTPException(status_code=404, detail="Order not found for this user")
    if order_record.get("status") == "PAID":
        # Webhook may have arrived first — idempotent return
        sub = await _get_active_subscription(user.user_id)
        return {"ok": True, "expires_at": sub.get("expires_at") if sub else None, "plan": "PRO_QUARTERLY", "already_active": True}

    # HMAC-SHA256(order_id|payment_id, KEY_SECRET)
    body = f"{req.razorpay_order_id}|{req.razorpay_payment_id}".encode()
    expected = _hmac.new(RAZORPAY_KEY_SECRET.encode(), body, _hashlib.sha256).hexdigest()
    if not _hmac.compare_digest(expected, req.razorpay_signature):
        await db.payment_orders.update_one(
            {"order_id": req.razorpay_order_id}, {"$set": {"status": "SIGNATURE_MISMATCH"}}
        )
        raise HTTPException(status_code=400, detail="Signature verification failed")

    result = await _activate_subscription(
        user.user_id, req.razorpay_order_id, req.razorpay_payment_id, source="CHECKOUT"
    )
    return {"ok": True, "expires_at": result["expires_at"], "plan": "PRO_QUARTERLY"}


@api_router.post("/payment/webhook")
async def razorpay_webhook(request: Request):
    """Razorpay webhook receiver. Verifies X-Razorpay-Signature and activates subscriptions
    idempotently on payment.captured / order.paid events. Returns 200 for every verified
    request so Razorpay doesn't retry unnecessarily.
    """
    raw = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")
    if not RAZORPAY_WEBHOOK_SECRET:
        logger.error("Webhook received but RAZORPAY_WEBHOOK_SECRET not configured")
        raise HTTPException(status_code=500, detail="Webhook secret not configured")
    expected = _hmac.new(RAZORPAY_WEBHOOK_SECRET.encode(), raw, _hashlib.sha256).hexdigest()
    if not _hmac.compare_digest(expected, signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature")

    import json as _json
    try:
        payload = _json.loads(raw.decode())
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event = payload.get("event", "")
    # Log every event for audit trail
    await db.webhook_events.insert_one({
        "event_id": payload.get("id") or f"wh_{uuid.uuid4().hex[:12]}",
        "event": event,
        "payload": payload,
        "received_at": _iso_now(),
    })

    # Handle payment success events — both fire for a captured payment
    if event in ("payment.captured", "order.paid"):
        entity = payload.get("payload", {}).get("payment", {}).get("entity") or \
                 payload.get("payload", {}).get("order", {}).get("entity") or {}
        order_id = entity.get("order_id") or entity.get("id")
        payment_id = entity.get("id") if event == "payment.captured" else entity.get("latest_payment_id")
        if not order_id:
            return {"ok": True, "ignored": True, "reason": "no order_id"}

        order_record = await db.payment_orders.find_one({"order_id": order_id}, {"_id": 0})
        if not order_record:
            logger.warning(f"Webhook for unknown order {order_id}")
            return {"ok": True, "ignored": True, "reason": "order not tracked"}

        result = await _activate_subscription(
            order_record["user_id"], order_id, payment_id or "unknown", source="WEBHOOK"
        )
        return {"ok": True, "event": event, "activated": not result.get("already_active")}

    if event == "payment.failed":
        entity = payload.get("payload", {}).get("payment", {}).get("entity", {})
        order_id = entity.get("order_id")
        if order_id:
            await db.payment_orders.update_one(
                {"order_id": order_id},
                {"$set": {"status": "FAILED", "failure_reason": entity.get("error_description", "")}},
            )
        return {"ok": True, "event": event}

    return {"ok": True, "event": event, "ignored": True}


# ==================== PREMIUM REPORT ====================
@api_router.get("/report/me")
async def generate_report(user: User = Depends(get_current_user)):
    """AI-generated summary. Free users get preview; paid users get full report."""
    sub = await _get_active_subscription(user.user_id)
    is_paid = bool(sub)

    days = await db.days.find({"user_id": user.user_id}, {"_id": 0}).sort("date", -1).limit(30).to_list(30)
    reflections = await db.reflections.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(30).to_list(30)
    quiz = await db.quiz_results.find_one({"user_id": user.user_id}, {"_id": 0})
    diagnostics = await db.diagnostics.find({"user_id": user.user_id}, {"_id": 0}).sort("created_at", -1).limit(20).to_list(20)

    total_pomos = sum(d.get("pomodoros_completed", 0) for d in days)
    total_deposits = sum(d.get("recoveries_completed", 0) for d in days)
    clean_days = sum(1 for d in days if d.get("committed") and not d.get("skip_count") and not d.get("reset_count"))
    bug_counts = {}
    for d in diagnostics:
        bug_counts[d.get("bug", "UNKNOWN")] = bug_counts.get(d.get("bug", "UNKNOWN"), 0) + 1
    avg_feel = round(sum(r["feeling_rating"] for r in reflections) / len(reflections), 2) if reflections else 0

    report = {
        "generated_at": _iso_now(),
        "user": {"name": user.name, "email": user.email, "day_number": _compute_day_number(user.challenge_start_date)},
        "reset_plan": (quiz or {}).get("reset_plan"),
        "totals": {
            "pomodoros": total_pomos,
            "focus_minutes": total_pomos * 25,
            "deposits": total_deposits,
            "clean_days": clean_days,
            "avg_feeling": avg_feel,
        },
        "bug_counts": bug_counts,
        "days_sample": [{"date": d["date"], "completed": sum(1 for t in d.get("tasks", []) if t.get("completed")), "skip_count": d.get("skip_count",0), "reset_count": d.get("reset_count",0)} for d in days[:7]],
        "recent_reflections": reflections[:5],
        "is_paid": is_paid,
        "paywall": None if is_paid else {
            "message": "Unlock the full AI insight narrative + PDF download for ₹199 / 3 months (just ₹2.21 a day).",
            "price_inr": 199,
            "duration_days": SUBSCRIPTION_DURATION_DAYS,
        },
    }

    if is_paid:
        # AI narrative
        try:
            from emergentintegrations.llm.chat import LlmChat, UserMessage
            chat = LlmChat(
                api_key=EMERGENT_LLM_KEY,
                session_id=f"report-{user.user_id}-{_iso_now()}",
                system_message=(
                    "You are an elite performance analyst. Given a user's operator protocol stats, write a sharp "
                    "300-400 word progress report with 4 sections: STATE (where they are), WINS (specific numbers), "
                    "LEAKS (drift patterns, repeated bugs), NEXT MOVE (1 concrete instruction). Use second person. "
                    "Imperative. No preamble."
                ),
            ).with_model("anthropic", "claude-sonnet-4-5-20250929")
            summary_input = (
                f"Day {report['user']['day_number']} of challenge. "
                f"Totals: {report['totals']}. Bug counts: {bug_counts}. "
                f"Recent reflections: {[r['text'] for r in reflections[:5]]}. "
                f"Reset plan: {report['reset_plan']}"
            )
            msg = UserMessage(text=summary_input)
            report["ai_narrative"] = str(await chat.send_message(msg)).strip()
        except Exception:
            logger.exception("Report AI narrative failed")
            report["ai_narrative"] = "(AI narrative temporarily unavailable.)"

    return report


@api_router.get("/")
async def root():
    return {"message": "Dopamine Loading Protocol API"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
