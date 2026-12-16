import test from 'node:test'
import assert from 'node:assert/strict'
import { SignalQualityMonitor } from '../.test-dist/signal-quality.js'

// Landmarks corporales con visibilidad uniforme en los índices clave
function buildLandmarks(visibility) {
  return new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, visibility }))
}

// Simula una prueba: frames a intervalo fijo con visibilidad dada
function feedFrames(monitor, { count, intervalMs, visibility, startMs = 0 }) {
  for (let i = 0; i < count; i++) {
    monitor.recordFrame(startMs + i * intervalMs, buildLandmarks(visibility))
  }
}

test('sin frames no hay informe (pruebas sin cámara)', () => {
  const monitor = new SignalQualityMonitor()
  assert.equal(monitor.getReport(), null)
})

test('señal buena: 30 fps, alta visibilidad, sin cortes', () => {
  const monitor = new SignalQualityMonitor()
  feedFrames(monitor, { count: 100, intervalMs: 33.3, visibility: 0.95 })

  const report = monitor.getReport()
  assert.equal(report.frames, 100)
  assert.ok(report.avgFps > 25 && report.avgFps < 35)
  assert.ok(report.avgVisibility >= 0.9)
  assert.equal(report.dropouts, 0)
  assert.equal(report.rating, 'buena')
})

test('señal aceptable: fps medio y visibilidad justa', () => {
  const monitor = new SignalQualityMonitor()
  feedFrames(monitor, { count: 100, intervalMs: 70, visibility: 0.65 })

  const report = monitor.getReport()
  assert.equal(report.rating, 'aceptable')
})

test('señal insuficiente por fps bajo', () => {
  const monitor = new SignalQualityMonitor()
  feedFrames(monitor, { count: 50, intervalMs: 200, visibility: 0.9 })

  const report = monitor.getReport()
  assert.ok(report.avgFps < 12)
  assert.equal(report.rating, 'insuficiente')
})

test('señal insuficiente por visibilidad pobre', () => {
  const monitor = new SignalQualityMonitor()
  feedFrames(monitor, { count: 100, intervalMs: 33.3, visibility: 0.3 })

  const report = monitor.getReport()
  assert.equal(report.rating, 'insuficiente')
  assert.equal(report.lowVisibilityRatio, 1)
})

test('detecta cortes de señal (huecos > 500 ms)', () => {
  const monitor = new SignalQualityMonitor()
  feedFrames(monitor, { count: 50, intervalMs: 33.3, visibility: 0.95 })
  // Corte de 2 segundos y continúa
  feedFrames(monitor, { count: 50, intervalMs: 33.3, visibility: 0.95, startMs: 50 * 33.3 + 2000 })

  const report = monitor.getReport()
  assert.equal(report.dropouts, 1)
  assert.notEqual(report.rating, 'buena')
})

test('un solo frame es señal insuficiente', () => {
  const monitor = new SignalQualityMonitor()
  monitor.recordFrame(0, buildLandmarks(0.9))

  const report = monitor.getReport()
  assert.equal(report.frames, 1)
  assert.equal(report.rating, 'insuficiente')
})

test('reset limpia el estado del monitor', () => {
  const monitor = new SignalQualityMonitor()
  feedFrames(monitor, { count: 10, intervalMs: 33.3, visibility: 0.9 })
  monitor.reset()
  assert.equal(monitor.getReport(), null)
})
