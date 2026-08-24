// fitTrig.js
// Fits y = A sin(Bx + C) + D. For a fixed angular frequency B, the model is
// linear in (A cos C, A sin C, D), so we grid-search B and solve the rest by
// least squares -- avoids a fragile nonlinear optimiser.

import { leastSquares, boundingBox, linspace } from './geometryUtils.js'
import { similarityScore } from './similarity.js'
import { levenbergMarquardt } from 'ml-levenberg-marquardt'

function evaluatePeriod(pts, bb, period) {
  const B = (2 * Math.PI) / period
  const X = pts.map(p => [Math.cos(B * p.x), Math.sin(B * p.x), 1])
  const y = pts.map(p => p.y)
  const [p, q, D] = leastSquares(X, y)
  const A = Math.hypot(p, q)
  const C = Math.atan2(p, q)

  const recon = []
  const steps = 120
  for (let i = 0; i <= steps; i++) {
    const x = bb.minX + (bb.width * i) / steps
    recon.push({ x, y: A * Math.sin(B * x + C) + D })
  }
  const sim = similarityScore(pts, recon)
  return { A, B, C, D, similarity: sim, reconstruction: recon, period }
}

export function fitSinusoid(pts) {
  const bb = boundingBox(pts)
  if (bb.width < 1e-6) return null

  // Coarse-to-fine search over the period: because B is very sensitive
  // (small period errors accumulate large phase drift over many periods), a
  // single coarse grid is not enough -- we progressively zoom in around the
  // best candidate found so far.
  let lo = bb.width / 6
  let hi = bb.width * 3
  let best = null

  for (let round = 0; round < 4; round++) {
    const periods = linspace(lo, hi, 40)
    for (const period of periods) {
      const candidate = evaluatePeriod(pts, bb, period)
      if (!best || candidate.similarity > best.similarity) best = candidate
    }
    const span = (hi - lo) / 40
    lo = Math.max(bb.width / 20, best.period - span * 3)
    hi = best.period + span * 3
  }
  if (!best) return null
  try {
    const yValues = pts.map(point => point.y)
    const amplitude = Math.max(...yValues) - Math.min(...yValues) || 1
    const refined = levenbergMarquardt(
      { x: pts.map(point => point.x), y: yValues },
      ([A, B, C, D]) => x => A * Math.sin(B * x + C) + D,
      {
        initialValues: [best.A, best.B, best.C, best.D],
        minValues: [-amplitude * 3, (2 * Math.PI) / (bb.width * 20), -20, Math.min(...yValues) - amplitude * 2],
        maxValues: [amplitude * 3, (2 * Math.PI) / Math.max(bb.width / 2, 1e-6), 20, Math.max(...yValues) + amplitude * 2],
        damping: 1.5,
        maxIterations: 60,
        errorTolerance: 1e-5
      }
    )
    const [A, B, C, D] = refined.parameterValues
    const reconstruction = []
    for (let i = 0; i <= 120; i++) {
      const x = bb.minX + (bb.width * i) / 120
      reconstruction.push({ x, y: A * Math.sin(B * x + C) + D })
    }
    const similarity = similarityScore(pts, reconstruction)
    if (similarity >= best.similarity) best = { A, B, C, D, similarity, reconstruction, period: (2 * Math.PI) / B }
  } catch {
    // The coarse bounded frequency search remains the stable fallback.
  }
  return {
    type: 'sinusoid',
    params: best,
    reconstruction: best.reconstruction,
    similarity: best.similarity,
    explanation: 'Your curve rises and falls in a repeating rhythm at roughly regular intervals, matching a sine wave.'
  }
}
