// similarity.js
// A single, honest similarity metric used by every model so results are
// comparable. It is a bidirectional (Chamfer-style) average distance between
// the drawing points and the reconstructed curve, normalised by the
// drawing's own scale, then converted into a 0-100% score.

import { boundingBox, pointToPolylineDist } from './geometryUtils.js'

export function similarityScore(originalPts, reconstructedPts) {
  if (!originalPts.length || !reconstructedPts.length) return 0
  const bb = boundingBox(originalPts)
  const scale = Math.max(Math.hypot(bb.width, bb.height), 1)

  // original -> reconstruction
  let sumA = 0
  for (const p of originalPts) sumA += pointToPolylineDist(p, reconstructedPts)
  const meanA = sumA / originalPts.length

  // reconstruction -> original (penalises curves that "cheat" by only covering part of the drawing)
  let sumB = 0
  for (const p of reconstructedPts) sumB += pointToPolylineDist(p, originalPts)
  const meanB = sumB / reconstructedPts.length

  const chamfer = (meanA + meanB) / 2
  const normalizedError = chamfer / scale

  // Map normalised error to a similarity percentage. This curve is tuned so
  // that a near-perfect trace (error ~0) approaches 100%, and errors above
  // ~12% of the drawing's own size fall toward 0%.
  const similarity = 100 * Math.exp(-normalizedError * 9)
  return Math.max(0, Math.min(100, similarity))
}

export function compositeSimilarityScore(originalStrokes, reconstructedStrokes) {
  const scored = originalStrokes.map((stroke, index) => {
    const reconstruction = reconstructedStrokes[index]
    return reconstruction?.length ? similarityScore(stroke, reconstruction) : 0
  })
  return scored.length ? scored.reduce((sum, score) => sum + score, 0) / scored.length : 0
}

// Complexity heuristic (1-10) used as a tie-breaker: prefer the simplest
// model that reaches the accuracy target.
export function complexityScore(model) {
  const table = {
    line: 1,
    circle: 2,
    ellipse: 2,
    arc: 2,
    'regular-polygon': 2,
    polygon: 3,
    rectangle: 2,
    triangle: 2,
    linear: 1,
    quadratic: 2,
    cubic: 3,
    polynomial: 4,
    absolute: 2,
    power: 3,
    exponential: 3,
    logarithmic: 3,
    reciprocal: 3,
    sinusoid: 3,
    'parametric-ellipse': 3,
    spiral: 4,
    'polar-rose': 4,
    'polar-cardioid': 4,
    'polar-spiral': 4,
    fourier: model?.terms ? Math.min(10, 4 + Math.round(model.terms / 8)) : 6,
    spline: 5
  }
  return table[model?.type] ?? 5
}
