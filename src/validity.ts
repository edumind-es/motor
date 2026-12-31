// ==========================================
// Ψmotor EDUmind - Validez de resultados
// Una prueba sin datos mínimos no debe puntuar: se guarda marcada
// como «no válida» para que quede constancia sin falsear el registro.
// ==========================================

import type { TestResult } from './types'

/**
 * Marca un resultado como no válido: puntuación 0 y motivo legible.
 * Devuelve el mismo objeto para poder encadenar.
 */
export function markInvalid<T extends TestResult>(result: T, reason: string): T {
    result.valid = false
    result.invalidReason = reason
    result.score = 0
    result.notes = `No válido: ${reason}`
    return result
}

/** Un resultado es válido salvo que se haya marcado expresamente */
export function isValidResult(result: Pick<TestResult, 'valid'>): boolean {
    return result.valid !== false
}
