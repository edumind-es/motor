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
// Ψmotor EDUmind - Calidad de señal
// Registra FPS, visibilidad de landmarks y cortes de detección
// durante una prueba, para adjuntar al resultado como evidencia
// de fiabilidad de la medición.
// ==========================================

import type { SignalQualityReport } from './types'
import type { LandmarkPoint } from './calibration'

// Landmarks corporales clave: hombros, caderas, rodillas y tobillos
const CORE_LANDMARK_INDICES = [11, 12, 23, 24, 25, 26, 27, 28]

// Hueco entre frames que se considera corte de señal
const DROPOUT_GAP_MS = 500

// Visibilidad media por debajo de la cual un frame se considera pobre
const LOW_VISIBILITY_THRESHOLD = 0.6

// Umbrales de valoración global
const GOOD_MIN_FPS = 20
const GOOD_MIN_VISIBILITY = 0.75
const ACCEPTABLE_MIN_FPS = 12
const ACCEPTABLE_MIN_VISIBILITY = 0.55

export class SignalQualityMonitor {
    private frames = 0
    private visibilitySum = 0
    private lowVisibilityFrames = 0
    private dropouts = 0
    private intervalSumMs = 0
    private intervalCount = 0
    private lastTimestamp: number | null = null

    /**
     * Registra un frame de pose. El timestamp debe ser monotónico
     * (por ejemplo performance.now()).
     */
    recordFrame(timestampMs: number, landmarks: LandmarkPoint[] | null | undefined): void {
        if (this.lastTimestamp !== null) {
            const gap = timestampMs - this.lastTimestamp
            if (gap > 0) {
                this.intervalSumMs += gap
                this.intervalCount++
                if (gap > DROPOUT_GAP_MS) {
                    this.dropouts++
                }
            }
        }
        this.lastTimestamp = timestampMs
        this.frames++

        const visibility = this.averageCoreVisibility(landmarks)
        this.visibilitySum += visibility
        if (visibility < LOW_VISIBILITY_THRESHOLD) {
            this.lowVisibilityFrames++
        }
    }

    private averageCoreVisibility(landmarks: LandmarkPoint[] | null | undefined): number {
        if (!landmarks || landmarks.length === 0) return 0

        let sum = 0
        for (const index of CORE_LANDMARK_INDICES) {
            sum += landmarks[index]?.visibility ?? 0
        }
        return sum / CORE_LANDMARK_INDICES.length
    }

    /**
     * Genera el informe de calidad. Devuelve null si no se registró
     * ningún frame (pruebas sin cámara).
     */
    getReport(): SignalQualityReport | null {
        if (this.frames === 0) return null

        const avgFps = this.intervalCount > 0
            ? 1000 / (this.intervalSumMs / this.intervalCount)
            : 0
        const avgVisibility = this.visibilitySum / this.frames
        const lowVisibilityRatio = this.lowVisibilityFrames / this.frames

        return {
            frames: this.frames,
            avgFps: Math.round(avgFps * 10) / 10,
            avgVisibility: Math.round(avgVisibility * 100) / 100,
            lowVisibilityRatio: Math.round(lowVisibilityRatio * 100) / 100,
            dropouts: this.dropouts,
            rating: this.computeRating(avgFps, avgVisibility)
        }
    }

    private computeRating(avgFps: number, avgVisibility: number): SignalQualityReport['rating'] {
        // Con un solo frame no hay intervalos: la señal es insuficiente
        if (this.intervalCount === 0) return 'insuficiente'

        if (avgFps >= GOOD_MIN_FPS && avgVisibility >= GOOD_MIN_VISIBILITY && this.dropouts === 0) {
            return 'buena'
        }
        if (avgFps >= ACCEPTABLE_MIN_FPS && avgVisibility >= ACCEPTABLE_MIN_VISIBILITY) {
            return 'aceptable'
        }
        return 'insuficiente'
    }

    reset(): void {
        this.frames = 0
        this.visibilitySum = 0
        this.lowVisibilityFrames = 0
        this.dropouts = 0
        this.intervalSumMs = 0
        this.intervalCount = 0
        this.lastTimestamp = null
    }
}
