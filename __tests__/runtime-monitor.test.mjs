import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearRuntimeEvents,
  getRuntimeEvents,
  logRuntimeEvent
} from '../.test-dist/runtime-monitor.js'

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

test('logRuntimeEvent persiste eventos con metadatos', () => {
  clearRuntimeEvents()
  const evt = logRuntimeEvent('camera.start.failed', { reason: 'denied' })
  const events = getRuntimeEvents()

  assert.equal(events.length, 1)
  assert.equal(events[0].id, evt.id)
  assert.equal(events[0].eventType, 'camera.start.failed')
  assert.equal(events[0].details.reason, 'denied')
})

test('logRuntimeEvent conserva maximo de 100 eventos', () => {
  clearRuntimeEvents()

  for (let i = 0; i < 120; i += 1) {
    logRuntimeEvent('test.event', { idx: i })
  }

  const events = getRuntimeEvents()
  assert.equal(events.length, 100)
  assert.equal(events[0].details.idx, 20)
  assert.equal(events[99].details.idx, 119)
})

test('clearRuntimeEvents limpia almacenamiento', () => {
  clearRuntimeEvents()
  logRuntimeEvent('test.event', {})
  assert.equal(getRuntimeEvents().length, 1)
  clearRuntimeEvents()
  assert.equal(getRuntimeEvents().length, 0)
})
