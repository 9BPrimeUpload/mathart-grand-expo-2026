import React from 'react'

function Btn({ onClick, children, variant = 'default', disabled }) {
  const base = 'flex items-center justify-center gap-2 px-5 py-4 rounded-2xl font-semibold text-base transition-all active:scale-95 disabled:opacity-30 disabled:active:scale-100 select-none'
  const styles = {
    default: 'bg-panel border border-grid text-chalk hover:border-teal/50',
    primary: 'bg-amber text-ink hover:brightness-110 shadow-lg shadow-amber/20',
    danger: 'bg-panel border border-grid text-rose hover:border-rose/50'
  }
  return (
    <button onClick={onClick} disabled={disabled} className={`${base} ${styles[variant]}`}>
      {children}
    </button>
  )
}

export default function Controls({ onUndo, onRedo, onClear, onFindMath, onFullscreen, canUndo, canRedo, canFindMath, isFullscreen }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 bg-panel/60 border-t border-grid backdrop-blur">
      <Btn onClick={onUndo} disabled={!canUndo}>
        <span aria-hidden>↶</span> Undo
      </Btn>
      <Btn onClick={onRedo} disabled={!canRedo}>
        <span aria-hidden>↷</span> Redo
      </Btn>
      <Btn onClick={onClear} variant="danger" disabled={!canUndo}>
        <span aria-hidden>✕</span> Clear
      </Btn>
      <div className="flex-1" />
      <Btn onClick={onFindMath} variant="primary" disabled={!canFindMath}>
        ✧ FIND THE MATH
      </Btn>
      <div className="flex-1" />
      <Btn onClick={onFullscreen}>
        {isFullscreen ? '⤢ Exit Fullscreen' : '⤢ Fullscreen'}
      </Btn>
    </div>
  )
}
