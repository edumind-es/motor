// ==========================================
// Ψmotor EDUmind - Seguimiento del apoyo monopodal
// Lógica pura compartida por Flamenco y Dual-Task: decide si el
// participante está «a la pata coja» y cuenta las pérdidas de equilibrio.
//
// Todos los criterios son relativos al tamaño corporal (distancia
// hombro-tobillo), así que no dependen de la distancia a la cámara.
// ==========================================

// Extensión .js explícita: este módulo también se ejecuta en Node (tests)
import { measureShoulderAnkleSpan } from './calibration.js'
import type { LandmarkPoint } from './calibration'

// Pie levantado: un tobillo queda por encima del otro más del 10 % del
// tamaño corporal. Pie apoyado de nuevo: menos del 5 % (histéresis).
export const FOOT_RAISED_RATIO = 0.10
export const FOOT_DOWN_RATIO = 0.05
// Fotogramas consecutivos necesarios para aceptar un cambio de estado
// (evita contar el ruido del detector como caídas)
export const STATE_CHANGE_FRAMES = 3

const LEFT_SHOULDER = 11
const RIGHT_SHOULDER = 12
const LEFT_HIP = 23
const RIGHT_HIP = 24
const LEFT_ANKLE = 27
const RIGHT_ANKLE = 28

export class SingleLegStanceTracker {
    /** true mientras se mantiene el apoyo sobre un solo pie */
    isBalanced = false
    /** Veces que el pie levantado ha vuelto al suelo (criterio EUROFIT) */
    losses = 0
    /** Tiempo total acumulado a la pata coja (ms) */
    balancedTimeMs = 0
    /** Racha más larga sin apoyar (ms) */
    maxHoldMs = 0
    /** Fotogramas con cuerpo completo visible */
    frames = 0

    private holdStart = 0
    private lastTime = 0
    private pending = 0
    private swaySum = 0

    /**
     * Procesa un fotograma. Los que no muestran el cuerpo completo se
     * ignoran: sin hombros y tobillos visibles no se puede juzgar el apoyo.
     */
    feed(landmarks: LandmarkPoint[] | null | undefined, aspect: number, timestampMs: number): void {
        const span = measureShoulderAnkleSpan(landmarks, aspect)
        if (!landmarks || span === null) return
        const leftHip = landmarks[LEFT_HIP]
        const rightHip = landmarks[RIGHT_HIP]
        if (!leftHip || !rightHip) return

        if (this.isBalanced && this.lastTime > 0) {
            this.balancedTimeMs += timestampMs - this.lastTime
        }
        this.lastTime = timestampMs
        this.frames++

        // Inclinación lateral del tronco, relativa al tamaño corporal
        const shoulderMidX = (landmarks[LEFT_SHOULDER].x + landmarks[RIGHT_SHOULDER].x) / 2
        const hipMidX = (leftHip.x + rightHip.x) / 2
        this.swaySum += Math.abs(shoulderMidX - hipMidX) * aspect / span

        // Diferencia de altura entre tobillos, relativa al tamaño corporal
        const ankleGap = Math.abs(landmarks[LEFT_ANKLE].y - landmarks[RIGHT_ANKLE].y) / span
        const contradicts = this.isBalanced
            ? ankleGap < FOOT_DOWN_RATIO     // estaba a la pata coja y apoya
            : ankleGap > FOOT_RAISED_RATIO   // estaba apoyado y levanta

        this.pending = contradicts ? this.pending + 1 : 0
        if (this.pending < STATE_CHANGE_FRAMES) return
        this.pending = 0

        if (this.isBalanced) {
            this.isBalanced = false
            this.losses++
            this.maxHoldMs = Math.max(this.maxHoldMs, timestampMs - this.holdStart)
        } else {
            this.isBalanced = true
            this.holdStart = timestampMs
        }
    }

    /** Cierra la racha en curso al terminar la prueba (también cuenta) */
    finish(): void {
        if (this.isBalanced) {
            this.maxHoldMs = Math.max(this.maxHoldMs, this.lastTime - this.holdStart)
        }
    }

    /** Inclinación media del tronco en fracción del tamaño corporal */
    get averageSway(): number {
        return this.frames > 0 ? this.swaySum / this.frames : 0
    }
}
