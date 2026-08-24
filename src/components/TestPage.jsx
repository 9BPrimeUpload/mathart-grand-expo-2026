import React, { useEffect, useState } from 'react'
import DrawingCanvas from './DrawingCanvas.jsx'

const OUTPUT_KEY = 'mathart:last-analysis'

function readStoredOutput() {
  try {
    const stored = sessionStorage.getItem(OUTPUT_KEY)
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

export { OUTPUT_KEY }

export default function TestPage({ components, overallSimilarity }) {
  const [storedOutput, setStoredOutput] = useState(null)

  useEffect(() => {
    setStoredOutput(readStoredOutput())
  }, [components, overallSimilarity])

  const outputComponents = components?.length ? components : storedOutput?.components
  const outputSimilarity = overallSimilarity ?? storedOutput?.similarity

  return (
    <div className="h-screen w-screen flex flex-col bg-ink overflow-hidden">
      <header className="px-6 py-4 border-b border-grid flex items-center justify-between shrink-0">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-amber/70 font-mono mb-1">Test route</div>
          <h1 className="font-display text-2xl text-chalk">Main output graph</h1>
        </div>
        <a href="/" className="text-sm font-mono text-teal hover:text-chalk transition-colors">Back to drawing</a>
      </header>

      <main className="flex-1 min-h-0 flex flex-col md:flex-row">
        <section className="relative flex-1 min-h-[55vh] md:min-h-0 border-b md:border-b-0 md:border-r border-grid">
          {outputComponents?.length ? (
            <DrawingCanvas
              strokes={[]}
              activeStroke={null}
              onPointerStroke={() => {}}
              showReconstruction
              components={outputComponents}
            />
          ) : (
            <div className="h-full flex items-center justify-center px-8 text-center text-chalk/50 font-mono text-sm">
              Analyze a drawing on the main page first.
            </div>
          )}
        </section>

        <aside className="md:w-80 p-6 overflow-y-auto bg-panel/40">
          <div className="text-xs uppercase tracking-[0.2em] text-teal/60 font-mono mb-2">Captured output</div>
          <div className="text-3xl font-display text-chalk">
            {outputSimilarity == null ? '--' : `${outputSimilarity.toFixed(1)}%`}
          </div>
          <div className="mt-6 space-y-3">
            {(outputComponents || []).map((component, index) => (
              <div key={index} className="p-3 rounded-xl border border-grid bg-panel">
                <div className="text-xs text-chalk/50 font-mono">Component {index + 1}</div>
                <div className="mt-1 text-sm text-teal font-mono">
                  {component.model?.type || 'unresolved'}
                  {component.model?.terms ? ` / ${component.model.terms} terms` : ''}
                </div>
                <div className="mt-1 text-xs text-chalk/50 font-mono">
                  {component.model?.similarity?.toFixed(1) || '--'}% similarity
                </div>
              </div>
            ))}
          </div>
        </aside>
      </main>
    </div>
  )
}
