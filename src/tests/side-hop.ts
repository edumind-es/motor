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
// Ψmotor EDUmind - Test de Salto Lateral
// Coordinación óculo-podal (Side Hop Test)
// ==========================================

import type { CalibrationInfo, TestResult } from '../types'
import { PoseDetector } from '../pose-detector'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'
import { CalibrationSampler, toCm } from '../calibration'
import { markInvalid } from '../validity'

export interface SideHopResult extends TestResult {
    testType: 'side-hop'
    metrics: {
        totalJumps: number
        leftJumps: number
        rightJumps: number
        avgJumpTime: number
        avgJumpAmplitudeCm?: number  // Solo con escala calibrada
    }
}

export interface SideHopTestConfig {
    duration: number
    sessionCode: string
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
    heightCm?: number   // Estatura para calibración espacial (opcional)
}

export interface SideHopTestState {
    isRunning: boolean
    startTime: number
    totalJumps: number
    leftJumps: number
    rightJumps: number
    jumpTimes: number[]
    jumpAmplitudes: number[]   // Máximo desplazamiento lateral en cada salto (unidades de altura de encuadre)
    sidePeak: number           // Máximo desplazamiento desde el último cruce
    lastJumpTime: number
    lastSide: 'left' | 'right' | 'center'
    centerX: number | null
    centerSamples: number[]    // Muestras para promediar la posición central inicial
}

export class SideHopTest {
    private config: SideHopTestConfig
    private state: SideHopTestState
    private onUpdate: ((state: SideHopTestState, timeRemaining: number) => void) | null = null
    private onComplete: ((result: SideHopResult) => void) | null = null
    private timerInterval: number | null = null

    // Calibración espacial (opcional)
    private scaleSampler = new CalibrationSampler()
    private calibrationInfo: CalibrationInfo | null = null

    // Frames para fijar el centro (y muestrear escala) antes de contar saltos
    private readonly CENTER_SAMPLES_TARGET = 30

    // Umbral de cruce: 10 cm reales con escala calibrada; si no, el 10 %
    // del tamaño corporal (equivalente aproximado, independiente de la
    // distancia a cámara); solo si tampoco hay cuerpo completo, 5 % del encuadre
    private readonly LATERAL_THRESHOLD_CM = 10
    private readonly LATERAL_THRESHOLD_BODY_RATIO = 0.10
    private readonly LATERAL_THRESHOLD_FALLBACK = 0.05

    constructor(config: Partial<SideHopTestConfig> = {}) {
        this.config = {
            duration: config.duration ?? 30,
            sessionCode: config.sessionCode ?? 'ANON',
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange,
            heightCm: config.heightCm
        }
        this.state = this.getInitialState()
    }

    private getInitialState(): SideHopTestState {
        return {
            isRunning: false,
            startTime: 0,
            totalJumps: 0,
            leftJumps: 0,
            rightJumps: 0,
            jumpTimes: [],
            jumpAmplitudes: [],
            sidePeak: 0,
            lastJumpTime: 0,
            lastSide: 'center',
            centerX: null,
            centerSamples: []
        }
    }

    setUpdateCallback(callback: (state: SideHopTestState, timeRemaining: number) => void): void {
        this.onUpdate = callback
    }

    setCompleteCallback(callback: (result: SideHopResult) => void): void {
        this.onComplete = callback
    }

    start(): void {
        this.state = this.getInitialState()
        this.state.isRunning = true
        this.state.startTime = performance.now()
        this.scaleSampler.reset()
        this.calibrationInfo = null

        this.timerInterval = window.setInterval(() => {
            const elapsed = (performance.now() - this.state.startTime) / 1000
            const remaining = Math.max(0, this.config.duration - elapsed)

            if (this.onUpdate) {
                this.onUpdate(this.state, remaining)
            }

            if (remaining <= 0) {
                this.stop()
            }
        }, 100)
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
        if (!this.state.isRunning || !frame.landmarks) return

        // Get hip center position
        const cog = PoseDetector.calculateCenterOfGravity(frame.landmarks)
        if (!cog) return

        // Fase inicial: promediar la posición central (más robusto que
        // usar un único frame) y muestrear la escala espacial
        if (this.state.centerX === null) {
            this.state.centerSamples.push(cog.x)
            this.scaleSampler.addFrame(frame.landmarks, frame.aspect)

            if (this.state.centerSamples.length >= this.CENTER_SAMPLES_TARGET) {
                this.state.centerX = this.state.centerSamples.reduce((a, b) => a + b, 0) /
                    this.state.centerSamples.length
                // El tiempo de la prueba empieza ahora, no durante el centrado
                this.state.startTime = performance.now()
                if (this.config.heightCm) {
                    this.calibrationInfo = this.scaleSampler.createCalibration(this.config.heightCm)
                }
            }
            return
        }

        // Desplazamiento lateral en unidades de altura de encuadre (las x
        // normalizadas se corrigen con la relación de aspecto del vídeo)
        const offset = (cog.x - this.state.centerX) * frame.aspect
        const bodySpan = this.scaleSampler.medianSpan()
        const threshold = this.calibrationInfo
            ? this.LATERAL_THRESHOLD_CM / this.calibrationInfo.cmPerUnit
            : bodySpan > 0
                ? this.LATERAL_THRESHOLD_BODY_RATIO * bodySpan
                : this.LATERAL_THRESHOLD_FALLBACK
        let currentSide: 'left' | 'right' | 'center' = 'center'

        if (offset < -threshold) {
            currentSide = 'left'
        } else if (offset > threshold) {
            currentSide = 'right'
        }

        // Detect side crossing (jump)
        if (this.state.lastSide !== 'center' && currentSide !== 'center' &&
            this.state.lastSide !== currentSide) {

            const now = frame.timestamp
            const jumpTime = now - this.state.lastJumpTime

            // El primer cruce no tiene intervalo previo: se cuenta el salto
            // pero no su tiempo (antes inflaba la media)
            const isFirstJump = this.state.lastJumpTime === 0

            // Debounce: minimum 200ms between jumps
            if (isFirstJump || jumpTime > 200) {
                this.state.totalJumps++

                if (currentSide === 'left') {
                    this.state.leftJumps++
                } else {
                    this.state.rightJumps++
                }

                if (!isFirstJump) this.state.jumpTimes.push(jumpTime)
                // Amplitud = máximo alcanzado en el lado que se acaba de dejar
                this.state.jumpAmplitudes.push(this.state.sidePeak)
                this.state.sidePeak = 0
                this.state.lastJumpTime = now
            }
        }

        this.state.sidePeak = Math.max(this.state.sidePeak, Math.abs(offset))

        if (currentSide !== 'center') {
            this.state.lastSide = currentSide
        }
    }

    private calculateResult(): SideHopResult {
        const avgJumpTime = this.state.jumpTimes.length > 0
            ? this.state.jumpTimes.reduce((a, b) => a + b, 0) / this.state.jumpTimes.length
            : 0

        // Amplitud lateral media en cm (solo con escala calibrada)
        let avgJumpAmplitudeCm: number | undefined
        if (this.calibrationInfo && this.state.jumpAmplitudes.length > 0) {
            const avgAmplitude = this.state.jumpAmplitudes.reduce((a, b) => a + b, 0) /
                this.state.jumpAmplitudes.length
            avgJumpAmplitudeCm = Math.round(toCm(avgAmplitude, this.calibrationInfo.cmPerUnit) * 10) / 10
        }

        // Score based on jumps per second (normalized to 10)
        const jumpsPerSecond = this.state.totalJumps / this.config.duration
        const score = Math.min(10, Math.round(jumpsPerSecond * 5))

        const result: SideHopResult = {
            id: generateResultId(),
            testType: 'side-hop',
            sessionCode: this.config.sessionCode,
            participantId: this.config.participantId,
            participantCode: this.config.participantCode,
            participantAlias: this.config.participantAlias,
            participantGroup: this.config.participantGroup,
            participantAgeRange: this.config.participantAgeRange,
            timestamp: Date.now(),
            duration: this.config.duration,
            score,
            metrics: {
                totalJumps: this.state.totalJumps,
                leftJumps: this.state.leftJumps,
                rightJumps: this.state.rightJumps,
                avgJumpTime: Math.round(avgJumpTime),
                ...(avgJumpAmplitudeCm !== undefined ? { avgJumpAmplitudeCm } : {})
            },
            calibration: this.calibrationInfo ?? undefined,
            notes: `${this.state.totalJumps === 1 ? '1 salto' : `${this.state.totalJumps} saltos`} en ${this.config.duration}s`
        }

        if (this.state.centerX === null) {
            markInvalid(result, 'no se detectó al participante de cuerpo entero')
        }
        return result
    }

    isRunning(): boolean {
        return this.state.isRunning
    }
}
