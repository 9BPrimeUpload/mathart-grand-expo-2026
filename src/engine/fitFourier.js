// fitFourier.js
// Parametric Fourier approximation:
//   x(t) = a0 + sum_{n=1..N} [an cos(nt) + bn sin(nt)]
//   y(t) = c0 + sum_{n=1..N} [cn cos(nt) + dn sin(nt)]
//
// The stroke is arc-length parametrised to t in [0, 2*PI). Because the
// Fourier basis functions are orthogonal (or nearly so for uneven sampling),
// each coefficient is found independently via a discrete projection
// integral, approximated with the trapezoid rule over the resampled points.
// This is effectively a numerical Fourier transform of the x(t) and y(t)
// signals -- no iterative optimisation needed, and it scales cleanly as we
// add more terms.

import { arcLengthParametrize } from './geometryUtils.js'
import { similarityScore } from './similarity.js'

function fourierCoeffs(tVals, signal, N, closed) {
  const n = tVals.length
  // trapezoidal weights over t in [0, 2*PI)
  const a0 = (1 / (2 * Math.PI)) * trapezoid(tVals, signal, closed)
  const an = [], bn = []
  for (let k = 1; k <= N; k++) {
    const cosSig = signal.map((v, i) => v * Math.cos(k * tVals[i]))
    const sinSig = signal.map((v, i) => v * Math.sin(k * tVals[i]))
    an.push((1 / Math.PI) * trapezoid(tVals, cosSig, closed))
    bn.push((1 / Math.PI) * trapezoid(tVals, sinSig, closed))
  }
  return { a0, an, bn }
}

// approximate periodic integral of `signal` over `tVals` (0..2PI) via trapezoid rule
function trapezoid(tVals, signal, closed) {
  let sum = 0
  const n = tVals.length
  for (let i = 0; i < n; i++) {
    if (i + 1 >= n && !closed) continue
    const t0 = tVals[i]
    const t1 = i + 1 < n ? tVals[i + 1] : 2 * Math.PI
    const v0 = signal[i]
    const v1 = i + 1 < n ? signal[i + 1] : signal[0]
    sum += ((v0 + v1) / 2) * (t1 - t0)
  }
  return sum
}

function evalSeries({ a0, an, bn }, t) {
  let v = a0
  for (let k = 0; k < an.length; k++) {
    v += an[k] * Math.cos((k + 1) * t) + bn[k] * Math.sin((k + 1) * t)
  }
  return v
}

export function fitFourierSeries(pts, closed, _targetSimilarity = 0, maxTerms = 100) {
  const fitPts = pts
  const tVals = arcLengthParametrize(fitPts, closed)
  const xs = fitPts.map(p => p.x)
  const ys = fitPts.map(p => p.y)

  const termCounts = Array.from({ length: Math.min(20, maxTerms) }, (_, index) => index + 1)
  let best = null
  const candidates = []

  for (const N of termCounts) {
    if (N * 2 + 1 >= fitPts.length) break
    const cx = fourierCoeffs(tVals, xs, N, closed)
    const cy = fourierCoeffs(tVals, ys, N, closed)

    const steps = Math.max(120, N * 6)
    const reconstruction = []
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * 2 * Math.PI
      reconstruction.push({ x: evalSeries(cx, t), y: evalSeries(cy, t) })
    }
    const similarity = similarityScore(pts, reconstruction)
    const candidate = { type: 'fourier', terms: N, params: { cx, cy, closed }, reconstruction, similarity }
    candidates.push(candidate)

    if (!best || similarity > best.similarity) best = candidate
  }

  if (best) {
    best.explanation = closed
      ? 'A closed parametric Fourier model represents the measured loop with periodic sine and cosine components.'
      : 'An open parametric Fourier model compresses the measured path with sine and cosine components.'
    best.candidates = candidates
  }
  return best
}
