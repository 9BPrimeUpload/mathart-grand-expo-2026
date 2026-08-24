// examples.js
// Produces ready-made stroke point arrays (in math coordinates) so users can
// see the engine's capabilities without drawing first.

function jitter(v, amount) {
  return v + (Math.random() - 0.5) * amount
}

export const EXAMPLES = {
  line: () => [linspacePts(-8, 8, 40).map(x => ({ x, y: jitter(0.7 * x - 1, 0.15) }))],
  circle: () => [circlePts(0, 0, 5, 90, 0.08)],
  parabola: () => [linspacePts(-6, 6, 50).map(x => ({ x, y: jitter(0.35 * x * x - 4, 0.15) }))],
  sine: () => [linspacePts(-9, 9, 90).map(x => ({ x, y: jitter(3 * Math.sin(x), 0.1) }))],
  spiral: () => [spiralPts(140)],
  flower: () => [rosePts(5, 5, 200)],
  heart: () => [heartPts(200)],
  squiggle: () => [squigglePts(150)]
}

function linspacePts(a, b, n) {
  const out = []
  for (let i = 0; i < n; i++) out.push(a + ((b - a) * i) / (n - 1))
  return out
}

function circlePts(h, k, r, n, noise) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI
    out.push({ x: h + jitter(r * Math.cos(t), noise), y: k + jitter(r * Math.sin(t), noise) })
  }
  return out
}

function spiralPts(n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 6 * Math.PI
    const r = 0.35 * t
    out.push({ x: r * Math.cos(t), y: r * Math.sin(t) })
  }
  return out
}

function rosePts(petals, size, n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI
    const r = size * Math.cos(petals * t)
    out.push({ x: r * Math.cos(t), y: r * Math.sin(t) })
  }
  return out
}

function heartPts(n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 * Math.PI
    const x = 16 * Math.pow(Math.sin(t), 3)
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    out.push({ x: x * 0.35, y: y * 0.35 })
  }
  return out
}

function squigglePts(n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const x = -8 + 16 * t
    const y = 2.5 * Math.sin(4 * Math.PI * t) + 1.2 * Math.sin(9 * t) + jitter(0, 0.2)
    out.push({ x, y })
  }
  return out
}
