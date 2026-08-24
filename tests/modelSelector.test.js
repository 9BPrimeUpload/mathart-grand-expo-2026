import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeStrokes } from '../src/engine/modelSelector.js'
import { toDesmosText, toLatex } from '../src/engine/equationFormat.js'
import { fitRegressionCandidates } from '../src/engine/fitRegression.js'

const samples = (count, pointAt) => Array.from({ length: count }, (_, index) => pointAt(index, count))

test('generates regression candidates through the shared mathematical evaluator', () => {
  const points = samples(30, index => {
    const x = index / 3 + 1
    return { x, y: 0.5 * x * x + 2 }
  })
  const candidates = fitRegressionCandidates(points, { width: 10, height: 20 })
  assert.ok(candidates.some(candidate => candidate.type === 'linear'))
  assert.ok(candidates.some(candidate => candidate.type === 'polynomial'))
  assert.ok(candidates.every(candidate => candidate.reconstruction.length > 1))
  assert.ok(candidates.every(candidate => candidate.params.expression.includes('x')))
})

test('fits each disconnected stroke with its own parameters and reconstruction', () => {
  const strokes = [
    samples(40, (i) => ({ x: i, y: 0.5 * i + 2 })),
    samples(40, (i) => ({ x: i, y: (i * i) / 30 - 3 })),
    samples(40, (i) => ({ x: i, y: 3 * Math.sin(i / 4) })),
    samples(40, (i, count) => {
      const angle = (i / (count - 1)) * Math.PI * 2
      return { x: 8 + 4 * Math.cos(angle), y: 4 + 3 * Math.sin(angle) }
    }),
    samples(40, (i) => ({ x: i, y: i % 2 ? 4 : -2 })),
    samples(40, (i) => ({ x: Math.sin(i / 5) * 4, y: i / 2 }))
  ]

  const result = analyzeStrokes(strokes)
  assert.equal(result.components.length, strokes.length)
  assert.ok(result.components.every(component => component.model?.params))
  assert.ok(result.components.every(component => component.model?.reconstruction?.length > 0))

  const parameterSignatures = result.components.map(component => JSON.stringify(component.model.params))
  assert.equal(new Set(parameterSignatures).size, strokes.length)

  for (let i = 0; i < result.components.length; i++) {
    for (let j = i + 1; j < result.components.length; j++) {
      assert.notStrictEqual(result.components[i].model.reconstruction, result.components[j].model.reconstruction)
    }
  }

  const splineComponent = result.components.find(component => component.model.type === 'spline')
  if (splineComponent) {
    const equation = toLatex(splineComponent.model)
    assert.ok(equation.includes('x_{1}(t)'))
    assert.ok(!equation.includes('B_i'))
    assert.ok(!equation.includes('+−'))
    assert.ok(!equation.includes('3-'))
  }
})

test('identical geometry may share parameters, but does not share model state', () => {
  const stroke = samples(30, (i) => ({ x: i, y: Math.sin(i / 3) }))
  const result = analyzeStrokes([stroke, stroke.map(point => ({ ...point }))])
  const [first, second] = result.components.map(component => component.model)

  assert.deepEqual(first.params, second.params)
  assert.notStrictEqual(first.params, second.params)
  assert.notStrictEqual(first.reconstruction, second.reconstruction)
})

test('exports one pasteable Desmos expression set per component', () => {
  const result = analyzeStrokes([
    samples(24, i => ({ x: i, y: i })),
    samples(24, i => ({ x: i, y: Math.sin(i / 3) + 8 }))
  ])
  const exported = toDesmosText(result.components)
  const expressions = exported.split('\n').filter(Boolean)

  assert.equal(expressions.length, result.components.length)
  assert.ok(expressions.every(expression => !expression.includes('\\')))
  assert.ok(expressions.every(expression => !expression.includes('B_i')))
})

test('reduces raw points and keeps cubic Bezier output bounded and concrete', () => {
  const stroke = samples(4000, (i, count) => ({
    x: -8 + (16 * i) / (count - 1),
    y: Math.sin(i / 40) + Math.sin(i / 13) * 0.15
  }))
  const result = analyzeStrokes([stroke])
  const component = result.components[0]
  assert.ok(component.processed.pointCount >= 3900)
  assert.ok(component.processed.simplifiedPointCount <= 50)
  assert.ok(component.model.reconstruction.length <= 241)
  if (component.model.type === 'bezier') {
    const latex = toLatex(component.model)
    const desmos = toDesmosText([component])
    assert.ok(component.model.params.segments.length <= 15)
    assert.ok(latex.includes('Segment 1'))
    assert.ok(desmos.includes('0<=u<=') && !desmos.includes('B_i'))
  }
})

test('prefers meaningful circle and sine models over close numerical overfits', () => {
  const circle = samples(48, (i, count) => {
    const angle = (i / (count - 1)) * Math.PI * 2
    return { x: 4 * Math.cos(angle), y: 4 * Math.sin(angle) }
  })
  const wave = samples(80, (i) => ({ x: i / 4, y: 2 * Math.sin(i / 5) }))
  const result = analyzeStrokes([circle, wave])
  assert.equal(result.components[0].model.type, 'circle')
  assert.equal(result.components[1].model.type, 'sinusoid')
})

test('reduces a noisy six-point triangle to three dominant polygon corners', () => {
  const triangle = [
    [-0.564752, 2.076863],
    [-2.651707, -3.498293],
    [2.148294, -3.557919],
    [2.804193, -3.080902],
    [-0.087731, 1.033385],
    [-0.684006, 2.315372],
    [-0.564752, 2.076863]
  ].map(([x, y]) => ({ x, y }))
  const result = analyzeStrokes([triangle])
  const model = result.components[0].model
  assert.equal(model.type, 'polygon')
  assert.equal(model.params.n, 3)
  assert.equal(model.reconstruction.length > 0, true)

  const exported = toDesmosText(result.components)
  assert.match(exported, /^f\(u\)=\{/)
  assert.match(exported, /\ng\(u\)=\{/)
  assert.match(exported, /\n\(f\(u\),g\(u\)\)\{0<=u<=3\}$/)
})

test('classifies smooth and angular geometry by curvature', () => {
  const samples = (count, pointAt) => Array.from({ length: count }, (_, index) => pointAt(index, count))
  const line = samples(60, index => ({ x: index / 4, y: index / 8 }))
  const circle = samples(80, (index, count) => {
    const angle = (index / (count - 1)) * Math.PI * 2
    return { x: 4 * Math.cos(angle), y: 4 * Math.sin(angle) }
  })
  const sine = samples(120, index => ({ x: index / 10, y: 2 * Math.sin(index / 7) }))
  const arch = samples(80, index => {
    const x = index / 10
    return { x, y: 4 - (x - 4) ** 2 / 4 }
  })
  const zigzag = [
    { x: 0, y: 0 }, { x: 2, y: 4 }, { x: 4, y: 0 }, { x: 6, y: 4 }, { x: 8, y: 0 }
  ]

  assert.equal(analyzeStrokes([line]).components[0].model.type, 'line')
  assert.equal(analyzeStrokes([circle]).components[0].model.type, 'circle')
  assert.equal(analyzeStrokes([sine]).components[0].model.type, 'sinusoid')
  assert.ok(['quadratic-bezier', 'bezier', 'piecewise-bezier'].includes(analyzeStrokes([arch]).components[0].model.type))
  assert.equal(analyzeStrokes([zigzag]).components[0].model.type, 'polygon')
})