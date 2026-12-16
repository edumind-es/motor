/*
 * Copyright (C) 2024-2026 EDUmind - Los Mundos Edufis
 * Author: Luis Vilela Acuña
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

// ==========================================
// Ψmotor EDUmind - Baterías de evaluación (sistema plugin)
// Una batería es una secuencia declarativa de pruebas con un
// propósito pedagógico. Añadir una batería nueva = añadir una
// entrada a BATTERIES (y opcionalmente un resumen interpretativo).
//
// IMPORTANTE: ninguna batería diagnostica. El cribado de
// indicadores señala aspectos a observar y, en su caso, la
// conveniencia de comentar con el equipo de orientación.
// ==========================================

import type { TestResult } from './types'

export interface Battery {
    id: string
    name: string
    icon: string
    description: string       // Para el docente, en el panel
    testIds: string[]          // Secuencia de pruebas (ids de HUB_ZONES)
    durationMin: string        // Estimación para planificar la sesión
    summaryKind?: 'lateralidad' // Resumen interpretativo al terminar
}

export const BATTERIES: Battery[] = [
    {
        id: 'sesion-basica',
        name: 'Sesión EF básica',
        icon: '🏃',
        description: 'Recorrido motor esencial para una sesión de aula: equilibrio, potencia, coordinación y marcha.',
        testIds: ['flamingo', 'vertical-jump', 'side-hop', 'gait'],
        durationMin: '8-10'
    },
    {
        id: 'lateralidad-aula',
        name: 'Cribado lateralidad y organización',
        icon: '🧭',
        description: 'Indicadores psicomotores asociados en la literatura a dificultades lectoras: lateralidad, ritmo, orientación espacial y esquema corporal. No diagnostica: orienta la observación.',
        testIds: ['harris', 'rhythm', 'spatial-orientation', 'proprioception'],
        durationMin: '10-12',
        summaryKind: 'lateralidad'
    }
]

export function getBattery(id: string): Battery | null {
    return BATTERIES.find(b => b.id === id) ?? null
}

/**
 * Siguiente prueba pendiente de una batería, dado lo ya completado.
 */
export function nextBatteryTest(battery: Battery, completedTestIds: Set<string>): string | null {
    return battery.testIds.find(id => !completedTestIds.has(id)) ?? null
}

// ---------- Resumen del cribado de lateralidad/organización ----------

export interface LateralidadIndicator {
    testType: string
    label: string
    detected: boolean
    detail: string
}

export type LateralidadLevel = 'sin-senales' | 'observar' | 'comentar-orientacion'

export interface LateralidadSummary {
    indicators: LateralidadIndicator[]
    flagged: number
    evaluated: number          // Pruebas de la batería con resultado disponible
    level: LateralidadLevel
    levelLabel: string
    recommendation: string
    disclaimer: string
}

// Umbral de puntuación por debajo del cual una prueba se considera
// indicador a observar (escala 0-10 de la app)
const LOW_SCORE_THRESHOLD = 4

function latestByType(results: TestResult[], testType: string): TestResult | null {
    const ofType = results.filter(r => r.testType === testType)
    if (ofType.length === 0) return null
    return ofType.reduce((a, b) => (b.timestamp > a.timestamp ? b : a))
}

/**
 * Resume los resultados de la batería de lateralidad/organización.
 * Lenguaje deliberadamente no diagnóstico: señala indicadores y
 * orienta la derivación al equipo de orientación si se acumulan.
 */
export function summarizeLateralidadBattery(results: TestResult[]): LateralidadSummary {
    const indicators: LateralidadIndicator[] = []

    const harris = latestByType(results, 'harris')
    if (harris) {
        const crossed = Number(harris.metrics.crossedLaterality) === 1
        indicators.push({
            testType: 'harris',
            label: 'Lateralidad cruzada',
            detected: crossed,
            detail: crossed
                ? 'Dominancias de mano, pie u ojo no homogéneas'
                : 'Dominancia lateral homogénea'
        })
    }

    const rhythm = latestByType(results, 'rhythm')
    if (rhythm) {
        const low = rhythm.score <= LOW_SCORE_THRESHOLD
        indicators.push({
            testType: 'rhythm',
            label: 'Sincronización rítmica',
            detected: low,
            detail: low
                ? `Puntuación baja (${rhythm.score}/10) en ritmo y secuenciación temporal`
                : `Dentro de lo esperado (${rhythm.score}/10)`
        })
    }

    const spatial = latestByType(results, 'spatial-orientation')
    if (spatial) {
        const low = spatial.score <= LOW_SCORE_THRESHOLD
        indicators.push({
            testType: 'spatial-orientation',
            label: 'Orientación espacial',
            detected: low,
            detail: low
                ? `Puntuación baja (${spatial.score}/10) en orientación y rotación`
                : `Dentro de lo esperado (${spatial.score}/10)`
        })
    }

    const proprio = latestByType(results, 'proprioception')
    if (proprio) {
        const low = proprio.score <= LOW_SCORE_THRESHOLD
        indicators.push({
            testType: 'proprioception',
            label: 'Esquema corporal',
            detected: low,
            detail: low
                ? `Puntuación baja (${proprio.score}/10) en conciencia corporal`
                : `Dentro de lo esperado (${proprio.score}/10)`
        })
    }

    const flagged = indicators.filter(i => i.detected).length
    const evaluated = indicators.length

    let level: LateralidadLevel = 'sin-senales'
    if (flagged >= 2) level = 'comentar-orientacion'
    else if (flagged === 1) level = 'observar'

    const levelLabels: Record<LateralidadLevel, string> = {
        'sin-senales': 'Sin señales destacables',
        'observar': 'Un indicador a observar',
        'comentar-orientacion': 'Varios indicadores: comentar con orientación'
    }

    const recommendations: Record<LateralidadLevel, string> = {
        'sin-senales': 'No se aprecian indicadores psicomotores destacables en este cribado. Continuar con la observación habitual de aula.',
        'observar': 'Un indicador aislado no es concluyente. Conviene repetir la prueba señalada en otra sesión y observar la evolución en el aula.',
        'comentar-orientacion': 'La acumulación de indicadores aconseja compartir estas observaciones con el equipo de orientación del centro, junto con la información del tutor/a sobre lectura y escritura.'
    }

    return {
        indicators,
        flagged,
        evaluated,
        level,
        levelLabel: levelLabels[level],
        recommendation: recommendations[level],
        disclaimer: 'Este cribado no diagnostica dislexia ni ningún trastorno. Señala indicadores psicomotores que la literatura asocia a dificultades lectoras; la valoración corresponde al equipo de orientación y a los servicios especializados.'
    }
}
