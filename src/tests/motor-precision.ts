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
// Ψmotor EDUmind - Motor Precision Test
// Fine Motor Control & Tremor Detection
// ==========================================

import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'

export interface PrecisionMetrics {
    tracingAccuracy: number       // % within path bounds
    tracingSpeed: number          // pixels per second
    steadinessScore: number       // inverse of movement variance
    tremorIndex: number           // high-frequency oscillation
    spiralQuality: number         // spiral drawing quality
    avgPressure: number           // if touch pressure available
}

type PrecisionTask = 'tracing' | 'steadiness' | 'spiral'

interface PathPoint {
    x: number
    y: number
    t: number
    pressure?: number
}

export class MotorPrecisionTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private tasks: PrecisionTask[]
    private currentTaskIndex = 0
    private taskStartTime = 0

    // Drawing data
    private userPath: PathPoint[] = []
    private targetPath: Array<{ x: number; y: number }> = []
    private isDrawing = false

    // Task results
    private taskResults: Map<PrecisionTask, Record<string, number>> = new Map()

    // Canvas dimensions
    private canvasWidth = 400
    private canvasHeight = 400

    // Callbacks
    private onTaskStart?: (task: PrecisionTask, targetPath?: Array<{ x: number; y: number }>) => void
    private onComplete?: (result: TestResult) => void
    private onDrawingUpdate?: (path: PathPoint[]) => void

    constructor(
        identityOrSessionCode: ResultIdentity | string,
        tasks: PrecisionTask[] = ['tracing', 'steadiness', 'spiral']
    ) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.tasks = tasks
    }

    setCanvasSize(width: number, height: number) {
        this.canvasWidth = width
        this.canvasHeight = height
    }

    setOnTaskStart(callback: (task: PrecisionTask, targetPath?: Array<{ x: number; y: number }>) => void) {
        this.onTaskStart = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnDrawingUpdate(callback: (path: PathPoint[]) => void) {
        this.onDrawingUpdate = callback
    }

    start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.currentTaskIndex = 0
        this.taskResults.clear()

        this.startCurrentTask()
    }

    stop() {
        this.isRunning = false
    }

    private startCurrentTask() {
        if (this.currentTaskIndex >= this.tasks.length) {
            this.complete()
            return
        }

        const task = this.tasks[this.currentTaskIndex]
        this.taskStartTime = performance.now()
        this.userPath = []
        this.isDrawing = false

        switch (task) {
            case 'tracing':
                this.targetPath = this.generateTracingPath()
                break
            case 'steadiness':
                this.targetPath = [{ x: this.canvasWidth / 2, y: this.canvasHeight / 2 }]
                break
            case 'spiral':
                this.targetPath = this.generateSpiralPath()
                break
        }

        this.onTaskStart?.(task, this.targetPath)
    }

    private generateTracingPath(): Array<{ x: number; y: number }> {
        const path: Array<{ x: number; y: number }> = []
        const margin = 50
        const centerY = this.canvasHeight / 2

        // Generate sine wave path
        for (let x = margin; x < this.canvasWidth - margin; x += 5) {
            const progress = (x - margin) / (this.canvasWidth - 2 * margin)
            const y = centerY + Math.sin(progress * Math.PI * 3) * 60
            path.push({ x, y })
        }

        return path
    }

    private generateSpiralPath(): Array<{ x: number; y: number }> {
        const path: Array<{ x: number; y: number }> = []
        const centerX = this.canvasWidth / 2
        const centerY = this.canvasHeight / 2
        const maxRadius = Math.min(this.canvasWidth, this.canvasHeight) * 0.4

        // Archimedes spiral
        for (let angle = 0; angle < Math.PI * 6; angle += 0.1) {
            const radius = (angle / (Math.PI * 6)) * maxRadius
            const x = centerX + Math.cos(angle) * radius
            const y = centerY + Math.sin(angle) * radius
            path.push({ x, y })
        }

        return path
    }

    // Touch/mouse event handlers
    handleTouchStart(x: number, y: number, pressure?: number) {
        if (!this.isRunning) return

        this.isDrawing = true
        this.userPath = [{
            x, y,
            t: performance.now() - this.taskStartTime,
            pressure
        }]
        this.onDrawingUpdate?.(this.userPath)
    }

    handleTouchMove(x: number, y: number, pressure?: number) {
        if (!this.isRunning || !this.isDrawing) return

        this.userPath.push({
            x, y,
            t: performance.now() - this.taskStartTime,
            pressure
        })
        this.onDrawingUpdate?.(this.userPath)
    }

    handleTouchEnd() {
        if (!this.isRunning || !this.isDrawing) return

        this.isDrawing = false
        this.finishCurrentTask()
    }

    private finishCurrentTask() {
        const task = this.tasks[this.currentTaskIndex]
        const results = this.analyzeTask(task)
        this.taskResults.set(task, results)

        this.currentTaskIndex++

        // Brief pause then next task
        setTimeout(() => this.startCurrentTask(), 1000)
    }

    private analyzeTask(task: PrecisionTask): Record<string, number> {
        switch (task) {
            case 'tracing':
                return this.analyzeTracing()
            case 'steadiness':
                return this.analyzeSteadiness()
            case 'spiral':
                return this.analyzeSpiral()
            default:
                return {}
        }
    }

    private analyzeTracing(): Record<string, number> {
        if (this.userPath.length < 2 || this.targetPath.length < 2) {
            return { accuracy: 0, speed: 0 }
        }

        // Calculate deviation from target path
        let totalDeviation = 0
        let matchedPoints = 0

        for (const point of this.userPath) {
            // Find closest target point
            let minDist = Infinity
            for (const target of this.targetPath) {
                const dist = Math.hypot(point.x - target.x, point.y - target.y)
                minDist = Math.min(minDist, dist)
            }
            totalDeviation += minDist
            matchedPoints++
        }

        const avgDeviation = matchedPoints > 0 ? totalDeviation / matchedPoints : 0
        const accuracy = Math.max(0, 100 - avgDeviation)

        // Speed (points per second)
        const duration = (this.userPath[this.userPath.length - 1].t - this.userPath[0].t) / 1000
        const speed = duration > 0 ? this.userPath.length / duration : 0

        return { accuracy, speed }
    }

    private analyzeSteadiness(): Record<string, number> {
        if (this.userPath.length < 10) {
            return { steadiness: 0, tremor: 0 }
        }

        // Calculate variance of positions (should be minimal for steadiness)
        const avgX = this.userPath.reduce((a, p) => a + p.x, 0) / this.userPath.length
        const avgY = this.userPath.reduce((a, p) => a + p.y, 0) / this.userPath.length

        const deviations = this.userPath.map(p =>
            Math.hypot(p.x - avgX, p.y - avgY)
        )
        const avgDeviation = deviations.reduce((a, d) => a + d, 0) / deviations.length

        // Steadiness score (inverse of deviation)
        const steadiness = Math.max(0, 100 - avgDeviation * 5)

        // Tremor detection (high-frequency direction changes)
        let tremorScore = 0
        if (this.userPath.length > 2) {
            for (let i = 1; i < this.userPath.length - 1; i++) {
                const prev = this.userPath[i - 1]
                const curr = this.userPath[i]
                const next = this.userPath[i + 1]

                const dir1 = Math.atan2(curr.y - prev.y, curr.x - prev.x)
                const dir2 = Math.atan2(next.y - curr.y, next.x - curr.x)
                tremorScore += Math.abs(dir2 - dir1)
            }
            tremorScore /= this.userPath.length
            tremorScore *= 100  // Normalize
        }

        return { steadiness, tremor: tremorScore }
    }

    private analyzeSpiral(): Record<string, number> {
        if (this.userPath.length < 10) {
            return { quality: 0 }
        }

        const centerX = this.canvasWidth / 2
        const centerY = this.canvasHeight / 2

        // Check if radius increases (should be monotonic for spiral)
        const radii = this.userPath.map(p =>
            Math.hypot(p.x - centerX, p.y - centerY)
        )

        let inversions = 0
        for (let i = 1; i < radii.length; i++) {
            if (radii[i] < radii[i - 1] - 5) {  // 5px tolerance
                inversions++
            }
        }

        const quality = Math.max(0, 100 - (inversions / radii.length) * 100)

        return { quality }
    }

    private complete() {
        this.isRunning = false

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'motor-precision' as any,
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
                tracingAccuracy: Math.round(metrics.tracingAccuracy),
                tracingSpeed: Math.round(metrics.tracingSpeed),
                steadinessScore: Math.round(metrics.steadinessScore),
                tremorIndex: Math.round(metrics.tremorIndex * 10) / 10,
                spiralQuality: Math.round(metrics.spiralQuality)
            }
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): PrecisionMetrics {
        const metrics: PrecisionMetrics = {
            tracingAccuracy: 0,
            tracingSpeed: 0,
            steadinessScore: 0,
            tremorIndex: 0,
            spiralQuality: 0,
            avgPressure: 0
        }

        const tracing = this.taskResults.get('tracing')
        if (tracing) {
            metrics.tracingAccuracy = tracing.accuracy || 0
            metrics.tracingSpeed = tracing.speed || 0
        }

        const steadiness = this.taskResults.get('steadiness')
        if (steadiness) {
            metrics.steadinessScore = steadiness.steadiness || 0
            metrics.tremorIndex = steadiness.tremor || 0
        }

        const spiral = this.taskResults.get('spiral')
        if (spiral) {
            metrics.spiralQuality = spiral.quality || 0
        }

        return metrics
    }

    private calculateScore(metrics: PrecisionMetrics): number {
        const avg = (metrics.tracingAccuracy + metrics.steadinessScore + metrics.spiralQuality) / 3
        return Math.round(avg / 10)
    }

    getCurrentTask(): PrecisionTask | null {
        if (this.currentTaskIndex < this.tasks.length) {
            return this.tasks[this.currentTaskIndex]
        }
        return null
    }

    getTargetPath(): Array<{ x: number; y: number }> {
        return this.targetPath
    }

    isActive(): boolean {
        return this.isRunning
    }
}
