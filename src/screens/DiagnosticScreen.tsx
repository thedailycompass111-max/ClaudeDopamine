import { useState } from 'react'
import { useAppState } from '../hooks/useAppState'

interface Props {
  onResume: () => void
  onBack: () => void
}

export default function DiagnosticScreen({ onResume, onBack }: Props) {
  const { state } = useAppState()
  const [reflection, setReflection] = useState('')
  const [step, setStep] = useState<'observe' | 'breathe' | 'ready'>('observe')
  const [aiOverride, setAiOverride] = useState('')
  const [aiLoading, setAiLoading] = useState(false)
  const task = state.tasks[state.currentTaskIndex]

  async function handleLogReflection() {
    setStep('breathe')
    if (!task || !reflection.trim()) return
    setAiLoading(true)
    try {
      const r = await fetch('/api/diagnostic', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: task.title, reflection }),
      })
      const data = await r.json()
      setAiOverride(data.text || '')
    } catch {
      setAiOverride('')
    } finally {
      setAiLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#EDECEA] flex flex-col">
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 border-b border-[#d0cece]">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 bg-[#E8392A]" />
          <span className="font-mono text-xs tracking-widest uppercase">
            PHASE 06 // DIAGNOSTIC
          </span>
        </div>
        <button
          onClick={onBack}
          className="font-mono text-xs tracking-widest text-gray-400 uppercase hover:text-black cursor-pointer"
        >
          ← ABORT DIAGNOSTIC
        </button>
      </nav>

      <div className="flex-1 max-w-xl mx-auto w-full px-6 py-10">
        <p className="label-red mb-3">SYSTEM DIAGNOSTIC // STRATEGIC RECOVERY</p>
        <h1 className="text-4xl font-black mb-2">YOU HIT A</h1>
        <h1 className="text-4xl font-black text-[#E8392A] mb-6">RESISTANCE WALL.</h1>

        <p className="text-sm text-gray-600 font-mono leading-relaxed mb-8">
          Flow states require massive neurotransmitters. Running dry is not failure —
          it is physics. Observe the block without judgment. Then refill and return.
        </p>

        {task && (
          <div className="bg-black text-white px-5 py-4 mb-8">
            <p className="font-mono text-[0.65rem] tracking-widest text-gray-400 uppercase mb-1">
              BLOCKED TASK
            </p>
            <p className="font-bold text-sm uppercase">{task.title}</p>
          </div>
        )}

        {step === 'observe' && (
          <>
            <p className="label mb-3">STEP 1 // OBSERVE WITHOUT JUDGMENT</p>
            <p className="text-sm text-gray-600 mb-4">
              Why are you avoiding or anxious about this task? Write it down objectively.
              No self-criticism — just observation.
            </p>
            <textarea
              value={reflection}
              onChange={e => setReflection(e.target.value)}
              placeholder="I'm avoiding this because..."
              className="w-full h-32 border border-gray-400 bg-transparent p-4 text-sm font-mono focus:outline-none focus:border-black resize-none placeholder-gray-400"
            />
            <button
              onClick={handleLogReflection}
              disabled={reflection.trim().length < 5}
              className={`mt-4 w-full py-4 font-black text-sm tracking-widest uppercase cursor-pointer transition-all ${
                reflection.trim().length >= 5
                  ? 'bg-black text-white hover:bg-gray-900'
                  : 'bg-gray-200 text-gray-400 cursor-not-allowed'
              }`}
            >
              LOGGED → PROCEED TO RECOVERY
            </button>
          </>
        )}

        {step === 'breathe' && (
          <>
            {/* AI Override */}
            <div className="border border-[#E8392A] p-5 mb-6">
              <p className="label-red mb-2">// AI OVERRIDE SENTENCE</p>
              {aiLoading ? (
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 bg-[#E8392A] rounded-full animate-pulse" />
                  <div className="w-1.5 h-1.5 bg-[#E8392A] rounded-full animate-pulse" />
                  <div className="w-1.5 h-1.5 bg-[#E8392A] rounded-full animate-pulse" />
                  <span className="font-mono text-xs text-gray-500 ml-1">GENERATING...</span>
                </div>
              ) : aiOverride ? (
                <p className="text-black font-bold text-base italic">"{aiOverride}"</p>
              ) : (
                <p className="text-gray-600 text-sm italic">
                  "The resistance you feel is proof the task matters. Start ugly."
                </p>
              )}
            </div>

            <p className="label mb-3">STEP 2 // NEUROCHEMICAL REFILL</p>
            <div className="border border-[#d0cece] p-5 space-y-4 mb-6">
              <p className="text-sm text-gray-700 font-bold">Do ONE of these for 5 minutes:</p>
              {[
                '4-7-8 breathing: inhale 4s, hold 7s, exhale 8s',
                'Walk slowly — no phone, no destination',
                'Sit in complete silence. Eyes closed.',
                'Stretch slowly. No music.',
              ].map((item, i) => (
                <div key={i} className="flex gap-3">
                  <span className="text-[#E8392A] font-mono text-sm shrink-0">→</span>
                  <p className="text-sm text-gray-700">{item}</p>
                </div>
              ))}
            </div>
            <button
              onClick={() => setStep('ready')}
              className="w-full py-4 bg-black text-white font-black text-sm tracking-widest uppercase hover:bg-gray-900 cursor-pointer transition-all"
            >
              RECOVERY COMPLETE →
            </button>
          </>
        )}

        {step === 'ready' && (
          <>
            <p className="label mb-3">STEP 3 // RELAUNCH</p>
            <p className="text-sm text-gray-600 mb-6">
              Your tank is refilled. Return with full presence. The task hasn't changed —
              but your neurochemistry has.
            </p>
            <button
              onClick={onResume}
              className="w-full py-5 bg-[#E8392A] text-white font-black text-base tracking-widest uppercase hover:bg-red-700 cursor-pointer transition-all"
            >
              RESUME EXECUTION →
            </button>
          </>
        )}
      </div>
    </div>
  )
}
