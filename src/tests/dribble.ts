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
// Frequency Dribbling Test - Improved detection
// ==========================================

import type { DribbleResult } from '../types'
import { PoseDetector } from '../pose-detector'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'

export interface DribbleTestConfig {
    duration: number          // Duration per hand
    sessionCode: string
    minAmplitude: number      // Minimum movement amplitude to count
    minCycleTime: number      // Minimum ms between cycles (prevents false positives)
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface DribbleTestState {
    isRunning: boolean
    currentHand: 'dominant' | 'non-dominant'
    startTime: number
    dominantCount: number
    nonDominantCount: number
    lastWristY: number | null
    minY: number              // Track minimum Y in current cycle
    maxY: number              // Track maximum Y in current cycle
    movingDown: boolean
    cycleCount: number
    lastCycleTime: number     // Debounce cycles
    wristHistory: number[]    // Track recent positions for smoothing
}

export class DribbleTest {
    private config: DribbleTestConfig
    private state: DribbleTestState
    private onUpdate: ((state: DribbleTestState, timeRemaining: number, instruction: string) => void) | null = null
    private onComplete: ((result: DribbleResult) => void) | null = null
    private timerInterval: number | null = null
    private dominantSide: 'left' | 'right' = 'right'

    constructor(config: Partial<DribbleTestConfig> = {}) {
        this.config = {
            duration: config.duration ?? 30,
            sessionCode: config.sessionCode ?? 'ANON',
            minAmplitude: config.minAmplitude ?? 0.08,   // 8% of frame = significant movement
            minCycleTime: config.minCycleTime ?? 200,     // At least 200ms between counts
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange
        }
        this.state = this.getInitialState()
    }

    private getInitialState(): DribbleTestState {
        return {
            isRunning: false,
            currentHand: 'dominant',
            startTime: 0,
            dominantCount: 0,
            nonDominantCount: 0,
            lastWristY: null,
            minY: 1,
            maxY: 0,
            movingDown: false,
            cycleCount: 0,
            lastCycleTime: 0,
            wristHistory: []
        }
    }

    setDominantHand(side: 'left' | 'right'): void {
        this.dominantSide = side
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
        this.state.startTime = performance.now()
        this.state.currentHand = 'dominant'

        this.timerInterval = window.setInterval(() => {
            const elapsed = (performance.now() - this.state.startTime) / 1000
            const phaseRemaining = Math.max(0, this.config.duration - elapsed)

            const handName = this.state.currentHand === 'dominant'
                ? (this.dominantSide === 'right' ? 'DERECHA' : 'IZQUIERDA')
                : (this.dominantSide === 'right' ? 'IZQUIERDA' : 'DERECHA')

            const instruction = `🏀 Bota con tu mano ${handName}`

            if (this.onUpdate) {
                this.onUpdate(this.state, phaseRemaining, instruction)
            }

            if (phaseRemaining <= 0) {
                if (this.state.currentHand === 'dominant') {
                    this.switchToNonDominant()
                } else {
                    this.stop()
                }
            }
        }, 100)
    }

    private switchToNonDominant(): void {
        this.state.dominantCount = this.state.cycleCount
        this.state.currentHand = 'non-dominant'
        this.state.startTime = performance.now()
        this.state.cycleCount = 0
        this.state.lastWristY = null
        this.state.minY = 1
        this.state.maxY = 0
        this.state.movingDown = false
        this.state.lastCycleTime = 0
        this.state.wristHistory = []
    }

    stop(): void {
        this.state.isRunning = false
        this.state.nonDominantCount = this.state.cycleCount

        if (this.timerInterval) {
            clearInterval(this.timerInterval)
            this.timerInterval = null
        }

        const result = this.calculateResult()
        saveResult(result)

        if (this.onComplete) {
            this.onComplete(result)
        }
    }

    processPoseFrame(frame: PoseFrame): void {
        if (!this.state.isRunning || !frame.landmarks) return

        const side = this.state.currentHand === 'dominant' ? this.dominantSide :
            (this.dominantSide === 'right' ? 'left' : 'right')

        const wrist = PoseDetector.getHandSide(frame.landmarks, side)
        if (!wrist) return

        // Add to history for smoothing (keep last 3 frames)
        this.state.wristHistory.push(wrist.y)
        if (this.state.wristHistory.length > 3) {
            this.state.wristHistory.shift()
        }

        // Calculate smoothed Y position
        const smoothedY = this.state.wristHistory.reduce((a, b) => a + b, 0) / this.state.wristHistory.length

        // Initialize
        if (this.state.lastWristY === null) {
            this.state.lastWristY = smoothedY
            this.state.minY = smoothedY
            this.state.maxY = smoothedY
            return
        }

        const currentY = smoothedY
        const delta = currentY - this.state.lastWristY

        // Track min/max for amplitude calculation
        if (currentY < this.state.minY) this.state.minY = currentY
        if (currentY > this.state.maxY) this.state.maxY = currentY

        // Threshold for direction change
        const directionThreshold = 0.015

        if (delta > directionThreshold && !this.state.movingDown) {
            // Started moving down (in screen coords, higher Y = lower position)
            this.state.movingDown = true
        } else if (delta < -directionThreshold && this.state.movingDown) {
            // Moving up after going down = potential dribble completion

            const amplitude = this.state.maxY - this.state.minY
            const now = performance.now()
            const timeSinceLastCycle = now - this.state.lastCycleTime

            // Only count if:
            // 1. Amplitude is sufficient (real dribble movement)
            // 2. Enough time has passed (debounce)
            if (amplitude >= this.config.minAmplitude && timeSinceLastCycle >= this.config.minCycleTime) {
                this.state.cycleCount++
                this.state.lastCycleTime = now
            }

            // Reset for next cycle
            this.state.movingDown = false
            this.state.minY = currentY
            this.state.maxY = currentY
        }

        this.state.lastWristY = currentY
    }

    private calculateResult(): DribbleResult {
        const ratio = this.state.nonDominantCount > 0
            ? this.state.dominantCount / this.state.nonDominantCount
            : this.state.dominantCount

        const totalDribbles = this.state.dominantCount + this.state.nonDominantCount
        const dribblePerSecond = totalDribbles / (this.config.duration * 2)

        // More realistic scoring: 2 dribbles/second = max score
        const score = Math.min(10, Math.round(dribblePerSecond * 5))

        return {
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
                dominantCount: this.state.dominantCount,
                nonDominantCount: this.state.nonDominantCount,
                ratio: Math.round(ratio * 100) / 100
            },
            notes: `Dom: ${this.state.dominantCount}, No-Dom: ${this.state.nonDominantCount}`
        }
    }

    isRunning(): boolean {
        return this.state.isRunning
    }
}
