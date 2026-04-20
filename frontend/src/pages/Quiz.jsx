import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from "../lib/api";

const LIKERT_LABELS = ["STRONGLY DISAGREE", "DISAGREE", "NEUTRAL", "AGREE", "STRONGLY AGREE"];

export default function Quiz() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient.get("/quiz/questions");
        setQuestions(data.questions);
        if (data.already_completed && data.result) {
          setResult(data.result);
        }
      } finally { setLoading(false); }
    })();
  }, []);

  const q = questions[idx];
  const total = questions.length;
  const pct = total ? Math.round(((idx + (q && answers[q.id] !== undefined ? 1 : 0)) / total) * 100) : 0;

  const setVal = (id, val) => setAnswers({ ...answers, [id]: val });
  const toggleMulti = (id, opt) => {
    const cur = answers[id] || [];
    setVal(id, cur.includes(opt) ? cur.filter(o => o !== opt) : [...cur, opt]);
  };

  const canNext = q && answers[q.id] !== undefined && answers[q.id] !== "" && !(Array.isArray(answers[q.id]) && answers[q.id].length === 0);

  const next = () => {
    if (idx < total - 1) setIdx(idx + 1);
    else submit();
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      const { data } = await apiClient.post("/quiz/submit", { answers });
      setResult(data);
    } finally { setSubmitting(false); }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center label-tag ticker-blink">LOADING PROTOCOL SCAN</div>;

  // Results view
  if (result) {
    const plan = result.reset_plan || {};
    return (
      <div className="min-h-screen bg-background" data-testid="quiz-result">
        <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 bg-signal" />
            <span className="label-tag">SCAN COMPLETE // RESET PLAN READY</span>
          </div>
          <button onClick={() => navigate("/dashboard")} className="label-tag hover:text-signal" data-testid="quiz-to-dashboard">→ DASHBOARD</button>
        </div>

        <div className="px-6 md:px-12 py-10 max-w-4xl">
          <div className="label-tag text-signal mb-3">OPERATOR PROFILE // RESET PLAN</div>
          <h1 className="font-display text-4xl md:text-6xl font-black uppercase leading-[0.95] tracking-tighter">
            {plan.headline || "YOUR RESET PLAN"}
          </h1>
          <p className="mt-6 font-mono text-base text-muted-foreground max-w-2xl leading-relaxed">
            {plan.diagnosis}
          </p>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 brutal-border">
            <NowGoal label="POTENTIAL" value={plan.potential_realization} />
            <NowGoal label="EXECUTION" value={plan.idea_execution} borderX />
            <NowGoal label="SELF-ESTEEM" value={plan.self_esteem} />
          </div>

          <div className="mt-10">
            <div className="label-tag mb-3">PROTOCOL INSTRUCTIONS</div>
            <div className="brutal-border">
              {(plan.recommendations || []).map((r, i) => (
                <div key={i} className={`p-5 flex items-start gap-4 ${i > 0 ? "border-t-2 border-black" : ""}`}>
                  <div className="font-display text-3xl font-black w-10">{String(i+1).padStart(2,"0")}</div>
                  <div className="font-display text-lg md:text-xl font-bold uppercase leading-tight">{r}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-8 brutal-border bg-black text-white p-5">
            <div className="label-tag text-white/60">DRIFT SCORE</div>
            <div className="font-display text-4xl font-black mt-1" data-testid="drift-score">{result.drift_score} / 60</div>
            <div className="label-tag mt-1 text-white/60">HIGHER = MORE AVOIDANCE PATTERNS DETECTED</div>
          </div>

          <div className="mt-10 flex flex-col sm:flex-row gap-3">
            <button onClick={() => navigate("/dashboard")} data-testid="plan-to-dashboard" className="flex-1 brutal-border bg-signal text-white py-5 font-display text-xl font-black uppercase hard-shadow hover:bg-black transition-colors">
              ENTER THE PROTOCOL →
            </button>
            <button onClick={() => navigate("/pricing")} data-testid="plan-to-pricing" className="brutal-border bg-white px-6 py-5 font-display text-xl font-black uppercase hover:bg-black hover:text-white transition-colors">
              UNLOCK FULL REPORT
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Question view
  if (!q) return null;
  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="quiz-screen">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">OPERATOR SCAN // {String(idx+1).padStart(2,"0")} / {String(total).padStart(2,"0")}</span>
        </div>
        <button onClick={() => navigate("/dashboard")} className="label-tag hover:text-signal" data-testid="quiz-skip">SKIP FOR NOW →</button>
      </div>
      <div className="h-2 bg-white border-b-2 border-black">
        <div className="h-full bg-signal transition-all" style={{ width: `${pct}%` }} />
      </div>

      <div className="flex-1 px-6 md:px-12 py-12 max-w-4xl w-full">
        <div className="label-tag text-signal mb-4">{q.type === "likert5" ? "AGREEMENT" : q.type === "multi" ? "PICK ALL THAT APPLY" : "CHOOSE ONE"}</div>
        <h1 className="font-display text-3xl md:text-5xl font-black uppercase leading-[0.95] tracking-tighter" data-testid="quiz-question">
          {q.text}
        </h1>

        <div className="mt-12">
          {q.type === "likert5" && (
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-0 brutal-border" data-testid="likert-group">
              {LIKERT_LABELS.map((lbl, i) => {
                const val = i + 1;
                const sel = answers[q.id] === val;
                return (
                  <button
                    key={val}
                    onClick={() => setVal(q.id, val)}
                    data-testid={`likert-${val}`}
                    className={`p-5 text-center border-black ${i < 4 ? "sm:border-r-2 border-b-2 sm:border-b-0" : ""} ${sel ? "bg-signal text-white" : "bg-white hover:bg-black hover:text-white"} transition-colors`}
                  >
                    <div className="font-display text-2xl font-black">{val}</div>
                    <div className="label-tag mt-1">{lbl}</div>
                  </button>
                );
              })}
            </div>
          )}
          {q.type === "choice3" && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-0 brutal-border" data-testid="choice3-group">
              {q.options.map((opt, i) => {
                const sel = answers[q.id] === opt;
                return (
                  <button
                    key={opt}
                    onClick={() => setVal(q.id, opt)}
                    data-testid={`choice3-${opt}`}
                    className={`p-6 text-center border-black ${i < 2 ? "sm:border-r-2 border-b-2 sm:border-b-0" : ""} ${sel ? "bg-signal text-white" : "bg-white hover:bg-black hover:text-white"} transition-colors`}
                  >
                    <div className="font-display text-2xl font-black uppercase">{opt}</div>
                  </button>
                );
              })}
            </div>
          )}
          {q.type === "multi" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="multi-group">
              {q.options.map(opt => {
                const sel = (answers[q.id] || []).includes(opt);
                return (
                  <button
                    key={opt}
                    onClick={() => toggleMulti(q.id, opt)}
                    data-testid={`multi-${opt.replace(/\s+/g,"-")}`}
                    className={`brutal-border p-5 text-left font-display text-lg font-bold uppercase ${sel ? "bg-signal text-white" : "bg-white hover:bg-black hover:text-white"} transition-colors`}
                  >
                    <span className="label-tag mr-2">{sel ? "[×]" : "[ ]"}</span>{opt}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-10 flex gap-3">
          {idx > 0 && (
            <button onClick={() => setIdx(idx-1)} data-testid="quiz-back" className="brutal-border bg-white px-6 py-4 font-display text-lg font-black uppercase hover:bg-black hover:text-white transition-colors">
              ← BACK
            </button>
          )}
          <button
            onClick={next}
            disabled={!canNext || submitting}
            data-testid="quiz-next"
            className="flex-1 brutal-border bg-black text-white px-6 py-4 font-display text-lg font-black uppercase hard-shadow-sm hover:bg-signal disabled:opacity-30 transition-colors"
          >
            {submitting ? "GENERATING PLAN..." : idx === total - 1 ? "GET MY RESET PLAN →" : "NEXT →"}
          </button>
        </div>
      </div>
    </div>
  );
}

function NowGoal({ label, value, borderX }) {
  const bad = ["BLOCKED", "PARALYZED", "LOW"].includes(value);
  return (
    <div className={`p-6 ${borderX ? "border-x-2 border-black md:border-x-0 md:border-l-2 md:border-r-2" : ""}`}>
      <div className="label-tag text-muted-foreground">{label}</div>
      <div className={`font-display text-3xl md:text-4xl font-black uppercase mt-2 ${bad ? "text-signal" : ""}`}>{value || "—"}</div>
      <div className="label-tag mt-2 text-muted-foreground">{bad ? "// NEEDS UNLOCK" : "// HEALTHY"}</div>
    </div>
  );
}
