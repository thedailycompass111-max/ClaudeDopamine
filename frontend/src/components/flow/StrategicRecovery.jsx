import React, { useEffect, useState } from "react";
import { apiClient, fmtTime } from "../../lib/api";

/**
 * Strategic Recovery — two phases:
 *   (A) Selection: operator messaging + pick 1 of 4 replenishment actions
 *   (B) Active: 15-min locked timer with action-specific instruction
 */
export default function StrategicRecovery({ day, onStarted, onComplete }) {
  const [actions, setActions] = useState([]);
  const [starting, setStarting] = useState(false);

  const inProgress = day?.phase === "STRATEGIC_RECOVERY";
  const remaining = day?.phase_remaining ?? 0;
  const total = day?.phase_duration ?? 900;
  const chosenKey = day?.recovery_action;

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient.get("/recovery/actions");
        setActions(data.actions);
      } catch (e) {}
    })();
  }, []);

  useEffect(() => {
    if (inProgress && remaining <= 0) onComplete();
  }, [inProgress, remaining, onComplete]);

  const start = async (key) => {
    setStarting(true);
    try {
      await apiClient.post("/day/start-recovery", { action: key });
      onStarted();
    } catch (e) {
      setStarting(false);
    }
  };

  // Active recovery screen
  if (inProgress) {
    const chosen = actions.find(a => a.key === chosenKey) || {};
    const pct = total > 0 ? ((total - remaining) / total) * 100 : 0;
    return (
      <div className="min-h-screen bg-void text-white flex flex-col" data-testid="strategic-recovery-active">
        <div className="border-b border-white/20 flex justify-between items-center px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 bg-signal ticker-blink" />
            <span className="label-tag">STRATEGIC RECOVERY // DEPOSIT IN PROGRESS</span>
          </div>
          <span className="label-tag text-white/50">HARD LOCK</span>
        </div>

        <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 cursor-lock select-none">
          <div className="label-tag text-white/50 mb-6">NEUROCHEMICAL BANK // DEPOSIT</div>
          <div className="font-display text-3xl md:text-5xl font-black uppercase tracking-tight text-center leading-[0.95] mb-8">
            {chosen.title || "ACTIVE RECOVERY"}
          </div>
          <div className="font-mono font-black tracking-tighter text-[22vw] md:text-[16vw] leading-none" data-testid="strategic-recovery-timer">
            {fmtTime(remaining)}
          </div>
          <div className="mt-10 max-w-2xl brutal-border border-white/40 bg-black/40 backdrop-blur p-6 text-center">
            <div className="label-tag text-white/60 mb-2">PROTOCOL INSTRUCTION</div>
            <div className="font-mono text-base md:text-lg leading-relaxed">
              {chosen.instruction || "Step away. Refill. No screens."}
            </div>
          </div>
          <div className="mt-8 label-tag text-white/40 text-center">
            NO PHONE // NO TABS // NO TV // DO NOT BANKRUPT THE ACCOUNT
          </div>
        </div>

        <div className="border-t border-white/20 pb-16 sm:pb-3">
          <div className="h-3 bg-white/10 relative">
            <div className="h-full bg-signal transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-between px-6 py-3 label-tag text-white/40">
            <span>TIMER LOCKED // NO SKIP</span>
            <span>DEPOSIT COMPLETES AT 00:00</span>
          </div>
        </div>
      </div>
    );
  }

  // Selection screen
  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="strategic-recovery-select">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">STRATEGIC RECOVERY // MANDATORY DEPOSIT</span>
        </div>
        <span className="label-tag text-muted-foreground">TANK LOW // NEUROCHEMICAL DIP DETECTED</span>
      </div>

      {/* Operator messaging */}
      <div className="px-6 md:px-12 py-10 border-b-2 border-black">
        <div className="label-tag text-signal mb-3">OPERATOR MEMO</div>
        <h1 className="font-display text-4xl md:text-6xl font-black uppercase leading-[0.95] tracking-tighter max-w-4xl">
          REST IS A STRICT<br/>OPERATIONAL <span className="text-signal">REQUIREMENT</span>.<br/>NOT A WEAKNESS.
        </h1>
        <p className="mt-6 font-mono text-sm md:text-base text-muted-foreground max-w-2xl leading-relaxed">
          You have completed <span className="text-foreground font-bold">{day?.pomodoros_since_recovery || 0}</span> pomodoro blocks since your last deposit. Flow states burn neurotransmitters at an elite rate. The peaks of your output will only be as high as your troughs are deep.
        </p>
        <p className="mt-4 font-mono text-sm md:text-base text-muted-foreground max-w-2xl leading-relaxed">
          You do not get to push through. You get to refill. Then you earn the next block.
        </p>
      </div>

      {/* Action choice */}
      <div className="px-6 md:px-12 py-10 flex-1">
        <div className="label-tag mb-4">PICK ONE // 15-MIN DEPOSIT</div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-0 brutal-border">
          {actions.map((a, i) => (
            <button
              key={a.key}
              onClick={() => start(a.key)}
              disabled={starting}
              data-testid={`recovery-action-${a.key}`}
              className={`text-left p-6 border-black ${i % 2 === 0 ? "md:border-r-2" : ""} ${i < actions.length - (actions.length % 2 === 0 ? 2 : 1) ? "border-b-2" : ""} bg-white hover:bg-black hover:text-white transition-colors disabled:opacity-40`}
            >
              <div className="label-tag text-muted-foreground mb-2">DEPOSIT_{String(i+1).padStart(2,"0")}</div>
              <div className="font-display text-xl md:text-2xl font-black uppercase leading-tight mb-3">{a.title}</div>
              <div className="font-mono text-sm leading-relaxed">{a.instruction}</div>
            </button>
          ))}
        </div>
        <div className="mt-6 label-tag text-muted-foreground">
          [ NO HIGH-DOPAMINE ACTIVITIES. NO PHONE. NO SCREENS. THE TIMER DOES NOT ALLOW SKIP. ]
        </div>
      </div>
    </div>
  );
}
