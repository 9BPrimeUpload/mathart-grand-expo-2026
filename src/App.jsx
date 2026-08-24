import React, { useState, useCallback, useRef, useEffect } from 'react'
import DrawingCanvas from './components/DrawingCanvas.jsx'
import Controls from './components/Controls.jsx'
import ResultPanel from './components/ResultPanel.jsx'
import AnalysisOverlay from './components/AnalysisOverlay.jsx'
import ExamplePicker from './components/ExamplePicker.jsx'
import TestPage from './components/TestPage.jsx'
import { OUTPUT_KEY } from './components/TestPage.jsx'
import { analyzeStrokes } from './engine/modelSelector.js'

export default function App() {
  const [hasEntered, setHasEntered] = useState(false)
  const [isStartDark, setIsStartDark] = useState(false)
  const [strokes, setStrokes] = useState([])       // committed strokes: array of point arrays
  const [redoStack, setRedoStack] = useState([])
  const [activeStroke, setActiveStroke] = useState(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [components, setComponents] = useState(null)
  const [overallSimilarity, setOverallSimilarity] = useState(null)
  const [showReconstruction, setShowReconstruction] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const rootRef = useRef(null)
  const isTestRoute = window.location.pathname === '/test'

  useEffect(() => {
    if (!components?.length) return
    sessionStorage.setItem(OUTPUT_KEY, JSON.stringify({ components, similarity: overallSimilarity }))
  }, [components, overallSimilarity])

  const handlePointerStroke = useCallback((phase, pts) => {
    if (phase === 'start' || phase === 'move') {
      setActiveStroke([...pts])
    } else if (phase === 'end') {
      if (pts.length > 1) {
        setStrokes(s => [...s, pts])
        setRedoStack([])
        setComponents(null)
        setOverallSimilarity(null)
        setShowReconstruction(false)
      }
      setActiveStroke(null)
    }
  }, [])

  const handleUndo = useCallback(() => {
    setStrokes(s => {
      if (!s.length) return s
      const next = s.slice(0, -1)
      setRedoStack(r => [...r, s[s.length - 1]])
      return next
    })
    setComponents(null)
    setOverallSimilarity(null)
    setShowReconstruction(false)
  }, [])

  const handleRedo = useCallback(() => {
    setRedoStack(r => {
      if (!r.length) return r
      const stroke = r[r.length - 1]
      setStrokes(s => [...s, stroke])
      return r.slice(0, -1)
    })
    setComponents(null)
    setOverallSimilarity(null)
    setShowReconstruction(false)
  }, [])

  const handleClear = useCallback(() => {
    setStrokes([])
    setRedoStack([])
    setComponents(null)
    setOverallSimilarity(null)
    setShowReconstruction(false)
  }, [])

  const handleFindMath = useCallback(() => {
    if (!strokes.length) return
    setShowReconstruction(false)
    setComponents(null)
    setOverallSimilarity(null)
    setAnalyzing(true)
  }, [strokes])

  const handleAnalysisComplete = useCallback(() => {
    // run the real analysis now (fast enough to run synchronously after the
    // staged animation, so the animation reflects genuine work being queued)
    const result = analyzeStrokes(strokes)
    setComponents(result.components)
    setOverallSimilarity(result.similarity)
    setAnalyzing(false)
    setShowReconstruction(true)
  }, [strokes])

  const handleExample = useCallback((strokeArrays) => {
    setStrokes(strokeArrays)
    setRedoStack([])
    setComponents(null)
    setOverallSimilarity(null)
    setShowReconstruction(false)
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      rootRef.current?.requestFullscreen?.()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen?.()
      setIsFullscreen(false)
    }
  }, [])

  if (isTestRoute) {
    return <TestPage components={components} overallSimilarity={overallSimilarity} />
  }

  if (!hasEntered) {
    return (
      <main className={`start-page${isStartDark ? ' start-page--dark' : ''}`}>
        <button
          className="start-page__theme-toggle"
          type="button"
          aria-pressed={isStartDark}
          onClick={() => setIsStartDark(value => !value)}
        >
          {isStartDark ? 'Light mode' : 'Dark mode'}
        </button>
        <div className="start-page__rule" aria-hidden="true" />
        <section className="start-page__content" aria-labelledby="welcome-title">
          <img className="start-page__logo" src="/download.png" alt="Union Christian Public School logo" />
          <p className="start-page__department">Maths Department</p>
          <h1 id="welcome-title" className="start-page__school">Union Christian<br />Public School</h1>
          <div className="start-page__divider" aria-hidden="true" />
          <p className="start-page__expo">Grand Expo <span>2026</span></p>
          <button className="start-page__button" type="button" onClick={() => setHasEntered(true)}>
            Jump in! <span aria-hidden="true">-&gt;</span>
          </button>
        </section>
        <p className="start-page__corner" aria-hidden="true">MATH / ART / DISCOVERY</p>
      </main>
    )
  }

  return (
    <div ref={rootRef} className="h-screen w-screen flex flex-col bg-ink overflow-hidden">
      <header className="px-6 py-4 border-b border-grid flex items-center justify-between shrink-0">
        <div>
          <h1 className="font-display text-2xl md:text-3xl tracking-tight text-chalk">
            Mathematics Is <span className="text-amber">Everywhere</span>
          </h1>
          <p className="text-xs md:text-sm text-chalk/40 font-mono mt-0.5">
            Draw anything — the computer finds the equation hidden inside it.
          </p>
        </div>
        <a href="/test" className="hidden lg:block text-xs font-mono text-chalk/40 hover:text-teal transition-colors">
          /test
        </a>
      </header>

      <main className="flex-1 flex flex-col md:flex-row min-h-0">
        <section className="relative flex-1 md:w-3/5 min-h-[45vh] md:min-h-0 border-b md:border-b-0 md:border-r border-grid">
          <ExamplePicker onPick={handleExample} />
          <DrawingCanvas
            strokes={strokes}
            activeStroke={activeStroke}
            onPointerStroke={handlePointerStroke}
            showReconstruction={showReconstruction}
            components={components}
          />
          <AnalysisOverlay active={analyzing} onComplete={handleAnalysisComplete} />
        </section>

        <aside className="md:w-2/5 min-h-0 flex-1 md:flex-none bg-panel/40">
          <ResultPanel components={showReconstruction ? components : null} overallSimilarity={overallSimilarity} hasDrawing={strokes.length > 0} />
        </aside>
      </main>

      <Controls
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClear={handleClear}
        onFindMath={handleFindMath}
        onFullscreen={toggleFullscreen}
        canUndo={strokes.length > 0}
        canRedo={redoStack.length > 0}
        canFindMath={strokes.length > 0 && !analyzing}
        isFullscreen={isFullscreen}
      />
    </div>
  )
}
