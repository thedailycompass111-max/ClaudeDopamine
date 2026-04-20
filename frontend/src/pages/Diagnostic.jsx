import React, { useEffect, useState, useRef } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { apiClient, fmtTime } from "../lib/api";

// 4-step diagnostic teardown wizard
export default function Diagnostic() {
  const navigate = useNavigate();
  const location = useLocation();
  const taskText = location.state?.taskText || "";

  const [step, setStep] = useState(1);
  const [observation, setObservation] = useState("");
  const [bugs, setBugs] = useState([]);
  const [selectedBug, setSelectedBug] = useState(null);
  const [diagnostic, setDiagnostic] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await apiClient.get("/diagnostic/bugs");
        setBugs(data.bugs);
      } catch (e) {}
    })();
  }, []);

  const submitDiagnostic = async () => {
    if (!selectedBug || observation.trim().length < 5) return;
    setSubmitting(true);
    try {
      const { data } = await apiClient.post("/diagnostic", {
        observation: observation.trim(),
        bug: selectedBug,
        task_text: taskText,
      });
      setDiagnostic(data);
      setStep(3);
    } catch (e) {
      // ignore
    } finally {
      setSubmitting(false);
    }
  };

  const finishRecovery = async () => {
    if (diagnostic) {
      try {
        await apiClient.post(`/diagnostic/${diagnostic.diagnostic_id}/recovery-complete`);
      } catch (e) {}
    }
    navigate("/flow", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col" data-testid="diagnostic-screen">
      {/* Top bar */}
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">DIAGNOSTIC TEARDOWN // STEP {step} / 4</span>
        </div>
        <button onClick={() => navigate(-1)} className="label-tag hover:text-signal" data-testid="diagnostic-cancel">← CANCEL</button>
      </div>

      {/* Step bar */}
      <div className="grid grid-cols-4 border-b-2 border-black">
        {["OBSERVE", "DIAGNOSE", "FIX", "RECOVER"].map((s, i) => (
          <div key={s} className={`px-3 py-3 label-tag border-r-2 last:border-r-0 border-black ${i + 1 === step ? "bg-signal text-white" : i + 1 < step ? "bg-black text-white" : "bg-white text-muted-foreground"}`} data-testid={`step-tab-${i+1}`}>
            {String(i+1).padStart(2,"0")} // {s}
          </div>
        ))}
      </div>

      <div className="flex-1 px-6 md:px-12 py-10 max-w-4xl">
        {step === 1 && (
          <Step1Observe
            taskText={taskText}
            observation={observation}
            setObservation={setObservation}
            onNext={() => observation.trim().length >= 5 && setStep(2)}
          />
        )}
        {step === 2 && (
          <Step2Diagnose
            bugs={bugs}
            selectedBug={selectedBug}
            setSelectedBug={setSelectedBug}
            onBack={() => setStep(1)}
            onSubmit={submitDiagnostic}
            submitting={submitting}
          />
        )}
        {step === 3 && diagnostic && (
          <Step3Fix
            diagnostic={diagnostic}
            onNext={() => setStep(4)}
          />
        )}
        {step === 4 && (
          <Step4Recovery onComplete={finishRecovery} />
        )}
      </div>
    </div>
  );
}

// ---------- STEP 1 ----------
function Step1Observe({ taskText, observation, setObservation, onNext }) {
  return (
    <div data-testid="diagnostic-step-1">
      <div className="label-tag text-signal mb-3">OBJECTIVE OBSERVATION LOOP</div>
      <h1 className="font-display text-4xl md:text-5xl font-black uppercase leading-[0.95] tracking-tighter">
        WHAT IS YOUR<br/>MIND DOING<br/>RIGHT NOW?
      </h1>
      {taskText && (
        <div className="mt-6 brutal-border bg-white p-4">
          <div className="label-tag text-muted-foreground">STUCK ON</div>
          <div className="font-display text-xl font-bold uppercase mt-1">{taskText}</div>
        </div>
      )}
      <p className="mt-6 font-mono text-sm text-muted-foreground max-w-2xl leading-relaxed">
        Sit. Write down exactly why you are anxious or avoiding the work. No editing. No judgment. You are the observer, not the critic. Naming the loop is the first move toward breaking it.
      </p>
      <textarea
        value={observation}
        onChange={(e) => setObservation(e.target.value)}
        placeholder="I am avoiding because..."
        rows={8}
        data-testid="observation-textarea"
        className="mt-8 w-full brutal-border bg-white p-5 font-mono text-base leading-relaxed focus:outline-none focus:border-signal placeholder:text-muted-foreground resize-none"
      />
      <div className="mt-2 flex justify-between label-tag text-muted-foreground">
        <span>{observation.trim().length} CHARS</span>
        <span>{observation.trim().length >= 5 ? "READY" : "MINIMUM 5 CHARS"}</span>
      </div>
      <button
        onClick={onNext}
        disabled={observation.trim().length < 5}
        data-testid="diagnostic-next-1"
        className="mt-8 brutal-border bg-black text-white px-6 py-4 font-display text-lg font-black uppercase hard-shadow-sm hover:bg-signal disabled:opacity-30 transition-colors"
      >
        NEXT // DIAGNOSE THE BUG →
      </button>
    </div>
  );
}

// ---------- STEP 2 ----------
function Step2Diagnose({ bugs, selectedBug, setSelectedBug, onBack, onSubmit, submitting }) {
  return (
    <div data-testid="diagnostic-step-2">
      <div className="label-tag text-signal mb-3">DIAGNOSTIC TEARDOWN</div>
      <h1 className="font-display text-4xl md:text-5xl font-black uppercase leading-[0.95] tracking-tighter">
        WHICH BUG<br/>IS RUNNING?
      </h1>
      <p className="mt-5 font-mono text-sm text-muted-foreground max-w-2xl">
        Pick the one excuse that hits closest. Be honest — no points for choosing the comfortable answer.
      </p>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-0 brutal-border">
        {bugs.map((b, i) => {
          const selected = selectedBug === b.key;
          return (
            <button
              key={b.key}
              onClick={() => setSelectedBug(b.key)}
              data-testid={`bug-option-${b.key}`}
              className={`text-left p-6 border-black ${i % 2 === 0 ? "md:border-r-2" : ""} ${i < bugs.length - (bugs.length % 2 === 0 ? 2 : 1) ? "border-b-2" : ""} ${selected ? "bg-signal text-white" : "bg-white hover:bg-black hover:text-white"} transition-colors`}
            >
              <div className="font-mono text-xs font-bold mb-2 opacity-70">BUG_{String(i+1).padStart(2,"0")}</div>
              <div className="font-display text-xl font-black uppercase leading-tight mb-3">{b.title}</div>
              <div className="font-mono text-sm leading-relaxed">{b.diagnosis}</div>
            </button>
          );
        })}
      </div>

      <div className="mt-8 flex flex-col sm:flex-row gap-3">
        <button onClick={onBack} className="brutal-border bg-white px-6 py-4 font-display text-lg font-black uppercase hover:bg-black hover:text-white transition-colors" data-testid="diagnostic-back-2">
          ← BACK
        </button>
        <button
          onClick={onSubmit}
          disabled={!selectedBug || submitting}
          data-testid="diagnostic-submit"
          className="flex-1 brutal-border bg-signal text-white px-6 py-4 font-display text-lg font-black uppercase hard-shadow hover:bg-black disabled:opacity-30 transition-colors"
        >
          {submitting ? "GENERATING FIX..." : "APPLY THE FIX →"}
        </button>
      </div>
    </div>
  );
}

// ---------- STEP 3 ----------
function Step3Fix({ diagnostic, onNext }) {
  return (
    <div data-testid="diagnostic-step-3">
      <div className="label-tag text-signal mb-3">SYSTEM FIX // OVERRIDE ENGAGED</div>
      <div className="brutal-border bg-black text-white p-6 mb-6">
        <div className="label-tag text-white/60">DIAGNOSED BUG</div>
        <div className="font-display text-3xl md:text-4xl font-black uppercase mt-1">{diagnostic.bug_title}</div>
        <div className="mt-3 font-mono text-sm text-white/80 leading-relaxed">{diagnostic.diagnosis}</div>
      </div>

      <div className="brutal-border bg-signal text-white p-6 hard-shadow" data-testid="personalized-fix-card">
        <div className="label-tag text-white/80">YOUR OVERRIDE</div>
        <div className="font-display text-2xl md:text-3xl font-black uppercase mt-2 leading-tight">
          {diagnostic.personalized_fix}
        </div>
      </div>

      <div className="mt-6 brutal-border bg-white p-5">
        <div className="label-tag text-muted-foreground">STANDARD PROTOCOL FIX</div>
        <div className="font-mono text-sm mt-2 leading-relaxed">{diagnostic.system_fix}</div>
      </div>

      <button
        onClick={onNext}
        data-testid="diagnostic-next-3"
        className="mt-8 brutal-border bg-black text-white px-6 py-4 font-display text-lg font-black uppercase hard-shadow-sm hover:bg-signal transition-colors w-full sm:w-auto"
      >
        NEXT // ACTIVE RECOVERY →
      </button>
    </div>
  );
}

// ---------- STEP 4 ----------
const RECOVERY_SECONDS = 5 * 60;
function Step4Recovery({ onComplete }) {
  const [remaining, setRemaining] = useState(RECOVERY_SECONDS);
  const [phase, setPhase] = useState("inhale"); // inhale 4s / exhale 6s
  const startedRef = useRef(Date.now());

  useEffect(() => {
    const tick = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedRef.current) / 1000);
      const left = Math.max(0, RECOVERY_SECONDS - elapsed);
      setRemaining(left);
      // 10s breath cycle: 4s inhale, 6s exhale
      const cyclePos = elapsed % 10;
      setPhase(cyclePos < 4 ? "inhale" : "exhale");
    }, 200);
    return () => clearInterval(tick);
  }, []);

  const done = remaining <= 0;

  return (
    <div data-testid="diagnostic-step-4">
      <div className="label-tag text-signal mb-3">PHASE 04 // ACTIVE RECOVERY</div>
      <h1 className="font-display text-4xl md:text-5xl font-black uppercase leading-[0.95] tracking-tighter">
        REFILL<br/>THE TANK.
      </h1>
      <p className="mt-5 font-mono text-sm text-muted-foreground max-w-2xl leading-relaxed">
        Failure can be biological — depleted neurochemicals, not a character flaw. Step away from the screen. Do breathwork, walk outside, or sit in silence. You are not allowed back in until the tank is refilled.
      </p>

      <div className="mt-10 brutal-border bg-void text-white p-10 md:p-16 flex flex-col items-center justify-center min-h-[400px]" data-testid="recovery-breath-stage">
        <div
          className={`w-32 h-32 md:w-48 md:h-48 bg-signal transition-all ease-in-out breath-orb ${phase === "inhale" ? "scale-100 opacity-100" : "scale-50 opacity-50"}`}
          style={{ transitionDuration: phase === "inhale" ? "4000ms" : "6000ms" }}
        />
        <div className="mt-8 label-tag text-white/60">{phase === "inhale" ? "INHALE 4" : "EXHALE 6"}</div>
        <div className="mt-2 font-mono text-5xl md:text-7xl font-black tracking-tighter" data-testid="recovery-timer">
          {fmtTime(remaining)}
        </div>
        <div className="mt-3 label-tag text-white/40">NO PHONE // NO SCREENS // FOLLOW THE BREATH</div>
      </div>

      <button
        onClick={onComplete}
        disabled={!done}
        data-testid="recovery-complete-btn"
        className={`mt-8 brutal-border px-6 py-4 font-display text-lg font-black uppercase w-full sm:w-auto transition-colors ${done ? "bg-signal text-white hard-shadow hover:bg-black" : "bg-white text-muted-foreground opacity-50"}`}
      >
        {done ? "TANK REFILLED // RE-ENTER FLOW →" : "WAIT FOR THE TANK TO REFILL"}
      </button>
    </div>
  );
}
