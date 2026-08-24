// fitPolynomial.js
// Fits y = a_n x^n + ... + a_1 x + a_0 for degree 1..4 using ordinary least
// squares on a monomial basis. Only meaningful when the stroke is roughly a
// function of x (checked by the caller via isFunctionLike).

import { leastSquares, boundingBox } from './geometryUtils.js'
import { similarityScore } from './similarity.js'

const NAMES = { 1: 'linear', 2: 'quadratic', 3: 'cubic', 4: 'polynomial' }

export function isFunctionLike(pts) {
  // "function-like" (representable as y = f(x)) if the stroke's x-coordinate
  // moves in essentially one direction as it's drawn -- i.e. the pen rarely
  // doubles back on itself horizontally. This correctly allows fast
  // oscillation (a tight sine wave is still a function) while rejecting
  // loops, spirals, and closed shapes that would need multiple y values per x.
  const bb = boundingBox(pts)
  if (bb.width < 1e-6 || pts.length < 4) return false

  let reversals = 0
  let lastSign = 0
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x
    const sign = Math.sign(dx)
    if (sign !== 0) {
      if (lastSign !== 0 && sign !== lastSign) reversals++
      lastSign = sign
    }
  }
  // allow a small number of reversals (noise / hand tremor) but not a curve
  // that genuinely folds back on itself repeatedly
  return reversals <= Math.max(2, pts.length * 0.03)
}

export function fitPolynomialDegree(pts, degree) {
  const X = pts.map(p => {
    const row = []
    for (let d = 0; d <= degree; d++) row.push(Math.pow(p.x, d))
    return row
  })
  const y = pts.map(p => p.y)
  const coeffs = leastSquares(X, y) // [a0, a1, ..., ad]

  const bb = boundingBox(pts)
  const reconstruction = []
  const steps = 100
  for (let i = 0; i <= steps; i++) {
    const x = bb.minX + (bb.width * i) / steps
    let yv = 0
    for (let d = 0; d <= degree; d++) yv += coeffs[d] * Math.pow(x, d)
    reconstruction.push({ x, y: yv })
  }
  const similarity = similarityScore(pts, reconstruction)

  return {
    type: NAMES[degree] || 'polynomial',
    params: { coeffs, degree },
    reconstruction,
    similarity,
    explanation: `Plotting the drawing as y = f(x), a degree-${degree} polynomial curve minimises the vertical fitting error across the stroke.`
  }
}

export function bestPolynomialFit(pts) {
  const degrees = [1, 2, 3, 4]
  let best = null
  for (const d of degrees) {
    if (pts.length <= d + 1) continue
    const fit = fitPolynomialDegree(pts, d)
    if (!best || fit.similarity > best.similarity + 1.5) best = fit
    // stop early once we clearly hit a very good fit at low degree
    if (fit.similarity > 97) { best = fit; break }
  }
  return best
}
