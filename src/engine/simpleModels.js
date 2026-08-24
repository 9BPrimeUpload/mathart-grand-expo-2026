import { boundingBox, centroid, dist, leastSquares, pointToPolylineDist, polylineLength, signedArea } from './geometryUtils.js'
import { similarityScore } from './similarity.js'
import { fitSinusoid } from './fitTrig.js'
import { fitFourierSeries } from './fitFourier.js'
import { fitCurve } from '@bunny-editor/smooth-fit-curve'
import { Bezier } from 'bezier-js'
import { PolynomialRegression, SimpleLinearRegression } from 'ml-regression'

const DENSE_POINTS = 96

function sampleLine(p0, p1, count = DENSE_POINTS) {
  return Array.from({ length: count }, (_, index) => {
    const t = index / (count - 1)
    return { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t }
  })
}

function samplePolygon(corners, closed = true) {
  const points = []
  const edgeCount = closed ? corners.length : corners.length - 1
  for (let i = 0; i < edgeCount; i++) {
    const start = corners[i]
    const end = corners[(i + 1) % corners.length]
    const edgeLength = Math.max(2, Math.round(DENSE_POINTS / edgeCount))
    points.push(...sampleLine(start, end, edgeLength).slice(0, -1))
  }
  points.push(closed ? corners[0] : corners[corners.length - 1])
  return points
}

function sampleCircle(h, k, r, count = DENSE_POINTS) {
  return Array.from({ length: count }, (_, index) => {
    const t = (index / (count - 1)) * Math.PI * 2
    return { x: h + r * Math.cos(t), y: k + r * Math.sin(t) }
  })
}

function sampleEllipse(params, count = DENSE_POINTS) {
  const { h, k, a, b, theta } = params
  const cosTheta = Math.cos(theta)
  const sinTheta = Math.sin(theta)
  return Array.from({ length: count }, (_, index) => {
    const t = (index / (count - 1)) * Math.PI * 2
    const x = a * Math.cos(t)
    const y = b * Math.sin(t)
    return { x: h + x * cosTheta - y * sinTheta, y: k + x * sinTheta + y * cosTheta }
  })
}

function bezierPoint(segment, t) {
  const mt = 1 - t
  return {
    x: mt ** 3 * segment.p0.x + 3 * mt ** 2 * t * segment.c1.x + 3 * mt * t ** 2 * segment.c2.x + t ** 3 * segment.p1.x,
    y: mt ** 3 * segment.p0.y + 3 * mt ** 2 * t * segment.c1.y + 3 * mt * t ** 2 * segment.c2.y + t ** 3 * segment.p1.y
  }
}

function evaluateBezier(segment, t) {
  const curve = new Bezier(segment.p0, segment.c1, segment.c2, segment.p1)
  return curve.get(t)
}

function sampleBezierSegments(segments, steps = 32) {
  const points = []
  segments.forEach((segment, segmentIndex) => {
    for (let i = 0; i < steps; i++) {
      if (segmentIndex || i) points.push(evaluateBezier(segment, i / steps))
    }
  })
  if (segments.length) points.push(segments[segments.length - 1].p1)
  return points
}

function parameterize(points) {
  const lengths = [0]
  for (let index = 1; index < points.length; index++) lengths.push(lengths[index - 1] + dist(points[index - 1], points[index]))
  const total = lengths[lengths.length - 1] || 1
  return lengths.map(length => length / total)
}

function fitBezierSegment(points, quadratic = false) {
  if (points.length < (quadratic ? 3 : 4)) return null
  const tValues = parameterize(points)
  const start = points[0]
  const end = points[points.length - 1]
  const rows = points.map((_, index) => {
    const t = tValues[index]
    return quadratic ? [2 * (1 - t) * t] : [3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2]
  })
  const solveAxis = axis => leastSquares(rows, points.map((point, index) => {
    const t = tValues[index]
    const mt = 1 - t
    const endpoint = quadratic ? mt ** 2 * start[axis] + t ** 2 * end[axis] : mt ** 3 * start[axis] + t ** 3 * end[axis]
    return point[axis] - endpoint
  }))
  const x = solveAxis('x')
  const y = solveAxis('y')
  if (quadratic) {
    const control = { x: x[0], y: y[0] }
    return {
      p0: { ...start },
      c1: { x: start.x + (control.x - start.x) * 2 / 3, y: start.y + (control.y - start.y) * 2 / 3 },
      c2: { x: end.x + (control.x - end.x) * 2 / 3, y: end.y + (control.y - end.y) * 2 / 3 },
      p1: { ...end },
      quadraticControl: control
    }
  }
  return { p0: { ...start }, c1: { x: x[0], y: y[0] }, c2: { x: x[1], y: y[1] }, p1: { ...end } }
}

export function fitQuadraticBezier(pts) {
  const segment = fitBezierSegment(pts, true)
  if (!segment) return null
  const reconstruction = sampleBezierSegments([segment], 64)
  return { type: 'quadratic-bezier', params: { segments: [segment], closed: false }, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: 'A single quadratic Bezier curve is fitted to the actual stroke by least-squares geometric error.' }
}

export function fitBezier(pts, closed) {
  const segment = fitBezierSegment(pts)
  if (!segment) return null
  const reconstruction = sampleBezierSegments([segment], 64)
  return { type: 'bezier', params: { segments: [segment], closed }, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: 'A single cubic Bezier curve is fitted to the actual stroke by least-squares geometric error.' }
}

export function fitPiecewiseBezier(pts, closed, maxSegments = 8) {
  if (pts.length < 8) return fitBezier(pts, closed)
  const bounds = boundingBox(pts)
  const scale = Math.max(Math.hypot(bounds.width, bounds.height), 1)
  const curves = fitCurve(pts.map(point => [point.x, point.y]), scale * 0.025)
  const segments = curves.slice(0, maxSegments).map(curve => ({
    p0: { x: curve[0][0], y: curve[0][1] },
    c1: { x: curve[1][0], y: curve[1][1] },
    c2: { x: curve[2][0], y: curve[2][1] },
    p1: { x: curve[3][0], y: curve[3][1] }
  }))
  if (segments.length < 2) return fitBezier(pts, closed)
  const reconstruction = sampleBezierSegments(segments, 28)
  return { type: 'piecewise-bezier', params: { segments, closed }, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: `An adaptive fit uses ${segments.length} cubic Bezier segments where one curve cannot follow the changing geometry.` }
}

export function fitLine(pts) {
  const first = pts[0]
  const last = pts[pts.length - 1]
  const dx = last.x - first.x
  const dy = last.y - first.y
  const vertical = Math.abs(dx) < 1e-6
  let params
  let reconstruction
  if (vertical) {
    params = { slope: Infinity, p1: { ...first }, p2: { ...last } }
    reconstruction = sampleLine(first, last)
  } else {
    const regression = new SimpleLinearRegression(pts.map(point => point.x), pts.map(point => point.y))
    const slope = regression.slope
    const intercept = regression.intercept
    params = { slope, intercept, p1: { ...first }, p2: { ...last } }
    reconstruction = sampleLine(first, last)
  }
  return { type: 'line', params, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: 'The stroke is well described by one straight line.' }
}

export function fitCircle(pts) {
  const source = pts.length > 3 && dist(pts[0], pts[pts.length - 1]) < Math.max(1, polylineLength(pts) * 0.02)
    ? pts.slice(0, -1)
    : pts
  const center = centroid(source)
  const radius = source.reduce((sum, point) => sum + dist(point, center), 0) / source.length
  const params = { h: center.x, k: center.y, r: radius }
  const reconstruction = sampleCircle(params.h, params.k, params.r)
  return { type: 'circle', params, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: 'A circle centered at the stroke centroid matches the loop.' }
}

export function fitEllipse(pts) {
  const center = centroid(pts)
  const cos = pts.reduce((sum, point) => sum + (point.x - center.x) ** 2, 0)
  const sin = pts.reduce((sum, point) => sum + (point.y - center.y) ** 2, 0)
  const a = Math.sqrt(cos / pts.length) * Math.SQRT2
  const b = Math.sqrt(sin / pts.length) * Math.SQRT2
  const params = { h: center.x, k: center.y, a: Math.max(a, 1e-4), b: Math.max(b, 1e-4), theta: 0 }
  const reconstruction = sampleEllipse(params)
  return { type: 'ellipse', params, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: 'An axis-aligned ellipse captures the loop width and height.' }
}

function turningAngle(before, point, after) {
  const first = { x: before.x - point.x, y: before.y - point.y }
  const second = { x: after.x - point.x, y: after.y - point.y }
  const denominator = Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y)
  if (denominator < 1e-8) return 0
  return Math.acos(Math.max(-1, Math.min(1, (first.x * second.x + first.y * second.y) / denominator)))
}

function circularDistance(a, b, count) {
  const distance = Math.abs(a - b)
  return Math.min(distance, count - distance)
}

export function dominantCornerIndices(points) {
  const count = points.length
  if (count < 3) return []
  const window = Math.max(1, Math.round(count / 18))
  const candidates = points.map((point, index) => {
    const before = points[(index - window + count) % count]
    const after = points[(index + window) % count]
    const angle = turningAngle(before, point, after)
    const localBefore = points[(index - Math.max(1, window * 2) + count) % count]
    const localAfter = points[(index + Math.max(1, window * 2)) % count]
    const broaderAngle = turningAngle(localBefore, point, localAfter)
    const directionChange = Math.max(0, broaderAngle - angle * 0.35)
    return { index, score: angle * 0.65 + directionChange * 0.35, angle }
  }).filter(candidate => candidate.angle >= 0.18)

  const minimumSeparation = Math.max(1, Math.round(count / 10))
  const bounds = boundingBox(points)
  const mergeDistance = Math.max(Math.hypot(bounds.width, bounds.height) * 0.25, 0.05)
  const selected = []
  for (const candidate of candidates.sort((a, b) => b.score - a.score)) {
    const mergesWithExisting = selected.some(other => (
      circularDistance(candidate.index, other.index, count) < minimumSeparation + 1 &&
      dist(points[candidate.index], points[other.index]) <= mergeDistance
    ))
    if (!mergesWithExisting) {
      selected.push(candidate)
    }
  }
  return selected.sort((a, b) => a.index - b.index).map(candidate => candidate.index)
}

function selectCornerCount(indices, count) {
  if (indices.length <= count) return indices.slice()
  const selected = []
  for (const index of indices) {
    if (!selected.length || selected.every(other => circularDistance(index, other, count) >= 2)) selected.push(index)
    if (selected.length === count) break
  }
  return selected.length === count ? selected.sort((a, b) => a - b) : indices.slice(0, count).sort((a, b) => a - b)
}

export function fitPolygonCandidates(simplifiedPoints, originalPoints, closed) {
  const source = closed && simplifiedPoints.length > 2 && dist(simplifiedPoints[0], simplifiedPoints[simplifiedPoints.length - 1]) < 1e-6
    ? simplifiedPoints.slice(0, -1)
    : simplifiedPoints
  const cornerIndices = dominantCornerIndices(source)
  const minimum = closed ? 3 : 2
  const maximum = Math.min(8, Math.max(minimum, cornerIndices.length))
  const candidates = []
  for (let count = minimum; count <= maximum; count++) {
    const indices = selectCornerCount(cornerIndices, count)
    if (indices.length < minimum) continue
    const corners = indices.map(index => ({ ...source[index] }))
    const reconstruction = samplePolygon(corners, closed)
    candidates.push({
      type: 'polygon',
      params: { corners, n: corners.length, label: `${corners.length}-vertex polygon` },
      reconstruction,
      similarity: similarityScore(originalPoints, reconstruction),
      explanation: `Dominant turning angles support ${corners.length} connected straight edges.`
    })
  }
  return candidates
}

export function fitPolygon(pts, closed, originalPoints = pts) {
  return fitPolygonCandidates(pts, originalPoints, closed)[0] || null
}

export function fitQuadratic(pts) {
  const centerX = centroid(pts).x
  const regression = new PolynomialRegression(pts.map(point => point.x - centerX), pts.map(point => point.y), 2)
  const coeffs = regression.coefficients
  const minX = Math.min(...pts.map(point => point.x))
  const maxX = Math.max(...pts.map(point => point.x))
  const reconstruction = Array.from({ length: DENSE_POINTS }, (_, index) => {
    const x = minX + ((maxX - minX) * index) / (DENSE_POINTS - 1)
    const d = x - centerX
    return { x, y: coeffs[0] + coeffs[1] * d + coeffs[2] * d ** 2 }
  })
  return { type: 'quadratic', params: { coeffs: [coeffs[0] - coeffs[1] * centerX + coeffs[2] * centerX ** 2, coeffs[1] - 2 * coeffs[2] * centerX, coeffs[2]] }, reconstruction, similarity: similarityScore(pts, reconstruction), explanation: 'A quadratic function captures the stroke curvature with one turning point.' }
}

export function fitSine(pts) {
  const model = fitSinusoid(pts)
  return model ? { ...model, explanation: 'A sinusoidal function matches the repeated wave pattern.' } : null
}

export function fitClosedFourier(pts) {
  const model = fitFourierSeries(pts, true, 0, 20)
  return model ? { ...model, explanation: `A closed Fourier curve uses ${model.terms} terms because simpler closed models were insufficient.` } : null
}

export function fitOpenFourier(pts) {
  const model = fitFourierSeries(pts, false, 0, 20)
  return model ? { ...model, explanation: `An open Fourier curve uses ${model.terms} terms to compress the measured path.` } : null
}

export function modelComplexity(type, model) {
  if (type === 'line') return 1
  if (type === 'circle' || type === 'ellipse' || type === 'quadratic') return 2
  if (type === 'quadratic-bezier') return 2.5
  if (type === 'bezier') return 3
  if (type === 'piecewise-bezier') return 3.5 + (model?.params?.segments?.length || 2) * 0.25
  if (type === 'sine') return 3
  if (type === 'polygon') return 2 + Math.max(0, (model?.params?.n || 3) - 3) * 1.5
  if (type === 'bezier') return 4 + (model?.params?.segments?.length || 2) / 10
  if (type === 'fourier') return 6 + (model?.terms || 3) / 10
  return 5
}

export function denseReconstruction(model) {
  return model?.reconstruction || []
}

export function strokeBounds(pts) {
  return boundingBox(pts)
}

export function strokeLength(pts, closed) {
  return polylineLength(pts) + (closed && pts.length > 1 ? dist(pts[pts.length - 1], pts[0]) : 0)
}

export function strokeArea(pts, closed) {
  return closed ? Math.abs(signedArea(pts)) : 0
}
