import React, { useEffect, useState } from "react";
import { fmtTime, apiClient } from "../../lib/api";

export default function DeprivationLock({ remaining, total, onComplete }) {
  const [skipping, setSkipping] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);

  useEffect(() => {
    if (remaining <= 0) onComplete();
  }, [remaining, onComplete]);

  const onSkip = async () => {
    setSkipping(true);
    try {
      await apiClient.post("/day/skip-deprivation");
      onComplete();
    } catch (e) {
      setSkipping(false);
    }
  };

  const pct = total > 0 ? ((total - remaining) / total) * 100 : 0;

  return (
    <div className="min-h-screen bg-void text-white relative overflow-hidden flex flex-col" data-testid="deprivation-lock">
      <div className="absolute inset-0 deprivation-grain pointer-events-none" />

      {/* Top bar */}
      <div className="border-b border-white/20 flex justify-between items-center px-6 py-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal ticker-blink" />
          <span className="label-tag">PHASE 02 // DEPRIVATION</span>
        </div>
        <span className="label-tag text-white/50">HARD LOCK ACTIVE</span>
      </div>

      {/* Centered void */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 relative z-10 cursor-lock select-none">
        <div className="label-tag text-white/40 mb-8">DOPAMINE BASELINE CRASHING...</div>
        <div className="font-mono font-black tracking-tighter text-[22vw] md:text-[16vw] leading-none" data-testid="deprivation-timer">
          {fmtTime(remaining)}
        </div>
        <div className="mt-10 max-w-xl text-center">
          <div className="font-display text-3xl md:text-5xl font-black uppercase leading-[0.95] tracking-tight">
            DO <span className="text-signal">NOTHING</span>.
          </div>
          <p className="mt-6 font-mono text-sm text-white/60 leading-relaxed">
            No phone. No music. No talking. Sit in silence or take a slow walk. Your brain will hate this. That means it is working.
          </p>
        </div>
      </div>

      {/* Progress bar */}
      <div className="border-t border-white/20 relative z-10">
        <div className="h-3 bg-white/10 relative">
          <div className="h-full bg-signal transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center px-6 py-3">
          <div className="label-tag text-white/40">
            THE VOID IS THE PROTOCOL // DAYS 1–3 WILL FEEL LIKE HELL
          </div>
          {!confirmSkip ? (
            <button
              onClick={() => setConfirmSkip(true)}
              data-testid="deprivation-skip-btn"
              className="label-tag text-white/40 hover:text-signal underline underline-offset-4"
            >
              SKIP DEPRIVATION →
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <span className="label-tag text-signal">ARE YOU SURE?</span>
              <button
                onClick={onSkip}
                disabled={skipping}
                data-testid="deprivation-skip-confirm"
                className="label-tag bg-signal text-white px-3 py-2 brutal-border border-white hover:bg-white hover:text-signal"
              >
                {skipping ? "SKIPPING..." : "YES // SKIP"}
              </button>
              <button
                onClick={() => setConfirmSkip(false)}
                data-testid="deprivation-skip-cancel"
                className="label-tag text-white/60 hover:text-white"
              >
                CANCEL
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
