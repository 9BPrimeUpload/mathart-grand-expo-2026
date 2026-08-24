import concaveman from 'concaveman'
import { orient2d } from 'robust-predicates'
import { boundingBox, dist, polygonPerimeter, signedArea } from './geometryUtils.js'

function localTurningAngles(points) {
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

function segmentsIntersect(a, b, c, d) {
  const ab = orient2d(a.x, a.y, b.x, b.y)
  const ac = orient2d(a.x, a.y, c.x, c.y)
  const ad = orient2d(a.x, a.y, d.x, d.y)
  const cd = orient2d(c.x, c.y, d.x, d.y)
  const ca = orient2d(c.x, c.y, a.x, a.y)
  const cb = orient2d(c.x, c.y, b.x, b.y)
  return ab * ac < 0 && ab * ad < 0 && cd * ca < 0 && cd * cb < 0
}

function selfIntersectionCount(points, closed) {
  const edgeCount = closed ? points.length : points.length - 1
  let intersections = 0
  for (let first = 0; first < edgeCount; first++) {
    const firstEnd = (first + 1) % points.length
    for (let second = first + 2; second < edgeCount; second++) {
      const secondEnd = (second + 1) % points.length
      if (first === 0 && secondEnd === 0) continue
      if (segmentsIntersect(points[first], points[firstEnd], points[second], points[secondEnd])) intersections++
    }
  }
  return intersections
}

export function analyzeGeometry(points, closed = false) {
  const bounds = boundingBox(points.length ? points : [{ x: 0, y: 0 }])
  const diagonal = Math.max(Math.hypot(bounds.width, bounds.height), 1e-9)
  const endpointDistance = points.length > 1 ? dist(points[0], points[points.length - 1]) : 0
  const arcLength = polygonPerimeter(points, closed)
  const angles = localTurningAngles(points)
  const absoluteAngles = angles.map(Math.abs)
  const meanTurn = absoluteAngles.length
    ? absoluteAngles.reduce((sum, value) => sum + value, 0) / absoluteAngles.length
    : 0
  const sharpFraction = absoluteAngles.length
    ? absoluteAngles.filter(value => value > 0.45).length / absoluteAngles.length
    : 0
  let directionChanges = 0
  let previousSign = 0
  for (const angle of angles) {
    const sign = Math.sign(angle)
    if (sign && previousSign && sign !== previousSign) directionChanges++
    if (sign) previousSign = sign
  }
  let curvatureVariation = 0
  for (let index = 1; index < absoluteAngles.length; index++) curvatureVariation += Math.abs(absoluteAngles[index] - absoluteAngles[index - 1])
  curvatureVariation /= Math.max(1, absoluteAngles.length - 1)
  const gradualFraction = absoluteAngles.length
    ? absoluteAngles.filter(value => value <= 0.45).length / absoluteAngles.length
    : 0
  const smoothness = Math.max(0, Math.min(1,
    gradualFraction * (1 - sharpFraction) * (1 - Math.min(1, curvatureVariation / Math.max(meanTurn, 0.02)))
  ))
  const closureRatio = endpointDistance / diagonal
  const straightness = arcLength > 0 ? Math.min(1, diagonal / arcLength) : 1
  const hull = points.length >= 3 ? concaveman(points.map(point => [point.x, point.y]), 2) : []
  return {
    pointCount: points.length,
    simplifiedPointCount: points.length,
    arcLength,
    perimeter: arcLength,
    bounds,
    width: bounds.width,
    height: bounds.height,
    aspectRatio: bounds.height > 1e-9 ? bounds.width / bounds.height : Infinity,
    endpointDistance,
    closureRatio,
    signedArea: closed ? signedArea(points) : 0,
    selfIntersectionCount: selfIntersectionCount(points, closed),
    localTurningAngles: angles,
    curvatureVariation,
    meanTurn,
    directionChanges,
    directionChangeDistribution: { positive: angles.filter(angle => angle > 0).length, negative: angles.filter(angle => angle < 0).length },
    sharpFraction,
    straightness,
    smoothness,
    periodicity: { directionChanges, totalTurning: absoluteAngles.reduce((sum, value) => sum + value, 0) },
    hullVertexCount: hull.length
  }
}

export function classifyGeometry(features, closed) {
  if (features.straightness > 0.985 && features.meanTurn < 0.02) return 'LINE'
  if (features.sharpFraction > 0.22) return closed ? 'POLYLINE / POLYGON' : 'POLYLINE'
  if (closed && features.smoothness > 0.55 && features.selfIntersectionCount === 0) return 'SMOOTH CLOSED CURVE'
  if (features.smoothness > 0.45) return features.directionChanges >= 2 && features.directionChanges <= Math.max(2, features.pointCount * 0.08) ? 'SINE-LIKE' : 'SMOOTH CURVE'
  return 'FREEFORM'
}
