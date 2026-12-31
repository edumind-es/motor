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
// Ψmotor EDUmind - Spatial Orientation Test
// Mental Rotation & Spatial Awareness
// ==========================================

import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'

export interface OrientationMetrics {
    rotationAccuracy: number      // % correct rotations
    rotationTime: number          // average response time (ms)
    turnAccuracy: number          // degrees off for turn tasks
    spatialScore: number          // overall spatial ability
}

type OrientationTask = 'mental-rotation' | 'turn-estimation'

interface RotationTrial {
    originalAngle: number
    rotatedAngle: number
    userAnswer: number
    correct: boolean
    responseTime: number
}

interface TurnTrial {
    targetDegrees: number
    actualDegrees: number
    error: number
    responseTime: number
}

export class SpatialOrientationTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private tasks: OrientationTask[]
    private currentTaskIndex = 0

    // Mental rotation
    private rotationTrials: RotationTrial[] = []
    private currentRotation: { original: number; target: number } | null = null
    private rotationTrialStart = 0
    private readonly ROTATION_TRIALS = 10

    // Turn estimation (uses DeviceOrientation if available)
    private turnTrials: TurnTrial[] = []
    private targetTurnDegrees = 0
    private initialOrientation = 0
    private currentOrientation = 0
    private useDeviceOrientation = false
    private turnTrialStart = 0
    private readonly TURN_TRIALS = 5

    // Callbacks
    private onRotationShow?: (originalAngle: number, rotatedAngle: number, options: number[]) => void
    private onTurnStart?: (targetDegrees: number) => void
    private onTurnUpdate?: (currentDegrees: number) => void
    private onComplete?: (result: TestResult) => void
    private onTaskChange?: (task: OrientationTask) => void

    constructor(
        identityOrSessionCode: ResultIdentity | string,
        tasks: OrientationTask[] = ['mental-rotation', 'turn-estimation']
    ) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.tasks = tasks
    }

    setOnRotationShow(callback: (originalAngle: number, rotatedAngle: number, options: number[]) => void) {
        this.onRotationShow = callback
    }

    setOnTurnStart(callback: (targetDegrees: number) => void) {
        this.onTurnStart = callback
    }

    setOnTurnUpdate(callback: (currentDegrees: number) => void) {
        this.onTurnUpdate = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnTaskChange(callback: (task: OrientationTask) => void) {
        this.onTaskChange = callback
    }

    async start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.currentTaskIndex = 0
        this.rotationTrials = []
        this.turnTrials = []

        // El giroscopio (y su permiso en iOS) solo se pide si la tarea de
        // giro corporal forma parte de la prueba
        if (this.tasks.includes('turn-estimation')) {
            await this.checkDeviceOrientation()
        }

        this.startCurrentTask()
    }

    private async checkDeviceOrientation() {
        if (typeof DeviceOrientationEvent !== 'undefined') {
            // iOS 13+ requires permission
            if (typeof (DeviceOrientationEvent as any).requestPermission === 'function') {
                try {
                    const permission = await (DeviceOrientationEvent as any).requestPermission()
                    if (permission === 'granted') {
                        this.useDeviceOrientation = true
                        window.addEventListener('deviceorientation', this.handleOrientation)
                    }
                } catch {
                    // Permission denied
                }
            } else {
                this.useDeviceOrientation = true
                window.addEventListener('deviceorientation', this.handleOrientation)
            }
        }
    }

    private handleOrientation = (event: DeviceOrientationEvent) => {
        if (!this.isRunning || !event.alpha) return
        this.currentOrientation = event.alpha
        this.onTurnUpdate?.(this.currentOrientation - this.initialOrientation)
    }

    stop() {
        this.isRunning = false
        if (this.useDeviceOrientation) {
            window.removeEventListener('deviceorientation', this.handleOrientation)
        }
    }

    private startCurrentTask() {
        if (this.currentTaskIndex >= this.tasks.length) {
            this.complete()
            return
        }

        const task = this.tasks[this.currentTaskIndex]
        this.onTaskChange?.(task)

        switch (task) {
            case 'mental-rotation':
                this.startRotationTrials()
                break
            case 'turn-estimation':
                if (this.useDeviceOrientation) {
                    this.startTurnTrials()
                } else {
                    // Skip if no device orientation
                    this.currentTaskIndex++
                    this.startCurrentTask()
                }
                break
        }
    }

    // ==================== Mental Rotation ====================

    private startRotationTrials() {
        this.showNextRotation()
    }

    private showNextRotation() {
        if (this.rotationTrials.length >= this.ROTATION_TRIALS) {
            this.currentTaskIndex++
            setTimeout(() => this.startCurrentTask(), 1000)
            return
        }

        // Generate rotation problem
        const originalAngle = Math.floor(Math.random() * 360)
        const rotations = [90, 180, 270]
        const correctRotation = rotations[Math.floor(Math.random() * rotations.length)]
        const rotatedAngle = (originalAngle + correctRotation) % 360

        this.currentRotation = {
            original: originalAngle,
            target: correctRotation
        }
        this.rotationTrialStart = performance.now()

        // Generate answer options (including correct)
        const options = this.shuffleArray([
            correctRotation,
            ...rotations.filter(r => r !== correctRotation).slice(0, 2)
        ])

        this.onRotationShow?.(originalAngle, rotatedAngle, options)
    }

    /**
     * User submits rotation answer
     */
    submitRotationAnswer(degrees: number) {
        if (!this.currentRotation) return

        const responseTime = performance.now() - this.rotationTrialStart
        const correct = Math.abs(degrees - this.currentRotation.target) < 15

        this.rotationTrials.push({
            originalAngle: this.currentRotation.original,
            rotatedAngle: (this.currentRotation.original + this.currentRotation.target) % 360,
            userAnswer: degrees,
            correct,
            responseTime
        })

        this.currentRotation = null

        // Next trial after brief feedback
        setTimeout(() => this.showNextRotation(), 500)
    }

    // ==================== Turn Estimation ====================

    private startTurnTrials() {
        this.showNextTurn()
    }

    private showNextTurn() {
        if (this.turnTrials.length >= this.TURN_TRIALS) {
            this.currentTaskIndex++
            setTimeout(() => this.startCurrentTask(), 1000)
            return
        }

        // Target turn (90, 180, or 270 degrees)
        const turns = [90, 180, 270]
        this.targetTurnDegrees = turns[Math.floor(Math.random() * turns.length)]
        this.initialOrientation = this.currentOrientation
        this.turnTrialStart = performance.now()

        this.onTurnStart?.(this.targetTurnDegrees)
    }

    /**
     * User indicates they've completed the turn
     */
    confirmTurn() {
        const responseTime = performance.now() - this.turnTrialStart
        const actualTurn = this.currentOrientation - this.initialOrientation
        const normalizedTurn = ((actualTurn % 360) + 360) % 360
        const error = Math.abs(normalizedTurn - this.targetTurnDegrees)

        this.turnTrials.push({
            targetDegrees: this.targetTurnDegrees,
            actualDegrees: normalizedTurn,
            error: Math.min(error, 360 - error),  // Handle wrap-around
            responseTime
        })

        setTimeout(() => this.showNextTurn(), 500)
    }

    // ==================== Completion ====================

    private complete() {
        this.isRunning = false
        if (this.useDeviceOrientation) {
            window.removeEventListener('deviceorientation', this.handleOrientation)
        }

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'spatial-orientation',
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: (performance.now() - this.startTime) / 1000,
            score,
            metrics: {
                rotationAccuracy: Math.round(metrics.rotationAccuracy),
                rotationTime: Math.round(metrics.rotationTime),
                rotationTrials: this.rotationTrials.length,
                // La tarea de giro corporal solo figura si se ha realizado
                ...(this.turnTrials.length > 0 ? {
                    turnAccuracy: Math.round(metrics.turnAccuracy),
                    turnTrials: this.turnTrials.length
                } : {})
            }
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): OrientationMetrics {
        const metrics: OrientationMetrics = {
            rotationAccuracy: 0,
            rotationTime: 0,
            turnAccuracy: 0,
            spatialScore: 0
        }

        // Mental rotation accuracy
        if (this.rotationTrials.length > 0) {
            const correct = this.rotationTrials.filter(t => t.correct).length
            metrics.rotationAccuracy = (correct / this.rotationTrials.length) * 100
            metrics.rotationTime = this.rotationTrials
                .reduce((sum, t) => sum + t.responseTime, 0) / this.rotationTrials.length
        }

        // Turn accuracy
        if (this.turnTrials.length > 0) {
            metrics.turnAccuracy = this.turnTrials
                .reduce((sum, t) => sum + t.error, 0) / this.turnTrials.length
        }

        // Overall spatial score
        metrics.spatialScore = metrics.rotationAccuracy

        return metrics
    }

    private calculateScore(metrics: OrientationMetrics): number {
        return Math.round(metrics.rotationAccuracy / 10)
    }

    private shuffleArray<T>(array: T[]): T[] {
        const shuffled = [...array]
        for (let i = shuffled.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
        }
        return shuffled
    }

    isActive(): boolean {
        return this.isRunning
    }
}
