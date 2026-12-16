import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BATTERIES,
  getBattery,
  nextBatteryTest,
  summarizeLateralidadBattery
} from '../.test-dist/batteries.js'

function makeResult(testType, score, metrics = {}, timestamp = Date.now()) {
  return {
    id: `r-${testType}-${timestamp}`,
    testType,
    sessionCode: 'A001',
    timestamp,
    duration: 60,
    score,
    metrics
  }
}

test('las baterías incluidas están bien definidas', () => {
  assert.ok(BATTERIES.length >= 2)
  for (const battery of BATTERIES) {
    assert.ok(battery.id && battery.name)
    assert.ok(battery.testIds.length >= 3, `${battery.id} debe tener al menos 3 pruebas`)
  }
  assert.ok(getBattery('sesion-basica'))
  assert.ok(getBattery('lateralidad-aula'))
  assert.equal(getBattery('inexistente'), null)
})

test('nextBatteryTest recorre la secuencia y devuelve null al acabar', () => {
  const battery = getBattery('sesion-basica')
  const completed = new Set()

  const first = nextBatteryTest(battery, completed)
  assert.equal(first, battery.testIds[0])

  completed.add(battery.testIds[0])
  assert.equal(nextBatteryTest(battery, completed), battery.testIds[1])

  battery.testIds.forEach(id => completed.add(id))
  assert.equal(nextBatteryTest(battery, completed), null)
})

test('cribado sin señales: todo dentro de lo esperado', () => {
  const summary = summarizeLateralidadBattery([
    makeResult('harris', 8, { crossedLaterality: 0 }),
    makeResult('rhythm', 7),
    makeResult('spatial-orientation', 8),
    makeResult('proprioception', 9)
  ])

  assert.equal(summary.flagged, 0)
  assert.equal(summary.evaluated, 4)
  assert.equal(summary.level, 'sin-senales')
})

test('cribado con un indicador: nivel observar', () => {
  const summary = summarizeLateralidadBattery([
    makeResult('harris', 8, { crossedLaterality: 1 }),
    makeResult('rhythm', 7),
    makeResult('spatial-orientation', 8),
    makeResult('proprioception', 9)
  ])

  assert.equal(summary.flagged, 1)
  assert.equal(summary.level, 'observar')
  const harris = summary.indicators.find(i => i.testType === 'harris')
  assert.equal(harris.detected, true)
})

test('cribado con varios indicadores: derivar a orientación', () => {
  const summary = summarizeLateralidadBattery([
    makeResult('harris', 8, { crossedLaterality: 1 }),
    makeResult('rhythm', 3),
    makeResult('spatial-orientation', 2),
    makeResult('proprioception', 8)
  ])

  assert.equal(summary.flagged, 3)
  assert.equal(summary.level, 'comentar-orientacion')
  assert.ok(summary.recommendation.includes('orientación'))
})

test('el cribado usa el resultado más reciente de cada prueba', () => {
  const summary = summarizeLateralidadBattery([
    makeResult('rhythm', 2, {}, 1000),   // antiguo, malo
    makeResult('rhythm', 8, {}, 2000)    // reciente, bueno
  ])

  const rhythm = summary.indicators.find(i => i.testType === 'rhythm')
  assert.equal(rhythm.detected, false)
})

test('pruebas sin resultado no cuentan como evaluadas', () => {
  const summary = summarizeLateralidadBattery([
    makeResult('harris', 8, { crossedLaterality: 0 })
  ])

  assert.equal(summary.evaluated, 1)
  assert.equal(summary.indicators.length, 1)
})

test('el resumen nunca usa lenguaje diagnóstico', () => {
  const summary = summarizeLateralidadBattery([
    makeResult('harris', 8, { crossedLaterality: 1 }),
    makeResult('rhythm', 2)
  ])

  assert.ok(summary.disclaimer.includes('no diagnostica'))
  const fullText = JSON.stringify(summary).toLowerCase()
  assert.ok(!fullText.includes('diagnóstico de dislexia'))
  assert.ok(!fullText.includes('tiene dislexia'))
})
