import regression from 'regression'
import { boundingBox } from './geometryUtils.js'
import { evaluateExpression } from './mathEvaluator.js'
import { similarityScore } from './similarity.js'

function expressionFor(family, equation) {
  if (family === 'linear' || family === 'polynomial') {
    return equation.map((coefficient, degree) => `(${coefficient})*x^${degree}`).reverse().join('+')
  }
  if (family === 'exponential') return `(${equation[0]})*exp(${equation[1]}*x)`
  if (family === 'logarithmic') return `(${equation[0]})*log(x)+(${equation[1]})`
  return `(${equation[0]})*x^(${equation[1]})`
}

function sample(expression, bounds, count = 96) {
  const points = []
  for (let index = 0; index < count; index++) {
    const x = bounds.minX + (bounds.width * index) / (count - 1)
    const y = evaluateExpression(expression, { x })
    if (Number.isFinite(y)) points.push({ x, y })
  }
  return points
}

function fitFamily(points, family, order) {
  if (points.length < 3) return null
  const data = points.map(point => [point.x, point.y])
  let result
  try {
    result = family === 'polynomial'
      ? regression.polynomial(data, { order })
      : regression[family](data)
  } catch {
    return null
  }
  const expression = expressionFor(family, result.equation)
  const reconstruction = sample(expression, boundingBox(points))
  if (reconstruction.length < 2) return null
  return {
    type: family,
    params: { coefficients: result.equation.slice(), expression, r2: result.r2, order },
    expression,
    reconstruction,
    similarity: similarityScore(points, reconstruction),
    explanation: `${family} regression was evaluated numerically against the stroke geometry.`
  }
}

export function fitRegressionCandidates(points, geometry) {
  if (points.length < 5 || geometry.width < 1e-6) return []
  const candidates = [fitFamily(points, 'linear')]
  for (const order of [2, 3]) candidates.push(fitFamily(points, 'polynomial', order))
  if (geometry.height > geometry.width * 0.08) {
    candidates.push(fitFamily(points.filter(point => point.y > 0), 'exponential'))
    candidates.push(fitFamily(points.filter(point => point.x > 0), 'logarithmic'))
    candidates.push(fitFamily(points.filter(point => point.x > 0 && point.y > 0), 'power'))
  }
  return candidates.filter(Boolean)
}