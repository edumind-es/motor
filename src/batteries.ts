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
    summaryKind?: 'lateralidad' | 'lateralidad-cruzada' // Resumen interpretativo al terminar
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
    },
    {
        id: 'lateralidad-cruzada',
        name: 'Perfil de lateralidad cruzada',
        icon: '🔀',
        description: 'Preferencia de mano, pie y ojo (Harris) contrastada con el rendimiento de cada mano (botes). Describe el perfil lateral y señala si es cruzado o está sin definir. No diagnostica.',
        testIds: ['harris', 'dribble'],
        durationMin: '5-6',
        summaryKind: 'lateralidad-cruzada'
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
    // Las pruebas no válidas no cuentan como indicador (su 0 no es una nota)
    const ofType = results.filter(r => r.testType === testType && r.valid !== false)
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

// ---------- Resumen del perfil de lateralidad cruzada ----------

export type LateralSide = 'L' | 'R' | 'A'
export type CrossedPattern = 'homogenea' | 'cruzada' | 'sin-definir' | 'sin-datos'

export interface CrossedLateralitySummary {
    pattern: CrossedPattern
    patternLabel: string
    profile: { hand: LateralSide; foot: LateralSide; eye: LateralSide } | null
    crossedPairs: string[]       // p. ej. ['mano-ojo']
    undefinedSegments: string[]  // segmentos sin preferencia clara
    /** Contraste con el rendimiento manual (botes); null si no hay dato útil */
    handPerformance: { betterHand: LateralSide; agreesWithPreference: boolean | null; detail: string } | null
    recommendation: string
    disclaimer: string
}

// Diferencia mínima entre manos (mayor/menor) para hablar de una mano más hábil
const HAND_ASYMMETRY_RATIO = 1.15
// Edades en las que la lateralidad aún puede estar consolidándose
const CONSOLIDATING_AGE_RANGES = new Set(['3-5', '6-8'])

const SIDE_NAME: Record<LateralSide, string> = { L: 'izquierda', R: 'derecha', A: 'sin preferencia clara' }

const asSide = (value: unknown): LateralSide => (value === 'L' || value === 'R' ? value : 'A')

/**
 * Describe el perfil lateral a partir del Harris y lo contrasta con el
 * rendimiento de cada mano en los botes. Lenguaje descriptivo, nunca
 * diagnóstico: la lateralidad cruzada es una variante frecuente y por
 * sí sola no indica ninguna dificultad.
 */
export function summarizeCrossedLaterality(results: TestResult[]): CrossedLateralitySummary {
    const disclaimer = 'La lateralidad cruzada o sin definir es una variante frecuente del desarrollo y por sí sola no indica ningún trastorno ni dificultad de aprendizaje. Este perfil es descriptivo y se basa en pocas repeticiones: no sustituye a la valoración del equipo de orientación.'
    const harris = latestByType(results, 'harris')

    if (!harris) {
        return {
            pattern: 'sin-datos',
            patternLabel: 'Sin datos de lateralidad',
            profile: null,
            crossedPairs: [],
            undefinedSegments: [],
            handPerformance: null,
            recommendation: 'No hay un resultado válido del test de Harris en esta sesión. Repite la batería.',
            disclaimer
        }
    }

    const profile = {
        hand: asSide(harris.metrics.dominantHand),
        foot: asSide(harris.metrics.dominantFoot),
        eye: asSide(harris.metrics.dominantEye)
    }
    const segments: Array<[string, LateralSide]> = [['mano', profile.hand], ['pie', profile.foot], ['ojo', profile.eye]]

    const undefinedSegments = segments.filter(([, side]) => side === 'A').map(([name]) => name)
    const crossedPairs: string[] = []
    for (let i = 0; i < segments.length; i++) {
        for (let j = i + 1; j < segments.length; j++) {
            const [nameA, sideA] = segments[i]
            const [nameB, sideB] = segments[j]
            if (sideA !== 'A' && sideB !== 'A' && sideA !== sideB) crossedPairs.push(`${nameA}-${nameB}`)
        }
    }

    let pattern: CrossedPattern
    let patternLabel: string
    if (crossedPairs.length > 0) {
        pattern = 'cruzada'
        patternLabel = `Lateralidad cruzada (${crossedPairs.join(', ')})`
    } else if (undefinedSegments.length > 0) {
        pattern = 'sin-definir'
        patternLabel = `Lateralidad sin definir en: ${undefinedSegments.join(', ')}`
    } else {
        pattern = 'homogenea'
        patternLabel = `Lateralidad homogénea ${profile.hand === 'R' ? 'diestra' : 'zurda'}`
    }

    // Contraste con el rendimiento manual
    let handPerformance: CrossedLateralitySummary['handPerformance'] = null
    const dribble = latestByType(results, 'dribble')
    if (dribble) {
        const right = Number(dribble.metrics.rightCount)
        const left = Number(dribble.metrics.leftCount)
        if (Number.isFinite(right) && Number.isFinite(left) && right + left > 0) {
            const more = Math.max(right, left)
            const fewer = Math.min(right, left)
            const clear = fewer === 0 || more / fewer >= HAND_ASYMMETRY_RATIO
            const betterHand: LateralSide = !clear ? 'A' : right > left ? 'R' : 'L'
            const agrees = betterHand === 'A' || profile.hand === 'A' ? null : betterHand === profile.hand
            const counts = `${right === 1 ? '1 bote' : `${right} botes`} con la derecha y ${left} con la izquierda`
            handPerformance = {
                betterHand,
                agreesWithPreference: agrees,
                detail: betterHand === 'A'
                    ? `Rendimiento similar con ambas manos (${counts}).`
                    : agrees === false
                        ? `Bota mejor con la ${SIDE_NAME[betterHand]} (${counts}), que no es la mano que prefiere usar.`
                        : `Bota mejor con la ${SIDE_NAME[betterHand]} (${counts}).`
            }
        }
    }

    const consolidating = CONSOLIDATING_AGE_RANGES.has(harris.participantAgeRange ?? '')
    const ageNote = consolidating
        ? ' A esta edad la lateralidad aún puede estar consolidándose.'
        : ''

    const recommendations: Record<Exclude<CrossedPattern, 'sin-datos'>, string> = {
        homogenea: 'Mano, pie y ojo coinciden en el mismo lado. No hay nada que señalar.',
        cruzada: `Las preferencias no coinciden en el mismo lado.${ageNote} Conviene repetir la batería en otra sesión para confirmar el perfil; si se mantiene y además se observan dificultades en el aula (orientación espacial, lectoescritura, coordinación), compártelo con el equipo de orientación.`,
        'sin-definir': `Algún segmento no muestra una preferencia clara.${ageNote} Conviene repetir la batería en otra sesión y observar qué mano, pie y ojo usa de forma espontánea en las tareas de aula.`
    }

    return {
        pattern,
        patternLabel,
        profile,
        crossedPairs,
        undefinedSegments,
        handPerformance,
        recommendation: recommendations[pattern],
        disclaimer
    }
}
