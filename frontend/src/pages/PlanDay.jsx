import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../lib/api";

const ENERGY_LEVELS = ["HIGH", "MED", "LOW"];

export default function PlanDay() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([
    { text: "", energy: "HIGH" },
    { text: "", energy: "MED" },
    { text: "", energy: "LOW" },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [committed, setCommitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient.get("/day/today");
        if (data?.committed) {
          navigate("/flow", { replace: true });
        }
      } catch (e) {}
    })();
  }, [navigate]);

  const updateTask = (i, patch) => {
    setTasks(tasks.map((t, idx) => idx === i ? { ...t, ...patch } : t));
  };

  const move = (from, to) => {
    if (to < 0 || to >= tasks.length) return;
    const next = [...tasks];
    [next[from], next[to]] = [next[to], next[from]];
    setTasks(next);
  };

  const allValid = tasks.every(t => t.text.trim().length > 2);

  const onCommit = async () => {
    setError("");
    if (!allValid) { setError("All 3 tasks must have content."); return; }
    setSubmitting(true);
    try {
      await apiClient.post("/day/commit", { tasks });
      setCommitted(true);
      setTimeout(() => navigate("/flow"), 1400);
    } catch (e) {
      setError(e.response?.data?.detail || "Commit failed");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background" data-testid="plan-day-screen">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 bg-signal" />
          <span className="label-tag">PHASE 01 // GUT DECISION</span>
        </div>
        <button onClick={() => navigate("/dashboard")} className="label-tag hover:text-signal" data-testid="back-to-dashboard">← BACK</button>
      </div>

      <div className="px-6 md:px-12 py-10 max-w-4xl">
        <div className="label-tag text-signal mb-4">ENERGY-DEPENDENCY MAPPING</div>
        <h1 className="font-display text-5xl md:text-6xl font-black uppercase leading-[0.9] tracking-tighter">
          RANK 3 TASKS.<br/>
          <span className="text-signal">HARDEST FIRST.</span>
        </h1>
        <p className="mt-5 font-mono text-sm text-muted-foreground max-w-2xl">
          Trust your gut, not your head. Your head will try to sell you the easy task. Slot #1 is the one that scares you most. Once committed, Tasks 2 and 3 are locked until you earn them.
        </p>

        <div className="mt-12 brutal-border">
          {tasks.map((t, i) => (
            <div key={i} className={`p-6 flex flex-col md:flex-row gap-4 ${i > 0 ? "border-t-2 border-black" : ""} ${committed && i > 0 ? "bg-black text-white opacity-30" : ""}`} data-testid={`task-row-${i+1}`}>
              <div className="flex items-start gap-4 flex-1">
                <div className="font-display text-5xl font-black leading-none w-12">{String(i+1).padStart(2,"0")}</div>
                <div className="flex-1">
                  <input
                    type="text"
                    value={t.text}
                    onChange={(e) => updateTask(i, { text: e.target.value })}
                    disabled={committed}
                    placeholder={i === 0 ? "Slot #1 — the task your head is trying to avoid" : i === 1 ? "Slot #2 — medium lift" : "Slot #3 — the easy win"}
                    data-testid={`task-input-${i+1}`}
                    className="w-full bg-transparent border-b-2 border-black font-display text-xl font-bold uppercase py-2 focus:outline-none focus:border-signal placeholder:font-mono placeholder:text-sm placeholder:font-normal placeholder:normal-case placeholder:text-muted-foreground"
                  />
                  <div className="flex gap-2 mt-3">
                    {ENERGY_LEVELS.map(lvl => (
                      <button
                        key={lvl}
                        disabled={committed}
                        onClick={() => updateTask(i, { energy: lvl })}
                        data-testid={`energy-${i+1}-${lvl}`}
                        className={`brutal-border px-3 py-1 label-tag ${t.energy === lvl ? "bg-black text-white" : "bg-white hover:bg-black hover:text-white"}`}
                      >{lvl}</button>
                    ))}
                  </div>
                </div>
              </div>
              {!committed && (
                <div className="flex md:flex-col gap-2 items-start md:items-center justify-start md:justify-center">
                  <button onClick={() => move(i, i-1)} disabled={i===0} data-testid={`move-up-${i+1}`} className="brutal-border w-10 h-10 disabled:opacity-20 hover:bg-black hover:text-white font-bold">↑</button>
                  <button onClick={() => move(i, i+1)} disabled={i===tasks.length-1} data-testid={`move-down-${i+1}`} className="brutal-border w-10 h-10 disabled:opacity-20 hover:bg-black hover:text-white font-bold">↓</button>
                </div>
              )}
            </div>
          ))}
        </div>

        {error && <div className="mt-6 brutal-border bg-signal text-white p-4 label-tag" data-testid="plan-error">{error}</div>}

        <div className="mt-10 flex flex-col sm:flex-row gap-4 items-stretch sm:items-center">
          <button
            onClick={onCommit}
            disabled={submitting || committed || !allValid}
            data-testid="commit-lock-btn"
            className="flex-1 brutal-border bg-signal text-white py-6 px-6 font-display text-2xl font-black uppercase tracking-wider hard-shadow disabled:opacity-40 hover:bg-black transition-colors"
          >
            {committed ? "LOCKED. DEPRIVATION INITIATED →" : submitting ? "COMMITTING..." : "COMMIT & LOCK ↓"}
          </button>
        </div>

        <div className="mt-6 label-tag text-muted-foreground">
          [ ONCE LOCKED, TASKS 2 AND 3 DISAPPEAR UNTIL TASK 1 IS COMPLETE ]
        </div>
      </div>
    </div>
  );
}
