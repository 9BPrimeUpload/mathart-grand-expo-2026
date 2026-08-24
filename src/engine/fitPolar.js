// fitPolar.js
// Converts the stroke to polar coordinates about its centroid and fits
// r = f(theta) models: constant radius (circle), Archimedean spiral,
// rose curves r = a*cos(n*theta), and cardioid-like r = a + b*cos(theta).

import { centroid, leastSquares } from './geometryUtils.js'
import { similarityScore } from './similarity.js'

function toPolar(pts, center) {
  return pts.map(p => {
    const dx = p.x - center.x, dy = p.y - center.y
    return { r: Math.hypot(dx, dy), theta: Math.atan2(dy, dx) }
  })
}

// unwrap theta so it increases (or decreases) monotonically for spiral fitting
function unwrapTheta(polar) {
  const out = [polar[0].theta]
  for (let i = 1; i < polar.length; i++) {
    let t = polar[i].theta
    while (t - out[i - 1] > Math.PI) t -= 2 * Math.PI
    while (t - out[i - 1] < -Math.PI) t += 2 * Math.PI
    out.push(t)
  }
  return out
}

function reconstructFromPolar(center, fn, thetaRange, n = 150) {
  const [t0, t1] = thetaRange
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n
    const r = fn(t)
    out.push({ x: center.x + r * Math.cos(t), y: center.y + r * Math.sin(t) })
  }
  return out
}

export function fitPolarModels(pts, closed) {
  const center = centroid(pts)
  const polar = toPolar(pts, center)
  const results = []

  // --- circle in polar form: r = a (already covered by fitCircle, included for completeness) ---

  // --- Archimedean spiral: r = a + b*theta ---
  {
    const thetaUnwrapped = unwrapTheta(polar)
    const X = thetaUnwrapped.map(t => [t, 1])
    const y = polar.map(p => p.r)
    const [b, a] = leastSquares(X, y)
    const tMin = Math.min(...thetaUnwrapped), tMax = Math.max(...thetaUnwrapped)
    const reconstruction = reconstructFromPolar(center, t => Math.max(0, a + b * t), [tMin, tMax])
    const similarity = similarityScore(pts, reconstruction)
    results.push({
      type: 'polar-spiral',
      params: { a, b, center },
      reconstruction,
      similarity,
      explanation: 'Your drawing spirals outward (or inward) with the radius growing steadily as the angle increases, matching an Archimedean spiral r = a + bθ.'
    })
  }

  // --- rose curve: r = a * cos(n * theta), search integer petal counts ---
  if (closed) {
    let best = null
    for (let petals = 1; petals <= 8; petals++) {
      const X = polar.map(p => [Math.cos(petals * p.theta)])
      const y = polar.map(p => p.r)
      const [a] = leastSquares(X, y)
      const reconstruction = reconstructFromPolar(center, t => a * Math.cos(petals * t), [0, 2 * Math.PI], 200)
      const similarity = similarityScore(pts, reconstruction)
      if (!best || similarity > best.similarity) best = { petals, a, similarity, reconstruction }
    }
    if (best) {
      results.push({
        type: 'polar-rose',
        params: { a: best.a, n: best.petals, center },
        reconstruction: best.reconstruction,
        similarity: best.similarity,
        explanation: `Your drawing has petal-like lobes around a centre point. A rose curve r = a·cos(${best.petals}θ) reproduces ${best.petals} such lobes.`
      })
    }
  }

  // --- cardioid-like: r = a + b*cos(theta) ---
  if (closed) {
    const X = polar.map(p => [1, Math.cos(p.theta)])
    const y = polar.map(p => p.r)
    const [a, b] = leastSquares(X, y)
    const reconstruction = reconstructFromPolar(center, t => Math.max(0, a + b * Math.cos(t)), [0, 2 * Math.PI], 200)
    const similarity = similarityScore(pts, reconstruction)
    results.push({
      type: 'polar-cardioid',
      params: { a, b, center },
      reconstruction,
      similarity,
      explanation: 'Your drawing has a heart-like or asymmetric rounded shape with one pronounced bulge, matching a cardioid-type polar curve.'
    })
  }

  results.sort((x, y) => y.similarity - x.similarity)
  return results[0] || null
}
