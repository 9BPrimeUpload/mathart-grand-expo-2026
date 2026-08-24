// fitLinesPolygons.js
// Fits: straight line, triangle, rectangle, regular polygon, general polygon.
// Uses PCA for line direction (works for vertical lines, unlike plain y=ax+b
// regression) and Ramer-Douglas-Peucker for corner detection.

import { centroid, dist } from './geometryUtils.js'
import { similarityScore } from './similarity.js'

// ---------- Line (PCA-based total least squares) ----------
export function fitLine(pts) {
  const c = centroid(pts)
  let sxx = 0, sxy = 0, syy = 0
  for (const p of pts) {
    const dx = p.x - c.x, dy = p.y - c.y
    sxx += dx * dx; sxy += dx * dy; syy += dy * dy
  }
  // principal direction via 2x2 eigen-decomposition (closed form)
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy)
  const dirx = Math.cos(theta), diry = Math.sin(theta)

  // project extremes to get segment endpoints
  let minT = Infinity, maxT = -Infinity
  for (const p of pts) {
    const t = (p.x - c.x) * dirx + (p.y - c.y) * diry
    if (t < minT) minT = t
    if (t > maxT) maxT = t
  }
  const p1 = { x: c.x + dirx * minT, y: c.y + diry * minT }
  const p2 = { x: c.x + dirx * maxT, y: c.y + diry * maxT }
  const reconstruction = sampleSegment(p1, p2, 60)

  const slope = Math.abs(dirx) < 1e-6 ? Infinity : diry / dirx
  const intercept = slope === Infinity ? null : c.y - slope * c.x

  const similarity = similarityScore(pts, reconstruction)
  return {
    type: 'line',
    params: { slope, intercept, p1, p2 },
    reconstruction,
    similarity,
    explanation: 'Your drawing follows a roughly constant direction with little curvature, so a straight line minimises the fitting error.'
  }
}

function sampleSegment(a, b, n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  }
  return out
}

// ---------- Corner detection: Ramer-Douglas-Peucker ----------
export function detectCorners(pts, epsilon) {
  if (pts.length < 3) return pts
  const keepFlags = new Array(pts.length).fill(false)
  keepFlags[0] = true
  keepFlags[pts.length - 1] = true
  rdp(pts, 0, pts.length - 1, epsilon, keepFlags)
  const corners = []
  pts.forEach((p, i) => { if (keepFlags[i]) corners.push(p) })
  return corners
}

function rdp(pts, start, end, epsilon, keepFlags) {
  if (end <= start + 1) return
  let maxDist = -1, maxIdx = -1
  const a = pts[start], b = pts[end]
  for (let i = start + 1; i < end; i++) {
    const d = perpendicularDist(pts[i], a, b)
    if (d > maxDist) { maxDist = d; maxIdx = i }
  }
  if (maxDist > epsilon) {
    keepFlags[maxIdx] = true
    rdp(pts, start, maxIdx, epsilon, keepFlags)
    rdp(pts, maxIdx, end, epsilon, keepFlags)
  }
}

function perpendicularDist(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y
  const len = Math.hypot(abx, aby)
  if (len < 1e-9) return dist(p, a)
  return Math.abs((p.x - a.x) * aby - (p.y - a.y) * abx) / len
}

// ---------- Polygon (triangle / rectangle / regular / general) ----------
export function fitPolygon(pts, closed) {
  if (!closed || pts.length < 8) return null
  const corners = detectTurningCorners(pts)
  const n = corners.length
  if (n < 3 || n > 12) return null

  const reconstruction = closedPolylineSample(corners, 80)
  const similarity = similarityScore(pts, reconstruction)

  // classify
  const sideLengths = corners.map((c, i) => dist(c, corners[(i + 1) % n]))
  const avgSide = sideLengths.reduce((s, v) => s + v, 0) / n
  const sideVariance = sideLengths.reduce((s, v) => s + (v - avgSide) ** 2, 0) / n
  const sideCV = Math.sqrt(sideVariance) / (avgSide || 1) // coefficient of variation

  const angles = corners.map((c, i) => interiorAngle(corners[(i - 1 + n) % n], c, corners[(i + 1) % n]))
  const avgAngle = angles.reduce((s, v) => s + v, 0) / n
  const angleVariance = angles.reduce((s, v) => s + (v - avgAngle) ** 2, 0) / n
  const angleCV = Math.sqrt(angleVariance) / (avgAngle || 1)

  let type = 'polygon'
  let label = `${n}-sided polygon`
  if (n === 3) { type = 'triangle'; label = classifyTriangle(sideLengths) }
  else if (n === 4 && angleCV < 0.12) { type = 'rectangle'; label = sideCV < 0.1 ? 'Square' : 'Rectangle' }
  else if (sideCV < 0.15 && angleCV < 0.12) { type = 'regular-polygon'; label = `Regular ${n}-gon` }

  return {
    type,
    params: { corners, sideLengths, n, label },
    reconstruction,
    similarity,
    explanation: n === 3
      ? 'Your drawing has three dominant corners connected by roughly straight edges, matching a triangle.'
      : `Your drawing has ${n} dominant corners connected by roughly straight edges, matching a ${label.toLowerCase()}.`
  }
}

function detectTurningCorners(pts) {
  const n = pts.length
  const window = Math.max(2, Math.round(n / 80))
  const candidates = []
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - window + n) % n]
    const curr = pts[i]
    const next = pts[(i + window) % n]
    const incoming = { x: curr.x - prev.x, y: curr.y - prev.y }
    const outgoing = { x: next.x - curr.x, y: next.y - curr.y }
    const incomingLength = Math.hypot(incoming.x, incoming.y)
    const outgoingLength = Math.hypot(outgoing.x, outgoing.y)
    if (incomingLength < 1e-6 || outgoingLength < 1e-6) continue
    const dot = (incoming.x * outgoing.x + incoming.y * outgoing.y) / (incomingLength * outgoingLength)
    const cross = (incoming.x * outgoing.y - incoming.y * outgoing.x) / (incomingLength * outgoingLength)
    candidates.push({ index: i, score: Math.abs(Math.atan2(cross, dot)) })
  }

  candidates.sort((a, b) => b.score - a.score)
  const minSeparation = Math.max(4, Math.round(n * 0.08))
  const selected = []
  for (const candidate of candidates) {
    if (candidate.score < 0.3) break
    const separated = selected.every(other => {
      const delta = Math.abs(candidate.index - other.index)
      return Math.min(delta, n - delta) >= minSeparation
    })
    if (separated) selected.push(candidate)
    if (selected.length === 12) break
  }

  selected.sort((a, b) => a.index - b.index)
  return selected.map(candidate => pts[candidate.index])
}

function classifyTriangle(sides) {
  const [a, b, c] = sides
  const eq = (x, y) => Math.abs(x - y) / Math.max(x, y) < 0.08
  if (eq(a, b) && eq(b, c)) return 'Equilateral triangle'
  if (eq(a, b) || eq(b, c) || eq(a, c)) return 'Isosceles triangle'
  return 'Scalene triangle'
}

function interiorAngle(prev, curr, next) {
  const v1 = { x: prev.x - curr.x, y: prev.y - curr.y }
  const v2 = { x: next.x - curr.x, y: next.y - curr.y }
  const dot = v1.x * v2.x + v1.y * v2.y
  const len1 = Math.hypot(v1.x, v1.y), len2 = Math.hypot(v2.x, v2.y)
  return Math.acos(Math.max(-1, Math.min(1, dot / (len1 * len2 || 1))))
}

function closedPolylineSample(corners, totalPts) {
  const n = corners.length
  const perim = corners.reduce((s, c, i) => s + dist(c, corners[(i + 1) % n]), 0) || 1
  const out = []
  for (let i = 0; i < n; i++) {
    const a = corners[i], b = corners[(i + 1) % n]
    const edgeLength = dist(a, b)
    const edgePts = Math.max(8, Math.round(totalPts * edgeLength / perim))
    for (let k = 0; k < edgePts; k++) {
      const t = k / edgePts
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
  }
  out.push(out[0])
  return out
}

function boundingBoxOf(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y)
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}
