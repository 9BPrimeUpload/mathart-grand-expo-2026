// geometryUtils.js
// Small, dependency-free linear algebra + geometry helpers used by every
// model fitter. Everything here is plain JavaScript so the whole engine
// runs locally in the browser with no network / AI calls.

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function polylineLength(pts) {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += dist(pts[i - 1], pts[i])
  return len
}

export function centroid(pts) {
  let x = 0, y = 0
  for (const p of pts) { x += p.x; y += p.y }
  return { x: x / pts.length, y: y / pts.length }
}

export function boundingBox(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const p of pts) {
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY }
}

// ---- Linear algebra: solve A x = b via Gaussian elimination with partial pivoting ----
export function solveLinearSystem(A, b) {
  const n = A.length
  const M = A.map((row, i) => [...row, b[i]])

  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r
    }
    if (Math.abs(M[pivot][col]) < 1e-12) continue // singular-ish column, skip
    ;[M[col], M[pivot]] = [M[pivot], M[col]]

    for (let r = 0; r < n; r++) {
      if (r === col) continue
      const factor = M[r][col] / M[col][col]
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c]
    }
  }

  const x = new Array(n).fill(0)
  for (let r = 0; r < n; r++) {
    if (Math.abs(M[r][r]) < 1e-12) { x[r] = 0; continue }
    x[r] = M[r][n] / M[r][r]
  }
  return x
}

// Least squares solve for design matrix X (m x k) and targets y (m) -> coeffs (k)
// Solves the normal equations (X^T X) c = X^T y
export function leastSquares(X, y) {
  const m = X.length
  const k = X[0].length
  const XtX = Array.from({ length: k }, () => new Array(k).fill(0))
  const Xty = new Array(k).fill(0)

  for (let i = 0; i < m; i++) {
    for (let a = 0; a < k; a++) {
      Xty[a] += X[i][a] * y[i]
      for (let bIdx = 0; bIdx < k; bIdx++) {
        XtX[a][bIdx] += X[i][a] * X[i][bIdx]
      }
    }
  }
  // tiny ridge term for numerical stability on ill-conditioned fits
  for (let a = 0; a < k; a++) XtX[a][a] += 1e-9

  return solveLinearSystem(XtX, Xty)
}

export function mean(arr) {
  return arr.reduce((s, v) => s + v, 0) / arr.length
}

export function linspace(start, end, n) {
  if (n === 1) return [start]
  const out = new Array(n)
  const step = (end - start) / (n - 1)
  for (let i = 0; i < n; i++) out[i] = start + step * i
  return out
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

// Approximate arc-length parametrisation t in [0, 2*PI) for a (possibly closed) polyline.
export function arcLengthParametrize(pts, closed) {
  const n = pts.length
  const cum = [0]
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]))
  if (closed) cum.push(cum[n - 1] + dist(pts[n - 1], pts[0]))
  const total = cum[cum.length - 1] || 1
  return pts.map((_, i) => (cum[i] / total) * 2 * Math.PI)
}

// distance from point to a discretised curve (array of points): min distance to any segment
export function pointToPolylineDist(p, curvePts) {
  let best = Infinity
  for (let i = 0; i < curvePts.length - 1; i++) {
    const d = pointToSegmentDist(p, curvePts[i], curvePts[i + 1])
    if (d < best) best = d
  }
  if (curvePts.length === 1) best = dist(p, curvePts[0])
  return best
}

function pointToSegmentDist(p, a, b) {
  const abx = b.x - a.x, aby = b.y - a.y
  const len2 = abx * abx + aby * aby
  if (len2 < 1e-12) return dist(p, a)
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2
  t = clamp(t, 0, 1)
  const proj = { x: a.x + t * abx, y: a.y + t * aby }
  return dist(p, proj)
}

export function polygonPerimeter(pts, closed) {
  let per = polylineLength(pts)
  if (closed && pts.length > 1) per += dist(pts[pts.length - 1], pts[0])
  return per
}

// Shoelace formula, returns signed area (positive = counter-clockwise)
export function signedArea(pts) {
  let a = 0
  const n = pts.length
  for (let i = 0; i < n; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % n]
    a += p1.x * p2.y - p2.x * p1.y
  }
  return a / 2
}
