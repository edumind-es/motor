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
// Ψmotor EDUmind - Protocolo de encuadre (Fase C)
// Comprueba antes de la prueba que el participante está bien
// encuadrado: cuerpo completo visible, distancia y centrado
// correctos. Estandariza las condiciones de medición.
// ==========================================

// Extensión .js explícita: necesaria para que el compilado ESM
// de los tests unitarios resuelva el módulo en Node
import { measureShoulderAnkleSpan } from './calibration.js'
import type { LandmarkPoint } from './calibration.js'

// Índices de landmarks de MediaPipe Pose
const CORE_INDICES = [11, 12, 23, 24, 25, 26, 27, 28]
const LEFT_HIP = 23
const RIGHT_HIP = 24

// Ventana de frames sobre la que se evalúa el encuadre
const WINDOW_SIZE = 30

// Umbrales de encuadre (unidades normalizadas)
const MIN_VISIBILITY = 0.5      // Visibilidad media mínima del cuerpo
const MIN_SPAN = 0.25           // Persona demasiado lejos por debajo
const MAX_SPAN = 0.85           // Persona demasiado cerca por encima
const MIN_CENTER_X = 0.25       // Centrado horizontal aceptable
const MAX_CENTER_X = 0.75

export interface FramingStatus {
    ready: boolean
    issues: string[]     // Mensajes para el docente/alumno, vacío si todo bien
    sampled: boolean     // false mientras la ventana no está completa
}

interface FrameSample {
    visibility: number
    span: number | null
    centerX: number | null
}

export class FramingChecker {
    private samples: FrameSample[] = []

    feed(landmarks: LandmarkPoint[] | null | undefined): void {
        this.samples.push({
            visibility: this.coreVisibility(landmarks),
            span: measureShoulderAnkleSpan(landmarks),
            centerX: this.hipCenterX(landmarks)
        })
        if (this.samples.length > WINDOW_SIZE) {
            this.samples.shift()
        }
    }

    private coreVisibility(landmarks: LandmarkPoint[] | null | undefined): number {
        if (!landmarks || landmarks.length === 0) return 0
        let sum = 0
        for (const index of CORE_INDICES) {
            sum += landmarks[index]?.visibility ?? 0
        }
        return sum / CORE_INDICES.length
    }

    private hipCenterX(landmarks: LandmarkPoint[] | null | undefined): number | null {
        if (!landmarks || landmarks.length <= RIGHT_HIP) return null
        const left = landmarks[LEFT_HIP]
        const right = landmarks[RIGHT_HIP]
        if (!left || !right) return null
        return (left.x + right.x) / 2
    }

    /** Fotogramas con persona detectada recibidos desde el último reset */
    get sampleCount(): number {
        return this.samples.length
    }

    getStatus(): FramingStatus {
        if (this.samples.length < WINDOW_SIZE) {
            return { ready: false, issues: [], sampled: false }
        }

        const issues: string[] = []

        const avgVisibility = this.samples.reduce((acc, s) => acc + s.visibility, 0) / this.samples.length
        if (avgVisibility < MIN_VISIBILITY) {
            issues.push('No se detecta el cuerpo completo: comprueba encuadre e iluminación')
        } else {
            // Distancia y centrado solo se evalúan con el cuerpo visible
            const spans = this.samples.map(s => s.span).filter((s): s is number => s !== null)
            const centers = this.samples.map(s => s.centerX).filter((c): c is number => c !== null)

            if (spans.length > 0) {
                const avgSpan = spans.reduce((a, b) => a + b, 0) / spans.length
                if (avgSpan < MIN_SPAN) {
                    issues.push('Demasiado lejos: acércate a la cámara')
                } else if (avgSpan > MAX_SPAN) {
                    issues.push('Demasiado cerca: aléjate de la cámara')
                }
            }

            if (centers.length > 0) {
                const avgCenter = centers.reduce((a, b) => a + b, 0) / centers.length
                if (avgCenter < MIN_CENTER_X || avgCenter > MAX_CENTER_X) {
                    issues.push('Colócate en el centro del encuadre')
                }
            }
        }

        return { ready: issues.length === 0, issues, sampled: true }
    }

    reset(): void {
        this.samples = []
    }
}
