import React, { useState } from 'react'
import Equation from './Equation.jsx'
import { toLatex, toDesmosText, TYPE_LABELS, isApproximate } from '../engine/equationFormat.js'
import { complexityScore } from '../engine/similarity.js'

function SimilarityBar({ value }) {
  const color = value >= 97 ? 'bg-teal' : value >= 85 ? 'bg-amber' : 'bg-rose'
  return (
    <div className="w-full h-2.5 rounded-full bg-grid/60 overflow-hidden">
      <div className={`h-full ${color} transition-all duration-700 ease-out`} style={{ width: `${value}%` }} />
    </div>
  )
}

function ComponentCard({ comp, index, multi, strokeCount }) {
  const model = comp.model
  const [showHow, setShowHow] = useState(false)
  const [copyState, setCopyState] = useState('Copy')

  if (!model) {
    return (
      <div className="p-5 rounded-2xl bg-panel border border-grid">
        <p className="text-chalk/50 text-sm">Not enough points to analyze this stroke yet.</p>
      </div>
    )
  }

  const latex = toLatex(model)
  const label = TYPE_LABELS[model.type] || model.type
  const approx = isApproximate(model)
  const complexity = complexityScore(model)
  const status = comp.processed.closed ? 'CLOSED STROKE' : 'OPEN STROKE'
  const candidateLabel = candidate => {
    if (candidate.ineligible) return `${candidate.label}: NOT ELIGIBLE - ${candidate.reason}`
    if (candidate.type === 'fourier') return `${candidate.label}: ${candidate.score.toFixed(1)}% (complexity ${candidate.complexity}/10)`
    return `${candidate.label[0].toUpperCase()}${candidate.label.slice(1)}: ${candidate.score.toFixed(1)}% (complexity ${candidate.complexity}/10)`
  }

  async function copyEquation() {
    const text = toDesmosText([comp])
    if (!text) return
    try {
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(text)
          setCopyState('Copied')
          window.setTimeout(() => setCopyState('Copy'), 1800)
          return
        } catch {
          // Fall through to the legacy copy path when permissions are denied.
        }
      }
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const copied = document.execCommand('copy')
      textarea.remove()
      if (!copied) throw new Error('Clipboard copy was rejected')
      setCopyState('Copied')
      window.setTimeout(() => setCopyState('Copy'), 1800)
    } catch {
      setCopyState('Copy failed')
    }
  }

  return (
    <div className="p-5 rounded-2xl bg-panel border border-grid space-y-4 animate-fadein">
      {multi && (
        <div className="text-xs uppercase tracking-widest text-teal/70 font-mono">Component {index + 1}</div>
      )}

      <div className="space-y-1 text-xs font-mono text-chalk/55">
        <div className="text-teal/80 tracking-widest">{status}</div>
        <div>Stroke length: {comp.processed.perimeter.toFixed(1)} &middot; Raw points: {comp.processed.pointCount ?? comp.processed.original?.length ?? comp.processed.resampled.length}</div>
        <div>Simplified points: {comp.processed.simplifiedPointCount ?? comp.processed.resampled.length} &middot; Reconstruction points: {model.reconstruction.length}</div>
      </div>

      <div className="rounded-xl bg-ink/50 border border-grid px-4 py-4 text-chalk">
        <div className="flex justify-end mb-3">
          <button
            onClick={copyEquation}
            className="px-3 py-1.5 rounded-lg bg-teal/10 border border-teal/40 text-xs font-semibold text-teal hover:bg-teal/20 transition-colors"
          >
            {copyState}
          </button>
        </div>
        <Equation latex={latex} size="large" />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-chalk/70">{label}</span>
        {approx && (
          <span className="text-[11px] px-2 py-1 rounded-full bg-amber/10 text-amber border border-amber/30 font-mono">
            Mathematical approximation
          </span>
        )}
        {model.terms && (
          <span className="text-[11px] px-2 py-1 rounded-full bg-teal/10 text-teal border border-teal/30 font-mono">
            {model.terms} Fourier terms
          </span>
        )}
        {model.type === 'bezier' && (
          <span className="text-[11px] px-2 py-1 rounded-full bg-teal/10 text-teal border border-teal/30 font-mono">
            {model.params.segments.length} Bezier segments
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-sm">
          <span className="text-chalk/50">Similarity</span>
          <span className="font-mono font-semibold text-chalk">{model.similarity.toFixed(1)}%</span>
        </div>
        <SimilarityBar value={model.similarity} />
      </div>

      {import.meta.env.DEV && (
        <details className="rounded-xl bg-ink/40 border border-grid px-4 py-3 text-xs font-mono text-chalk/60">
          <summary className="cursor-pointer text-chalk/50">Development diagnostics</summary>
          <div className="pt-3 space-y-1">
            <div>Stroke count: {strokeCount}</div>
            <div>Point count: {comp.processed.pointCount ?? comp.processed.original?.length ?? 0}</div>
            <div>Simplified point count: {comp.processed.simplifiedPointCount ?? comp.processed.resampled.length}</div>
            <div>Closed/open: {comp.processed.closed ? 'closed' : 'open'}</div>
            <div>Shape classification: {comp.processed.geometry?.classification || comp.processed.geometry?.shape || 'measured geometry'}</div>
            <div>Closure ratio: {comp.processed.geometry?.closureRatio?.toFixed(3) ?? '--'}</div>
            <div>Smoothness: {comp.processed.geometry?.smoothness?.toFixed(3) ?? '--'}</div>
            <div>Corner fraction: {comp.processed.geometry?.sharpFraction?.toFixed(3) ?? '--'}</div>
            <div>Self-intersections: {comp.processed.geometry?.selfIntersectionCount ?? 0}</div>
            <div>Selected model: {model.type}</div>
            <div>Segment count: {model.params?.segments?.length ?? 1}</div>
            <div>Similarity: {model.similarity.toFixed(2)}%</div>
            <div>Validation error: {model.validation?.validationError?.toFixed(4) ?? '--'}</div>
            <div>Complexity penalty: {model.validation?.complexityPenalty?.toFixed(2) ?? '--'}</div>
            <div>Parameters: {model.validation?.parameterCount ?? '--'}</div>
            <div>Desmos export: {model.exportValidation?.valid ? 'valid' : 'needs review'}</div>
          </div>
        </details>
      )}

      <div className="flex items-center justify-between text-sm">
        <span className="text-chalk/50">Complexity</span>
        <span className="font-mono font-semibold text-chalk">{complexity}/10</span>
      </div>

      <p className="text-sm text-chalk/60 leading-relaxed">{model.explanation}</p>

      <div className="rounded-xl bg-ink/40 border border-grid px-4 py-3 space-y-1">
        <div className="text-[11px] uppercase tracking-widest text-chalk/40 mb-2">Candidate diagnostics</div>
        {comp.diagnostics.map((candidate, candidateIndex) => (
          <div key={`${candidate.type}-${candidate.terms || candidateIndex}`} className="text-xs font-mono text-chalk/60">
            {candidate.label}: {candidate.score.toFixed(1)}% | validation {candidate.validationError?.toFixed(3) ?? '--'} | complexity {candidate.complexity}
          </div>
        ))}
        <div className="text-xs font-mono text-teal pt-1">Selected: {label}</div>
      </div>

      <button
        onClick={() => setShowHow(s => !s)}
        className="w-full py-3 rounded-xl bg-ink/60 border border-grid text-sm font-semibold text-teal hover:border-teal/50 transition-colors"
      >
        {showHow ? 'Hide reasoning ▲' : 'HOW DID YOU KNOW? ▼'}
      </button>
      {showHow && (
        <div className="p-4 rounded-xl bg-ink/40 border border-grid text-sm text-chalk/70 leading-relaxed animate-fadein">
          {model.explanation} The engine fits many candidate equations against your actual points, measures how
          closely each reconstructed curve follows the drawing, and keeps the simplest one that clears the
          accuracy target -- or the most expressive one it could find, for very complex artwork.
        </div>
      )}
    </div>
  )
}

export default function ResultPanel({ components, overallSimilarity, hasDrawing }) {
  if (!components || !components.length) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-center px-8 py-16">
        <div className="text-5xl mb-4 opacity-40">∑</div>
        <h3 className="font-display text-xl text-chalk/70 mb-2">Mathematics found here</h3>
        <p className="text-sm text-chalk/40 max-w-xs leading-relaxed">
          {hasDrawing
            ? 'Press FIND THE MATH to analyze your artwork.'
            : 'Draw anything on the left — a squiggle, a flower, a spiral — and discover the equation hidden inside it.'}
        </p>
      </div>
    )
  }

  return (
    <div className="h-full overflow-y-auto scrollbar-thin px-5 py-6 space-y-5">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] text-teal/60 font-mono mb-1">Mathematics Found</div>
        <h2 className="font-display text-2xl text-chalk">Analysis complete</h2>
        <div className="text-xs font-mono text-chalk/50 mt-2">Final rendered reconstruction: {overallSimilarity?.toFixed(1)}%</div>
      </div>
      {components.map((comp, i) => (
        <ComponentCard key={i} comp={comp} index={i} multi={components.length > 1} strokeCount={components.length} />
      ))}
    </div>
  )
}
