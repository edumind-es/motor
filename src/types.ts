/*
 * Copyright (C) 2024-2025 EDUmind - Los Mundos Edufis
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
// Ψmotor EDUmind - Types
// Estructuras de datos (se guardan solo en el dispositivo)
// ==========================================

export type TestType =
    | 'flamingo'      // Equilibrio estático
    | 'harris'        // Lateralidad
    | 'dap'           // Dibujo figura humana
    | 'side-hop'      // Salto lateral
    | 'dribble'       // Botes de balón
    | 'ktk'           // Saltos monopedales
    | 'y-balance'     // Equilibrio dinámico
    | 'reactive'      // Agilidad reactiva
    | 'timing'        // Coincident timing
    | 'hexagon'       // Hexagon agility
    | 'bess'          // Balance error scoring
    // Advanced tests (Phase 2)
    | 'gait'              // Análisis de marcha
    | 'vertical-jump'     // Salto vertical
    | 'dual-task'         // Tarea dual cognitivo-motora
    | 'rhythm'            // Ritmo y timing
    | 'oculo-manual'      // Coordinación óculo-manual
    | 'motor-precision'   // Precisión motora
    | 'proprioception'    // Propiocepción
    | 'spatial-orientation' // Orientación espacial

export interface TestResult {
    id: string
    testType: TestType
    sessionCode: string      // Código anónimo (ej: "A001")
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
    timestamp: number
    duration: number         // Duración en segundos
    score: number            // Puntuación principal
    metrics: Record<string, number | string>
    notes?: string
    valid?: boolean          // false = la prueba no reunió datos mínimos; ausente = válida
    invalidReason?: string   // Motivo legible cuando valid === false
    signalQuality?: SignalQualityReport  // Calidad de la señal durante la prueba (Fase A)
    calibration?: CalibrationInfo        // Escala espacial aplicable a las métricas (Fase A)
}

// Calidad de señal registrada durante una prueba con cámara
export interface SignalQualityReport {
    frames: number             // Frames de pose recibidos
    avgFps: number             // FPS medio de detección
    avgVisibility: number      // Visibilidad media de landmarks corporales (0-1)
    lowVisibilityRatio: number // Proporción de frames con visibilidad pobre
    dropouts: number           // Cortes de señal (huecos > 500 ms)
    rating: 'buena' | 'aceptable' | 'insuficiente'
}

// Calibración espacial: conversión de unidades normalizadas a cm
export interface CalibrationInfo {
    method: 'estatura'   // Referencia usada (por ahora, estatura del participante)
    heightCm: number     // Estatura declarada del participante
    cmPerUnit: number    // Centímetros por unidad de ALTURA de encuadre (las x se corrigen con el aspecto)
    samples: number      // Muestras usadas para calibrar
    cv: number           // Coeficiente de variación de las muestras (estabilidad)
}

export interface ResultIdentity {
    sessionCode: string
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface FlamingoResult extends TestResult {
    testType: 'flamingo'
    metrics: {
        balanceLosses: number   // Pérdidas de equilibrio
        maxHoldTime: number     // Máximo tiempo sin caer (ms)
        balancedTime: number    // Tiempo total en apoyo monopodal (ms)
        oscillationIndex: number // Inclinación media del tronco / tamaño corporal
    }
}

export interface HarrisResult extends TestResult {
    testType: 'harris'
    metrics: {
        dominantHand: 'L' | 'R' | 'A'   // Left, Right, Ambidextrous
        dominantFoot: 'L' | 'R' | 'A'
        dominantEye: 'L' | 'R' | 'A'
        crossedLaterality: 0 | 1       // 0 = no, 1 = yes
    }
}

export interface DAPResult extends TestResult {
    testType: 'dap'
    metrics: {
        hasHead: number          // 0 or 1
        hasTrunk: number
        hasArms: number
        hasLegs: number
        hasFacialFeatures: number
        proportionScore: number  // 0-10
        detailScore: number      // 0-10
        estimatedMentalAge: number
    }
}

export interface DribbleResult extends TestResult {
    testType: 'dribble'
    metrics: {
        rightCount: number       // Botes con la mano derecha
        leftCount: number        // Botes con la mano izquierda
        ratio: number            // Asimetría: mano con más / mano con menos (0 = no calculable)
    }
}

// Pose landmarks from MediaPipe
export interface PoseLandmarks {
    landmarks: Array<{
        x: number
        y: number
        z: number
        visibility: number
    }>
    worldLandmarks?: Array<{
        x: number
        y: number
        z: number
        visibility: number
    }>
}

// Session configuration
export interface SessionConfig {
    sessionCode: string
    testDuration: number      // Default duration in seconds
    soundEnabled: boolean
    showSkeleton: boolean     // Visual debug
    language: 'es' | 'gl' | 'en'
}

// Export format for iDoceo
export interface CSVExportRow {
    codigo: string
    participante?: string
    test: string
    fecha: string
    puntuacion: string | number
    duracion: string
    notas: string
}
