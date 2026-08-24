const DETAILED_TYPES = new Set(['bezier', 'piecewise-bezier', 'spline', 'polygon'])

function compressionCost(candidate) {
  const error = (candidate.validation?.symmetricError ?? 1) * 100
  const parameters = candidate.validation?.parameterCount ?? 20
  return error + parameters * 0.18
}

export function compressCandidates(candidates, geometry) {
  if (!candidates.length) return null
  const strongest = Math.max(...candidates.map(candidate => candidate.similarity))
  let eligible = candidates
  if (geometry?.sharpFraction > 0.22) {
    const polygonCandidates = candidates.filter(candidate => candidate.type === 'polygon')
    if (polygonCandidates.length) {
      const strongestPolygon = Math.max(...polygonCandidates.map(candidate => candidate.similarity))
      eligible = polygonCandidates
        .filter(candidate => candidate.similarity >= strongestPolygon - 1.5)
        .sort((first, second) => (first.params.n - second.params.n) || compressionCost(first) - compressionCost(second))
      return {
        ...eligible[0],
        detailedModel: eligible[0],
        compression: { cost: compressionCost(eligible[0]), strongestSimilarity: strongest, candidateCount: candidates.length, compressed: false }
      }
    }
  } else if (geometry?.smoothness > 0.45) {
    const nonPolygonCandidates = candidates.filter(candidate => candidate.type !== 'polygon')
    if (nonPolygonCandidates.length) eligible = nonPolygonCandidates
  }
  const eligibleStrongest = Math.max(...eligible.map(candidate => candidate.similarity))
  const acceptable = eligible.filter(candidate => candidate.similarity >= Math.max(75, eligibleStrongest - 8))
  const selected = [...(acceptable.length ? acceptable : candidates)].sort((first, second) => (
    compressionCost(first) - compressionCost(second) || first.complexity - second.complexity
  ))[0]
  const detailed = candidates
    .filter(candidate => DETAILED_TYPES.has(candidate.type))
    .sort((first, second) => second.similarity - first.similarity)[0]
  return {
    ...selected,
    detailedModel: detailed && detailed !== selected ? detailed : selected,
    compression: {
      cost: compressionCost(selected),
      strongestSimilarity: strongest,
      candidateCount: candidates.length,
      compressed: detailed && detailed !== selected
    }
  }
}