import test from 'node:test'
import assert from 'node:assert/strict'
import {
  evaluateAgainstNorm,
  evaluateMetric,
  evaluateResultMetrics,
  findNorm,
  normalCdf
} from '../.test-dist/norms.js'

test('normalCdf aproxima la distribución normal estándar', () => {
  assert.ok(Math.abs(normalCdf(0) - 0.5) < 0.001)
  assert.ok(Math.abs(normalCdf(1.96) - 0.975) < 0.001)
  assert.ok(Math.abs(normalCdf(-1.96) - 0.025) < 0.001)
})

// Baremo sintético «menos es mejor» para probar el motor sin depender
// de ninguna tabla real (media 11, sd 6)
const LOWER_IS_BETTER = {
  testType: 'demo', metric: 'errores', ageRange: '9-11',
  mean: 11, sd: 6, higherIsBetter: false, source: 'sintético'
}

test('findNorm localiza baremo por test, métrica y edad', () => {
  const norm = findNorm('vertical-jump', 'flightTimeHeightCm', '9-11')
  assert.ok(norm)
  assert.equal(norm.testType, 'vertical-jump')
  assert.equal(norm.ageRange, '9-11')
})

test('findNorm devuelve null sin edad o sin baremo', () => {
  assert.equal(findNorm('vertical-jump', 'flightTimeHeightCm', undefined), null)
  assert.equal(findNorm('vertical-jump', 'flightTimeHeightCm', '18+'), null)
  assert.equal(findNorm('inexistente', 'x', '9-11'), null)
})

test('Flamenco no tiene baremo: EUROFIT es sobre barra y la app mide en suelo', () => {
  for (const age of ['6-8', '9-11', '12-14', '15-17']) {
    assert.equal(findNorm('flamingo', 'balanceLosses', age), null)
  }
  assert.deepEqual(evaluateResultMetrics('flamingo', { balanceLosses: 2 }, '9-11'), [])
})

test('motor: con «menos es mejor», un valor más bajo da mejor percentil', () => {
  const good = evaluateAgainstNorm(LOWER_IS_BETTER, 5)
  assert.ok(good.zScore > 0, 'z orientado positivo cuando rinde mejor')
  assert.ok(good.percentile > 50)

  const poor = evaluateAgainstNorm(LOWER_IS_BETTER, 20)
  assert.ok(poor.zScore < 0)
  assert.ok(poor.percentile < 50)
})

test('evaluateMetric: más altura de salto = mejor percentil', () => {
  const evaluation = evaluateMetric('vertical-jump', 'flightTimeHeightCm', 27, '9-11')
  assert.ok(evaluation)
  assert.ok(evaluation.zScore > 0)
  assert.ok(evaluation.percentile > 50)
  assert.equal(evaluation.provisional, true)
})

test('motor: valor en la media cae en banda media, P~50', () => {
  const evaluation = evaluateAgainstNorm(LOWER_IS_BETTER, 11)
  assert.equal(evaluation.band, 'medio')
  assert.ok(evaluation.percentile >= 45 && evaluation.percentile <= 55)
})

test('motor: bandas extremas con z fuera de ±1.5', () => {
  // media 11, sd 6 → 0 → z orientado ≈ +1.83; 25 → ≈ −2.33
  assert.equal(evaluateAgainstNorm(LOWER_IS_BETTER, 0).band, 'muy-alto')
  assert.equal(evaluateAgainstNorm(LOWER_IS_BETTER, 25).band, 'muy-bajo')
})

test('motor: sin desviación típica válida no evalúa', () => {
  assert.equal(evaluateAgainstNorm({ ...LOWER_IS_BETTER, sd: 0 }, 5), null)
  assert.equal(evaluateAgainstNorm(LOWER_IS_BETTER, NaN), null)
})

test('percentil queda acotado entre 1 y 99', () => {
  const extreme = evaluateMetric('vertical-jump', 'flightTimeHeightCm', 90, '9-11')
  assert.equal(extreme.percentile, 99)
  const minimal = evaluateMetric('vertical-jump', 'flightTimeHeightCm', 0, '9-11')
  assert.equal(minimal.percentile, 1)
})

test('evaluateResultMetrics evalúa solo métricas con baremo', () => {
  const evaluations = evaluateResultMetrics('vertical-jump', {
    flightTimeHeightCm: 24,
    jumpCount: 3,              // sin baremo → ignorada
    bestJumpPctStature: 18     // sin baremo → ignorada
  }, '9-11')

  assert.equal(evaluations.length, 1)
  assert.equal(evaluations[0].metric, 'flightTimeHeightCm')
})

test('evaluateResultMetrics sin edad devuelve vacío', () => {
  const evaluations = evaluateResultMetrics('vertical-jump', { flightTimeHeightCm: 24 }, undefined)
  assert.equal(evaluations.length, 0)
})
