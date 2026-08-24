// equationFormat.js
// Converts a fitted model's numeric parameters into a LaTeX string for
// rendering with KaTeX, plus a human-readable "type" label.

function fmt(n, digits = 2) {
  if (!Number.isFinite(n)) return '\\infty'
  const rounded = Math.round(n * 10 ** digits) / 10 ** digits
  if (Object.is(rounded, -0)) return '0'
  return rounded.toString()
}

function signedTerm(coef, digits = 2) {
  const v = fmt(Math.abs(coef), digits)
  return coef < 0 ? `- ${v}` : `+ ${v}`
}

export function toLatex(model) {
  if (!model) return ''
  const p = model.params

  switch (model.type) {
    case 'line': {
      if (p.slope === Infinity) return `x = ${fmt(p.p1.x)}`
      return `y = ${fmt(p.slope)}x ${signedTerm(p.intercept)}`
    }
    case 'circle':
      return `(x ${signedTerm(-p.h)})^2 + (y ${signedTerm(-p.k)})^2 = ${fmt(p.r * p.r)}`
    case 'ellipse':
      return `\\frac{u^2}{${fmt(p.a * p.a)}} + \\frac{v^2}{${fmt(p.b * p.b)}} = 1 \\quad (\\text{rotated } ${fmt((p.theta * 180) / Math.PI, 1)}^\\circ)`
    case 'arc':
      return `(x ${signedTerm(-p.h)})^2 + (y ${signedTerm(-p.k)})^2 = ${fmt(p.r * p.r)}, \\ \\theta \\in [${fmt(p.start, 2)}, ${fmt(p.end, 2)}]`
    case 'triangle':
    case 'rectangle':
    case 'regular-polygon':
    case 'polygon':
      if (!p.corners?.length) return `\\text{${p.label}: } ${p.n} \\text{ vertices}`
      return `\\text{${p.label}: vertices } ${p.corners.map((corner, index) => `(${fmt(corner.x)},${fmt(corner.y)})`).join(',\\ ')}\\text{, connected by line segments}`
    case 'linear':
      return `y = ${fmt(p.coefficients?.[1] ?? p.coeffs?.[1])}x ${signedTerm(p.coefficients?.[0] ?? p.coeffs?.[0])}`
    case 'quadratic':
      return `y = ${fmt(p.coeffs[2])}x^2 ${signedTerm(p.coeffs[1])}x ${signedTerm(p.coeffs[0])}`
    case 'cubic':
      return `y = ${fmt(p.coeffs[3])}x^3 ${signedTerm(p.coeffs[2])}x^2 ${signedTerm(p.coeffs[1])}x ${signedTerm(p.coeffs[0])}`
    case 'polynomial': {
      const terms = p.coeffs.map((c, d) => `${d === 0 ? fmt(c) : signedTerm(c)}${d > 0 ? `x^{${d}}` : ''}`)
      return `y = ${terms.reverse().join(' ')}`
    }
    case 'exponential':
      return `y = ${fmt(p.coefficients[0])}e^{${fmt(p.coefficients[1])}x}`
    case 'logarithmic':
      return `y = ${fmt(p.coefficients[0])}\\ln(x) ${signedTerm(p.coefficients[1])}`
    case 'power':
      return `y = ${fmt(p.coefficients[0])}x^{${fmt(p.coefficients[1])}}`
    case 'absolute':
      return `y = ${fmt(p.a)}|x ${signedTerm(-p.h)}| ${signedTerm(p.k)}`
    case 'power':
      return `y = ${fmt(p.a)}x^{${fmt(p.b)}} ${signedTerm(p.c)}`
    case 'exponential':
      return `y = ${fmt(p.a)}e^{${fmt(p.b)}x} ${signedTerm(p.c)}`
    case 'logarithmic':
      return `y = ${fmt(p.a)}\\ln(${fmt(p.b)}x) ${signedTerm(p.c)}`
    case 'reciprocal':
      return `y = \\dfrac{${fmt(p.a)}}{x ${signedTerm(-p.h)}} ${signedTerm(p.k)}`
    case 'sinusoid':
      return `y = ${fmt(p.A)}\\sin(${fmt(p.B)}x ${signedTerm(p.C)}) ${signedTerm(p.D)}`
    case 'polar-spiral':
      return `r = ${fmt(p.a)} ${signedTerm(p.b)}\\theta`
    case 'polar-rose':
      return `r = ${fmt(p.a)}\\cos(${p.n}\\theta)`
    case 'polar-cardioid':
      return `r = ${fmt(p.a)} ${signedTerm(p.b)}\\cos(\\theta)`
    case 'fourier': {
      const formatSeries = series => {
        let expression = fmt(series.a0, 3)
        series.an.forEach((coefficient, index) => {
          const frequency = index + 1
          expression += ` ${signedTerm(coefficient, 3)}\\cos(${frequency}t)`
          expression += ` ${signedTerm(series.bn[index], 3)}\\sin(${frequency}t)`
        })
        return expression
      }
      return `\\begin{aligned} x(t) &= ${formatSeries(p.cx)} \\\\ y(t) &= ${formatSeries(p.cy)} \\end{aligned}`
    }
    case 'quadratic-bezier':
    case 'bezier':
    case 'piecewise-bezier':
    case 'spline': {
      const segments = p.segments || p.bezierSegments || []
      if (!segments.length) return ''
      const rows = segments.map((segment, index) => {
        const points = [segment.p0, segment.c1, segment.c2, segment.p1 || segment.p1End]
        const coordinate = axis => {
          const values = points.map(point => fmt(point[axis]))
          return `(${values[0]})(1-t)^3 + 3(${values[1]})(1-t)^2t + 3(${values[2]})(1-t)t^2 + (${values[3]})t^3`
        }
        return `x_{${index + 1}}(t) &= ${coordinate('x')} \\\\ y_{${index + 1}}(t) &= ${coordinate('y')}`
      })
      const controls = segments.map((segment, index) => {
        const end = segment.p1 || segment.p1End
        return `\\text{Segment ${index + 1}: }P_0=(${fmt(segment.p0.x)},${fmt(segment.p0.y)}),\\ P_1=(${fmt(segment.c1.x)},${fmt(segment.c1.y)}),\\ P_2=(${fmt(segment.c2.x)},${fmt(segment.c2.y)}),\\ P_3=(${fmt(end.x)},${fmt(end.y)})`
      })
      return `\\begin{aligned}${rows.join(' \\\\ ')}\\end{aligned}\\quad\\text{where }${controls.join('\\text{; }')}`
    }
    default:
      return ''
  }
}

function desmosNumber(value) {
  if (!Number.isFinite(value)) return '0'
  const rounded = Math.round(value * 1e6) / 1e6
  return Object.is(rounded, -0) ? '0' : String(rounded)
}

function desmosSeries(series, parameter = 'u') {
  let expression = desmosNumber(series.a0)
  series.an.forEach((coefficient, index) => {
    const frequency = index + 1
    const cosine = desmosNumber(coefficient)
    const sine = desmosNumber(series.bn[index])
    expression += `+(${cosine})cos(${frequency}${parameter})+(${sine})sin(${frequency}${parameter})`
  })
  return expression
}

function desmosParametric(xExpression, yExpression, domain) {
  return [`(${xExpression},${yExpression}){${domain}}`]
}

function desmosPiecewise(entries) {
  return `{${entries.map(entry => `${entry.condition}:${entry.expression}`).join(',')}}`
}

function desmosNamedPiecewise(name, entries) {
  return `${name}(u)=${desmosPiecewise(entries)}`
}

function bezierCoordinate(segment, axis, parameter) {
  const points = [segment.p0, segment.c1, segment.c2, segment.p1 || segment.p1End]
  const values = points.map(point => `(${desmosNumber(point[axis])})`)
  return `${values[0]}(1-${parameter})^3+3${values[1]}(1-${parameter})^2${parameter}+3${values[2]}(1-${parameter})${parameter}^2+${values[3]}${parameter}^3`
}

// Returns plain Desmos expressions, one expression per line. Unlike toLatex,
// this output intentionally contains no labels or prose so it can be pasted.
export function toDesmosExpressions(model, componentIndex = 0) {
  if (!model) return []
  const p = model.params
  switch (model.type) {
    case 'line':
      return [p.slope === Infinity ? `x=${desmosNumber(p.p1.x)}` : `y=${desmosNumber(p.slope)}x+(${desmosNumber(p.intercept)})`]
    case 'circle':
      return [`(x-(${desmosNumber(p.h)}))^2+(y-(${desmosNumber(p.k)}))^2=${desmosNumber(p.r * p.r)}`]
    case 'ellipse': {
      const theta = desmosNumber(p.theta)
      const cosTheta = `cos(${theta})`
      const sinTheta = `sin(${theta})`
      const x = `${desmosNumber(p.h)}+${desmosNumber(p.a)}cos(u)${cosTheta}-${desmosNumber(p.b)}sin(u)${sinTheta}`
      const y = `${desmosNumber(p.k)}+${desmosNumber(p.a)}cos(u)${sinTheta}+${desmosNumber(p.b)}sin(u)${cosTheta}`
      return desmosParametric(x, y, '0<=u<=2pi')
    }
    case 'arc':
      return desmosParametric(
        `${desmosNumber(p.h)}+${desmosNumber(p.r)}cos(u)`,
        `${desmosNumber(p.k)}+${desmosNumber(p.r)}sin(u)`,
        `${desmosNumber(p.start)}<=u<=${desmosNumber(p.end)}`
      )
    case 'triangle':
    case 'rectangle':
    case 'regular-polygon':
    case 'polygon':
      const xEntries = []
      const yEntries = []
      p.corners.forEach((corner, index) => {
        const next = p.corners[(index + 1) % p.corners.length]
        const parameter = index === 0 ? 'u' : `(u-${index})`
        xEntries.push({ condition: `${index}<=u<${index + 1}`, expression: `(1-${parameter})(${desmosNumber(corner.x)})+${parameter}(${desmosNumber(next.x)})` })
        yEntries.push({ condition: `${index}<=u<${index + 1}`, expression: `(1-${parameter})(${desmosNumber(corner.y)})+${parameter}(${desmosNumber(next.y)})` })
      })
      const polygonX = 'f'
      const polygonY = 'g'
      return [
        desmosNamedPiecewise(polygonX, xEntries),
        desmosNamedPiecewise(polygonY, yEntries),
        `(${polygonX}(u),${polygonY}(u)){0<=u<=${p.corners.length}}`
      ]
    case 'linear':
    case 'quadratic':
    case 'cubic':
    case 'polynomial': {
      if (p.expression) return [`y=${p.expression}`]
      const terms = [...p.coeffs].reverse().map((coefficient, degree) => `(${desmosNumber(coefficient)})x^${degree}`)
      return [`y=${terms.join('+')}`]
    }
    case 'exponential':
    case 'logarithmic':
    case 'power':
      return [`y=${p.expression}`]
    case 'absolute':
      return [`y=${desmosNumber(p.a)}abs(x-(${desmosNumber(p.h)}))+(${desmosNumber(p.k)})`]
    case 'power':
      return [`y=${desmosNumber(p.a)}x^(${desmosNumber(p.b)})+(${desmosNumber(p.c)})`]
    case 'exponential':
      return [`y=${desmosNumber(p.a)}e^(${desmosNumber(p.b)}x)+(${desmosNumber(p.c)})`]
    case 'logarithmic':
      return [`y=${desmosNumber(p.a)}ln(${desmosNumber(p.b)}x)+(${desmosNumber(p.c)})`]
    case 'reciprocal':
      return [`y=${desmosNumber(p.a)}/(x-(${desmosNumber(p.h)}))+(${desmosNumber(p.k)})`]
    case 'sinusoid':
      return [`y=${desmosNumber(p.A)}sin(${desmosNumber(p.B)}x+(${desmosNumber(p.C)}))+(${desmosNumber(p.D)})`]
    case 'fourier':
      return desmosParametric(desmosSeries(p.cx), desmosSeries(p.cy), '0<=u<=2pi')
    case 'quadratic-bezier':
    case 'bezier':
    case 'piecewise-bezier':
    case 'spline': {
      const segments = p.segments || p.bezierSegments || []
      const xEntries = segments.map((segment, index) => ({
        condition: `${index}<=u<${index + 1}`,
        expression: bezierCoordinate(segment, 'x', index === 0 ? 'u' : `(u-${index})`)
      }))
      const yEntries = segments.map((segment, index) => ({
        condition: `${index}<=u<${index + 1}`,
        expression: bezierCoordinate(segment, 'y', index === 0 ? 'u' : `(u-${index})`)
      }))
      const bezierX = 'f'
      const bezierY = 'g'
      return [
        desmosNamedPiecewise(bezierX, xEntries),
        desmosNamedPiecewise(bezierY, yEntries),
        `(${bezierX}(u),${bezierY}(u)){0<=u<=${segments.length}}`
      ]
    }
    default:
      return []
  }
}

export function toDesmosText(components) {
  return components.flatMap((component, index) => toDesmosExpressions(component.model, index)).join('\n')
}

export const TYPE_LABELS = {
  line: 'Linear equation',
  circle: 'Circle',
  ellipse: 'Ellipse',
  arc: 'Circular arc',
  triangle: 'Triangle (polygon)',
  rectangle: 'Rectangle (polygon)',
  'regular-polygon': 'Regular polygon',
  polygon: 'General polygon',
  linear: 'Linear function',
  quadratic: 'Quadratic function',
  'quadratic-bezier': 'Quadratic Bezier curve',
  cubic: 'Cubic function',
  polynomial: 'Polynomial function',
  absolute: 'Absolute value function',
  power: 'Power function',
  exponential: 'Exponential function',
  logarithmic: 'Logarithmic function',
  reciprocal: 'Reciprocal function',
  sinusoid: 'Sinusoidal function',
  'polar-spiral': 'Polar spiral',
  'polar-rose': 'Polar rose curve',
  'polar-cardioid': 'Polar cardioid-type curve',
  fourier: 'Parametric Fourier approximation',
  bezier: 'Piecewise cubic Bezier approximation',
  'piecewise-bezier': 'Adaptive piecewise cubic Bezier approximation',
  spline: 'Piecewise spline approximation'
}

export function isApproximate(model) {
  return ['fourier', 'spline', 'bezier', 'quadratic-bezier', 'piecewise-bezier'].includes(model?.type)
}
