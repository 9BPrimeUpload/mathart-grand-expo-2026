import { evaluate, compile } from 'mathjs'

const compiledExpressions = new Map()

export function evaluateExpression(expression, variables = {}) {
  if (!compiledExpressions.has(expression)) compiledExpressions.set(expression, compile(expression))
  const value = compiledExpressions.get(expression).evaluate(variables)
  return Number.isFinite(value) ? value : NaN
}

export function evaluateModel(model, value) {
  if (!model) return { x: NaN, y: NaN }
  if (model.evaluate) return model.evaluate(value)
  if (model.expression) return { x: value, y: evaluateExpression(model.expression, { x: value }) }
  return { x: NaN, y: NaN }
}

export function distanceBetween(first, second) {
  const dx = first.x - second.x
  const dy = first.y - second.y
  return evaluate(`sqrt((${dx})^2 + (${dy})^2)`)
}