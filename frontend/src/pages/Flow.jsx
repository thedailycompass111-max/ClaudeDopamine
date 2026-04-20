import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient, fmtTime } from "../lib/api";
import DeprivationLock from "../components/flow/DeprivationLock";
import PrimingScreen from "../components/flow/PrimingScreen";
import PomodoroScreen from "../components/flow/PomodoroScreen";
import BreakScreen from "../components/flow/BreakScreen";
import TsunamiUnlock from "../components/flow/TsunamiUnlock";
import StrategicRecovery from "../components/flow/StrategicRecovery";

export default function Flow() {
  const navigate = useNavigate();
  const [day, setDay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tsunami, setTsunami] = useState(null); // holds next-task preview during unlock
  const pollRef = useRef(null);

  const fetchDay = useCallback(async () => {
    try {
      const localHour = new Date().getHours();
      const { data } = await apiClient.get(`/day/today?local_hour=${localHour}`);
      setDay(data);
      return data;
    } catch (e) {
      navigate("/dashboard");
    }
  }, [navigate]);

  useEffect(() => {
    (async () => {
      const d = await fetchDay();
      setLoading(false);
      if (!d?.committed) navigate("/plan", { replace: true });
      if (d?.phase === "COMPLETE") navigate("/dashboard", { replace: true });
    })();
  }, [fetchDay, navigate]);

  // Poll every 2s to keep timers in sync with server
  useEffect(() => {
    pollRef.current = setInterval(() => { fetchDay(); }, 2000);
    return () => clearInterval(pollRef.current);
  }, [fetchDay]);

  const advance = async () => {
    try {
      const { data } = await apiClient.post("/day/advance");
      setDay(data);
    } catch (e) {
      // ignore
    }
  };

  const completeTask = async () => {
    // Fire tsunami animation, then complete on server
    const currentIdx = day.current_task_index;
    const nextTask = day.tasks[currentIdx + 1];
    setTsunami({ nextTask, justFinished: day.tasks[currentIdx] });
    setTimeout(async () => {
      const { data } = await apiClient.post("/day/complete-task");
      setDay(data);
      setTsunami(null);
      if (data.phase === "COMPLETE") {
        setTimeout(() => navigate("/dashboard"), 1500);
      }
    }, 3200);
  };

  if (loading || !day) {
    return <div className="min-h-screen flex items-center justify-center label-tag ticker-blink">LOADING PROTOCOL</div>;
  }

  const currentTask = day.tasks?.[day.current_task_index];

  if (tsunami) {
    return <TsunamiUnlock nextTask={tsunami.nextTask} />;
  }

  const phase = day.phase;

  // Strategic Recovery — either actively running OR intercepting before next pomodoro/break
  if (phase === "STRATEGIC_RECOVERY") {
    return <StrategicRecovery day={day} onStarted={fetchDay} onComplete={advance} />;
  }
  if (day.needs_strategic_recovery && (phase === "BREAK" || phase === "POMODORO" || phase === "PRIMING")) {
    return <StrategicRecovery day={day} onStarted={fetchDay} onComplete={advance} />;
  }

  if (phase === "DEPRIVATION") {
    return <DeprivationLock remaining={day.phase_remaining} total={day.phase_duration} onComplete={advance} />;
  }
  if (phase === "PRIMING") {
    return <PrimingScreen task={currentTask} remaining={day.phase_remaining} total={day.phase_duration} onComplete={advance} />;
  }
  if (phase === "POMODORO") {
    return <PomodoroScreen task={currentTask} remaining={day.phase_remaining} total={day.phase_duration} onComplete={advance} onTaskDone={completeTask} taskNumber={day.current_task_index + 1} totalTasks={day.tasks.length} />;
  }
  if (phase === "BREAK") {
    return <BreakScreen task={currentTask} remaining={day.phase_remaining} total={day.phase_duration} onComplete={advance} onTaskDone={completeTask} />;
  }
  if (phase === "COMPLETE") {
    return (
      <div className="min-h-screen bg-signal text-white flex flex-col items-center justify-center p-8" data-testid="day-complete">
        <div className="label-tag mb-4">DAY COMPLETE</div>
        <h1 className="font-display text-6xl md:text-8xl font-black uppercase text-center leading-[0.9]">
          ALL 3.<br/>DOWN.
        </h1>
        <div className="mt-8 font-mono">Returning to dashboard...</div>
      </div>
    );
  }
  return <div className="min-h-screen flex items-center justify-center label-tag">UNKNOWN PHASE: {phase}</div>;
}
