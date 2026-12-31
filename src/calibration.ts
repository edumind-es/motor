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
// Ψmotor EDUmind - Calibración espacial
// Convierte coordenadas normalizadas de MediaPipe a centímetros
// usando la estatura del participante como referencia.
// ==========================================

import type { CalibrationInfo } from './types'

// Punto de pose mínimo necesario (compatible estructuralmente con MediaPipe,
// definido aquí para que este módulo sea puro y testeable en Node)
export interface LandmarkPoint {
    x: number
    y: number
    visibility?: number
}

// Índices de landmarks de MediaPipe Pose
const LEFT_SHOULDER = 11
const RIGHT_SHOULDER = 12
const LEFT_ANKLE = 27
const RIGHT_ANKLE = 28

// Proporciones antropométricas de Drillis & Contini (1966):
// altura del hombro ≈ 0.818·estatura, altura del tobillo ≈ 0.039·estatura
// → distancia vertical hombro-tobillo ≈ 0.779·estatura
export const SHOULDER_ANKLE_STATURE_RATIO = 0.779

// Visibilidad mínima exigida a cada landmark para aceptar una muestra
const MIN_LANDMARK_VISIBILITY = 0.5

// Muestras mínimas y estabilidad máxima (coeficiente de variación)
// para considerar la calibración fiable
export const MIN_CALIBRATION_SAMPLES = 30
export const MAX_CALIBRATION_CV = 0.05

/**
 * Mide la distancia hombro-tobillo (puntos medios) en unidades
 * normalizadas de MediaPipe. Devuelve null si falta visibilidad.
 */
export function measureShoulderAnkleSpan(
    landmarks: LandmarkPoint[] | null | undefined,
    aspect = 1
): number | null {
    if (!landmarks || landmarks.length <= RIGHT_ANKLE) return null

    const points = [
        landmarks[LEFT_SHOULDER],
        landmarks[RIGHT_SHOULDER],
        landmarks[LEFT_ANKLE],
        landmarks[RIGHT_ANKLE]
    ]

    for (const point of points) {
        if (!point) return null
        if ((point.visibility ?? 0) < MIN_LANDMARK_VISIBILITY) return null
    }

    const shoulderMidX = (points[0].x + points[1].x) / 2
    const shoulderMidY = (points[0].y + points[1].y) / 2
    const ankleMidX = (points[2].x + points[3].x) / 2
    const ankleMidY = (points[2].y + points[3].y) / 2

    // Las x normalizadas se expresan en unidades de altura de encuadre
    const dx = (shoulderMidX - ankleMidX) * aspect
    const dy = shoulderMidY - ankleMidY
    const span = Math.sqrt(dx * dx + dy * dy)

    return span > 0 ? span : null
}

/**
 * Convierte un valor en unidades normalizadas a centímetros
 */
export function toCm(normalizedUnits: number, cmPerUnit: number): number {
    return normalizedUnits * cmPerUnit
}

/**
 * Convierte un desplazamiento HORIZONTAL normalizado a centímetros.
 * Las x de MediaPipe están normalizadas al ancho del encuadre y la
 * calibración es por unidad de altura, así que hay que corregir con
 * la relación de aspecto (ancho/alto) del vídeo.
 */
export function toCmX(normalizedDx: number, cmPerUnit: number, aspect: number): number {
    return normalizedDx * aspect * cmPerUnit
}

/**
 * Acumula muestras de la distancia hombro-tobillo durante una prueba
 * y produce una calibración (cm por unidad normalizada) cuando hay
 * suficientes muestras estables.
 */
export class CalibrationSampler {
    private samples: number[] = []

    addFrame(landmarks: LandmarkPoint[] | null | undefined, aspect = 1): void {
        const span = measureShoulderAnkleSpan(landmarks, aspect)
        if (span !== null) {
            this.samples.push(span)
        }
    }

    get sampleCount(): number {
        return this.samples.length
    }

    hasEnoughSamples(): boolean {
        return this.samples.length >= MIN_CALIBRATION_SAMPLES
    }

    /**
     * Mediana de las muestras (robusta frente a frames atípicos).
     * Es el tamaño corporal en unidades de altura de encuadre: sirve para
     * normalizar medidas aunque no se conozca la estatura.
     */
    medianSpan(): number {
        if (this.samples.length === 0) return 0
        const sorted = [...this.samples].sort((a, b) => a - b)
        const mid = Math.floor(sorted.length / 2)
        return sorted.length % 2 === 0
            ? (sorted[mid - 1] + sorted[mid]) / 2
            : sorted[mid]
    }

    /**
     * Coeficiente de variación (desviación típica / media) de las muestras
     */
    private coefficientOfVariation(): number {
        const n = this.samples.length
        if (n === 0) return Infinity
        const mean = this.samples.reduce((a, b) => a + b, 0) / n
        if (mean === 0) return Infinity
        const variance = this.samples.reduce((acc, s) => acc + (s - mean) ** 2, 0) / n
        return Math.sqrt(variance) / mean
    }

    /**
     * Crea la calibración a partir de la estatura del participante.
     * Devuelve null si no hay muestras suficientes, si la postura fue
     * inestable (CV alto) o si la estatura no es plausible.
     */
    createCalibration(heightCm: number): CalibrationInfo | null {
        if (!Number.isFinite(heightCm) || heightCm <= 0) return null
        if (!this.hasEnoughSamples()) return null

        const cv = this.coefficientOfVariation()
        if (cv > MAX_CALIBRATION_CV) return null

        const median = this.medianSpan()
        if (median <= 0) return null

        const cmPerUnit = (SHOULDER_ANKLE_STATURE_RATIO * heightCm) / median

        return {
            method: 'estatura',
            heightCm,
            cmPerUnit: Math.round(cmPerUnit * 100) / 100,
            samples: this.samples.length,
            cv: Math.round(cv * 10000) / 10000
        }
    }

    reset(): void {
        this.samples = []
    }
}
