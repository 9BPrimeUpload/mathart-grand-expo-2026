import { pointToPolylineDist } from './geometryUtils.js'
import { distanceBetween } from './mathEvaluator.js'

function meanDistance(points, reconstruction) {
  if (!points.length || !reconstruction.length) return Infinity
  return points.reduce((sum, point) => sum + pointToPolylineDist(point, reconstruction), 0) / points.length
}

function holdoutPoints(points) {
  if (points.length < 10) return { training: points, validation: points }
  const training = []
  const validation = []
  points.forEach((point, index) => (index % 5 === 0 ? validation : training).push(point))
  return { training, validation }
}

export function validateCandidate(candidate, points, scale, externalValidation = null) {
  const { training, validation } = externalValidation
    ? { training: points, validation: externalValidation }
    : holdoutPoints(points)
  const reconstruction = candidate.reconstruction || []
  const trainingError = meanDistance(training, reconstruction) / scale
  const validationError = meanDistance(validation, reconstruction) / scale
  const reverseError = reconstruction.reduce((sum, point) => {
    let nearest = Infinity
    for (const original of points) nearest = Math.min(nearest, distanceBetween(point, original))
    return sum + nearest
  }, 0) / Math.max(1, reconstruction.length) / scale
  const symmetricError = (validationError + reverseError) / 2
  const validationQuality = 100 * Math.exp(-symmetricError * 9)
  const parameterCount = candidate.type === 'polygon'
    ? (candidate.params?.n || 0) * 2
    : candidate.type === 'fourier'
      ? (candidate.terms || 0) * 6 + 6
      : candidate.params?.segments
        ? candidate.params.segments.length * 8
        : Object.keys(candidate.params || {}).length
  const segmentCount = candidate.params?.segments?.length || candidate.params?.n || 1
  const topologyPenalty = candidate.type === 'polygon' && segmentCount > 6 ? 2 : 0
  const complexityPenalty = Math.min(8, parameterCount * 0.08 + Math.max(0, segmentCount - 1) * 0.35)
  const finalScore = validationQuality - complexityPenalty - topologyPenalty
  return {
    trainingError,
    validationError,
    symmetricError,
    validationQuality,
    parameterCount,
    segmentCount,
    complexityPenalty,
    topologyPenalty,
    finalScore
  }
}
