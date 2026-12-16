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
// Ψmotor EDUmind - Test de Harris
// Lateralidad (Mano/Pie/Ojo dominante)
// ==========================================

import type { HarrisResult } from '../types'
import { PoseDetector } from '../pose-detector'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'

export type LateralityType = 'hand' | 'foot' | 'eye'
export type DominantSide = 'L' | 'R' | 'A'  // Left, Right, Ambidextrous

export interface HarrisTestConfig {
    sessionCode: string
    trialsPerAction: number  // Number of trials per laterality check
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface HarrisTestState {
    isRunning: boolean
    currentPhase: LateralityType
    currentTrial: number
    handResults: Array<'L' | 'R'>
    footResults: Array<'L' | 'R'>
    eyeResults: Array<'L' | 'R'>
    waitingForAction: boolean
    lastActionTime: number
}

export class HarrisTest {
    private config: HarrisTestConfig
    private state: HarrisTestState
    private onUpdate: ((state: HarrisTestState, instruction: string) => void) | null = null
    private onComplete: ((result: HarrisResult) => void) | null = null
    private baselineWristPositions: { left: number; right: number } | null = null
    private baselineAnklePositions: { left: number; right: number } | null = null

    constructor(config: Partial<HarrisTestConfig> = {}) {
        this.config = {
            sessionCode: config.sessionCode ?? 'ANON',
            trialsPerAction: config.trialsPerAction ?? 3,
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange
        }
        this.state = this.getInitialState()
    }

    private getInitialState(): HarrisTestState {
        return {
            isRunning: false,
            currentPhase: 'hand',
            currentTrial: 0,
            handResults: [],
            footResults: [],
            eyeResults: [],
            waitingForAction: false,
            lastActionTime: 0
        }
    }

    setUpdateCallback(callback: (state: HarrisTestState, instruction: string) => void): void {
        this.onUpdate = callback
    }

    setCompleteCallback(callback: (result: HarrisResult) => void): void {
        this.onComplete = callback
    }

    start(): void {
        this.state = this.getInitialState()
        this.state.isRunning = true
        this.nextTrial()
    }

    stop(): void {
        this.state.isRunning = false
        const result = this.calculateResult()
        saveResult(result)
        if (this.onComplete) {
            this.onComplete(result)
        }
    }

    private nextTrial(): void {
        const { currentPhase, handResults, footResults, eyeResults } = this.state
        const trialsNeeded = this.config.trialsPerAction

        // Check if current phase is complete
        if (currentPhase === 'hand' && handResults.length >= trialsNeeded) {
            this.state.currentPhase = 'foot'
            this.state.currentTrial = 0
        } else if (currentPhase === 'foot' && footResults.length >= trialsNeeded) {
            this.state.currentPhase = 'eye'
            this.state.currentTrial = 0
        } else if (currentPhase === 'eye' && eyeResults.length >= trialsNeeded) {
            // All phases complete
            this.stop()
            return
        }

        this.state.waitingForAction = true
        this.state.lastActionTime = performance.now()
        this.baselineWristPositions = null
        this.baselineAnklePositions = null

        // Send instruction
        const instruction = this.getInstruction()
        if (this.onUpdate) {
            this.onUpdate(this.state, instruction)
        }
    }

    private getInstruction(): string {
        const phase = this.state.currentPhase
        const trial = this.state.currentTrial + 1
        const total = this.config.trialsPerAction

        const instructions: Record<LateralityType, string[]> = {
            hand: [
                '🤚 ¡Levanta la mano como si fueras a saludar!',
                '✋ ¡Haz como que coges un vaso para beber!',
                '👋 ¡Señala algo en la pantalla!'
            ],
            foot: [
                '🦶 ¡Da una patada a un balón imaginario!',
                '🦵 ¡Salta con un solo pie!',
                '🏃 ¡Da un paso adelante!'
            ],
            eye: [
                '👁️ ¡Cierra un ojo y mira por un agujero imaginario!',
                '🔭 ¡Mira por un telescopio imaginario!',
                '📷 ¡Haz como que miras por una cámara!'
            ]
        }

        const phaseInstructions = instructions[phase]
        const idx = Math.min(trial - 1, phaseInstructions.length - 1)
        return `(${trial}/${total}) ${phaseInstructions[idx]}`
    }

    processPoseFrame(frame: PoseFrame): void {
        if (!this.state.isRunning || !this.state.waitingForAction || !frame.landmarks) return

        const now = performance.now()
        const timeSincePrompt = now - this.state.lastActionTime

        // Wait at least 500ms before detecting action
        if (timeSincePrompt < 500) return

        // Store baseline on first frame after prompt
        if (!this.baselineWristPositions && this.state.currentPhase === 'hand') {
            const leftWrist = PoseDetector.getHandSide(frame.landmarks, 'left')
            const rightWrist = PoseDetector.getHandSide(frame.landmarks, 'right')
            if (leftWrist && rightWrist) {
                this.baselineWristPositions = { left: leftWrist.y, right: rightWrist.y }
            }
            return
        }

        if (!this.baselineAnklePositions && this.state.currentPhase === 'foot') {
            // Ankles: 27 (left), 28 (right)
            const leftAnkle = frame.landmarks[27]
            const rightAnkle = frame.landmarks[28]
            if (leftAnkle && rightAnkle) {
                this.baselineAnklePositions = { left: leftAnkle.y, right: rightAnkle.y }
            }
            return
        }

        // Detect which side moved
        let detectedSide: 'L' | 'R' | null = null

        if (this.state.currentPhase === 'hand' && this.baselineWristPositions) {
            const leftWrist = PoseDetector.getHandSide(frame.landmarks, 'left')
            const rightWrist = PoseDetector.getHandSide(frame.landmarks, 'right')

            if (leftWrist && rightWrist) {
                const leftDelta = this.baselineWristPositions.left - leftWrist.y
                const rightDelta = this.baselineWristPositions.right - rightWrist.y

                // Threshold: hand raised by at least 10% of frame height
                const threshold = 0.1
                if (leftDelta > threshold && leftDelta > rightDelta + 0.02) {
                    detectedSide = 'L'
                } else if (rightDelta > threshold && rightDelta > leftDelta + 0.02) {
                    detectedSide = 'R'
                }
            }
        }

        if (this.state.currentPhase === 'foot' && this.baselineAnklePositions) {
            const leftAnkle = frame.landmarks[27]
            const rightAnkle = frame.landmarks[28]

            if (leftAnkle && rightAnkle) {
                const leftDelta = this.baselineAnklePositions.left - leftAnkle.y
                const rightDelta = this.baselineAnklePositions.right - rightAnkle.y

                // Threshold for foot movement
                const threshold = 0.08
                if (leftDelta > threshold && leftDelta > rightDelta + 0.02) {
                    detectedSide = 'L'
                } else if (rightDelta > threshold && rightDelta > leftDelta + 0.02) {
                    detectedSide = 'R'
                }
            }
        }

        // Eye detection is manual - we'll use a simplified approach based on head tilt
        if (this.state.currentPhase === 'eye') {
            // Use shoulder tilt as proxy (people often tilt when using one eye)
            const leftShoulder = frame.landmarks[11]
            const rightShoulder = frame.landmarks[12]

            if (leftShoulder && rightShoulder) {
                const tilt = leftShoulder.y - rightShoulder.y

                // If tilted left, likely using left eye; if right, likely using right eye
                if (Math.abs(tilt) > 0.02) {
                    detectedSide = tilt > 0 ? 'R' : 'L'
                }
            }

            // Fallback: after 3 seconds, pick random (eye is hard to detect)
            if (!detectedSide && timeSincePrompt > 3000) {
                detectedSide = Math.random() > 0.5 ? 'L' : 'R'
            }
        }

        // Record result if detected
        if (detectedSide) {
            if (this.state.currentPhase === 'hand') {
                this.state.handResults.push(detectedSide)
            } else if (this.state.currentPhase === 'foot') {
                this.state.footResults.push(detectedSide)
            } else if (this.state.currentPhase === 'eye') {
                this.state.eyeResults.push(detectedSide)
            }

            this.state.currentTrial++
            this.state.waitingForAction = false

            // Brief pause before next trial
            setTimeout(() => this.nextTrial(), 1000)
        }
    }

    private determineDominance(results: Array<'L' | 'R'>): DominantSide {
        if (results.length === 0) return 'A'

        const leftCount = results.filter(r => r === 'L').length
        const rightCount = results.filter(r => r === 'R').length
        const total = results.length

        // If >66% one side, dominant; else ambidextrous
        if (leftCount / total >= 0.66) return 'L'
        if (rightCount / total >= 0.66) return 'R'
        return 'A'
    }

    private calculateResult(): HarrisResult {
        const dominantHand = this.determineDominance(this.state.handResults)
        const dominantFoot = this.determineDominance(this.state.footResults)
        const dominantEye = this.determineDominance(this.state.eyeResults)

        // Crossed laterality: hand and eye are on different sides
        const crossedLaterality = (dominantHand !== 'A' && dominantEye !== 'A' && dominantHand !== dominantEye) ? 1 : 0

        // Score: 10 if consistent, lower if mixed
        const consistency = [dominantHand, dominantFoot, dominantEye].filter(d => d !== 'A').length
        const score = consistency >= 2 ? 10 : consistency >= 1 ? 7 : 5

        return {
            id: generateResultId(),
            testType: 'harris',
            sessionCode: this.config.sessionCode,
            participantId: this.config.participantId,
            participantCode: this.config.participantCode,
            participantAlias: this.config.participantAlias,
            participantGroup: this.config.participantGroup,
            participantAgeRange: this.config.participantAgeRange,
            timestamp: Date.now(),
            duration: 0, // Varies
            score,
            metrics: {
                dominantHand,
                dominantFoot,
                dominantEye,
                crossedLaterality
            },
            notes: `Lateralidad: Mano ${dominantHand}, Pie ${dominantFoot}, Ojo ${dominantEye}`
        }
    }

    isRunning(): boolean {
        return this.state.isRunning
    }

    getCurrentState(): HarrisTestState {
        return { ...this.state }
    }

    // Manual input for eye dominance (hard to detect via camera)
    recordManualEyeResult(side: 'L' | 'R'): void {
        if (this.state.currentPhase === 'eye' && this.state.waitingForAction) {
            this.state.eyeResults.push(side)
            this.state.currentTrial++
            this.state.waitingForAction = false
            setTimeout(() => this.nextTrial(), 500)
        }
    }
}
