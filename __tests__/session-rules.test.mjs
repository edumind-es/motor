import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getDefaultTestStatusMessage,
  isTestEnabled,
  resolveResultParticipantLabel
} from '../.test-dist/session-rules.js'

test('resolveResultParticipantLabel devuelve null sin participantCode', () => {
  const label = resolveResultParticipantLabel({
    participantCode: undefined,
    participantAlias: 'Alias'
  })

  assert.equal(label, null)
})

test('resolveResultParticipantLabel construye etiqueta con alias', () => {
  const label = resolveResultParticipantLabel({
    participantCode: 'A101',
    participantAlias: 'Alumno'
  })

  assert.equal(label, 'A101 (Alumno)')
})

test('isTestEnabled permite DAP sin camara cuando hay participante', () => {
  assert.equal(isTestEnabled('testDAP', true, false), true)
})

test('isTestEnabled permite test motriz sin camara cuando hay participante', () => {
  assert.equal(isTestEnabled('testFlamingo', true, false), true)
})

test('isTestEnabled bloquea todo sin participante', () => {
  assert.equal(isTestEnabled('testDAP', false, true), false)
  assert.equal(isTestEnabled('testFlamingo', false, true), false)
})

test('getDefaultTestStatusMessage prioriza participante', () => {
  assert.equal(
    getDefaultTestStatusMessage(false, false),
    '👤 Configura el participante antes de iniciar cualquier prueba.'
  )
})

test('getDefaultTestStatusMessage orienta al mapa central cuando hay participante', () => {
  assert.equal(
    getDefaultTestStatusMessage(true, true),
    'Selecciona una zona del cuerpo/psique para iniciar una prueba.'
  )
})
