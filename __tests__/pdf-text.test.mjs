import test from 'node:test'
import assert from 'node:assert/strict'
import { toEncodableText } from '../.test-dist/exporters/pdf-text.js'

// Fuente simulada: Latin-1 imprimible más las comillas angulares (ya en Latin-1)
const latin1 = (cp) => (cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff)

test('toEncodableText escribe el nombre de la app sin la letra griega', () => {
  assert.equal(toEncodableText('Ψmotor EDUmind', latin1), 'Psimotor EDUmind')
})

test('toEncodableText conserva tildes, ñ, º y comillas angulares', () => {
  const texto = 'Evaluación psicomotriz · «niño» de 3.º A: señal 100 %'
  assert.equal(toEncodableText(texto, latin1), texto)
})

test('toEncodableText omite emojis sin dejar espacios dobles', () => {
  assert.equal(toEncodableText('Nota 😀 final', latin1), 'Nota final')
  assert.equal(toEncodableText('🧠 Tarea', latin1), 'Tarea')
})

test('toEncodableText deja la letra base si el diacrítico no se admite', () => {
  assert.equal(toEncodableText('Dvořák', latin1), 'Dvorák')
})

test('toEncodableText convierte saltos de línea en espacios', () => {
  assert.equal(toEncodableText('uno\ndos', latin1), 'uno dos')
})
