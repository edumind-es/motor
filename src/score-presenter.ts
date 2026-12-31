// ==========================================
// Ψmotor EDUmind - Presentación de la puntuación
// Texto único para lista, modal, PDF y CSV. Cubre los dos casos en
// que un número engañaría: pruebas no válidas y pruebas descriptivas
// (la lateralidad no es «mejor» ni «peor», así que no se puntúa).
// ==========================================

import type { TestResult } from './types'

const SIDE_SHORT: Record<string, string> = { L: 'I', R: 'D', A: 'A' }

/** Pruebas descriptivas: se informa el perfil, no una nota */
export function isDescriptiveTest(testType: string): boolean {
    return testType === 'harris'
}

/**
 * Etiqueta de puntuación lista para mostrar.
 * - No válida → «No válido»
 * - Harris → perfil «M:D P:D O:I» (mano, pie, ojo; I/D/A)
 * - Resto → «7/10»
 */
export function scoreLabel(
    result: Pick<TestResult, 'testType' | 'score' | 'metrics' | 'valid'>,
    maxScore: number
): string {
    if (result.valid === false) return 'No válido'
    if (result.testType === 'harris') {
        const side = (key: string) => SIDE_SHORT[String(result.metrics[key])] ?? '?'
        return `M:${side('dominantHand')} P:${side('dominantFoot')} O:${side('dominantEye')}`
    }
    return `${result.score}/${maxScore}`
}
