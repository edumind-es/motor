import test from 'node:test'
import assert from 'node:assert/strict'
import { summarizeParticipantsInResults } from '../.test-dist/exporters/participant-summary.js'

test('summarizeParticipantsInResults devuelve none cuando no hay participantes', () => {
  const summary = summarizeParticipantsInResults([
    { participantCode: undefined, participantAlias: undefined, participantGroup: undefined, participantAgeRange: undefined }
  ])

  assert.equal(summary.mode, 'none')
  assert.equal(summary.count, 0)
  assert.equal(summary.participant, null)
})

test('summarizeParticipantsInResults devuelve single para participante unico', () => {
  const summary = summarizeParticipantsInResults([
    { participantCode: 'A101', participantAlias: 'Ana', participantGroup: '3A', participantAgeRange: '9-11' },
    { participantCode: 'A101', participantAlias: 'Ana', participantGroup: '3A', participantAgeRange: '9-11' }
  ])

  assert.equal(summary.mode, 'single')
  assert.equal(summary.count, 1)
  assert.ok(summary.participant)
  assert.equal(summary.participant.code, 'A101')
  assert.equal(summary.participant.alias, 'Ana')
})

test('summarizeParticipantsInResults devuelve multiple para varios participantes', () => {
  const summary = summarizeParticipantsInResults([
    { participantCode: 'A101', participantAlias: 'Ana', participantGroup: '3A', participantAgeRange: '9-11' },
    { participantCode: 'B202', participantAlias: 'Luis', participantGroup: '3A', participantAgeRange: '9-11' }
  ])

  assert.equal(summary.mode, 'multiple')
  assert.equal(summary.count, 2)
  assert.equal(summary.participant, null)
})
