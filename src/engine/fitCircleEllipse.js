// fitCircleEllipse.js
// Circle: algebraic (Kasa) least-squares fit.
// Ellipse: PCA-aligned axis fit (robust for hand drawings, avoids the
// numerical instability of general conic fitting on noisy strokes).

import { centroid, leastSquares, dist } from './geometryUtils.js'
import { similarityScore } from './similarity.js'

export function fitCircle(pts) {
  // Kasa method: minimise sum (x^2+y^2 + D x + E y + F)^2 for D,E,F, linear system
  const X = pts.map(p => [p.x, p.y, 1])
  const y = pts.map(p => -(p.x * p.x + p.y * p.y))
  const [D, E, F] = leastSquares(X, y)
  const h = -D / 2
  const k = -E / 2
  const r2 = h * h + k * k - F
  const r = r2 > 0 ? Math.sqrt(r2) : 0

  const reconstruction = sampleCircle(h, k, r, 100)
  const similarity = similarityScore(pts, reconstruction)

  return {
    type: 'circle',
    params: { h, k, r },
    reconstruction,
    similarity,
    explanation: 'Your drawing stays at a nearly constant distance from a central point, which is exactly the definition of a circle.'
  }
}

function sampleCircle(h, k, r, n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI
    out.push({ x: h + r * Math.cos(t), y: k + r * Math.sin(t) })
  }
  return out
}

export function fitEllipse(pts) {
  const c = centroid(pts)
  // covariance-based principal axes
  let sxx = 0, sxy = 0, syy = 0
  for (const p of pts) {
    const dx = p.x - c.x, dy = p.y - c.y
    sxx += dx * dx; sxy += dx * dy; syy += dy * dy
  }
  const n = pts.length
  sxx /= n; sxy /= n; syy /= n

  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const cosT = Math.cos(theta), sinT = Math.sin(theta)

  // project points onto principal axes to get semi-axis extents
  let maxU = 0, maxV = 0
  for (const p of pts) {
    const dx = p.x - c.x, dy = p.y - c.y
    const u = dx * cosT + dy * sinT
    const v = -dx * sinT + dy * cosT
    maxU = Math.max(maxU, Math.abs(u))
    maxV = Math.max(maxV, Math.abs(v))
  }
  // use RMS-scaled extent (2 * std) for a more robust fit than raw max
  let sumU2 = 0, sumV2 = 0
  for (const p of pts) {
    const dx = p.x - c.x, dy = p.y - c.y
    const u = dx * cosT + dy * sinT
    const v = -dx * sinT + dy * cosT
    sumU2 += u * u; sumV2 += v * v
  }
  const a = Math.sqrt(2 * sumU2 / n)
  const b = Math.sqrt(2 * sumV2 / n)

  const reconstruction = sampleEllipse(c, a, b, theta, 100)
  const similarity = similarityScore(pts, reconstruction)

  return {
    type: 'ellipse',
    params: { h: c.x, k: c.y, a, b, theta },
    reconstruction,
    similarity,
    explanation: 'Your drawing is elongated along one direction, forming a stretched circle whose points satisfy an ellipse equation.'
  }
}

function sampleEllipse(c, a, b, theta, n) {
  const cosT = Math.cos(theta), sinT = Math.sin(theta)
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI
    const u = a * Math.cos(t), v = b * Math.sin(t)
    out.push({ x: c.x + u * cosT - v * sinT, y: c.y + u * sinT + v * cosT })
  }
  return out
}

// Circular arc fit (open stroke that looks like part of a circle)
export function fitArc(pts) {
  const circleFit = fitCircle(pts)
  const { h, k, r } = circleFit.params
  if (r < 1e-6) return null
  const angles = pts.map(p => Math.atan2(p.y - k, p.x - h))
  let start = angles[0]
  let end = angles[angles.length - 1]
  // unwrap
  for (let i = 1; i < angles.length; i++) {
    while (angles[i] - angles[i - 1] > Math.PI) angles[i] -= 2 * Math.PI
    while (angles[i] - angles[i - 1] < -Math.PI) angles[i] += 2 * Math.PI
  }
  start = angles[0]
  end = angles[angles.length - 1]

  const reconstruction = []
  const steps = 60
  for (let i = 0; i <= steps; i++) {
    const t = start + (end - start) * (i / steps)
    reconstruction.push({ x: h + r * Math.cos(t), y: k + r * Math.sin(t) })
  }
  const similarity = similarityScore(pts, reconstruction)
  return {
    type: 'arc',
    params: { h, k, r, start, end },
    reconstruction,
    similarity,
    explanation: 'Your stroke traces part of a circle: an open curve at a nearly constant distance from a centre point.'
  }
}
