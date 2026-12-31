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
// Ψmotor EDUmind - Test de Flamenco
// Equilibrio estático (Flamingo Balance Test)
// ==========================================

import type { FlamingoResult } from '../types'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'
import { SingleLegStanceTracker } from '../balance'
import { markInvalid } from '../validity'

// Apoyo monopodal mínimo acumulado para considerar la prueba realizada
const MIN_BALANCED_MS = 5000

export interface FlamingoTestConfig {
    duration: number          // Test duration in seconds (default 60)
    sessionCode: string
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface FlamingoTestState {
    isRunning: boolean
    startTime: number
    balanceLosses: number
    maxHoldTime: number       // Max time without losing balance
    isBalanced: boolean
}

export class FlamingoTest {
    private config: FlamingoTestConfig
    private state: FlamingoTestState
    private onUpdate: ((state: FlamingoTestState, timeRemaining: number) => void) | null = null
    private onComplete: ((result: FlamingoResult) => void) | null = null
    private timerInterval: number | null = null
    private stance = new SingleLegStanceTracker()

    constructor(config: Partial<FlamingoTestConfig> = {}) {
        this.config = {
            duration: config.duration ?? 60,
            sessionCode: config.sessionCode ?? 'ANON',
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange
        }

        this.state = this.getInitialState()
    }

    private getInitialState(): FlamingoTestState {
        return {
            isRunning: false,
            startTime: 0,
            balanceLosses: 0,
            maxHoldTime: 0,
            // Se empieza SIN equilibrio: la racha arranca al levantar el pie
            isBalanced: false
        }
    }

    setUpdateCallback(callback: (state: FlamingoTestState, timeRemaining: number) => void): void {
        this.onUpdate = callback
    }

    setCompleteCallback(callback: (result: FlamingoResult) => void): void {
        this.onComplete = callback
    }

    start(): void {
        this.state = this.getInitialState()
        this.state.isRunning = true
        this.state.startTime = performance.now()
        this.stance = new SingleLegStanceTracker()

        // Start timer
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

        // Cerrar la racha en curso: si terminó en equilibrio, también cuenta
        this.stance.finish()
        this.state.maxHoldTime = this.stance.maxHoldMs

        // Calculate final result
        const result = this.calculateResult()

        // Save to storage
        saveResult(result)

        if (this.onComplete) {
            this.onComplete(result)
        }
    }

    processPoseFrame(frame: PoseFrame): void {
        if (!this.state.isRunning || !frame.landmarks) return

        this.stance.feed(frame.landmarks, frame.aspect, frame.timestamp)
        this.state.isBalanced = this.stance.isBalanced
        this.state.balanceLosses = this.stance.losses
        this.state.maxHoldTime = this.stance.maxHoldMs
    }

    private calculateResult(): FlamingoResult {
        const avgOscillation = this.stance.averageSway

        // Puntuación: 10 sin pérdidas, 0 con 10 o más
        const score = Math.max(0, 10 - this.state.balanceLosses)

        const result: FlamingoResult = {
            id: generateResultId(),
            testType: 'flamingo',
            sessionCode: this.config.sessionCode,
            participantId: this.config.participantId,
            participantCode: this.config.participantCode,
            participantAlias: this.config.participantAlias,
            participantGroup: this.config.participantGroup,
            participantAgeRange: this.config.participantAgeRange,
            timestamp: Date.now(),
            duration: Math.round((performance.now() - this.state.startTime) / 1000),
            score,
            metrics: {
                balanceLosses: this.state.balanceLosses,
                maxHoldTime: Math.round(this.state.maxHoldTime),
                balancedTime: Math.round(this.stance.balancedTimeMs),
                oscillationIndex: Math.round(avgOscillation * 1000) / 1000
            },
            notes: `Test completado: ${this.state.balanceLosses === 1 ? '1 pérdida' : `${this.state.balanceLosses} pérdidas`} de equilibrio`
        }

        if (this.stance.balancedTimeMs < MIN_BALANCED_MS) {
            markInvalid(result, 'no se detectó apoyo sobre un solo pie durante al menos 5 s')
        }
        return result
    }

    isRunning(): boolean {
        return this.state.isRunning
    }

    getCurrentState(): FlamingoTestState {
        return { ...this.state }
    }
}
