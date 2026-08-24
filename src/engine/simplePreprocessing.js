import { boundingBox, dist, polygonPerimeter } from './geometryUtils.js'
import simplify from 'simplify-js'
import { analyzeGeometry } from './geometryAnalysis.js'

function perpendicularDistance(point, start, end) {
  const dx = end.x - start.x
  const dy = end.y - start.y
  if (dx === 0 && dy === 0) return dist(point, start)
  return Math.abs(dy * point.x - dx * point.y + end.x * start.y - end.y * start.x) / Math.hypot(dx, dy)
}

export function simplifyRdp(points, epsilon) {
  if (points.length <= 2) return points.map(point => ({ ...point }))
  let index = 0
  let maximum = 0
  for (let candidate = 1; candidate < points.length - 1; candidate++) {
    const distance = perpendicularDistance(points[candidate], points[0], points[points.length - 1])
    if (distance > maximum) {
      index = candidate
      maximum = distance
    }
  }
  if (maximum > epsilon) {
    const left = simplifyRdp(points.slice(0, index + 1), epsilon)
    const right = simplifyRdp(points.slice(index), epsilon)
    return left.slice(0, -1).concat(right)
  }
  return [{ ...points[0] }, { ...points[points.length - 1] }]
}

function cleanPoints(rawPoints) {
  const cleaned = []
  for (const point of rawPoints) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    if (!cleaned.length || dist(cleaned[cleaned.length - 1], point) >= 0.05) cleaned.push({ x: point.x, y: point.y })
  }
  return cleaned
}

function turningAngles(points) {
  const angles = []
  for (let index = 1; index < points.length - 1; index++) {
    const before = points[index - 1]
    const point = points[index]
    const after = points[index + 1]
    const first = { x: point.x - before.x, y: point.y - before.y }
    const second = { x: after.x - point.x, y: after.y - point.y }
    const denominator = Math.hypot(first.x, first.y) * Math.hypot(second.x, second.y)
    if (denominator < 1e-8) continue
    angles.push(Math.atan2(
      first.x * second.y - first.y * second.x,
      first.x * second.x + first.y * second.y
    ))
  }
  return angles
}

export function curvatureMetrics(points) {
  const angles = turningAngles(points)
  if (!angles.length) return { smoothness: 0, meanTurn: 0, sharpFraction: 0, directionChanges: 0 }
  const absolute = angles.map(Math.abs)
  const meanTurn = absolute.reduce((sum, value) => sum + value, 0) / absolute.length
  const sharpFraction = absolute.filter(value => value > 0.45).length / absolute.length
  const gradualFraction = absolute.filter(value => value <= 0.45).length / absolute.length
  let directionChanges = 0
  let previousSign = 0
  for (const angle of angles) {
    const sign = Math.sign(angle)
    if (sign && previousSign && sign !== previousSign) directionChanges++
    if (sign) previousSign = sign
  }
  let variation = 0
  for (let index = 1; index < absolute.length; index++) variation += Math.abs(absolute[index] - absolute[index - 1])
  variation /= Math.max(1, absolute.length - 1)
  const smoothness = Math.max(0, Math.min(1,
    gradualFraction * (1 - sharpFraction) * (1 - Math.min(1, variation / Math.max(meanTurn, 0.02)))
  ))
  return { smoothness, meanTurn, sharpFraction, directionChanges }
}

export function preprocessSimpleStroke(rawPoints, id) {
  const original = cleanPoints(rawPoints)
  if (original.length < 2) {
    return { id, points: original, simplifiedPoints: original, original, closed: false, length: 0, perimeter: 0, bounds: boundingBox(original.length ? original : [{ x: 0, y: 0 }]), resampled: original, pointCount: rawPoints.length, simplifiedPointCount: original.length }
  }
  const initialBounds = boundingBox(original)
  const scale = Math.max(Math.hypot(initialBounds.width, initialBounds.height), 1)
  const closed = dist(original[0], original[original.length - 1]) <= scale * 0.1
  const epsilon = Math.max(scale * 0.012, 0.04)
  let simplifiedPoints = simplify(original, epsilon, true)
  while (simplifiedPoints.length > 80) {
    simplifiedPoints = simplify(original, epsilon * 1.35, true)
    if (simplifiedPoints.length <= 80) break
  }
  const length = polygonPerimeter(original, closed)
  const geometry = analyzeGeometry(original, closed)
  return {
    id,
    points: simplifiedPoints,
    simplifiedPoints,
    original,
    closed,
    length,
    perimeter: length,
    bounds: boundingBox(simplifiedPoints),
    boundingBox: boundingBox(simplifiedPoints),
    resampled: simplifiedPoints,
    pointCount: rawPoints.length,
    simplifiedPointCount: simplifiedPoints.length,
    curvature: geometry,
    geometry
  }
}
