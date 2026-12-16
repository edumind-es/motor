import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CalibrationSampler,
  measureShoulderAnkleSpan,
  toCm,
  SHOULDER_ANKLE_STATURE_RATIO,
  MIN_CALIBRATION_SAMPLES
} from '../.test-dist/calibration.js'

// Genera landmarks sintéticos con hombros y tobillos separados
// una distancia vertical dada (unidades normalizadas)
function buildLandmarks(span, visibility = 0.9) {
  const landmarks = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, visibility }))
  landmarks[11] = { x: 0.45, y: 0.2, visibility }          // hombro izq
  landmarks[12] = { x: 0.55, y: 0.2, visibility }          // hombro der
  landmarks[27] = { x: 0.45, y: 0.2 + span, visibility }   // tobillo izq
  landmarks[28] = { x: 0.55, y: 0.2 + span, visibility }   // tobillo der
  return landmarks
}

test('measureShoulderAnkleSpan mide la distancia vertical hombro-tobillo', () => {
  const span = measureShoulderAnkleSpan(buildLandmarks(0.6))
  assert.ok(Math.abs(span - 0.6) < 0.001)
})

test('measureShoulderAnkleSpan devuelve null con visibilidad baja', () => {
  assert.equal(measureShoulderAnkleSpan(buildLandmarks(0.6, 0.3)), null)
})

test('measureShoulderAnkleSpan devuelve null sin landmarks', () => {
  assert.equal(measureShoulderAnkleSpan(null), null)
  assert.equal(measureShoulderAnkleSpan([]), null)
})

test('CalibrationSampler produce escala coherente con la estatura', () => {
  const sampler = new CalibrationSampler()
  for (let i = 0; i < MIN_CALIBRATION_SAMPLES; i++) {
    sampler.addFrame(buildLandmarks(0.6))
  }

  const calibration = sampler.createCalibration(140)
  assert.ok(calibration, 'debe producir calibración con muestras estables')
  // 0.6 unidades ≈ 0.779 × 140 cm → cmPerUnit ≈ 181.77
  const expected = (SHOULDER_ANKLE_STATURE_RATIO * 140) / 0.6
  assert.ok(Math.abs(calibration.cmPerUnit - expected) < 0.1)
  assert.equal(calibration.method, 'estatura')
  assert.equal(calibration.heightCm, 140)

  // Un salto de 0.1 unidades ≈ 18.2 cm
  const jumpCm = toCm(0.1, calibration.cmPerUnit)
  assert.ok(Math.abs(jumpCm - expected * 0.1) < 0.1)
})

test('CalibrationSampler rechaza calibrar con pocas muestras', () => {
  const sampler = new CalibrationSampler()
  for (let i = 0; i < MIN_CALIBRATION_SAMPLES - 1; i++) {
    sampler.addFrame(buildLandmarks(0.6))
  }
  assert.equal(sampler.createCalibration(140), null)
})

test('CalibrationSampler rechaza calibrar con postura inestable', () => {
  const sampler = new CalibrationSampler()
  for (let i = 0; i < MIN_CALIBRATION_SAMPLES * 2; i++) {
    // Muestras que oscilan mucho (±25%): CV muy por encima del límite
    const span = i % 2 === 0 ? 0.45 : 0.75
    sampler.addFrame(buildLandmarks(span))
  }
  assert.equal(sampler.createCalibration(140), null)
})

test('CalibrationSampler rechaza estatura no plausible', () => {
  const sampler = new CalibrationSampler()
  for (let i = 0; i < MIN_CALIBRATION_SAMPLES; i++) {
    sampler.addFrame(buildLandmarks(0.6))
  }
  assert.equal(sampler.createCalibration(0), null)
  assert.equal(sampler.createCalibration(NaN), null)
})

test('CalibrationSampler ignora frames sin visibilidad suficiente', () => {
  const sampler = new CalibrationSampler()
  for (let i = 0; i < MIN_CALIBRATION_SAMPLES; i++) {
    sampler.addFrame(buildLandmarks(0.6, 0.2))
  }
  assert.equal(sampler.sampleCount, 0)
  assert.equal(sampler.createCalibration(140), null)
})

test('CalibrationSampler reset limpia las muestras', () => {
  const sampler = new CalibrationSampler()
  sampler.addFrame(buildLandmarks(0.6))
  assert.equal(sampler.sampleCount, 1)
  sampler.reset()
  assert.equal(sampler.sampleCount, 0)
})
