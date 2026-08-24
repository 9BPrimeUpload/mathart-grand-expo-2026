import { curvatureMetrics, preprocessSimpleStroke } from './simplePreprocessing.js'
import { resampleUniform } from './preprocessing.js'
import { fitBezier, fitCircle, fitClosedFourier, fitEllipse, fitLine, fitOpenFourier, fitPiecewiseBezier, fitPolygonCandidates, fitQuadraticBezier, fitSine, modelComplexity } from './simpleModels.js'
import { compositeSimilarityScore, similarityScore } from './similarity.js'
import { classifyGeometry } from './geometryAnalysis.js'
import { validateCandidate } from './candidateValidation.js'
import { validateDesmosExport } from './exportValidation.js'
import { fitRegressionCandidates } from './fitRegression.js'
import { compressCandidates } from './modelCompression.js'

export const ANALYSIS_STAGES = [
  'Collecting strokes...',
  'Normalizing Cartesian points...',
  'Simplifying point paths...',
  'Testing simple models...',
  'Selecting the smallest strong reconstruction...',
  'Building the reconstruction...',
  'Measuring bidirectional similarity...',
  'Mathematical representation found.'
]

function safeFit(factory) {
  try {
    const model = factory()
    return model?.reconstruction?.length ? model : null
  } catch {
    return null
  }
}

function candidateFits(processed) {
  const allPoints = processed.original.length > 240
    ? resampleUniform(processed.original, 240)
    : processed.original
  const hasHoldout = allPoints.length >= 10
  const validationPoints = hasHoldout ? allPoints.filter((_, index) => index % 5 === 0) : allPoints
  const points = hasHoldout ? allPoints.filter((_, index) => index % 5 !== 0) : allPoints
  const simplified = processed.simplifiedPoints
  const candidates = [
    safeFit(() => fitLine(points)),
    safeFit(() => fitQuadraticBezier(points)),
    safeFit(() => fitBezier(points, processed.closed)),
    safeFit(() => fitPiecewiseBezier(points, processed.closed))
  ]
  if (!processed.closed) candidates.push(...fitRegressionCandidates(points, processed.geometry).map(candidate => safeFit(() => candidate)))
  if (processed.closed) {
    candidates.push(safeFit(() => fitCircle(points)))
    candidates.push(safeFit(() => fitEllipse(points)))
    candidates.push(...fitPolygonCandidates(simplified, points, true).map(candidate => candidate))
    if (processed.geometry.smoothness < 0.9 || processed.geometry.directionChanges >= 2 || processed.geometry.selfIntersectionCount > 0) {
      candidates.push(safeFit(() => fitClosedFourier(simplified)))
    }
  } else {
    const xRange = processed.bounds.width
    const periodicDirectionLimit = Math.max(2, points.length * 0.08)
    if (xRange > processed.bounds.height * 0.45 && processed.curvature.directionChanges >= 2 && processed.curvature.directionChanges <= periodicDirectionLimit) {
      candidates.push(safeFit(() => fitSine(points)))
    }
    if (processed.curvature.smoothness > 0.35 && points.length >= 10) {
      candidates.push(safeFit(() => fitOpenFourier(points)))
    }
    candidates.push(...fitPolygonCandidates(simplified, points, false).map(candidate => candidate))
  }
  const curvature = processed.curvature || curvatureMetrics(points)
  const scale = Math.max(Math.hypot(processed.geometry.width, processed.geometry.height), 1)
  const preparedCandidates = candidates.filter(Boolean).flatMap(candidate => candidate.candidates || [candidate])
  return preparedCandidates.map(candidate => {
    const similarity = similarityScore(processed.original, candidate.reconstruction)
    const validation = validateCandidate(candidate, points, scale, validationPoints)
    return {
      ...candidate,
      similarity,
      complexity: modelComplexity(candidate.type, candidate),
      curvature,
      validation,
      selectionScore: selectionScore(candidate, curvature, validation),
      family: candidate.type
    }
  })
}

function selectionScore(candidate, curvature, validation) {
  const smoothModel = ['quadratic-bezier', 'bezier', 'piecewise-bezier', 'sinusoid', 'circle', 'ellipse', 'fourier'].includes(candidate.type)
  const smoothBonus = curvature.smoothness > 0.45 && smoothModel ? 0.9 : 0
  const polygonPenalty = curvature.smoothness > 0.45 && candidate.type === 'polygon'
    ? Math.max(1, candidate.params.n - 2) * 4
    : 0
  return validation.finalScore + smoothBonus - polygonPenalty
}

function selectModel(candidates) {
  if (!candidates.length) return null
  const geometry = candidates[0].curvature
  const polygons = candidates.filter(candidate => candidate.type === 'polygon')
  if (geometry.sharpFraction > 0.22 && polygons.length) {
    const bestPolygonScore = Math.max(...polygons.map(candidate => candidate.similarity))
    const simplePolygon = polygons
      .filter(candidate => candidate.similarity >= bestPolygonScore - 1.5)
      .sort((a, b) => a.params.n - b.params.n)[0]
    if (simplePolygon) return simplePolygon
  }
  const circle = candidates.find(candidate => candidate.type === 'circle')
  const ellipse = candidates.find(candidate => candidate.type === 'ellipse')
  if (circle && ellipse && geometry.smoothness > 0.55 && Math.abs(geometry.aspectRatio - 1) < 0.04 && circle.validation.finalScore >= ellipse.validation.finalScore - 4) {
    return circle
  }
  const line = candidates.find(candidate => candidate.type === 'line')
  if (line?.curvature?.meanTurn < 0.01 && line.similarity >= 98) return line
  const strongest = Math.max(...candidates.map(candidate => candidate.similarity))
  const smoothStroke = candidates[0].curvature?.smoothness > 0.45
  const meaningful = candidates.filter(candidate => candidate.similarity >= strongest - (smoothStroke ? 8 : 2))
  return [...(meaningful.length ? meaningful : candidates)].sort((a, b) => (
    b.selectionScore - a.selectionScore || a.complexity - b.complexity
  ))[0]
}

export function analyzeSingleStroke(rawPoints, id = 0) {
  const processed = preprocessSimpleStroke(rawPoints, id)
  if (processed.geometry) processed.geometry.classification = classifyGeometry(processed.geometry, processed.closed)
  if (processed.simplifiedPoints.length < 2) return { processed, model: null, diagnostics: [] }
  const candidates = candidateFits(processed)
  const model = compressCandidates(candidates, candidates[0]?.curvature)
  if (model) model.exportValidation = validateDesmosExport(model)
  const diagnostics = candidates.map(candidate => ({
    type: candidate.type,
    label: candidate.type === 'bezier'
      ? `Cubic Bezier (${candidate.params.segments.length} segment${candidate.params.segments.length === 1 ? '' : 's'})`
      : candidate.type === 'polygon'
        ? `Polygon (${candidate.params.n} vertices)`
        : candidate.type === 'quadratic-bezier'
          ? 'Quadratic Bezier'
          : candidate.type === 'piecewise-bezier'
            ? `Piecewise Cubic Bezier (${candidate.params.segments.length} segments)`
            : candidate.type === 'sinusoid'
              ? 'Sine'
              : candidate.type[0].toUpperCase() + candidate.type.slice(1),
    score: candidate.similarity,
    validationError: candidate.validation.validationError,
    validationQuality: candidate.validation.validationQuality,
    complexity: candidate.complexity,
    parameterCount: candidate.validation.parameterCount,
    segmentCount: candidate.validation.segmentCount,
    family: candidate.family
  }))
  return { processed, model, diagnostics }
}

export function analyzeStrokes(strokes) {
  const components = strokes
    .map((stroke, index) => analyzeSingleStroke(stroke, index))
    .filter(component => component.processed.simplifiedPoints.length >= 2)
  const originals = components.map(component => component.processed.original)
  const reconstructions = components.map(component => component.model?.reconstruction || [])
  return {
    components,
    classifications: components.map(component => classifyGeometry(component.processed.geometry, component.processed.closed)),
    similarity: compositeSimilarityScore(originals, reconstructions)
  }
}
