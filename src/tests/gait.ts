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
// Ψmotor EDUmind - Gait Analysis Test
// Walking Pattern Analysis with MediaPipe
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { CalibrationInfo, ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { CalibrationSampler, toCm } from '../calibration'

export interface GaitMetrics {
    stepCount: number
    cadence: number           // steps per minute
    strideTime: number        // average time between steps (ms)
    stepSymmetry: number      // ratio 0-1 (1 = perfect symmetry)
    lateralSway: number       // horizontal movement amplitude
    verticalOscillation: number // vertical movement amplitude
}

interface StepEvent {
    timestamp: number
    foot: 'left' | 'right'
    hipPosition: { x: number; y: number }
}

export class GaitTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private duration: number

    // Step detection
    private stepEvents: StepEvent[] = []
    private hipHistory: Array<{ x: number; y: number; t: number }> = []
    private lastLeftAnkleY = 0
    private lastRightAnkleY = 0
    private leftFootDown = true
    private rightFootDown = true

    // Thresholds
    private readonly STEP_THRESHOLD = 0.03  // Minimum ankle movement for step
    private readonly MIN_STEP_INTERVAL = 200 // Minimum ms between steps

    // Calibración espacial (opcional, requiere estatura)
    private heightCm?: number
    private scaleSampler = new CalibrationSampler()
    private calibrationInfo: CalibrationInfo | null = null
    private calibrationFrames = 0
    private readonly CALIBRATION_FRAMES_TARGET = 30

    // Callbacks
    private onUpdate?: (metrics: Partial<GaitMetrics>) => void
    private onComplete?: (result: TestResult) => void
    private onStatusChange?: (status: string) => void

    constructor(identityOrSessionCode: ResultIdentity | string, duration = 30, heightCm?: number) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.duration = duration * 1000
        this.heightCm = heightCm
    }

    setOnUpdate(callback: (metrics: Partial<GaitMetrics>) => void) {
        this.onUpdate = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnStatusChange(callback: (status: string) => void) {
        this.onStatusChange = callback
    }

    start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.stepEvents = []
        this.hipHistory = []
        this.calibrationFrames = 0
        this.scaleSampler.reset()
        this.calibrationInfo = null

        // Con estatura disponible, breve fase estática para calibrar la escala
        if (this.heightCm) {
            this.onStatusChange?.('📏 Permanece quieto un momento para calibrar...')
        } else {
            this.onStatusChange?.('🚶 Camina de forma natural frente a la cámara')
        }
    }

    stop() {
        this.isRunning = false
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning) return

        const elapsed = performance.now() - this.startTime

        // Check timeout
        if (elapsed >= this.duration) {
            this.complete()
            return
        }

        const landmarks = frame.landmarks
        if (!landmarks || landmarks.length < 28) return

        // Get key landmarks
        const leftHip = landmarks[23]
        const rightHip = landmarks[24]
        const leftAnkle = landmarks[27]
        const rightAnkle = landmarks[28]

        if (!leftHip || !rightHip || !leftAnkle || !rightAnkle) return

        // Fase de calibración: muestrear escala sin contar pasos
        if (this.heightCm && this.calibrationFrames < this.CALIBRATION_FRAMES_TARGET) {
            this.scaleSampler.addFrame(landmarks)
            this.calibrationFrames++
            if (this.calibrationFrames >= this.CALIBRATION_FRAMES_TARGET) {
                this.calibrationInfo = this.scaleSampler.createCalibration(this.heightCm)
                this.onStatusChange?.('🚶 Camina de forma natural frente a la cámara')
            }
            return
        }

        // Track hip center
        const hipCenter = {
            x: (leftHip.x + rightHip.x) / 2,
            y: (leftHip.y + rightHip.y) / 2,
            t: elapsed
        }
        this.hipHistory.push(hipCenter)

        // Detect steps from ankle movement
        this.detectStep(leftAnkle.y, 'left', hipCenter, elapsed)
        this.detectStep(rightAnkle.y, 'right', hipCenter, elapsed)

        // Update metrics
        this.updateLiveMetrics()
    }

    private detectStep(
        ankleY: number,
        foot: 'left' | 'right',
        hipPos: { x: number; y: number },
        timestamp: number
    ) {
        const lastY = foot === 'left' ? this.lastLeftAnkleY : this.lastRightAnkleY
        const footDown = foot === 'left' ? this.leftFootDown : this.rightFootDown

        // Update last position
        if (foot === 'left') {
            this.lastLeftAnkleY = ankleY
        } else {
            this.lastRightAnkleY = ankleY
        }

        // Detect foot lifting (ankle going up = Y decreasing in normalized coords)
        const isLifting = lastY - ankleY > this.STEP_THRESHOLD

        // Detect foot landing (ankle going down = Y increasing)
        const isLanding = ankleY - lastY > this.STEP_THRESHOLD

        if (isLifting && footDown) {
            // Foot is lifting
            if (foot === 'left') this.leftFootDown = false
            else this.rightFootDown = false
        }

        if (isLanding && !footDown) {
            // Foot is landing - this is a step
            if (foot === 'left') this.leftFootDown = true
            else this.rightFootDown = true

            // Check minimum interval
            const lastStepSameFoot = this.stepEvents
                .filter(s => s.foot === foot)
                .pop()

            if (!lastStepSameFoot ||
                (timestamp - lastStepSameFoot.timestamp) > this.MIN_STEP_INTERVAL) {
                this.stepEvents.push({
                    timestamp,
                    foot,
                    hipPosition: { x: hipPos.x, y: hipPos.y }
                })
            }
        }
    }

    private updateLiveMetrics() {
        const metrics: Partial<GaitMetrics> = {
            stepCount: this.stepEvents.length
        }

        // Calculate cadence
        if (this.stepEvents.length > 1) {
            const elapsed = (this.stepEvents[this.stepEvents.length - 1].timestamp -
                this.stepEvents[0].timestamp) / 1000 / 60  // minutes
            metrics.cadence = elapsed > 0 ? Math.round(this.stepEvents.length / elapsed) : 0
        }

        this.onUpdate?.(metrics)
    }

    private complete() {
        this.isRunning = false
        const metrics = this.calculateFinalMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'gait' as any,
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: this.duration / 1000,
            score,
            metrics: {
                stepCount: metrics.stepCount,
                cadence: Math.round(metrics.cadence),
                strideTime: Math.round(metrics.strideTime),
                stepSymmetry: Math.round(metrics.stepSymmetry * 100) / 100,
                lateralSway: Math.round(metrics.lateralSway * 1000) / 1000,
                verticalOscillation: Math.round(metrics.verticalOscillation * 1000) / 1000,
                // Conversión a cm cuando la escala está calibrada
                ...(this.calibrationInfo ? {
                    lateralSwayCm: Math.round(toCm(metrics.lateralSway, this.calibrationInfo.cmPerUnit) * 10) / 10,
                    verticalOscillationCm: Math.round(toCm(metrics.verticalOscillation, this.calibrationInfo.cmPerUnit) * 10) / 10
                } : {})
            },
            calibration: this.calibrationInfo ?? undefined
        }

        saveResult(result)
        this.onComplete?.(result)
        this.onStatusChange?.(`✅ Completado: ${metrics.stepCount} pasos, Cadencia ${Math.round(metrics.cadence)}/min`)
    }

    private calculateFinalMetrics(): GaitMetrics {
        const metrics: GaitMetrics = {
            stepCount: this.stepEvents.length,
            cadence: 0,
            strideTime: 0,
            stepSymmetry: 1,
            lateralSway: 0,
            verticalOscillation: 0
        }

        if (this.stepEvents.length < 4) return metrics

        // Cadence (steps per minute)
        const totalTime = (this.stepEvents[this.stepEvents.length - 1].timestamp -
            this.stepEvents[0].timestamp) / 1000 / 60
        metrics.cadence = totalTime > 0 ? this.stepEvents.length / totalTime : 0

        // Stride time (average time between same-foot steps)
        const leftSteps = this.stepEvents.filter(s => s.foot === 'left')
        const rightSteps = this.stepEvents.filter(s => s.foot === 'right')

        const strideTimes: number[] = []
        for (let i = 1; i < leftSteps.length; i++) {
            strideTimes.push(leftSteps[i].timestamp - leftSteps[i - 1].timestamp)
        }
        for (let i = 1; i < rightSteps.length; i++) {
            strideTimes.push(rightSteps[i].timestamp - rightSteps[i - 1].timestamp)
        }

        if (strideTimes.length > 0) {
            metrics.strideTime = strideTimes.reduce((a, b) => a + b, 0) / strideTimes.length
        }

        // Step symmetry (ratio of left to right steps)
        const maxSteps = Math.max(leftSteps.length, rightSteps.length)
        const minSteps = Math.min(leftSteps.length, rightSteps.length)
        metrics.stepSymmetry = maxSteps > 0 ? minSteps / maxSteps : 1

        // Lateral sway (X movement range)
        if (this.hipHistory.length > 0) {
            const xValues = this.hipHistory.map(h => h.x)
            metrics.lateralSway = Math.max(...xValues) - Math.min(...xValues)
        }

        // Vertical oscillation (Y movement range)
        if (this.hipHistory.length > 0) {
            const yValues = this.hipHistory.map(h => h.y)
            metrics.verticalOscillation = Math.max(...yValues) - Math.min(...yValues)
        }

        return metrics
    }

    private calculateScore(metrics: GaitMetrics): number {
        let score = 10

        // Penalize low symmetry
        if (metrics.stepSymmetry < 0.9) score -= 2
        if (metrics.stepSymmetry < 0.8) score -= 2

        // Penalize excessive sway
        if (metrics.lateralSway > 0.1) score -= 1
        if (metrics.lateralSway > 0.15) score -= 1

        // Penalize too few steps
        if (metrics.stepCount < 10) score -= 2

        return Math.max(0, Math.min(10, score))
    }

    getRemainingTime(): number {
        if (!this.isRunning) return 0
        const elapsed = performance.now() - this.startTime
        return Math.max(0, this.duration - elapsed)
    }

    isActive(): boolean {
        return this.isRunning
    }
}
