import React, { useState } from 'react'
import { EXAMPLES } from '../engine/examples.js'

const LABELS = {
  line: 'Line',
  circle: 'Circle',
  parabola: 'Parabola',
  sine: 'Sine wave',
  spiral: 'Spiral',
  flower: 'Flower',
  heart: 'Heart',
  squiggle: 'Squiggle'
}

export default function ExamplePicker({ onPick }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="absolute top-4 left-4 z-10">
      <button
        onClick={() => setOpen(o => !o)}
        className="px-4 py-2.5 rounded-xl bg-panel/80 border border-grid text-sm font-medium text-chalk/80 backdrop-blur hover:border-teal/40"
      >
        ✎ Try an example {open ? '▲' : '▼'}
      </button>
      {open && (
        <div className="mt-2 grid grid-cols-2 gap-2 p-2 rounded-xl bg-panel/90 border border-grid backdrop-blur animate-fadein w-64">
          {Object.keys(EXAMPLES).map(key => (
            <button
              key={key}
              onClick={() => { onPick(EXAMPLES[key]()); setOpen(false) }}
              className="px-3 py-2.5 rounded-lg bg-ink/60 border border-grid text-sm text-chalk/90 hover:border-amber/50 hover:text-amber transition-colors"
            >
              {LABELS[key]}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
