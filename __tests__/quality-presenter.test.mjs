import test from 'node:test'
import assert from 'node:assert/strict'
import {
  describeSignalQuality,
  describeCalibration,
  signalQualityWarning
} from '../.test-dist/quality-presenter.js'

const goodReport = {
  frames: 900,
  avgFps: 28.4,
  avgVisibility: 0.92,
  lowVisibilityRatio: 0.02,
  dropouts: 0,
  rating: 'buena'
}

test('describeSignalQuality presenta rating con semáforo y resumen', () => {
  const q = describeSignalQuality(goodReport)
  assert.equal(q.icon, '🟢')
  assert.equal(q.label, 'Buena')
  assert.ok(q.summary.includes('28.4 fps'))
  assert.ok(q.summary.includes('92%'))
  assert.ok(q.summary.includes('0 cortes'))
})

test('describeSignalQuality singulariza un corte', () => {
  const q = describeSignalQuality({ ...goodReport, dropouts: 1, rating: 'aceptable' })
  assert.equal(q.icon, '🟡')
  assert.ok(q.summary.includes('1 corte'))
  assert.ok(!q.summary.includes('1 cortes'))
})

test('signalQualityWarning solo avisa con señal insuficiente', () => {
  assert.equal(signalQualityWarning(goodReport), null)
  const warning = signalQualityWarning({ ...goodReport, rating: 'insuficiente' })
  assert.ok(warning)
  assert.ok(warning.includes('cautela'))
})

test('describeCalibration resume estatura y muestras', () => {
  const text = describeCalibration({
    method: 'estatura',
    heightCm: 140,
    cmPerUnit: 181.77,
    samples: 30,
    cv: 0.012
  })
  assert.ok(text.includes('140 cm'))
  assert.ok(text.includes('30 muestras'))
})
