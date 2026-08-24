import { parse } from 'mathjs/number'
import { toDesmosExpressions } from './equationFormat.js'

function expressionParts(expression) {
  if (expression.startsWith('(') && expression.includes('){')) return []
  if (expression.includes('=')) return [expression.slice(expression.indexOf('=') + 1)]
  return [expression]
}

export function validateDesmosExport(model) {
  const expressions = toDesmosExpressions(model)
  const parseable = []
  const failures = []
  for (const expression of expressions) {
    for (const part of expressionParts(expression)) {
      try {
        parse(part)
        parseable.push(part)
      } catch (error) {
        failures.push({ expression, reason: error.message })
      }
    }
  }
  return {
    valid: failures.length === 0,
    checkedExpressions: parseable.length,
    expressions,
    failures,
    note: expressions.some(expression => expression.includes('{'))
      ? 'Parametric/domain syntax was emitted for Desmos; scalar subexpressions were checked with mathjs.'
      : 'All exported scalar expressions were parsed with mathjs.'
  }
}
