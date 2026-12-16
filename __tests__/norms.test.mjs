import test from 'node:test'
import assert from 'node:assert/strict'
import {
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

test('findNorm localiza baremo por test, métrica y edad', () => {
  const norm = findNorm('flamingo', 'balanceLosses', '9-11')
  assert.ok(norm)
  assert.equal(norm.testType, 'flamingo')
  assert.equal(norm.ageRange, '9-11')
})

test('findNorm devuelve null sin edad o sin baremo', () => {
  assert.equal(findNorm('flamingo', 'balanceLosses', undefined), null)
  assert.equal(findNorm('flamingo', 'balanceLosses', '18+'), null)
  assert.equal(findNorm('inexistente', 'x', '9-11'), null)
})

test('evaluateMetric: menos pérdidas de equilibrio = mejor percentil', () => {
  // Media 9-11: 11 pérdidas. Un niño con 5 pérdidas está por encima de la media.
  const good = evaluateMetric('flamingo', 'balanceLosses', 5, '9-11')
  assert.ok(good)
  assert.ok(good.zScore > 0, 'z orientado positivo cuando rinde mejor')
  assert.ok(good.percentile > 50)

  // Un niño con 20 pérdidas está por debajo
  const poor = evaluateMetric('flamingo', 'balanceLosses', 20, '9-11')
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

test('evaluateMetric: valor en la media cae en banda media, P~50', () => {
  const evaluation = evaluateMetric('flamingo', 'balanceLosses', 11, '9-11')
  assert.equal(evaluation.band, 'medio')
  assert.ok(evaluation.percentile >= 45 && evaluation.percentile <= 55)
})

test('evaluateMetric: bandas extremas con z fuera de ±1.5', () => {
  // 9-11: media 11, sd 6 → 0 pérdidas → z orientado ≈ +1.83
  const excellent = evaluateMetric('flamingo', 'balanceLosses', 0, '9-11')
  assert.equal(excellent.band, 'muy-alto')

  // 25 pérdidas → z orientado ≈ -2.33
  const struggling = evaluateMetric('flamingo', 'balanceLosses', 25, '9-11')
  assert.equal(struggling.band, 'muy-bajo')
})

test('percentil queda acotado entre 1 y 99', () => {
  const extreme = evaluateMetric('vertical-jump', 'flightTimeHeightCm', 90, '9-11')
  assert.equal(extreme.percentile, 99)
  const minimal = evaluateMetric('vertical-jump', 'flightTimeHeightCm', 0, '9-11')
  assert.equal(minimal.percentile, 1)
})

test('evaluateResultMetrics evalúa solo métricas con baremo', () => {
  const evaluations = evaluateResultMetrics('flamingo', {
    balanceLosses: 8,
    maxHoldTime: 12000,       // sin baremo → ignorada
    oscillationIndex: 0.03    // sin baremo → ignorada
  }, '9-11')

  assert.equal(evaluations.length, 1)
  assert.equal(evaluations[0].metric, 'balanceLosses')
})

test('evaluateResultMetrics sin edad devuelve vacío', () => {
  const evaluations = evaluateResultMetrics('flamingo', { balanceLosses: 8 }, undefined)
  assert.equal(evaluations.length, 0)
})
