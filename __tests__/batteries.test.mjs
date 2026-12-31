import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BATTERIES,
  getBattery,
  nextBatteryTest,
  summarizeLateralidadBattery,
  summarizeCrossedLaterality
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
    assert.ok(battery.testIds.length >= 2, `${battery.id} debe tener al menos 2 pruebas`)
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

// ---------- Perfil de lateralidad cruzada ----------

const harris = (hand, foot, eye, extra = {}) => ({
  ...makeResult('harris', 0, { dominantHand: hand, dominantFoot: foot, dominantEye: eye }),
  ...extra
})

test('lateralidad cruzada: existe la batería y usa Harris', () => {
  const battery = getBattery('lateralidad-cruzada')
  assert.ok(battery)
  assert.ok(battery.testIds.includes('harris'))
})

test('lateralidad cruzada: perfil homogéneo diestro', () => {
  const summary = summarizeCrossedLaterality([harris('R', 'R', 'R')])
  assert.equal(summary.pattern, 'homogenea')
  assert.deepEqual(summary.crossedPairs, [])
  assert.match(summary.patternLabel, /diestra/)
})

test('lateralidad cruzada: detecta cada par cruzado, no solo mano-ojo', () => {
  assert.deepEqual(summarizeCrossedLaterality([harris('R', 'R', 'L')]).crossedPairs, ['mano-ojo', 'pie-ojo'])
  assert.deepEqual(summarizeCrossedLaterality([harris('R', 'L', 'R')]).crossedPairs, ['mano-pie', 'pie-ojo'])
  assert.equal(summarizeCrossedLaterality([harris('L', 'L', 'R')]).pattern, 'cruzada')
})

test('lateralidad cruzada: segmento sin preferencia clara es «sin definir», no cruzado', () => {
  const summary = summarizeCrossedLaterality([harris('R', 'A', 'R')])
  assert.equal(summary.pattern, 'sin-definir')
  assert.deepEqual(summary.undefinedSegments, ['pie'])
})

test('lateralidad cruzada: sin Harris válido no inventa un perfil', () => {
  assert.equal(summarizeCrossedLaterality([]).pattern, 'sin-datos')
  const invalido = harris('R', 'R', 'L', { valid: false })
  assert.equal(summarizeCrossedLaterality([invalido]).pattern, 'sin-datos')
})

test('lateralidad cruzada: contrasta la mano preferida con el rendimiento en botes', () => {
  const botes = (right, left) => makeResult('dribble', 5, { rightCount: right, leftCount: left, ratio: 1 })

  const coincide = summarizeCrossedLaterality([harris('R', 'R', 'R'), botes(40, 25)])
  assert.equal(coincide.handPerformance.betterHand, 'R')
  assert.equal(coincide.handPerformance.agreesWithPreference, true)

  const discrepa = summarizeCrossedLaterality([harris('R', 'R', 'R'), botes(20, 38)])
  assert.equal(discrepa.handPerformance.agreesWithPreference, false)

  const similar = summarizeCrossedLaterality([harris('R', 'R', 'R'), botes(30, 29)])
  assert.equal(similar.handPerformance.betterHand, 'A')
  assert.equal(similar.handPerformance.agreesWithPreference, null)
})

test('lateralidad cruzada: lenguaje no diagnóstico y nota de edad', () => {
  const summary = summarizeCrossedLaterality([harris('R', 'R', 'L', { participantAgeRange: '6-8' })])
  assert.match(summary.disclaimer, /no indica ningún trastorno/)
  assert.match(summary.recommendation, /consolidándose/)
  assert.doesNotMatch(summary.recommendation + summary.patternLabel, /dislexia|diagn[oó]stico de/i)
})

test('las pruebas no válidas no cuentan como indicador en el cribado', () => {
  const ritmoInvalido = { ...makeResult('rhythm', 0), valid: false }
  const summary = summarizeLateralidadBattery([ritmoInvalido])
  assert.equal(summary.evaluated, 0)
})
