import React, { useEffect } from "react";
import { fmtTime } from "../../lib/api";

export default function DeprivationLock({ remaining, total, onComplete }) {
  useEffect(() => {
    if (remaining <= 0) onComplete();
  }, [remaining, onComplete]);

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
        <div className="flex justify-between px-6 py-3 label-tag text-white/40">
          <span>NO SKIP BUTTON</span>
          <span>THE VOID IS THE PROTOCOL</span>
        </div>
      </div>
    </div>
  );
}
