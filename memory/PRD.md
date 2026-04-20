# PRD — Dopamine Loading Protocol (Operator System)

## Original Problem
A productivity app engineered around the "Dopamine Loading Protocol" — an "Operator" execution system. 5 phases:
1. Gut Decision Setup: 3 tasks ranked by Energy-Dependency Mapping, Tasks 2/3 locked after commit
2. Dopa-Lock Deprivation: 30-min hard-lock (no stimulation)
3. 2-Minute Artificial Spark: AI-generated visualization priming
4. Execution: 25-min Pomodoro + physical-celebration break
5. Breakthrough: Tsunami unlock animation + Active Recovery

Onboarding framed as "5-Day Dopamine Challenge" / Resistance Timeline.

## User Choices
- Auth: Emergent Google Social Login
- Design: Fresh distinctive design (brutalist/monastic, signal red accent)
- Deprivation: Hard-lock (no skip)
- AI: Claude Sonnet 4.5 for priming + recovery
- Timers: Fixed per protocol

## Personas
- **The Operator** — a knowledge worker who has felt the dopamine-slop trap and wants a system that forces friction, not gamified pleasantness.

## Architecture
- Backend: FastAPI + MongoDB + emergentintegrations (Claude Sonnet 4.5) + Emergent OAuth
- Frontend: React + Tailwind + framer-motion; Cabinet Grotesk + JetBrains Mono fonts

## Data Model
- `users`: user_id (UUID), email, name, picture, challenge_start_date, created_at
- `user_sessions`: user_id, session_token, expires_at
- `days`: user_id, date (YYYY-MM-DD), day_number, tasks[3], current_task_index, phase, phase_started_at, priming_text, committed

## Phases
NOT_STARTED → DEPRIVATION(30m) → PRIMING(2m) → POMODORO(25m) → BREAK(5m) → PRIMING(Task 2) → POMODORO → BREAK → … → COMPLETE

Only Task 1 has the 30-min deprivation. Subsequent tasks ride the tsunami straight into priming.

## Implemented (Feb 2026 — v1)
- Emergent Google Social Login (`/api/auth/session`, `/api/auth/me`, `/api/auth/logout`)
- Day flow APIs: `/api/day/today`, `/api/day/commit`, `/api/day/advance`, `/api/day/complete-task`
- AI APIs: `/api/ai/prime`, `/api/ai/recovery` (Claude Sonnet 4.5)
- History API: `/api/history` (streak + last 30 days)
- Frontend pages: Login, AuthCallback, Dashboard, PlanDay, Flow, History
- Flow sub-screens: DeprivationLock, PrimingScreen, PomodoroScreen, BreakScreen, TsunamiUnlock
- Brutalist design system (Cabinet Grotesk + JetBrains Mono, signal red, hard shadows, visible grids)
- Server-authoritative countdown timers (resilient to page refresh)

## Backlog
- P1: Active Recovery card after N consecutive pomodoros
- P1: Streak loss warning / grace day
- P2: Share the 5-day completion badge (social)
- P2: Custom task durations per user (still protocol-rigid)
- P2: Weekly analytics: avg slot-1 completion rate, tsunami count

## Next Actions
- Collect real user feedback on the 30-min deprivation feel
- Add Active Recovery prompt trigger
- Add PWA manifest so users can install on mobile

## Feb 2026 — v1.1 Diagnostic Teardown
- New backend endpoints: `GET /api/diagnostic/bugs`, `POST /api/diagnostic`, `POST /api/diagnostic/{id}/recovery-complete`, `GET /api/diagnostic/recent`
- New `diagnostics` collection (diagnostic_id, user_id, date, observation, bug, system_fix, personalized_fix via Claude, recovery_completed)
- New `/diagnostic` page — 4-step wizard: Observe → Diagnose (4 bugs) → Fix (AI override + standard) → Active Recovery (5-min breathwork timer)
- "STUCK?" entry button on Pomodoro screen and Dashboard (when day in progress)
- Recovery completion resets current task back to PRIMING phase so user re-enters the loop
- Export endpoint v2 includes diagnostics

## Feb 2026 — v1.3 Monetization Launch (Go-Live Features)
- **Onboarding Quiz** (15 questions, 3 types: likert5/choice3/multi) → Claude-generated Reset Plan with potential_realization/idea_execution/self_esteem labels + headline/diagnosis/3 recommendations + drift_score (0-60)
- **Daily Reflection** — feeling rating 1-5 + text, auto-prompted when day phase=COMPLETE, history tracked with avg_rating + 7d avg
- **Razorpay Payment** — ₹199 / 90 days (₹2.21/day framing), test keys live. `/api/payment/create-order` + `/api/payment/verify` with HMAC-SHA256 + ownership check (order must belong to authenticated user before signature verification)
- **Subscription model** — `/api/subscription/me`, extends expiry on repeat purchase, auto-expires old records
- **Paywalled Report** — `/api/report/me` returns free stats always; AI-narrative section + PDF download locked until subscription active
- **PDF Report** — browser-native Print → Save as PDF via `window.open` + styled HTML
- **Dashboard quiz nudge** — one-time banner for new users who haven't completed the scan
- **Test coverage** — 14 new backend tests (pytest), 15 regression tests, all 29 passing
