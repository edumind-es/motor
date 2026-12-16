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
import { PoseDetector } from '../pose-detector'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'

export interface FlamingoTestConfig {
    duration: number          // Test duration in seconds (default 60)
    oscillationThreshold: number  // Pixels of oscillation to count as balance loss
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
    currentHoldStart: number
    oscillationHistory: number[]
    lastLandmarks: unknown | null
    isBalanced: boolean
}

export class FlamingoTest {
    private config: FlamingoTestConfig
    private state: FlamingoTestState
    private onUpdate: ((state: FlamingoTestState, timeRemaining: number) => void) | null = null
    private onComplete: ((result: FlamingoResult) => void) | null = null
    private timerInterval: number | null = null

    constructor(config: Partial<FlamingoTestConfig> = {}) {
        this.config = {
            duration: config.duration ?? 60,
            oscillationThreshold: config.oscillationThreshold ?? 0.05,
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
            currentHoldStart: 0,
            oscillationHistory: [],
            lastLandmarks: null,
            isBalanced: true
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
        this.state.currentHoldStart = this.state.startTime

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

    stop(): void {
        this.state.isRunning = false

        if (this.timerInterval) {
            clearInterval(this.timerInterval)
            this.timerInterval = null
        }

        // Cerrar la racha de equilibrio en curso: si el participante terminó
        // en equilibrio (o nunca lo perdió), ese tramo también cuenta
        if (this.state.isBalanced) {
            const holdTime = performance.now() - this.state.currentHoldStart
            if (holdTime > this.state.maxHoldTime) {
                this.state.maxHoldTime = holdTime
            }
        }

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

        this.state.lastLandmarks = frame.landmarks

        // Calculate current oscillation
        const oscillation = PoseDetector.calculateOscillation(frame.landmarks)
        this.state.oscillationHistory.push(oscillation)

        // Check if foot is raised (either foot for flamingo)
        const leftFootRaised = PoseDetector.isFootRaised(frame.landmarks, 'left')
        const rightFootRaised = PoseDetector.isFootRaised(frame.landmarks, 'right')
        const footRaised = leftFootRaised || rightFootRaised

        // Determine if currently balanced
        const wasBalanced = this.state.isBalanced
        this.state.isBalanced = footRaised && oscillation < this.config.oscillationThreshold

        // Detect balance loss
        if (wasBalanced && !this.state.isBalanced) {
            this.state.balanceLosses++

            // Update max hold time
            const holdTime = frame.timestamp - this.state.currentHoldStart
            if (holdTime > this.state.maxHoldTime) {
                this.state.maxHoldTime = holdTime
            }
        }

        // Detect balance recovery
        if (!wasBalanced && this.state.isBalanced) {
            this.state.currentHoldStart = frame.timestamp
        }
    }

    private calculateResult(): FlamingoResult {
        const avgOscillation = this.state.oscillationHistory.length > 0
            ? this.state.oscillationHistory.reduce((a, b) => a + b, 0) / this.state.oscillationHistory.length
            : 0

        // Score: Lower is better. Based on number of losses inversely.
        // 10 = 0 losses, 0 = 10+ losses
        const score = Math.max(0, 10 - this.state.balanceLosses)

        return {
            id: generateResultId(),
            testType: 'flamingo',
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
                balanceLosses: this.state.balanceLosses,
                maxHoldTime: Math.round(this.state.maxHoldTime),
                oscillationIndex: Math.round(avgOscillation * 1000) / 1000
            },
            notes: `Test completado: ${this.state.balanceLosses} pérdidas de equilibrio`
        }
    }

    isRunning(): boolean {
        return this.state.isRunning
    }

    getCurrentState(): FlamingoTestState {
        return { ...this.state }
    }
}
