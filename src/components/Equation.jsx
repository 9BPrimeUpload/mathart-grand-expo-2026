import React, { useEffect, useRef } from 'react'
import katex from 'katex'

export default function Equation({ latex, size = 'normal' }) {
  const ref = useRef(null)

  useEffect(() => {
    if (!ref.current) return
    try {
      katex.render(latex || '', ref.current, {
        throwOnError: false,
        displayMode: true
      })
    } catch (e) {
      if (ref.current) ref.current.textContent = latex
    }
  }, [latex])

  return (
    <div
      ref={ref}
      className={`overflow-x-auto scrollbar-thin ${size === 'large' ? 'text-lg' : ''}`}
    />
  )
}
