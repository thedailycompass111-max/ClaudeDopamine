import React, { useEffect } from "react";
import { fmtTime } from "../../lib/api";

export default function BreakScreen({ task, remaining, total, onComplete, onTaskDone }) {
  useEffect(() => {
    if (remaining <= 0) onComplete();
  }, [remaining, onComplete]);

  return (
    <div className="min-h-screen red-flash text-white flex flex-col items-center justify-center px-6 py-10" data-testid="break-screen">
      <div className="max-w-3xl w-full text-center">
        <div className="label-tag text-white/80 mb-4">PHASE 04b // PHYSICAL INJECTION</div>
        <div className="heartbeat-pulse">
          <h1 className="font-display text-5xl md:text-8xl font-black uppercase leading-[0.85] tracking-tighter">
            PUMP FIST.<br/>
            SAY "YES!"<br/>
            OUT LOUD.
          </h1>
        </div>
        <p className="mt-8 font-mono text-sm md:text-base text-white/90 max-w-xl mx-auto leading-relaxed">
          Stretch. Hydrate. Celebrate physically. You are manually injecting dopamine — training your brain that friction = winning.
        </p>
        <div className="mt-10 inline-block brutal-border border-white bg-black/20 px-8 py-4 font-mono text-3xl font-black" data-testid="break-timer">
          {fmtTime(remaining)}
        </div>
        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={onTaskDone}
            data-testid="break-task-done-btn"
            className="brutal-border border-white bg-white text-signal px-6 py-3 font-display text-lg font-black uppercase hover:bg-black hover:text-white transition-colors"
          >
            TASK DONE → UNLOCK NEXT
          </button>
          <button
            onClick={onComplete}
            data-testid="break-continue-btn"
            className="brutal-border border-white text-white px-6 py-3 font-display text-lg font-black uppercase hover:bg-white hover:text-signal transition-colors"
          >
            CONTINUE SAME TASK →
          </button>
        </div>
      </div>
    </div>
  );
}
