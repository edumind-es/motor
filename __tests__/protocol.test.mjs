import test from 'node:test'
import assert from 'node:assert/strict'
import { FramingChecker } from '../.test-dist/protocol.js'

// Landmarks sintéticos: persona con hombros/tobillos configurables
function buildLandmarks({ span = 0.6, centerX = 0.5, visibility = 0.9 } = {}) {
  const landmarks = new Array(33).fill(null).map(() => ({ x: centerX, y: 0.5, visibility }))
  landmarks[11] = { x: centerX - 0.05, y: 0.2, visibility }          // hombro izq
  landmarks[12] = { x: centerX + 0.05, y: 0.2, visibility }          // hombro der
  landmarks[23] = { x: centerX - 0.04, y: 0.5, visibility }          // cadera izq
  landmarks[24] = { x: centerX + 0.04, y: 0.5, visibility }          // cadera der
  landmarks[27] = { x: centerX - 0.05, y: 0.2 + span, visibility }   // tobillo izq
  landmarks[28] = { x: centerX + 0.05, y: 0.2 + span, visibility }   // tobillo der
  return landmarks
}

function feed(checker, frames, opts) {
  for (let i = 0; i < frames; i++) {
    checker.feed(buildLandmarks(opts))
  }
}

test('sin ventana completa el estado es no muestreado', () => {
  const checker = new FramingChecker()
  feed(checker, 10)
  const status = checker.getStatus()
  assert.equal(status.sampled, false)
  assert.equal(status.ready, false)
})

test('encuadre correcto: cuerpo visible, distancia y centrado buenos', () => {
  const checker = new FramingChecker()
  feed(checker, 30)
  const status = checker.getStatus()
  assert.equal(status.sampled, true)
  assert.equal(status.ready, true)
  assert.deepEqual(status.issues, [])
})

test('detecta cuerpo no visible con visibilidad baja', () => {
  const checker = new FramingChecker()
  feed(checker, 30, { visibility: 0.2 })
  const status = checker.getStatus()
  assert.equal(status.ready, false)
  assert.ok(status.issues[0].includes('cuerpo completo'))
})

test('detecta persona demasiado lejos', () => {
  const checker = new FramingChecker()
  feed(checker, 30, { span: 0.15 })
  const status = checker.getStatus()
  assert.equal(status.ready, false)
  assert.ok(status.issues.some(i => i.includes('acércate') || i.includes('Acércate')))
})

test('detecta persona demasiado cerca', () => {
  const checker = new FramingChecker()
  feed(checker, 30, { span: 0.95 })
  const status = checker.getStatus()
  assert.equal(status.ready, false)
  assert.ok(status.issues.some(i => i.toLowerCase().includes('aléjate')))
})

test('detecta persona descentrada', () => {
  const checker = new FramingChecker()
  feed(checker, 30, { centerX: 0.12 })
  const status = checker.getStatus()
  assert.equal(status.ready, false)
  assert.ok(status.issues.some(i => i.includes('centro del encuadre')))
})

test('la ventana es deslizante: se recupera al corregir el encuadre', () => {
  const checker = new FramingChecker()
  feed(checker, 30, { centerX: 0.12 })
  assert.equal(checker.getStatus().ready, false)
  // La persona se centra: tras otra ventana completa vuelve a estar lista
  feed(checker, 30, { centerX: 0.5 })
  assert.equal(checker.getStatus().ready, true)
})

test('reset limpia la ventana de muestras', () => {
  const checker = new FramingChecker()
  feed(checker, 30)
  checker.reset()
  assert.equal(checker.getStatus().sampled, false)
})
