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
// Ψmotor EDUmind - Test de Botes de Balón
// Frecuencia de bote con cada mano (30 s por mano)
// ==========================================

import type { DribbleResult } from '../types'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'
import { measureShoulderAnkleSpan } from '../calibration'
import { markInvalid } from '../validity'

// Recorrido vertical mínimo de la muñeca para contar un bote: 15 % del
// tamaño corporal (independiente de la distancia a cámara). Si no se ve
// el cuerpo completo, 8 % del encuadre.
const BOUNCE_BODY_RATIO = 0.15
const BOUNCE_FALLBACK = 0.08
// Tiempo mínimo entre botes (ms)
const MIN_CYCLE_MS = 200
// Pausa para cambiar de mano (no se cuenta nada)
const SWITCH_PAUSE_MS = 5000

export type DribblePhase = 'right' | 'switch' | 'left'

export interface DribbleTestConfig {
    duration: number          // Duración por mano (s)
    sessionCode: string
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface DribbleTestState {
    isRunning: boolean
    phase: DribblePhase
    phaseStart: number
    rightCount: number
    leftCount: number
    cycleCount: number        // Botes de la mano en curso
}

export class DribbleTest {
    private config: DribbleTestConfig
    private state: DribbleTestState
    private onUpdate: ((state: DribbleTestState, timeRemaining: number, instruction: string) => void) | null = null
    private onComplete: ((result: DribbleResult) => void) | null = null
    private timerInterval: number | null = null

    // Detección de bote por histéresis sobre la altura de la muñeca
    // (y crece hacia abajo): no depende de los fps
    private goingDown = false
    private topY = 0          // Punto más alto desde el último bote
    private bottomY = 0       // Punto más bajo de la bajada en curso
    private lastBounceTime = 0
    private smooth: number[] = []
    private lastSpan: number | null = null

    constructor(config: Partial<DribbleTestConfig> = {}) {
        this.config = {
            duration: config.duration ?? 30,
            sessionCode: config.sessionCode ?? 'ANON',
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange
        }
        this.state = this.getInitialState()
    }

    private getInitialState(): DribbleTestState {
        return { isRunning: false, phase: 'right', phaseStart: 0, rightCount: 0, leftCount: 0, cycleCount: 0 }
    }

    setUpdateCallback(callback: (state: DribbleTestState, timeRemaining: number, instruction: string) => void): void {
        this.onUpdate = callback
    }

    setCompleteCallback(callback: (result: DribbleResult) => void): void {
        this.onComplete = callback
    }

    start(): void {
        this.state = this.getInitialState()
        this.state.isRunning = true
        this.beginPhase('right')

        this.timerInterval = window.setInterval(() => {
            const elapsed = performance.now() - this.state.phaseStart
            const phaseMs = this.state.phase === 'switch' ? SWITCH_PAUSE_MS : this.config.duration * 1000
            const remaining = Math.max(0, (phaseMs - elapsed) / 1000)

            const instruction = this.state.phase === 'switch'
                ? '🔄 Cambia el balón a la mano IZQUIERDA'
                : `🏀 Bota con tu mano ${this.state.phase === 'right' ? 'DERECHA' : 'IZQUIERDA'}`
            this.onUpdate?.(this.state, remaining, instruction)

            if (remaining > 0) return
            if (this.state.phase === 'right') {
                this.state.rightCount = this.state.cycleCount
                this.beginPhase('switch')
            } else if (this.state.phase === 'switch') {
                this.beginPhase('left')
            } else {
                this.state.leftCount = this.state.cycleCount
                this.stop()
            }
        }, 100)
    }

    private beginPhase(phase: DribblePhase): void {
        this.state.phase = phase
        this.state.phaseStart = performance.now()
        this.state.cycleCount = 0
        this.goingDown = false
        this.smooth = []
        this.lastBounceTime = 0
    }

    // Cancelación por el usuario: detiene sin guardar ni notificar resultado
    private cancelled = false

    cancel(): void {
        this.cancelled = true
        this.stop()
    }

    stop(): void {
        this.state.isRunning = false

        if (this.timerInterval) {
            clearInterval(this.timerInterval)
            this.timerInterval = null
        }

        if (this.cancelled) return

        const result = this.calculateResult()
        saveResult(result)

        if (this.onComplete) {
            this.onComplete(result)
        }
    }

    processPoseFrame(frame: PoseFrame): void {
        if (!this.state.isRunning || !frame.landmarks || this.state.phase === 'switch') return

        // Muñecas de MediaPipe: 15 = izquierda anatómica, 16 = derecha
        const wrist = frame.landmarks[this.state.phase === 'left' ? 15 : 16]
        if (!wrist || (wrist.visibility ?? 0) < 0.5) return

        const span = measureShoulderAnkleSpan(frame.landmarks, frame.aspect)
        if (span !== null) this.lastSpan = span
        const amplitude = this.lastSpan !== null ? BOUNCE_BODY_RATIO * this.lastSpan : BOUNCE_FALLBACK

        // Suavizado con los 3 últimos fotogramas
        this.smooth.push(wrist.y)
        if (this.smooth.length > 3) this.smooth.shift()
        const y = this.smooth.reduce((a, b) => a + b, 0) / this.smooth.length

        if (this.smooth.length === 1) {
            this.topY = y
            this.bottomY = y
            return
        }

        if (!this.goingDown) {
            // Sigue subiendo o quieta: actualizar el punto alto
            this.topY = Math.min(this.topY, y)
            if (y > this.topY + amplitude / 2) {
                this.goingDown = true
                this.bottomY = y
            }
        } else {
            this.bottomY = Math.max(this.bottomY, y)
            // La mano vuelve a subir: el ciclo bajada-subida es un bote si
            // el recorrido fue suficiente
            if (y < this.bottomY - amplitude / 2) {
                const travelled = this.bottomY - this.topY
                if (travelled >= amplitude && frame.timestamp - this.lastBounceTime >= MIN_CYCLE_MS) {
                    this.state.cycleCount++
                    this.lastBounceTime = frame.timestamp
                }
                this.goingDown = false
                this.topY = y
            }
        }
    }

    private calculateResult(): DribbleResult {
        const { rightCount, leftCount } = this.state
        const more = Math.max(rightCount, leftCount)
        const fewer = Math.min(rightCount, leftCount)
        // Asimetría: mano con más botes / mano con menos (1 = iguales);
        // 0 si no se puede calcular
        const ratio = fewer > 0 ? more / fewer : 0

        const totalDribbles = rightCount + leftCount
        const dribblePerSecond = totalDribbles / (this.config.duration * 2)
        // 2 botes por segundo = puntuación máxima
        const score = Math.min(10, Math.round(dribblePerSecond * 5))

        const result: DribbleResult = {
            id: generateResultId(),
            testType: 'dribble',
            sessionCode: this.config.sessionCode,
            participantId: this.config.participantId,
            participantCode: this.config.participantCode,
            participantAlias: this.config.participantAlias,
            participantGroup: this.config.participantGroup,
            participantAgeRange: this.config.participantAgeRange,
            timestamp: Date.now(),
            duration: this.config.duration * 2,
            score,
            metrics: {
                rightCount,
                leftCount,
                ratio: Math.round(ratio * 100) / 100
            },
            notes: `Derecha: ${rightCount}, izquierda: ${leftCount}`
        }

        if (totalDribbles === 0) {
            markInvalid(result, 'no se detectó ningún bote')
        }
        return result
    }

    isRunning(): boolean {
        return this.state.isRunning
    }
}
