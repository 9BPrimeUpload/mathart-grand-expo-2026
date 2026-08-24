// fitSpline.js
// Final-resort model: a piecewise cubic (Catmull-Rom) spline through a
// reduced set of control points taken from the stroke itself. This is
// legitimate piecewise mathematics -- each segment is a real cubic Bezier
// polynomial in t -- used when no global closed-form equation captures the
// artwork well enough within a reasonable Fourier term budget.

import { similarityScore } from './similarity.js'

function catmullRomToBezierSegment(p0, p1, p2, p3) {
  // Standard Catmull-Rom -> cubic Bezier control point conversion (tension 0.5)
  const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 }
  const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 }
  return { p0: p1, c1, c2, p1End: p2 }
}

function sampleBezier(seg, steps) {
  const out = []
  for (let i = 0; i < steps; i++) {
    const t = i / steps
    const mt = 1 - t
    const x = mt ** 3 * seg.p0.x + 3 * mt * mt * t * seg.c1.x + 3 * mt * t * t * seg.c2.x + t ** 3 * seg.p1End.x
    const y = mt ** 3 * seg.p0.y + 3 * mt * mt * t * seg.c1.y + 3 * mt * t * t * seg.c2.y + t ** 3 * seg.p1End.y
    out.push({ x, y })
  }
  return out
}

export function fitSpline(pts, closed) {
  // pick control points: downsample stroke to a manageable count of knots
  const knotCount = Math.max(6, Math.min(24, Math.round(pts.length / 8)))
  const knots = []
  for (let i = 0; i < knotCount; i++) {
    const idx = Math.round((i / (knotCount - 1)) * (pts.length - 1))
    knots.push(pts[idx])
  }
  if (closed) knots.push(knots[0])

  const extended = closed
    ? [knots[knots.length - 2], ...knots, knots[1]]
    : [knots[0], ...knots, knots[knots.length - 1]]

  const segments = []
  for (let i = 0; i < extended.length - 3; i++) {
    segments.push(catmullRomToBezierSegment(extended[i], extended[i + 1], extended[i + 2], extended[i + 3]))
  }

  const reconstruction = []
  for (const seg of segments) reconstruction.push(...sampleBezier(seg, 20))
  reconstruction.push(knots[knots.length - 1])

  const similarity = similarityScore(pts, reconstruction)

  return {
    type: 'spline',
    params: {
      knots,
      segments: segments.length,
      bezierSegments: segments,
      closed
    },
    reconstruction,
    similarity,
    explanation: `This artwork is too irregular for one global equation, so it's represented as ${segments.length} piecewise cubic curves stitched together smoothly -- each one a genuine polynomial segment.`
  }
}
