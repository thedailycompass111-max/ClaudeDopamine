import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fmtTime } from "../../lib/api";

export default function PomodoroScreen({ task, remaining, total, onComplete, onTaskDone, taskNumber, totalTasks }) {
  const navigate = useNavigate();
  useEffect(() => {
    if (remaining <= 0) onComplete();
  }, [remaining, onComplete]);

  const pct = total > 0 ? ((total - remaining) / total) * 100 : 0;

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col" data-testid="pomodoro-screen">
      <div className="border-b-2 border-black flex justify-between items-center px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="w-3 h-3 bg-signal" />
          <span className="label-tag">PHASE 04 // EXECUTION</span>
        </div>
        <span className="label-tag">TASK {taskNumber} / {totalTasks}</span>
      </div>

      <div className="px-6 md:px-12 py-8 border-b-2 border-black">
        <div className="label-tag text-signal mb-3">ACTIVE TASK // ABSOLUTE PRESENCE</div>
        <div className="font-display text-3xl md:text-5xl font-black uppercase leading-[0.95] tracking-tight" data-testid="pomodoro-task-text">
          {task?.text}
        </div>
        <div className="label-tag mt-3 text-muted-foreground">
          {task?.energy} ENERGY // TASKS {taskNumber < totalTasks ? `${taskNumber+1}–${totalTasks}` : ""} {taskNumber < totalTasks ? "REMAIN LOCKED" : ""}
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center px-6">
        <div className="text-center">
          <div className="label-tag text-muted-foreground mb-4">FOCUS BLOCK</div>
          <div className="font-mono font-black tracking-tighter text-[22vw] md:text-[14vw] leading-none" data-testid="pomodoro-timer">
            {fmtTime(remaining)}
          </div>
          <div className="mt-6 label-tag">25:00 BLOCK // NO TABS // NO PHONE</div>
        </div>
      </div>

      <div className="border-t-2 border-black">
        <div className="h-3 bg-white relative">
          <div className="h-full bg-black transition-all" style={{ width: `${pct}%` }} />
        </div>
        <div className="px-6 md:px-12 py-4 flex flex-col sm:flex-row gap-3 justify-between items-stretch sm:items-center">
          <div className="label-tag text-muted-foreground">
            Finish early? Mark the task complete to trigger the tsunami.
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <button
              onClick={() => navigate("/diagnostic", { state: { taskText: task?.text } })}
              data-testid="stuck-btn"
              className="brutal-border bg-white text-black px-6 py-3 font-display text-lg font-black uppercase hover:bg-signal hover:text-white hover:border-signal transition-colors hard-shadow-sm"
            >
              STUCK? → DIAGNOSE
            </button>
            <button
              onClick={onTaskDone}
              data-testid="task-done-btn"
              className="brutal-border bg-black text-white px-6 py-3 font-display text-lg font-black uppercase hover:bg-signal transition-colors hard-shadow-sm"
            >
              MARK TASK DONE →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
