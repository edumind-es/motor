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
// Ψmotor EDUmind - Motor de baremos (Fase B)
// Convierte métricas crudas en z-score, percentil y banda
// interpretativa según tablas normativas por edad.
//
// IMPORTANTE: los valores incluidos son ORIENTATIVOS, aproximados
// a partir de literatura abierta (EUROFIT y estudios pediátricos de
// salto con contramovimiento). Deben revisarse y sustituirse por
// baremos validados localmente antes de cualquier uso clínico.
// ==========================================

export type NormAgeRange = '3-5' | '6-8' | '9-11' | '12-14' | '15-17' | '18+'
export type NormGender = 'M' | 'F'

export interface NormReference {
    testType: string
    metric: string           // Clave dentro de result.metrics
    ageRange: NormAgeRange
    gender?: NormGender      // Ausente = tabla unisex
    mean: number
    sd: number
    higherIsBetter: boolean  // false: menos es mejor (ej. pérdidas de equilibrio)
    source: string
}

export type NormBand = 'muy-bajo' | 'bajo' | 'medio' | 'alto' | 'muy-alto'

export interface NormEvaluation {
    metric: string
    value: number
    zScore: number
    percentile: number       // 1-99
    band: NormBand
    bandLabel: string
    source: string
    provisional: boolean     // true mientras la tabla no esté validada localmente
}

// ---------- Tablas normativas orientativas ----------
// Fuentes aproximadas:
// - Flamingo (pérdidas de equilibrio en 60 s): batería EUROFIT
//   (Adam et al., 1988) y estudios escolares europeos posteriores.
// - Altura de salto CMJ por tiempo de vuelo (cm): estudios pediátricos
//   publicados con plataformas de contacto y apps validadas (MyJump).
const NORMS: NormReference[] = [
    // Flamenco: pérdidas de equilibrio en 60 s (menos es mejor)
    { testType: 'flamingo', metric: 'balanceLosses', ageRange: '6-8', mean: 14, sd: 6, higherIsBetter: false, source: 'EUROFIT (orientativo)' },
    { testType: 'flamingo', metric: 'balanceLosses', ageRange: '9-11', mean: 11, sd: 6, higherIsBetter: false, source: 'EUROFIT (orientativo)' },
    { testType: 'flamingo', metric: 'balanceLosses', ageRange: '12-14', mean: 9, sd: 5, higherIsBetter: false, source: 'EUROFIT (orientativo)' },
    { testType: 'flamingo', metric: 'balanceLosses', ageRange: '15-17', mean: 7, sd: 5, higherIsBetter: false, source: 'EUROFIT (orientativo)' },

    // Salto vertical: altura por tiempo de vuelo en cm (más es mejor)
    { testType: 'vertical-jump', metric: 'flightTimeHeightCm', ageRange: '6-8', mean: 17, sd: 4, higherIsBetter: true, source: 'CMJ pediátrico (orientativo)' },
    { testType: 'vertical-jump', metric: 'flightTimeHeightCm', ageRange: '9-11', mean: 21, sd: 5, higherIsBetter: true, source: 'CMJ pediátrico (orientativo)' },
    { testType: 'vertical-jump', metric: 'flightTimeHeightCm', ageRange: '12-14', mean: 26, sd: 6, higherIsBetter: true, source: 'CMJ pediátrico (orientativo)' },
    { testType: 'vertical-jump', metric: 'flightTimeHeightCm', ageRange: '15-17', mean: 30, sd: 7, higherIsBetter: true, source: 'CMJ pediátrico (orientativo)' }
]

const BAND_LABELS: Record<NormBand, string> = {
    'muy-bajo': 'Muy por debajo de la media — observar y repetir',
    'bajo': 'Por debajo de la media',
    'medio': 'Dentro de la media',
    'alto': 'Por encima de la media',
    'muy-alto': 'Muy por encima de la media'
}

// ---------- Motor ----------

/**
 * Función de distribución normal estándar (aproximación de
 * Abramowitz & Stegun 26.2.17, error < 7.5e-8)
 */
export function normalCdf(z: number): number {
    const absZ = Math.abs(z)
    const t = 1 / (1 + 0.2316419 * absZ)
    const poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
    const pdf = Math.exp(-absZ * absZ / 2) / Math.sqrt(2 * Math.PI)
    const cdf = 1 - pdf * poly
    return z >= 0 ? cdf : 1 - cdf
}

function bandFromZ(z: number): NormBand {
    if (z < -1.5) return 'muy-bajo'
    if (z < -0.5) return 'bajo'
    if (z <= 0.5) return 'medio'
    if (z <= 1.5) return 'alto'
    return 'muy-alto'
}

/**
 * Busca la referencia normativa aplicable. Prioriza la tabla
 * específica por género y cae a la unisex si no existe.
 */
export function findNorm(
    testType: string,
    metric: string,
    ageRange?: string,
    gender?: string
): NormReference | null {
    if (!ageRange) return null

    const candidates = NORMS.filter(n =>
        n.testType === testType && n.metric === metric && n.ageRange === ageRange
    )
    if (candidates.length === 0) return null

    if (gender === 'M' || gender === 'F') {
        const specific = candidates.find(n => n.gender === gender)
        if (specific) return specific
    }
    return candidates.find(n => !n.gender) ?? null
}

/**
 * Evalúa una métrica frente al baremo: z-score orientado
 * (positivo = mejor que la media), percentil y banda.
 */
export function evaluateMetric(
    testType: string,
    metric: string,
    value: number,
    ageRange?: string,
    gender?: string
): NormEvaluation | null {
    if (!Number.isFinite(value)) return null

    const norm = findNorm(testType, metric, ageRange, gender)
    if (!norm || norm.sd <= 0) return null

    // z orientado: siempre positivo cuando el rendimiento es mejor que la media
    const rawZ = (value - norm.mean) / norm.sd
    const zScore = norm.higherIsBetter ? rawZ : -rawZ
    const percentile = Math.min(99, Math.max(1, Math.round(normalCdf(zScore) * 100)))
    const band = bandFromZ(zScore)

    return {
        metric,
        value,
        zScore: Math.round(zScore * 100) / 100,
        percentile,
        band,
        bandLabel: BAND_LABELS[band],
        source: norm.source,
        provisional: true
    }
}

/**
 * Evalúa todas las métricas de un resultado que tengan baremo.
 */
export function evaluateResultMetrics(
    testType: string,
    metrics: Record<string, number | string>,
    ageRange?: string,
    gender?: string
): NormEvaluation[] {
    const evaluations: NormEvaluation[] = []
    for (const [key, raw] of Object.entries(metrics)) {
        if (typeof raw !== 'number') continue
        const evaluation = evaluateMetric(testType, key, raw, ageRange, gender)
        if (evaluation) evaluations.push(evaluation)
    }
    return evaluations
}
