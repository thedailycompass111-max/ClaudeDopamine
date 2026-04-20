import { useEffect, useState } from 'react'
import { useTimer } from '../hooks/useTimer'
import { useAppState } from '../hooks/useAppState'

interface Props {
  onComplete: () => void
}

const PRIMING_SECONDS = 2 * 60

export default function PrimingScreen({ onComplete }: Props) {
  const { state, setPhase } = useAppState()
  const [aiText, setAiText] = useState<string>('')
  const [aiLoading, setAiLoading] = useState(true)

  const { minutes, seconds, running, progress, start } = useTimer(
    PRIMING_SECONDS,
    () => {
      setPhase('POMODORO')
      onComplete()
    },
  )

  const task = state.tasks[state.currentTaskIndex]

  useEffect(() => {
    start()
  }, [start])

  useEffect(() => {
    if (!task) return
    setAiLoading(true)
    fetch('/api/prime', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: task.title, energy: task.energy }),
    })
      .then(r => r.json())
      .then(data => setAiText(data.text || ''))
      .catch(() => setAiText(''))
      .finally(() => setAiLoading(false))
  }, [task?.title, task?.energy])

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-[#E8392A]" />
          <span className="font-mono text-xs tracking-widest uppercase text-gray-400">
            PHASE 03 // PRIMING
          </span>
        </div>
        <span className="font-mono text-xs tracking-widest uppercase text-gray-600">
          {running ? 'ACTIVE' : 'STANDBY'}
        </span>
      </div>

      {/* Main */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="font-mono text-xs tracking-widest uppercase text-gray-500 mb-16">
          ARTIFICIAL SPARK // LOADING DOPAMINE...
        </p>

        {/* Timer */}
        <div className="font-black text-[12rem] leading-none tracking-tight tabular-nums select-none">
          <span>{minutes}</span>
          <span className="text-[#E8392A] mx-2">:</span>
          <span>{seconds}</span>
        </div>

        <div className="mt-12 mb-4">
          <p className="text-3xl font-black tracking-wider">
            CLOSE YOUR EYES.{' '}
            <span className="text-[#E8392A]">VISUALIZE.</span>
          </p>
        </div>

        <p className="font-mono text-xs tracking-wide text-gray-400 max-w-sm leading-relaxed mt-4">
          Dopamine fires on anticipation — load it now, before the work begins.
        </p>

        {/* Task + AI visualization */}
        <div className="mt-10 border border-gray-700 px-8 py-6 max-w-md w-full text-left">
          <p className="font-mono text-[0.65rem] tracking-widest text-[#E8392A] mb-2 uppercase">
            YOUR TARGET
          </p>
          {task && (
            <p className="text-white font-black text-sm tracking-wide uppercase mb-4">
              {task.title}
            </p>
          )}

          <div className="border-t border-gray-700 pt-4">
            <p className="font-mono text-[0.65rem] tracking-widest text-gray-500 uppercase mb-3">
              // AI VISUALIZATION
            </p>
            {aiLoading ? (
              <div className="flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-[#E8392A] rounded-full animate-pulse" />
                <div className="w-1.5 h-1.5 bg-[#E8392A] rounded-full animate-pulse delay-150" />
                <div className="w-1.5 h-1.5 bg-[#E8392A] rounded-full animate-pulse delay-300" />
                <span className="font-mono text-xs text-gray-600 ml-1">GENERATING...</span>
              </div>
            ) : aiText ? (
              <p className="text-gray-200 text-sm leading-relaxed italic">"{aiText}"</p>
            ) : (
              <p className="font-mono text-xs text-gray-600">
                See yourself executing this task. Feel the clarity arriving. The satisfaction of done.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="px-6 pb-8">
        <div className="flex items-center justify-between mb-2">
          <span className="font-mono text-xs text-gray-600 tracking-widest uppercase">
            PRIMING SEQUENCE
          </span>
          <span className="font-mono text-xs text-gray-600 tracking-widest uppercase">
            {Math.round(progress * 100)}%
          </span>
        </div>
        <div className="h-1 bg-gray-800 w-full">
          <div
            className="h-full bg-[#E8392A] transition-all duration-1000"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </div>
    </div>
  )
}
