import test from 'node:test'
import assert from 'node:assert/strict'
import { webcrypto } from 'node:crypto'
import {
  createParticipant,
  getAllParticipants,
  getCurrentParticipant,
  getParticipantByCode,
  getParticipantFormHTML,
  normalizeHeightCm,
  normalizeParticipantCode,
  parseParticipantForm,
  setCurrentParticipant
} from '../.test-dist/participant.js'

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', {
    value: webcrypto,
    configurable: true
  })
}

function createLocalStorageMock() {
  const store = new Map()
  return {
    getItem(key) {
      return store.has(key) ? store.get(key) : null
    },
    setItem(key, value) {
      store.set(key, String(value))
    },
    removeItem(key) {
      store.delete(key)
    },
    clear() {
      store.clear()
    }
  }
}

Object.defineProperty(globalThis, 'localStorage', {
  value: createLocalStorageMock(),
  configurable: true,
  writable: true
})

function withDocumentValues(values, callback) {
  const previousDocument = globalThis.document
  globalThis.document = {
    getElementById(id) {
      if (!(id in values)) return null
      return { value: values[id] }
    }
  }

  try {
    return callback()
  } finally {
    if (previousDocument === undefined) {
      delete globalThis.document
    } else {
      globalThis.document = previousDocument
    }
  }
}

test('normalizeParticipantCode sanea y normaliza', () => {
  localStorage.clear()
  assert.equal(normalizeParticipantCode(' a-1@0*1 '), 'A-101')
  assert.equal(normalizeParticipantCode('abc123xyz'), 'ABC123')
})

test('createParticipant persiste datos normalizados', () => {
  localStorage.clear()
  const participant = createParticipant({
    code: 'a101',
    alias: '  Ana   Maria  ',
    group: '  3ºA  ',
    notes: '  nota    interna '
  })

  const all = getAllParticipants()
  assert.equal(all.length, 1)
  assert.equal(all[0].id, participant.id)
  assert.equal(all[0].code, 'A101')
  assert.equal(all[0].alias, 'Ana Maria')
  assert.equal(all[0].group, '3ºA')
  assert.equal(all[0].notes, 'nota interna')
})

test('saveParticipant impide codigos duplicados normalizados', () => {
  localStorage.clear()
  createParticipant({ code: 'b-200' })

  assert.throws(() => {
    createParticipant({ code: ' b@-200 ' })
  }, /already exists/i)

  assert.equal(getAllParticipants().length, 1)
})

test('getParticipantByCode encuentra por codigo normalizado', () => {
  localStorage.clear()
  const participant = createParticipant({ code: 'c301' })
  const found = getParticipantByCode(' c3@01 ')

  assert.ok(found)
  assert.equal(found.id, participant.id)
})

test('setCurrentParticipant guarda version saneada', () => {
  localStorage.clear()
  const participant = createParticipant({
    code: 'd_444',
    alias: '  Docente 1  ',
    group: '  grupo 2 '
  })

  setCurrentParticipant(participant)
  const current = getCurrentParticipant()

  assert.ok(current)
  assert.equal(current.code, 'D_444')
  assert.equal(current.alias, 'Docente 1')
  assert.equal(current.group, 'grupo 2')
})

test('getParticipantFormHTML escapa contenido HTML embebido', () => {
  localStorage.clear()
  const html = getParticipantFormHTML({
    id: 'test',
    code: 'A101',
    alias: '<script>alert(1)</script>',
    group: '3ºA <b>X</b>',
    notes: '<img src=x onerror=1>',
    createdAt: Date.now()
  })

  assert.equal(html.includes('<script>'), false)
  assert.equal(html.includes('<img src=x onerror=1>'), false)
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(html.includes('&lt;img src=x onerror=1&gt;'))
})

test('parseParticipantForm devuelve datos saneados', () => {
  localStorage.clear()
  const parsed = withDocumentValues({
    'participant-code': ' e-5@5 ',
    'participant-alias': '  Ana   Maria  ',
    'participant-age': '9-11',
    'participant-gender': 'F',
    'participant-group': ' 3ºA ',
    'participant-hand': 'R',
    'participant-notes': ' nota   interna '
  }, () => parseParticipantForm())

  assert.equal(parsed.code, 'E-55')
  assert.equal(parsed.alias, 'Ana Maria')
  assert.equal(parsed.ageRange, '9-11')
  assert.equal(parsed.gender, 'F')
  assert.equal(parsed.group, '3ºA')
  assert.equal(parsed.handedness, 'R')
  assert.equal(parsed.notes, 'nota interna')
})

test('normalizeHeightCm acepta estaturas plausibles y redondea', () => {
  assert.equal(normalizeHeightCm(135), 135)
  assert.equal(normalizeHeightCm('142'), 142)
  assert.equal(normalizeHeightCm(135.6), 136)
})

test('normalizeHeightCm rechaza valores fuera de rango o inválidos', () => {
  assert.equal(normalizeHeightCm(50), undefined)
  assert.equal(normalizeHeightCm(300), undefined)
  assert.equal(normalizeHeightCm('abc'), undefined)
  assert.equal(normalizeHeightCm(''), undefined)
  assert.equal(normalizeHeightCm(undefined), undefined)
})
