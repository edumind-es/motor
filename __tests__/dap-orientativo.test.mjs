// Prueba del dibujo: es orientativa y no muestra ni exporta «edad mental»

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sinEdadMental, DAP_AVISO, DAP_AVISO_PDF, DAP_NOTA } from '../.test-dist/drawing/orientativo.js'
import { metricLabel } from '../.test-dist/metric-labels.js'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')

// Resultado tal como lo guardaban las versiones anteriores
const antiguo = () => ({
  id: 'result_1',
  testType: 'dap',
  sessionCode: 'A001',
  timestamp: 1,
  duration: 0,
  score: 11,
  metrics: { hasHead: 1, hasTrunk: 1, proportionScore: 7, detailScore: 5, estimatedMentalAge: 6.3 },
  notes: 'Edad mental estimada: 6.3 años'
})

test('dibujo: un resultado antiguo se lee sin «edad mental» (métrica y nota)', () => {
  const original = antiguo()
  const limpio = sinEdadMental(original)

  assert.equal('estimatedMentalAge' in limpio.metrics, false)
  assert.equal(limpio.notes, DAP_NOTA)
  assert.doesNotMatch(JSON.stringify(limpio), /edad mental|estimatedMentalAge/i)
  // El resto del resultado se conserva
  assert.equal(limpio.score, 11)
  assert.equal(limpio.metrics.proportionScore, 7)
  // No modifica el objeto guardado
  assert.equal(original.metrics.estimatedMentalAge, 6.3)
})

test('dibujo: un resultado nuevo o de otra prueba se devuelve tal cual', () => {
  const nuevo = { testType: 'dap', metrics: { hasHead: 1 }, notes: DAP_NOTA }
  assert.equal(sinEdadMental(nuevo), nuevo)

  const otra = { testType: 'flamingo', metrics: { estimatedMentalAge: 5 }, notes: 'x' }
  assert.equal(sinEdadMental(otra), otra)
})

test('dibujo: el aviso dice que es orientativa, qué mide y que no valora al alumno', () => {
  assert.match(DAP_AVISO, /orientativa, no diagnóstica/)
  assert.match(DAP_AVISO, /reparte el trazo/)
  assert.match(DAP_AVISO, /no reconoce las partes del dibujo/)
  assert.match(DAP_AVISO, /No debe usarse para valorar a ningún alumno/)
  assert.match(DAP_AVISO_PDF, /orientativa/)
  // La nota debe caber en la columna del PDF (28 caracteres)
  assert.ok(DAP_NOTA.length <= 28)
})

test('dibujo: no hay etiqueta de métrica para la «edad mental»', () => {
  assert.equal(metricLabel('estimatedMentalAge'), 'estimatedMentalAge')
})

// Recorre el código fuente: no deben quedar afirmaciones retiradas
function ficheros(dir) {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    return statSync(ruta).isDirectory() ? ficheros(ruta) : [ruta]
  })
}

test('textos: ni «edad mental», ni Goodenough-Harris, ni «cumple LOPD/RGPD», ni «100% offline»', () => {
  const fuentes = [...ficheros(join(RAIZ, 'src')), join(RAIZ, 'index.html'), join(RAIZ, 'README.md')]
  const prohibido = /edad mental|Goodenough|DAP-IQ|baremos estandarizados|compliant|100% ?offline/i
  // En mayúsculas: la clase CSS «lopd-notice» es un nombre interno, no un texto
  const siglas = /LOPD|RGPD/
  for (const ruta of fuentes) {
    // Este módulo nombra la «edad mental» precisamente para retirarla
    if (ruta.endsWith(join('drawing', 'orientativo.ts'))) continue
    const texto = readFileSync(ruta, 'utf8')
    assert.doesNotMatch(texto, prohibido, `texto retirado en ${ruta}`)
    assert.doesNotMatch(texto, siglas, `texto retirado en ${ruta}`)
  }
})
