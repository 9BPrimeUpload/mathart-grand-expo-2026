import React, { useEffect, useState } from 'react'
import { ANALYSIS_STAGES } from '../engine/modelSelector.js'

export default function AnalysisOverlay({ active, onComplete }) {
  const [stage, setStage] = useState(0)

  useEffect(() => {
    if (!active) { setStage(0); return }
    setStage(0)
    let i = 0
    const interval = setInterval(() => {
      i++
      if (i >= ANALYSIS_STAGES.length) {
        clearInterval(interval)
        onComplete?.()
        return
      }
      setStage(i)
    }, 220)
    return () => clearInterval(interval)
  }, [active]) // eslint-disable-line

  if (!active) return null

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-ink/80 backdrop-blur-sm animate-fadein">
      <div className="w-full max-w-md px-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-3 h-3 rounded-full bg-amber animate-pulse" />
          <span className="text-sm uppercase tracking-widest text-chalk/50 font-mono">Analyzing</span>
        </div>
        <ul className="space-y-2 font-mono text-sm">
          {ANALYSIS_STAGES.map((s, i) => (
            <li
              key={s}
              className={`transition-all duration-300 ${
                i < stage ? 'text-teal/70' : i === stage ? 'text-amber' : 'text-chalk/20'
              }`}
            >
              {i < stage ? '✓ ' : i === stage ? '› ' : '  '}{s}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
