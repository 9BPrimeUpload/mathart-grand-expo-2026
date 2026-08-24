import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeStrokes } from '../src/engine/modelSelector.js'

const samples = (count, pointAt) => Array.from({ length: count }, (_, index) => pointAt(index, count))
const circle = (radiusX, radiusY = radiusX) => samples(96, (index, count) => {
  const angle = (index / (count - 1)) * Math.PI * 2
  return { x: radiusX * Math.cos(angle), y: radiusY * Math.sin(angle) }
})

const shapes = [
  ['Straight line', [{ x: 0, y: 0 }, { x: 10, y: 5 }]],
  ['Horizontal line', samples(60, index => ({ x: index / 5, y: 0 }))],
  ['Diagonal line', samples(60, index => ({ x: index / 5, y: index / 10 }))],
  ['Triangle', [{ x: 0, y: 0 }, { x: 5, y: 8 }, { x: 10, y: 0 }, { x: 0, y: 0 }]],
  ['Square', [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 6 }, { x: 0, y: 6 }, { x: 0, y: 0 }]],
  ['Circle', circle(4)],
  ['Ellipse', circle(6, 3)],
  ['Parabola', samples(90, index => { const x = index / 10 - 4; return { x, y: x * x / 5 } })],
  ['Semicircle', samples(90, (index, count) => { const angle = (index / (count - 1)) * Math.PI; return { x: 4 * Math.cos(angle), y: 4 * Math.sin(angle) } })],
  ['Smooth arch', samples(90, index => { const x = index / 10; return { x, y: 4 - (x - 4) ** 2 / 4 } })],
  ['Sine wave', samples(160, index => ({ x: index / 10, y: 2 * Math.sin(index / 8) }))],
  ['Spiral', samples(160, (index, count) => { const angle = (index / (count - 1)) * Math.PI * 4; const radius = 0.2 + angle * 0.35; return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) } })],
  ['Random smooth squiggle', samples(140, index => ({ x: index / 12, y: Math.sin(index / 10) + 0.3 * Math.sin(index / 3.7) }))],
  ['Sharp zigzag', [{ x: 0, y: 0 }, { x: 2, y: 4 }, { x: 4, y: 0 }, { x: 6, y: 4 }, { x: 8, y: 0 }]],
  ['Multiple disconnected strokes', [[{ x: 0, y: 0 }, { x: 6, y: 3 }], [{ x: 10, y: 0 }, { x: 13, y: 4 }, { x: 16, y: 0 }, { x: 10, y: 0 }]]],
  ['Handwritten Malayalam multi-component', [[{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 0 }, { x: 3, y: 2 }, { x: 4, y: 0 }], circle(1.5).map(point => ({ x: point.x + 7, y: point.y + 2 })), [{ x: 11, y: 0 }, { x: 12, y: 3 }, { x: 14, y: 1 }, { x: 15, y: 3 }]]]
]

test('reports the requested shape benchmark without hardcoded selector branches', () => {
  const report = shapes.map(([name, strokes]) => {
    const components = strokes.length && typeof strokes[0]?.x === 'number' ? [strokes] : strokes
    const result = analyzeStrokes(components)
    const models = result.components.map(component => component.model?.type || 'none')
    const classifications = result.components.map(component => component.processed.geometry?.classification || 'none')
    return { name, models, classifications, similarity: result.similarity }
  })
  for (const entry of report) {
    assert.ok(entry.models.length > 0, `${entry.name} produced no model`)
    assert.ok(entry.models.every(model => model !== 'none'), `${entry.name} has an unresolved component`)
    console.log(`${entry.name} | ${entry.models.join(', ')} | ${entry.classifications.join(', ')} | ${entry.similarity.toFixed(1)}%`)
  }
  assert.equal(report[14].models.length, 2)
  assert.equal(report[15].models.length, 3)
})
