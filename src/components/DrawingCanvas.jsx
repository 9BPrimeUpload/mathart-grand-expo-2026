import React, { useRef, useEffect, useCallback, useState } from 'react'

// Coordinate transform helpers: screen pixels <-> mathematical coordinates.
// Math space: origin at canvas centre (adjustable via pan), y increases upward.
function screenToMath(sx, sy, view) {
  return {
    x: (sx - view.originX) / view.scale,
    y: -(sy - view.originY) / view.scale
  }
}
function mathToScreen(x, y, view) {
  return {
    x: x * view.scale + view.originX,
    y: -y * view.scale + view.originY
  }
}

export default function DrawingCanvas({
  strokes,
  activeStroke,
  onPointerStroke,
  reconstruction, // array of {x,y} in math space, or array of components each with reconstruction
  showReconstruction,
  components
}) {
  const canvasRef = useRef(null)
  const containerRef = useRef(null)
  const [view, setView] = useState({ originX: 0, originY: 0, scale: 28 })
  const drawing = useRef(false)
  const currentPts = useRef([])
  const animProgress = useRef(0)
  const rafRef = useRef(null)

  const resize = useCallback(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const rect = container.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    canvas.width = rect.width * dpr
    canvas.height = rect.height * dpr
    canvas.style.width = rect.width + 'px'
    canvas.style.height = rect.height + 'px'
    const ctx = canvas.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    setView(v => ({ ...v, originX: rect.width / 2, originY: rect.height / 2 }))
  }, [])

  useEffect(() => {
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [resize])

  // reset the reveal animation whenever a new reconstruction arrives
  useEffect(() => {
    animProgress.current = 0
  }, [components])

  const draw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, rect.width, rect.height)

    drawGrid(ctx, rect, view)

    // completed strokes
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    for (const stroke of strokes) {
      drawStrokePath(ctx, stroke, view, '#E8ECF6', 3)
    }
    // active in-progress stroke
    if (activeStroke && activeStroke.length) {
      drawStrokePath(ctx, activeStroke, view, '#3FD6C7', 3)
    }

    // reconstruction overlay (animated reveal)
    if (showReconstruction && components && components.length) {
      const colors = ['#F2B705', '#E8546A', '#3FD6C7', '#9B8CFF', '#67D07A']
      animProgress.current = Math.min(1, animProgress.current + 0.02)
      components.forEach((comp, i) => {
        const recon = comp?.model?.reconstruction
        if (!recon || !recon.length) return
        const count = Math.max(2, Math.round(recon.length * animProgress.current))
        drawStrokePath(ctx, recon.slice(0, count), view, colors[i % colors.length], 3.5, true)
      })
      if (animProgress.current < 1) {
        rafRef.current = requestAnimationFrame(draw)
      }
    }
  }, [strokes, activeStroke, view, showReconstruction, components])

  useEffect(() => {
    draw()
    return () => rafRef.current && cancelAnimationFrame(rafRef.current)
  }, [draw])

  // kick the animation loop whenever reconstruction becomes visible
  useEffect(() => {
    if (showReconstruction) {
      animProgress.current = 0
      rafRef.current = requestAnimationFrame(draw)
    }
    return () => rafRef.current && cancelAnimationFrame(rafRef.current)
  }, [showReconstruction]) // eslint-disable-line

  function handlePointerDown(e) {
    e.target.setPointerCapture?.(e.pointerId)
    drawing.current = true
    const rect = canvasRef.current.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    currentPts.current = [screenToMath(sx, sy, view)]
    onPointerStroke('start', currentPts.current)
  }

  function handlePointerMove(e) {
    if (!drawing.current) return
    const rect = canvasRef.current.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const pt = screenToMath(sx, sy, view)
    currentPts.current.push(pt)
    onPointerStroke('move', currentPts.current)
  }

  function endStroke() {
    if (!drawing.current) return
    drawing.current = false
    onPointerStroke('end', currentPts.current)
    currentPts.current = []
  }

  return (
    <div ref={containerRef} className="relative w-full h-full touch-none select-none">
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endStroke}
        onPointerLeave={endStroke}
        onPointerCancel={endStroke}
      />
    </div>
  )
}

function drawGrid(ctx, rect, view) {
  const { originX, originY, scale } = view
  ctx.save()
  ctx.strokeStyle = '#16213A'
  ctx.lineWidth = 1
  const step = scale // 1 unit
  const startX = originX % step
  for (let x = startX; x < rect.width; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, rect.height); ctx.stroke()
  }
  const startY = originY % step
  for (let y = startY; y < rect.height; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(rect.width, y); ctx.stroke()
  }

  // axes
  ctx.strokeStyle = '#33456B'
  ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.moveTo(0, originY); ctx.lineTo(rect.width, originY); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(originX, 0); ctx.lineTo(originX, rect.height); ctx.stroke()

  // tick labels every 5 units
  ctx.fillStyle = '#5B6C8F'
  ctx.font = '11px Inter, sans-serif'
  const unitsVisibleX = Math.ceil(rect.width / scale / 2)
  for (let u = -unitsVisibleX; u <= unitsVisibleX; u += 5) {
    if (u === 0) continue
    const x = originX + u * scale
    if (x < 0 || x > rect.width) continue
    ctx.fillText(String(u), x + 2, originY + 14)
  }
  const unitsVisibleY = Math.ceil(rect.height / scale / 2)
  for (let u = -unitsVisibleY; u <= unitsVisibleY; u += 5) {
    if (u === 0) continue
    const y = originY - u * scale
    if (y < 0 || y > rect.height) continue
    ctx.fillText(String(u), originX + 4, y - 3)
  }
  ctx.restore()
}

function drawStrokePath(ctx, pts, view, color, width, glow) {
  if (pts.length < 2) {
    if (pts.length === 1) {
      const s = mathToScreen(pts[0].x, pts[0].y, view)
      ctx.fillStyle = color
      ctx.beginPath(); ctx.arc(s.x, s.y, width / 2, 0, Math.PI * 2); ctx.fill()
    }
    return
  }
  ctx.save()
  if (glow) {
    ctx.shadowColor = color
    ctx.shadowBlur = 8
  }
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  const first = mathToScreen(pts[0].x, pts[0].y, view)
  ctx.moveTo(first.x, first.y)
  for (let i = 1; i < pts.length; i++) {
    const s = mathToScreen(pts[i].x, pts[i].y, view)
    ctx.lineTo(s.x, s.y)
  }
  ctx.stroke()
  ctx.restore()
}
