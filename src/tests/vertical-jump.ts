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
// Ψmotor EDUmind - Vertical Jump Test
// Jump Height & Power with MediaPipe + DeviceMotion
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { CalibrationInfo, ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { CalibrationSampler, toCm } from '../calibration'

export interface JumpMetrics {
    maxHeight: number         // Estimated jump height (normalized)
    flightTime: number        // Time in air (ms)
    jumpCount: number
    bestJumpHeight: number
    avgJumpHeight: number
    takeoffVelocity: number   // Estimated from flight time
}

interface JumpRecord {
    takeoffTime: number
    landingTime: number
    peakHeight: number
    baselineHeight: number
}

export class VerticalJumpTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private duration: number
    private maxAttempts: number

    // Jump detection
    private jumps: JumpRecord[] = []
    private currentJump: Partial<JumpRecord> | null = null
    private hipBaseline = 0
    private currentHipY = 0
    private peakHipY = 0
    private isCalibrated = false
    private calibrationSamples: number[] = []

    // State machine
    private readonly CALIBRATION_SAMPLES = 30
    private readonly TAKEOFF_THRESHOLD = 0.05    // 5% above baseline
    private readonly LANDING_THRESHOLD = 0.02    // Within 2% of baseline
    private readonly MIN_FLIGHT_TIME = 100       // Minimum 100ms in air

    // DeviceMotion (optional, for mobile)
    private useDeviceMotion = false
    private deviceAccelHistory: number[] = []

    // Calibración espacial (opcional, requiere estatura del participante)
    private heightCm?: number
    private scaleSampler = new CalibrationSampler()
    private calibrationInfo: CalibrationInfo | null = null

    // Callbacks
    private onUpdate?: (status: string, jumpCount: number) => void
    private onComplete?: (result: TestResult) => void
    private onJump?: (height: number) => void

    constructor(identityOrSessionCode: ResultIdentity | string, maxAttempts = 3, duration = 60, heightCm?: number) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.maxAttempts = maxAttempts
        this.duration = duration * 1000
        this.heightCm = heightCm
    }

    setOnUpdate(callback: (status: string, jumpCount: number) => void) {
        this.onUpdate = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnJump(callback: (height: number) => void) {
        this.onJump = callback
    }

    async start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.jumps = []
        this.isCalibrated = false
        this.calibrationSamples = []
        this.currentJump = null

        // Try to enable DeviceMotion for mobile
        this.enableDeviceMotion()

        this.onUpdate?.('📏 Permanece de pie quieto para calibrar...', 0)
    }

    private async enableDeviceMotion() {
        if (typeof DeviceMotionEvent !== 'undefined') {
            // iOS 13+ requires permission
            if (typeof (DeviceMotionEvent as any).requestPermission === 'function') {
                try {
                    const permission = await (DeviceMotionEvent as any).requestPermission()
                    if (permission === 'granted') {
                        this.useDeviceMotion = true
                        window.addEventListener('devicemotion', this.handleDeviceMotion)
                    }
                } catch {
                    // Permission denied or not available
                }
            } else {
                // Non-iOS device
                this.useDeviceMotion = true
                window.addEventListener('devicemotion', this.handleDeviceMotion)
            }
        }
    }

    private handleDeviceMotion = (event: DeviceMotionEvent) => {
        if (!this.isRunning || !event.accelerationIncludingGravity) return

        const accel = event.accelerationIncludingGravity.y || 0
        this.deviceAccelHistory.push(accel)

        // Keep last 10 samples
        if (this.deviceAccelHistory.length > 10) {
            this.deviceAccelHistory.shift()
        }
    }

    stop() {
        this.isRunning = false
        if (this.useDeviceMotion) {
            window.removeEventListener('devicemotion', this.handleDeviceMotion)
        }
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning) return

        const elapsed = performance.now() - this.startTime

        // Check limits
        if (elapsed >= this.duration || this.jumps.length >= this.maxAttempts) {
            this.complete()
            return
        }

        const landmarks = frame.landmarks
        if (!landmarks || landmarks.length < 24) return

        // Get hip center Y position
        const leftHip = landmarks[23]
        const rightHip = landmarks[24]
        if (!leftHip || !rightHip) return

        this.currentHipY = (leftHip.y + rightHip.y) / 2

        // Calibration phase
        if (!this.isCalibrated) {
            // Aprovechamos la fase estática para muestrear la escala espacial
            this.scaleSampler.addFrame(landmarks)
            this.calibrate()
            return
        }

        // Jump detection
        this.detectJump(elapsed)
    }

    private calibrate() {
        this.calibrationSamples.push(this.currentHipY)

        if (this.calibrationSamples.length >= this.CALIBRATION_SAMPLES) {
            // Calculate baseline as average of samples
            this.hipBaseline = this.calibrationSamples.reduce((a, b) => a + b, 0) /
                this.calibrationSamples.length
            this.isCalibrated = true

            // Escala espacial: cm por unidad normalizada, si hay estatura
            if (this.heightCm) {
                this.calibrationInfo = this.scaleSampler.createCalibration(this.heightCm)
            }

            this.onUpdate?.('🚀 ¡SALTA! Realiza tu mejor salto vertical', this.jumps.length)
        }
    }

    private detectJump(currentTime: number) {
        // Calculate height above baseline (inverted because Y increases downward)
        const heightAboveBaseline = this.hipBaseline - this.currentHipY

        if (!this.currentJump) {
            // Not currently jumping - detect takeoff
            if (heightAboveBaseline > this.TAKEOFF_THRESHOLD) {
                this.currentJump = {
                    takeoffTime: currentTime,
                    baselineHeight: this.hipBaseline,
                    peakHeight: heightAboveBaseline
                }
                this.peakHipY = heightAboveBaseline
                this.onUpdate?.('🦘 ¡En el aire!', this.jumps.length)
            }
        } else {
            // Currently jumping - track peak and detect landing
            if (heightAboveBaseline > this.peakHipY) {
                this.peakHipY = heightAboveBaseline
                this.currentJump.peakHeight = heightAboveBaseline
            }

            // Detect landing (back near baseline)
            if (heightAboveBaseline < this.LANDING_THRESHOLD) {
                const flightTime = currentTime - (this.currentJump.takeoffTime || 0)

                if (flightTime >= this.MIN_FLIGHT_TIME) {
                    // Valid jump
                    const jumpRecord: JumpRecord = {
                        takeoffTime: this.currentJump.takeoffTime!,
                        landingTime: currentTime,
                        peakHeight: this.peakHipY,
                        baselineHeight: this.hipBaseline
                    }

                    this.jumps.push(jumpRecord)
                    this.onJump?.(this.peakHipY * 100)  // Convert to percentage

                    const remaining = this.maxAttempts - this.jumps.length
                    if (remaining > 0) {
                        this.onUpdate?.(
                            `✅ Salto ${this.jumps.length}: ${Math.round(this.peakHipY * 100)}% - Quedan ${remaining} intentos`,
                            this.jumps.length
                        )
                    }
                }

                this.currentJump = null
                this.peakHipY = 0
            }
        }
    }

    private complete() {
        this.isRunning = false

        if (this.useDeviceMotion) {
            window.removeEventListener('devicemotion', this.handleDeviceMotion)
        }

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        // Altura por tiempo de vuelo: h = g·t²/8 (método estándar, no
        // necesita calibración; t en segundos, resultado en cm)
        const flightTimeSec = metrics.flightTime / 1000
        const flightTimeHeightCm = metrics.flightTime > 0
            ? Math.round(100 * 9.81 * flightTimeSec * flightTimeSec / 8 * 10) / 10
            : 0

        // Altura por desplazamiento de cadera calibrado con la estatura
        const cmMetrics: Record<string, number> = {}
        if (this.calibrationInfo) {
            cmMetrics.bestJumpHeightCm = Math.round(toCm(metrics.bestJumpHeight, this.calibrationInfo.cmPerUnit) * 10) / 10
            cmMetrics.avgJumpHeightCm = Math.round(toCm(metrics.avgJumpHeight, this.calibrationInfo.cmPerUnit) * 10) / 10
        }

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'vertical-jump' as any,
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
                jumpCount: metrics.jumpCount,
                bestJumpHeight: Math.round(metrics.bestJumpHeight * 100),
                avgJumpHeight: Math.round(metrics.avgJumpHeight * 100),
                bestFlightTime: Math.round(metrics.flightTime),
                flightTimeHeightCm,
                takeoffVelocity: Math.round(metrics.takeoffVelocity * 100) / 100,
                ...cmMetrics
            },
            calibration: this.calibrationInfo ?? undefined
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): JumpMetrics {
        const metrics: JumpMetrics = {
            maxHeight: 0,
            flightTime: 0,
            jumpCount: this.jumps.length,
            bestJumpHeight: 0,
            avgJumpHeight: 0,
            takeoffVelocity: 0
        }

        if (this.jumps.length === 0) return metrics

        // Best jump
        const heights = this.jumps.map(j => j.peakHeight)
        metrics.bestJumpHeight = Math.max(...heights)
        metrics.maxHeight = metrics.bestJumpHeight

        // Average
        metrics.avgJumpHeight = heights.reduce((a, b) => a + b, 0) / heights.length

        // Flight time (from best jump)
        const bestJump = this.jumps.find(j => j.peakHeight === metrics.bestJumpHeight)!
        metrics.flightTime = bestJump.landingTime - bestJump.takeoffTime

        // Takeoff velocity estimate (v = sqrt(2 * g * h))
        // Since height is normalized, we use a factor
        metrics.takeoffVelocity = Math.sqrt(2 * 9.81 * metrics.bestJumpHeight)

        return metrics
    }

    private calculateScore(metrics: JumpMetrics): number {
        // Score based on relative jump height (normalized)
        // Average adult jump is ~15-20% of frame height in normalized coords
        const heightPercent = metrics.bestJumpHeight * 100

        if (heightPercent >= 25) return 10
        if (heightPercent >= 20) return 9
        if (heightPercent >= 15) return 8
        if (heightPercent >= 12) return 7
        if (heightPercent >= 10) return 6
        if (heightPercent >= 8) return 5
        if (heightPercent >= 6) return 4
        if (heightPercent >= 4) return 3
        if (heightPercent >= 2) return 2
        return 1
    }

    getRemainingTime(): number {
        if (!this.isRunning) return 0
        const elapsed = performance.now() - this.startTime
        return Math.max(0, this.duration - elapsed)
    }

    getRemainingAttempts(): number {
        return Math.max(0, this.maxAttempts - this.jumps.length)
    }

    isActive(): boolean {
        return this.isRunning
    }
}
