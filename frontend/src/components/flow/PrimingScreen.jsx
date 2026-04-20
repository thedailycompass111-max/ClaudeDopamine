import React, { useEffect, useState } from "react";
import { fmtTime, apiClient } from "../../lib/api";

const PRIMING_IMG = "https://static.prod-images.emergentagent.com/jobs/d0a8ee61-2143-4eb6-abae-fbeace43a1d5/images/709bef28176c74b26cc719c0ee9b8690dbb3ede3b542b2ef4becbcd7d24d679e.png";

export default function PrimingScreen({ task, remaining, total, onComplete }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (remaining <= 0) onComplete();
  }, [remaining, onComplete]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await apiClient.post("/ai/prime", { task_text: task?.text || "" });
        if (mounted) setText(data.text);
      } catch (e) {
        if (mounted) setText("You see yourself executing with total presence. Clean, committed, done.");
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  return (
    <div className="min-h-screen bg-void text-white flex flex-col" data-testid="priming-screen">
      <div className="border-b border-white/20 flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">PHASE 03 // PRIMING</span>
        </div>
        <span className="label-tag text-white/50" data-testid="priming-timer">{fmtTime(remaining)}</span>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12 relative">
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <img src={PRIMING_IMG} alt="" className="slow-breath w-[min(80vw,80vh)] h-[min(80vw,80vh)] object-contain opacity-70" />
        </div>

        <div className="relative z-10 max-w-2xl text-center">
          <div className="label-tag text-signal mb-4">TASK #1 // VISUALIZE EXECUTION</div>
          <div className="font-display text-2xl md:text-4xl font-bold uppercase mb-8 leading-tight">
            {task?.text}
          </div>
          <div className="brutal-border border-white/40 p-6 bg-black/40 backdrop-blur">
            <div className="label-tag text-white/50 mb-2">AI PRIMING // READ SLOWLY</div>
            {loading ? (
              <div className="label-tag ticker-blink text-signal">GENERATING...</div>
            ) : (
              <div className="font-mono text-base md:text-lg leading-relaxed text-white" data-testid="priming-text">
                "{text}"
              </div>
            )}
          </div>
          <div className="mt-8 label-tag text-white/50">
            CLOSE EYES. INHALE 4. EXHALE 6. SEE IT DONE.
          </div>
        </div>
      </div>
    </div>
  );
}
