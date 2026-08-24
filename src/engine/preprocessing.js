// preprocessing.js
// Turns raw pointer input (noisy, unevenly spaced) into a clean set of
// mathematical points ready for model fitting, while preserving the
// original stroke for visual comparison.

import { dist, polylineLength, centroid, boundingBox, polygonPerimeter, signedArea } from './geometryUtils.js'

// 1-2. Remove duplicate / near-duplicate points and obvious outlier jumps
function removeDuplicatesAndOutliers(pts) {
  if (pts.length < 2) return pts
  const cleaned = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const prev = cleaned[cleaned.length - 1]
    const d = dist(prev, pts[i])
    if (d < 0.4) continue // duplicate / jitter, essentially the same point
    cleaned.push(pts[i])
  }
  if (cleaned.length < 3) return cleaned

  // outlier jump detection: a point whose distance to both neighbours is a
  // large multiple of the local median step gets dropped and neighbours reconnected
  const steps = []
  for (let i = 1; i < cleaned.length; i++) steps.push(dist(cleaned[i - 1], cleaned[i]))
  const sorted = [...steps].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)] || 1
  const threshold = Math.max(median * 8, 40)

  const result = [cleaned[0]]
  for (let i = 1; i < cleaned.length - 1; i++) {
    const dPrev = dist(cleaned[i - 1], cleaned[i])
    const dNext = dist(cleaned[i], cleaned[i + 1])
    if (dPrev > threshold && dNext > threshold) continue // isolated spike
    result.push(cleaned[i])
  }
  result.push(cleaned[cleaned.length - 1])
  return result
}

// 3. Resample to approximately uniform arc-length spacing
export function resampleUniform(pts, targetCount) {
  if (pts.length < 2) return pts
  const total = polylineLength(pts)
  if (total < 1e-6) return pts
  const step = total / (targetCount - 1)

  const out = [pts[0]]
  let segIdx = 0
  let segStart = pts[0]
  let segEnd = pts[1]
  let segLenRemaining = dist(segStart, segEnd)
  let accumulated = 0

  for (let i = 1; i < targetCount - 1; i++) {
    let targetDist = step
    while (targetDist > segLenRemaining && segIdx < pts.length - 2) {
      targetDist -= segLenRemaining
      segIdx++
      segStart = pts[segIdx]
      segEnd = pts[segIdx + 1]
      segLenRemaining = dist(segStart, segEnd)
    }
    const t = segLenRemaining > 1e-9 ? targetDist / segLenRemaining : 0
    const newPt = {
      x: segStart.x + (segEnd.x - segStart.x) * t,
      y: segStart.y + (segEnd.y - segStart.y) * t
    }
    out.push(newPt)
    segLenRemaining -= targetDist
    segStart = newPt
  }
  out.push(pts[pts.length - 1])
  return out
}

// 4. Smooth small jitter with a light moving-average while preserving corners
// (corners are detected by local turning angle and excluded from heavy smoothing)
export function smoothStroke(pts, windowSize = 3, closed = false) {
  if (pts.length < 5) return pts
  const angles = localTurningAngles(pts)
  const out = pts.map((p, i) => {
    if (closed && (i < windowSize || i >= pts.length - windowSize)) return p
    const isCorner = angles[i] !== undefined && Math.abs(angles[i]) > 0.9 // ~50 degrees
    if (isCorner) return p
    let sx = 0, sy = 0, count = 0
    for (let k = -windowSize; k <= windowSize; k++) {
      const idx = i + k
      if (idx < 0 || idx >= pts.length) continue
      sx += pts[idx].x
      sy += pts[idx].y
      count++
    }
    return { x: sx / count, y: sy / count }
  })
  return out
}

function localTurningAngles(pts) {
  const angles = new Array(pts.length)
  for (let i = 1; i < pts.length - 1; i++) {
    const v1 = { x: pts[i].x - pts[i - 1].x, y: pts[i].y - pts[i - 1].y }
    const v2 = { x: pts[i + 1].x - pts[i].x, y: pts[i + 1].y - pts[i].y }
    const len1 = Math.hypot(v1.x, v1.y), len2 = Math.hypot(v2.x, v2.y)
    if (len1 < 1e-6 || len2 < 1e-6) { angles[i] = 0; continue }
    const cross = (v1.x * v2.y - v1.y * v2.x) / (len1 * len2)
    const dot = (v1.x * v2.x + v1.y * v2.y) / (len1 * len2)
    angles[i] = Math.atan2(cross, dot)
  }
  return angles
}

// Determine if a stroke is "closed" (end point near start point relative to its own size)
export function isClosedStroke(pts) {
  if (pts.length < 4) return false
  const bb = boundingBox(pts)
  const scale = Math.hypot(bb.width, bb.height) || 1
  const gap = dist(pts[0], pts[pts.length - 1])
  return gap <= scale * 0.08
}

// Estimate total absolute turning (sum |curvature| * ds), useful for periodicity /
// complexity heuristics, plus direction-change count.
export function turningBehaviour(pts) {
  const angles = localTurningAngles(pts)
  let total = 0
  let directionChanges = 0
  let lastSign = 0
  for (const a of angles) {
    if (a === undefined) continue
    total += Math.abs(a)
    const sign = Math.sign(a)
    if (sign !== 0 && lastSign !== 0 && sign !== lastSign) directionChanges++
    if (sign !== 0) lastSign = sign
  }
  return { totalTurning: total, directionChanges }
}

// Crude symmetry detection: compares the shape to its mirror image about the
// vertical axis through the centroid (after normalisation) and reports a score.
export function symmetryScore(pts) {
  const c = centroid(pts)
  const bb = boundingBox(pts)
  const scale = Math.max(bb.width, bb.height) || 1
  const norm = pts.map(p => ({ x: (p.x - c.x) / scale, y: (p.y - c.y) / scale }))
  let err = 0
  for (const p of norm) {
    const mirrored = { x: -p.x, y: p.y }
    let best = Infinity
    for (const q of norm) {
      const d = Math.hypot(mirrored.x - q.x, mirrored.y - q.y)
      if (d < best) best = d
    }
    err += best
  }
  const avgErr = err / norm.length
  return Math.max(0, 1 - avgErr * 2) // 1 = highly symmetric, 0 = not
}

export function preprocessStroke(rawPts) {
  if (rawPts.length < 2) {
    return {
      original: rawPts,
      cleaned: rawPts,
      resampled: rawPts,
      closed: false,
      centroid: rawPts[0] || { x: 0, y: 0 },
      boundingBox: boundingBox(rawPts.length ? rawPts : [{ x: 0, y: 0 }]),
      perimeter: 0,
      turning: { totalTurning: 0, directionChanges: 0 },
      symmetry: 0
    }
  }

  const deduped = removeDuplicatesAndOutliers(rawPts)
  const closed = isClosedStroke(deduped)
  const rawLength = polylineLength(deduped)
  const targetCount = Math.min(400, Math.max(80, Math.round(rawLength / 1.5)))
  const resampledRaw = resampleUniform(deduped, targetCount)
  const smoothed = smoothStroke(resampledRaw, 2, closed)

  const bb = boundingBox(smoothed)
  const c = centroid(smoothed)
  const perimeter = polygonPerimeter(smoothed, closed)
  const turning = turningBehaviour(smoothed)
  const symmetry = symmetryScore(smoothed)
  const area = closed ? Math.abs(signedArea(smoothed)) : 0

  return {
    original: rawPts,        // preserved, never mutated
    cleaned: deduped,
    resampled: smoothed,
    closed,
    closureGap: dist(deduped[0], deduped[deduped.length - 1]),
    scale: Math.hypot(bb.width, bb.height) || 1,
    centroid: c,
    boundingBox: bb,
    perimeter,
    area,
    turning,
    symmetry
  }
}

// Combine several strokes' bounding info, used to decide whether to analyse
// strokes jointly or as separate components.
export function strokesAreSeparateComponents(strokes) {
  if (strokes.length < 2) return false
  const boxes = strokes.map(s => boundingBox(s))
  // if bounding boxes don't overlap meaningfully, treat as separate components
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      const overlapX = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)
      const overlapY = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY)
      if (overlapX < 0 || overlapY < 0) return true
    }
  }
  return false
}
