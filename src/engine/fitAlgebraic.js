// fitAlgebraic.js
// Fits models that are nonlinear in one parameter by grid-searching that
// parameter and solving the remaining linear coefficients by least squares
// at each candidate value ("variable projection"). This keeps the search
// numerically stable without a full nonlinear optimiser.

import { leastSquares, boundingBox, linspace } from './geometryUtils.js'
import { similarityScore } from './similarity.js'

function evalReconstruction(fn, bb, steps = 100) {
  const out = []
  for (let i = 0; i <= steps; i++) {
    const x = bb.minX + (bb.width * i) / steps
    const y = fn(x)
    if (Number.isFinite(y)) out.push({ x, y })
  }
  return out
}

// y = a|x - h| + k
export function fitAbsoluteValue(pts) {
  const bb = boundingBox(pts)
  const candidates = linspace(bb.minX, bb.maxX, 25)
  let best = null
  for (const h of candidates) {
    const X = pts.map(p => [Math.abs(p.x - h), 1])
    const y = pts.map(p => p.y)
    const [a, k] = leastSquares(X, y)
    const recon = evalReconstruction(x => a * Math.abs(x - h) + k, bb)
    const sim = similarityScore(pts, recon)
    if (!best || sim > best.similarity) best = { a, h, k, similarity: sim, reconstruction: recon }
  }
  if (!best) return null
  return {
    type: 'absolute',
    params: { a: best.a, h: best.h, k: best.k },
    reconstruction: best.reconstruction,
    similarity: best.similarity,
    explanation: 'Your drawing has a sharp V-shaped corner with two roughly straight sides, matching an absolute value function.'
  }
}

// y = a * x^b + c  (restricted to x > 0 region of the drawing)
export function fitPower(pts) {
  const positive = pts.filter(p => p.x > 1e-3)
  if (positive.length < pts.length * 0.6) return null
  const bb = boundingBox(positive)
  const exponents = linspace(0.3, 4, 20)
  let best = null
  for (const b of exponents) {
    const X = positive.map(p => [Math.pow(p.x, b), 1])
    const y = positive.map(p => p.y)
    const [a, c] = leastSquares(X, y)
    const recon = evalReconstruction(x => (x > 0 ? a * Math.pow(x, b) + c : NaN), bb)
    const sim = similarityScore(positive, recon)
    if (!best || sim > best.similarity) best = { a, b, c, similarity: sim, reconstruction: recon }
  }
  if (!best) return null
  return {
    type: 'power',
    params: best,
    reconstruction: best.reconstruction,
    similarity: best.similarity,
    explanation: 'For positive x, your curve grows following a consistent power relationship between x and y.'
  }
}

// y = a * e^(bx) + c
export function fitExponential(pts) {
  const bb = boundingBox(pts)
  const scaleX = Math.max(Math.abs(bb.minX), Math.abs(bb.maxX), 1)
  const rates = linspace(-4 / scaleX, 4 / scaleX, 24)
  let best = null
  for (const b of rates) {
    const X = pts.map(p => [Math.exp(b * p.x), 1])
    const y = pts.map(p => p.y)
    const [a, c] = leastSquares(X, y)
    const recon = evalReconstruction(x => a * Math.exp(b * x) + c, bb)
    const sim = similarityScore(pts, recon)
    if (!best || sim > best.similarity) best = { a, b, c, similarity: sim, reconstruction: recon }
  }
  if (!best) return null
  return {
    type: 'exponential',
    params: best,
    reconstruction: best.reconstruction,
    similarity: best.similarity,
    explanation: 'Your curve grows (or decays) at a rate proportional to its own value, the signature behaviour of an exponential function.'
  }
}

// y = a * log(bx) + c , requires x > 0
export function fitLogarithmic(pts) {
  const positive = pts.filter(p => p.x > 1e-3)
  if (positive.length < pts.length * 0.6) return null
  const bb = boundingBox(positive)
  const bValues = linspace(0.1, 5, 20)
  let best = null
  for (const b of bValues) {
    const X = positive.map(p => [Math.log(b * p.x), 1])
    const y = positive.map(p => p.y)
    const [a, c] = leastSquares(X, y)
    const recon = evalReconstruction(x => (x > 0 ? a * Math.log(b * x) + c : NaN), bb)
    const sim = similarityScore(positive, recon)
    if (!best || sim > best.similarity) best = { a, b, c, similarity: sim, reconstruction: recon }
  }
  if (!best) return null
  return {
    type: 'logarithmic',
    params: best,
    reconstruction: best.reconstruction,
    similarity: best.similarity,
    explanation: 'Your curve rises quickly at first and then levels off, characteristic of a logarithmic function.'
  }
}

// y = a / (x - h) + k
export function fitReciprocal(pts) {
  const bb = boundingBox(pts)
  const margin = bb.width * 0.15
  const candidates = linspace(bb.minX - margin, bb.maxX + margin, 30)
  let best = null
  for (const h of candidates) {
    const valid = pts.filter(p => Math.abs(p.x - h) > bb.width * 0.02)
    if (valid.length < pts.length * 0.7) continue
    const X = valid.map(p => [1 / (p.x - h), 1])
    const y = valid.map(p => p.y)
    const [a, k] = leastSquares(X, y)
    const recon = evalReconstruction(x => (Math.abs(x - h) > 1e-3 ? a / (x - h) + k : NaN), bb)
    const sim = similarityScore(valid, recon)
    if (!best || sim > best.similarity) best = { a, h, k, similarity: sim, reconstruction: recon }
  }
  if (!best) return null
  return {
    type: 'reciprocal',
    params: best,
    reconstruction: best.reconstruction,
    similarity: best.similarity,
    explanation: 'Your curve shoots off toward a vertical asymptote and flattens elsewhere, matching a reciprocal function.'
  }
}
