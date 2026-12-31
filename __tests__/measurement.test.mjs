// Tests de la lógica de medida pura añadida en la revisión de validez:
// apoyo monopodal, pasos de marcha, ritmo, precisión fina y calibración.
import test from 'node:test'
import assert from 'node:assert/strict'
import { SingleLegStanceTracker } from '../.test-dist/balance.js'
import { StepDetector, computeStepTiming, oscillationAmplitude } from '../.test-dist/gait-steps.js'
import { computeRhythmMetrics, matchTapsToBeats } from '../.test-dist/rhythm-metrics.js'
import { scoreTrace, scoreSteadiness } from '../.test-dist/precision-metrics.js'
import { measureShoulderAnkleSpan, toCm, toCmX } from '../.test-dist/calibration.js'
import { markInvalid, isValidResult } from '../.test-dist/validity.js'
import { scoreLabel } from '../.test-dist/score-presenter.js'

// Cuerpo sintético de pie. `scale` simula la distancia a cámara (más
// pequeño = más lejos) y `liftLeft` levanta el tobillo izquierdo una
// fracción del tamaño corporal.
function body({ scale = 1, liftLeft = 0, lean = 0, visibility = 0.9 } = {}) {
  const span = 0.6 * scale
  const top = 0.2
  const lm = new Array(33).fill(null).map(() => ({ x: 0.5, y: 0.5, visibility }))
  lm[11] = { x: 0.45 + lean, y: top, visibility }
  lm[12] = { x: 0.55 + lean, y: top, visibility }
  lm[23] = { x: 0.47, y: top + span * 0.5, visibility }
  lm[24] = { x: 0.53, y: top + span * 0.5, visibility }
  lm[27] = { x: 0.45, y: top + span - liftLeft * span, visibility }
  lm[28] = { x: 0.55, y: top + span, visibility }
  return lm
}

// Alimenta un tracker durante `ms` a 30 fps
function feedFor(tracker, landmarks, fromMs, ms) {
  let t = fromMs
  for (; t < fromMs + ms; t += 33) tracker.feed(landmarks, 1, t)
  return t
}

// ---------- Apoyo monopodal ----------

test('equilibrio: sobre dos pies no cuenta tiempo ni equilibrio', () => {
  const tracker = new SingleLegStanceTracker()
  feedFor(tracker, body(), 0, 10000)
  assert.equal(tracker.isBalanced, false)
  assert.equal(tracker.balancedTimeMs, 0)
  assert.equal(tracker.losses, 0)
})

test('equilibrio: levantar el pie inicia la racha y apoyarlo cuenta una pérdida', () => {
  const tracker = new SingleLegStanceTracker()
  let t = feedFor(tracker, body(), 0, 500)
  t = feedFor(tracker, body({ liftLeft: 0.3 }), t, 5000)
  assert.equal(tracker.isBalanced, true)
  t = feedFor(tracker, body(), t, 1000)
  tracker.finish()
  assert.equal(tracker.losses, 1)
  assert.ok(tracker.balancedTimeMs > 4500 && tracker.balancedTimeMs < 5300)
  assert.ok(tracker.maxHoldMs > 4500)
})

test('equilibrio: el resultado no depende de la distancia a cámara', () => {
  for (const scale of [1, 0.5, 0.3]) {
    const tracker = new SingleLegStanceTracker()
    const t = feedFor(tracker, body({ scale }), 0, 300)
    feedFor(tracker, body({ scale, liftLeft: 0.3 }), t, 2000)
    assert.equal(tracker.isBalanced, true, `escala ${scale}`)
  }
})

test('equilibrio: un fotograma suelto de ruido no cuenta como pérdida', () => {
  const tracker = new SingleLegStanceTracker()
  let t = feedFor(tracker, body({ liftLeft: 0.3 }), 0, 2000)
  tracker.feed(body(), 1, t)          // un único fotograma «apoyado»
  feedFor(tracker, body({ liftLeft: 0.3 }), t + 33, 2000)
  assert.equal(tracker.losses, 0)
})

test('equilibrio: sin cuerpo completo visible el fotograma se ignora', () => {
  const tracker = new SingleLegStanceTracker()
  feedFor(tracker, body({ liftLeft: 0.3, visibility: 0.1 }), 0, 2000)
  assert.equal(tracker.frames, 0)
  assert.equal(tracker.isBalanced, false)
})

// ---------- Marcha ----------

// Genera la señal de tobillos de una marcha regular
function walk(detector, { steps, stepMs, leftStepMs = stepMs }) {
  let t = 0
  let sign = 1
  for (let i = 0; i < steps; i++) {
    const duration = sign === 1 ? leftStepMs : stepMs
    for (let dt = 0; dt < duration; dt += 33) detector.feed(t + dt, sign * 0.1)
    t += duration
    sign = -sign
  }
}

test('marcha: cuenta un paso por cada cambio de pie', () => {
  const detector = new StepDetector()
  walk(detector, { steps: 12, stepMs: 500 })
  assert.equal(detector.steps.length, 12)
  assert.deepEqual(detector.steps.slice(0, 3).map(s => s.foot), ['left', 'right', 'left'])
})

test('marcha: la cadencia usa N−1 intervalos', () => {
  const detector = new StepDetector()
  walk(detector, { steps: 11, stepMs: 500 })
  const timing = computeStepTiming(detector.steps)
  // 500 ms por paso = 120 pasos/min (los fotogramas a 33 ms dan un pequeño margen)
  assert.ok(Math.abs(timing.cadence - 120) < 6, `cadencia ${timing.cadence}`)
  assert.ok(timing.stepSymmetry > 0.9)
})

test('marcha: detecta la asimetría temporal entre pasos', () => {
  const detector = new StepDetector()
  walk(detector, { steps: 20, stepMs: 400, leftStepMs: 700 })
  const timing = computeStepTiming(detector.steps)
  assert.ok(timing.stepSymmetry < 0.7, `simetría ${timing.stepSymmetry}`)
})

test('marcha: el ruido por debajo del umbral no genera pasos', () => {
  const detector = new StepDetector()
  for (let t = 0; t < 5000; t += 33) detector.feed(t, Math.sin(t / 50) * 0.02)
  assert.equal(detector.steps.length, 0)
})

test('marcha: la oscilación ignora la deriva lenta', () => {
  const drift = []
  const sway = []
  for (let t = 0; t < 10000; t += 33) {
    drift.push({ t, v: t / 10000 })                                        // solo deriva
    sway.push({ t, v: t / 10000 + 0.05 * Math.sin(t / 1000 * 2 * Math.PI * 2) }) // deriva + vaivén
  }
  assert.ok(oscillationAmplitude(drift) < 0.01)
  const amplitude = oscillationAmplitude(sway)
  assert.ok(amplitude > 0.06 && amplitude < 0.12, `amplitud ${amplitude}`)
})

// ---------- Ritmo ----------

const beatsAt = (tempo, count) =>
  Array.from({ length: count }, (_, i) => ({ time: 1000 + i * 60000 / tempo, tempo }))

test('ritmo: la precisión se calcula sobre los pulsos, no sobre los toques', () => {
  const beats = beatsAt(60, 16)
  // Solo 3 toques, perfectos: antes daba 100 %
  const metrics = computeRhythmMetrics(beats, beats.slice(0, 3).map(b => b.time))
  assert.equal(metrics.matchedTaps, 3)
  assert.ok(Math.abs(metrics.synchronizationAccuracy - 3 / 16 * 100) < 0.01)
})

test('ritmo: toques perfectos en todos los pulsos dan 100 %', () => {
  const beats = beatsAt(90, 16)
  const metrics = computeRhythmMetrics(beats, beats.map(b => b.time + 10))
  assert.equal(metrics.synchronizationAccuracy, 100)
  assert.ok(Math.abs(metrics.meanAsynchrony - 10) < 0.01)
})

test('ritmo: adelantarse da asincronía negativa y cuenta como anticipación', () => {
  const beats = beatsAt(60, 8)
  const metrics = computeRhythmMetrics(beats, beats.map(b => b.time - 40))
  assert.ok(metrics.meanAsynchrony < 0)
  assert.equal(metrics.anticipationRatio, 100)
})

test('ritmo: un toque no se empareja con dos pulsos', () => {
  const beats = beatsAt(120, 4)
  const matched = matchTapsToBeats(beats, [beats[0].time + 240])
  assert.equal(matched.filter(a => a !== null).length, 1)
})

// ---------- Precisión fina ----------

const line = (n, y = 100) => Array.from({ length: n }, (_, i) => ({ x: 50 + i * 3, y }))

test('precisión: trazo exacto y completo puntúa 100', () => {
  const target = line(100)
  const score = scoreTrace(target, target, 400)
  assert.ok(score.quality > 99)
})

test('precisión: un trazo corto pero exacto no puntúa alto', () => {
  const target = line(100)
  const score = scoreTrace(target.slice(0, 10), target, 400)
  assert.ok(score.precision > 99)
  assert.ok(score.quality < 25, `calidad ${score.quality}`)
})

test('precisión: un trazo desviado baja la precisión', () => {
  const score = scoreTrace(line(100, 130), line(100, 100), 400)
  assert.ok(score.precision < 30)
})

test('estabilidad: un dedo inmóvil 10 s puntúa 100', () => {
  const samples = Array.from({ length: 200 }, (_, i) => ({ x: 200, y: 200, t: i * 50 }))
  const score = scoreSteadiness(samples, 400, 9950)
  assert.ok(score.steadiness > 99)
  assert.equal(score.tremor, 0)
})

test('estabilidad: soltar pronto reduce la puntuación', () => {
  const samples = Array.from({ length: 40 }, (_, i) => ({ x: 200, y: 200, t: i * 50 }))
  const score = scoreSteadiness(samples, 400, 10000)
  assert.ok(score.steadiness < 25)
})

// ---------- Calibración y validez ----------

test('calibración: los centímetros laterales corrigen la relación de aspecto', () => {
  // 4:3 → una misma fracción de encuadre son 4/3 más cm en horizontal
  assert.ok(Math.abs(toCmX(0.1, 200, 4 / 3) - toCm(0.1, 200) * 4 / 3) < 1e-9)
})

test('calibración: el tamaño corporal tiene en cuenta el aspecto en las x', () => {
  const lm = body()
  lm[27].x += 0.3
  lm[28].x += 0.3
  assert.ok(measureShoulderAnkleSpan(lm, 16 / 9) > measureShoulderAnkleSpan(lm, 1))
})

test('validez: un resultado no válido no conserva puntuación', () => {
  const result = { testType: 'flamingo', score: 9, metrics: {} }
  assert.equal(isValidResult(result), true)
  markInvalid(result, 'no se levantó el pie')
  assert.equal(result.score, 0)
  assert.equal(isValidResult(result), false)
  assert.equal(scoreLabel(result, 10), 'No válido')
})

test('presentación: la lateralidad se muestra como perfil, no como nota', () => {
  const result = { testType: 'harris', score: 0, metrics: { dominantHand: 'R', dominantFoot: 'L', dominantEye: 'A' } }
  assert.equal(scoreLabel(result, 10), 'M:D P:I O:A')
  assert.equal(scoreLabel({ testType: 'gait', score: 7, metrics: {} }, 10), '7/10')
})
