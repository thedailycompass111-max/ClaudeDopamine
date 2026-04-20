import React, { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { apiClient } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [today, setToday] = useState(null);
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showQuizNudge, setShowQuizNudge] = useState(false);

  const loadAll = async () => {
    const [t, h] = await Promise.all([
      apiClient.get("/day/today"),
      apiClient.get("/history"),
    ]);
    setToday(t.data);
    setHistory(h.data);
  };

  useEffect(() => {
    (async () => {
      try {
        await loadAll();
        // Nudge to take the onboarding scan once
        try {
          const { data } = await apiClient.get("/quiz/questions");
          if (!data.already_completed) setShowQuizNudge(true);
        } catch (e) {}
      } finally { setLoading(false); }
    })();
  }, []);

  const onReset = async () => {
    setResetting(true);
    try {
      await apiClient.post("/day/reset");
      await loadAll();
      setConfirmReset(false);
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center label-tag ticker-blink">LOADING OPERATOR STATE</div>;
  }

  const phase = today?.phase || "NOT_STARTED";
  const hasCommitted = today?.committed;
  const dayNum = today?.day_number || 1;
  const streak = history?.streak || 0;

  const primaryCta = () => {
    if (!hasCommitted) {
      return (
        <button
          data-testid="plan-day-btn"
          onClick={() => navigate("/plan")}
          className="w-full brutal-border bg-black text-white py-6 px-6 font-display text-2xl font-black uppercase tracking-wider hard-shadow-red hover:bg-signal transition-colors"
        >
          PLAN TODAY // COMMIT 3 TASKS →
        </button>
      );
    }
    if (phase === "COMPLETE") {
      return (
        <div className="brutal-border bg-signal text-white p-6 text-center">
          <div className="label-tag">DAY {dayNum} COMPLETE</div>
          <div className="font-display text-4xl font-black mt-2">ALL 3 DOWN.</div>
          <div className="font-mono text-sm mt-3">Rest. Refill. Tomorrow you repeat.</div>
        </div>
      );
    }
    return (
      <button
        data-testid="resume-flow-btn"
        onClick={() => navigate("/flow")}
        className="w-full brutal-border bg-signal text-white py-6 px-6 font-display text-2xl font-black uppercase tracking-wider hard-shadow hover:bg-black transition-colors"
      >
        RESUME // {phase} →
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-background" data-testid="dashboard">
      {/* Top bar */}
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 bg-signal" />
          <span className="label-tag">DOPAMINE // PROTOCOL</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="label-tag hidden sm:inline">{user?.email}</span>
          <Link to="/quiz" data-testid="nav-quiz" className="label-tag hover:text-signal">SCAN</Link>
          <Link to="/report" data-testid="nav-report" className="label-tag hover:text-signal">REPORT</Link>
          <Link to="/pricing" data-testid="nav-pricing" className="label-tag hover:text-signal">PRO</Link>
          <Link to="/history" data-testid="nav-history" className="label-tag hover:text-signal">HISTORY</Link>
          <button data-testid="logout-btn" onClick={() => { logout(); navigate("/"); }} className="label-tag hover:text-signal">LOGOUT</button>
        </div>
      </div>

      {/* Hero */}
      <div className="border-b-2 border-black px-6 md:px-12 py-10">
        <div className="label-tag text-muted-foreground mb-4">OPERATOR CONSOLE // TODAY</div>
        <h1 className="font-display text-5xl md:text-7xl font-black uppercase leading-[0.9] tracking-tighter">
          DAY <span className="text-signal">{String(dayNum).padStart(2, "0")}</span><br/>
          OF THE RESISTANCE.
        </h1>
      </div>

      {/* Bento grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 border-b-2 border-black">
        <div className="border-b-2 md:border-b-0 md:border-r-2 border-black p-8">
          <div className="label-tag text-muted-foreground">STREAK</div>
          <div className="font-display text-7xl font-black mt-2" data-testid="streak-count">{streak}</div>
          <div className="label-tag mt-2">CONSECUTIVE DAYS</div>
        </div>
        <div className="border-b-2 md:border-b-0 md:border-r-2 border-black p-8">
          <div className="label-tag text-muted-foreground">CURRENT PHASE</div>
          <div className="font-display text-4xl md:text-5xl font-black mt-2 leading-none" data-testid="current-phase">{phase.replace("_", " ")}</div>
          <div className="label-tag mt-3">
            {hasCommitted ? `TASK ${Math.min((today?.current_task_index || 0) + 1, today?.tasks?.length || 3)} / ${today?.tasks?.length || 3}` : "NO COMMITMENT YET"}
          </div>
          {(today?.skip_count > 0 || today?.reset_count > 0) && (
            <div className="mt-3 flex flex-wrap gap-1" data-testid="today-drift">
              {today?.skip_count > 0 && <span className="label-tag bg-signal text-white px-2 py-1">SKIP×{today.skip_count}</span>}
              {today?.reset_count > 0 && <span className="label-tag bg-black text-white px-2 py-1">RESET×{today.reset_count}</span>}
            </div>
          )}
        </div>
        <div className="p-8">
          <div className="label-tag text-muted-foreground">TSUNAMI TIMELINE</div>
          <div className="mt-3 flex gap-1">
            {[1,2,3,4,5].map(n => {
              const active = n <= dayNum;
              const isHell = n <= 3;
              return (
                <div key={n} className={`flex-1 h-10 brutal-border flex items-center justify-center font-mono text-xs font-bold ${active ? (isHell ? "bg-signal text-white" : "bg-black text-white") : "bg-white text-black"}`}>
                  {String(n).padStart(2,"0")}
                </div>
              );
            })}
          </div>
          <div className="label-tag mt-3 text-muted-foreground">
            {dayNum <= 3 ? "// HELL PHASE — PUSH THROUGH" : dayNum <= 5 ? "// BASELINE RESET" : "// MOMENTUM"}
          </div>
        </div>
      </div>

      {/* 8-Hour Focus Day ledger */}
      {history?.weekly_focus && (
        <div className="border-b-2 border-black px-6 md:px-12 py-10" data-testid="weekly-focus-ledger">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-6">
            <div>
              <div className="label-tag text-muted-foreground mb-2">8-HOUR FOCUS DAY LEDGER // LAST 7 DAYS</div>
              <h2 className="font-display text-3xl md:text-5xl font-black uppercase leading-[0.95] tracking-tighter">
                <span className="text-signal">{history.weekly_focus.focus_hours}h</span> / {Math.round(history.weekly_focus.target_minutes / 60)}h TARGET
              </h2>
            </div>
            <div className="label-tag text-muted-foreground">
              {history.weekly_focus.pomodoros} POMODOROS // {history.weekly_focus.deposits} DEPOSITS
            </div>
          </div>

          {/* Progress bar */}
          <div className="brutal-border h-8 bg-white relative overflow-hidden mb-2">
            <div
              className="h-full bg-signal transition-all"
              style={{ width: `${history.weekly_focus.progress_pct}%` }}
              data-testid="focus-progress-bar"
            />
            <div className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold mix-blend-difference text-white">
              {history.weekly_focus.progress_pct}%
            </div>
          </div>
          <div className="flex justify-between label-tag text-muted-foreground">
            <span>0h</span>
            <span>WEEKLY TARGET: 40H</span>
          </div>

          {/* Sub-metrics */}
          <div className="mt-6 grid grid-cols-3 brutal-border">
            <div className="p-5 border-r-2 border-black">
              <div className="label-tag text-muted-foreground">FOCUS MINUTES</div>
              <div className="font-display text-3xl md:text-4xl font-black mt-1" data-testid="weekly-focus-min">{history.weekly_focus.focus_minutes}</div>
            </div>
            <div className="p-5 border-r-2 border-black">
              <div className="label-tag text-muted-foreground">DEPOSITS MADE</div>
              <div className="font-display text-3xl md:text-4xl font-black mt-1" data-testid="weekly-deposits">{history.weekly_focus.deposits}</div>
            </div>
            <div className="p-5">
              <div className="label-tag text-muted-foreground">RATIO</div>
              <div className="font-display text-3xl md:text-4xl font-black mt-1" data-testid="weekly-ratio">
                {history.weekly_focus.deposits_per_focus_hour}
              </div>
              <div className="label-tag mt-1 text-muted-foreground">DEPOSITS / FOCUS HR</div>
            </div>
          </div>
          <div className="mt-4 label-tag text-muted-foreground max-w-2xl">
            [ HIGH FOCUS HOURS WITH TOO FEW DEPOSITS = BURNOUT RISK. TOO MANY DEPOSITS = UNDER-EXECUTION. ELITE RATIO: ~0.5 (ONE DEPOSIT EVERY 2 FOCUS HRS). ]
          </div>
        </div>
      )}

      {/* CTA */}
      <div className="px-6 md:px-12 py-12 max-w-4xl">
        <div className="label-tag mb-4">PRIMARY ACTION</div>
        {primaryCta()}
        {phase === "COMPLETE" && (
          <div className="mt-6" data-testid="day-complete-reflection">
            <ReflectionPrompt context="DAY_COMPLETE" />
          </div>
        )}
        {hasCommitted && phase !== "COMPLETE" && (
          <button
            onClick={() => navigate("/diagnostic", { state: { taskText: today?.tasks?.[today?.current_task_index]?.text } })}
            data-testid="dashboard-stuck-btn"
            className="mt-4 brutal-border bg-white text-black px-6 py-3 font-display text-base font-black uppercase hover:bg-signal hover:text-white hover:border-signal transition-colors w-full sm:w-auto"
          >
            STUCK? RUN DIAGNOSTIC TEARDOWN →
          </button>
        )}
        {hasCommitted && (
          <div className="mt-6 border-t-2 border-dashed border-black pt-6">
            <div className="label-tag text-muted-foreground mb-3">DANGER ZONE</div>
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                data-testid="reset-day-btn"
                className="brutal-border bg-white text-black px-5 py-3 font-display text-sm font-black uppercase hover:bg-signal hover:text-white hover:border-signal transition-colors"
              >
                ↻ RESTART TODAY (WIPE PROGRESS)
              </button>
            ) : (
              <div className="brutal-border bg-signal text-white p-5" data-testid="reset-confirm-box">
                <div className="font-display text-xl font-black uppercase leading-tight mb-2">
                  THIS WIPES TODAY.
                </div>
                <p className="font-mono text-sm mb-4 text-white/90">
                  All 3 tasks, phase progress, and any completed pomodoros for today will be erased. Your streak history and past days are untouched. Proceed?
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    onClick={onReset}
                    disabled={resetting}
                    data-testid="reset-confirm-btn"
                    className="brutal-border border-white bg-black text-white px-4 py-2 font-display text-sm font-black uppercase hover:bg-white hover:text-signal disabled:opacity-40"
                  >
                    {resetting ? "WIPING..." : "YES // WIPE & RESTART"}
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    data-testid="reset-cancel-btn"
                    className="brutal-border border-white px-4 py-2 font-display text-sm font-black uppercase hover:bg-white hover:text-signal"
                  >
                    CANCEL
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Committed tasks preview (locked view) */}
      {hasCommitted && today?.tasks?.length > 0 && (
        <div className="px-6 md:px-12 pb-12 max-w-4xl">
          <div className="label-tag mb-4">TODAY'S LOCKED PROTOCOL</div>
          <div className="brutal-border">
            {today.tasks.map((t, i) => {
              const isCurrent = i === today.current_task_index;
              const isLocked = i > today.current_task_index && !t.completed;
              const isDone = t.completed;
              return (
                <div key={t.id} className={`p-5 flex items-center gap-4 ${i > 0 ? "border-t-2 border-black" : ""} ${isDone ? "bg-black text-white" : ""} ${isCurrent ? "bg-signal text-white" : ""}`} data-testid={`locked-task-${i+1}`}>
                  <div className="font-mono text-2xl font-bold w-10">{String(i+1).padStart(2,"0")}</div>
                  <div className="flex-1">
                    <div className={`font-display text-xl font-bold uppercase ${isLocked ? "blur-sm" : ""}`}>
                      {isLocked ? "████████ ██████ ████" : t.text}
                    </div>
                    <div className="label-tag mt-1 opacity-70">{t.energy} ENERGY {isDone ? "// DONE" : isLocked ? "// LOCKED" : "// ACTIVE"}</div>
                  </div>
                  {isDone && <div className="label-tag">✓</div>}
                  {isLocked && <div className="label-tag">🔒</div>}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
