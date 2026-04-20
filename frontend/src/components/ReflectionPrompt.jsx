import React, { useState } from "react";
import { apiClient } from "../lib/api";

const FEELINGS = [
  { v: 1, label: "AWFUL", color: "bg-signal text-white" },
  { v: 2, label: "ROUGH", color: "bg-white text-black" },
  { v: 3, label: "OK", color: "bg-white text-black" },
  { v: 4, label: "GOOD", color: "bg-white text-black" },
  { v: 5, label: "ELITE", color: "bg-black text-white" },
];

/**
 * Inline reflection widget — drop into Dashboard or Day-Complete screen.
 * Props:
 *   context: string (e.g., "DAY_COMPLETE", "TASK_1_DONE")
 *   onDone: () => void
 */
export default function ReflectionPrompt({ context = "DAY_COMPLETE", onDone }) {
  const [rating, setRating] = useState(null);
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [saved, setSaved] = useState(false);

  const submit = async () => {
    if (!rating || text.trim().length < 3) return;
    setSubmitting(true);
    try {
      await apiClient.post("/reflection", { feeling_rating: rating, text, context });
      setSaved(true);
      if (onDone) onDone();
    } finally { setSubmitting(false); }
  };

  if (saved) {
    return (
      <div className="brutal-border bg-black text-white p-6" data-testid="reflection-saved">
        <div className="label-tag text-signal">LOGGED</div>
        <div className="font-display text-2xl font-black uppercase mt-1">REFLECTION SAVED.</div>
        <div className="label-tag mt-2 text-white/60">You'll see the drift of your feelings over time in your report.</div>
      </div>
    );
  }

  return (
    <div className="brutal-border bg-white p-6 hard-shadow-sm" data-testid="reflection-prompt">
      <div className="label-tag text-signal">DAILY REFLECTION</div>
      <div className="font-display text-2xl md:text-3xl font-black uppercase mt-1 leading-tight">
        HOW DID THAT FEEL<br/>DIFFERENT?
      </div>
      <div className="label-tag mt-2 text-muted-foreground">
        MEASURE THE CHANGE. ONE LINE IS ENOUGH.
      </div>

      <div className="mt-5 grid grid-cols-5 gap-0 brutal-border" data-testid="feeling-scale">
        {FEELINGS.map(f => {
          const sel = rating === f.v;
          return (
            <button
              key={f.v}
              onClick={() => setRating(f.v)}
              data-testid={`feel-${f.v}`}
              className={`py-3 border-r-2 last:border-r-0 border-black ${sel ? "bg-signal text-white" : "bg-white hover:bg-black hover:text-white"} transition-colors`}
            >
              <div className="font-display text-xl font-black">{f.v}</div>
              <div className="label-tag">{f.label}</div>
            </button>
          );
        })}
      </div>

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="What shifted? What's still stuck?"
        rows={3}
        data-testid="reflection-text"
        className="mt-4 w-full brutal-border bg-white p-4 font-mono text-sm focus:outline-none focus:border-signal resize-none placeholder:text-muted-foreground"
      />
      <button
        onClick={submit}
        disabled={!rating || text.trim().length < 3 || submitting}
        data-testid="reflection-submit"
        className="mt-4 brutal-border bg-black text-white px-5 py-3 font-display text-base font-black uppercase hover:bg-signal disabled:opacity-40 transition-colors"
      >
        {submitting ? "SAVING..." : "LOG REFLECTION →"}
      </button>
    </div>
  );
}
