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
// Ψmotor EDUmind - Precisión motora fina
// Trazado, estabilidad y espiral con el dedo o un lápiz táctil
// ==========================================

import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { pathLength, scoreSteadiness, scoreTrace } from '../precision-metrics'
import type { Point, TimedPoint } from '../precision-metrics'
import { markInvalid } from '../validity'

export type PrecisionTask = 'tracing' | 'steadiness' | 'spiral'

// Tiempo que hay que mantener el dedo quieto
export const STEADINESS_HOLD_MS = 10000
// Cada cuánto se muestrea la posición del dedo en la tarea de estabilidad
const STEADINESS_SAMPLE_MS = 50
// Puntos mínimos para aceptar un trazo (evita que un toque accidental cierre la tarea)
const MIN_STROKE_POINTS = 10

export class MotorPrecisionTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private tasks: PrecisionTask[]
    private currentTaskIndex = 0
    private taskStartTime = 0

    private userPath: TimedPoint[] = []
    private targetPath: Point[] = []
    private isDrawing = false
    private lastPoint: Point | null = null
    private holdTimer: number | null = null
    private nextTaskTimer: number | null = null

    private taskResults = new Map<PrecisionTask, Record<string, number>>()

    // Lienzo cuadrado: lado en px (lo fija el lanzador)
    private canvasSize = 400

    private onTaskStart?: (task: PrecisionTask, targetPath: Point[]) => void
    private onComplete?: (result: TestResult) => void
    private onDrawingUpdate?: (path: Point[]) => void
    private onHoldProgress?: (remainingMs: number) => void

    constructor(
        identityOrSessionCode: ResultIdentity | string,
        tasks: PrecisionTask[] = ['tracing', 'steadiness', 'spiral']
    ) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.tasks = tasks
    }

    setCanvasSize(size: number) {
        this.canvasSize = size
    }

    setOnTaskStart(callback: (task: PrecisionTask, targetPath: Point[]) => void) {
        this.onTaskStart = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnDrawingUpdate(callback: (path: Point[]) => void) {
        this.onDrawingUpdate = callback
    }

    setOnHoldProgress(callback: (remainingMs: number) => void) {
        this.onHoldProgress = callback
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
        this.clearTimers()
    }

    private clearTimers() {
        if (this.holdTimer !== null) {
            clearInterval(this.holdTimer)
            this.holdTimer = null
        }
        if (this.nextTaskTimer !== null) {
            clearTimeout(this.nextTaskTimer)
            this.nextTaskTimer = null
        }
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

        const center = this.canvasSize / 2
        switch (task) {
            case 'tracing':
                this.targetPath = this.generateTracingPath()
                break
            case 'steadiness':
                this.targetPath = [{ x: center, y: center }]
                break
            case 'spiral':
                this.targetPath = this.generateSpiralPath()
                break
        }

        this.onTaskStart?.(task, this.targetPath)
    }

    /** Onda de izquierda a derecha */
    private generateTracingPath(): Point[] {
        const path: Point[] = []
        const size = this.canvasSize
        const margin = size * 0.12
        const steps = 80
        for (let i = 0; i <= steps; i++) {
            const progress = i / steps
            path.push({
                x: margin + progress * (size - 2 * margin),
                y: size / 2 + Math.sin(progress * Math.PI * 3) * size * 0.15
            })
        }
        return path
    }

    /** Espiral de Arquímedes desde el centro hacia fuera (3 vueltas) */
    private generateSpiralPath(): Point[] {
        const path: Point[] = []
        const center = this.canvasSize / 2
        const maxRadius = this.canvasSize * 0.4
        const turns = Math.PI * 6
        for (let angle = 0; angle <= turns; angle += 0.1) {
            const radius = (angle / turns) * maxRadius
            path.push({ x: center + Math.cos(angle) * radius, y: center + Math.sin(angle) * radius })
        }
        return path
    }

    getCurrentTask(): PrecisionTask | null {
        return this.currentTaskIndex < this.tasks.length ? this.tasks[this.currentTaskIndex] : null
    }

    // ---------- Entrada táctil (coordenadas en px del lienzo) ----------

    handleTouchStart(x: number, y: number) {
        if (!this.isRunning || this.isDrawing || this.nextTaskTimer !== null) return
        this.isDrawing = true
        this.taskStartTime = performance.now()
        this.lastPoint = { x, y }
        this.userPath = [{ x, y, t: 0 }]
        this.onDrawingUpdate?.(this.userPath)

        // Estabilidad: un dedo quieto no genera eventos, así que la posición
        // se muestrea a intervalos fijos y la tarea termina sola a los 10 s
        if (this.getCurrentTask() === 'steadiness') {
            this.holdTimer = window.setInterval(() => {
                const t = performance.now() - this.taskStartTime
                if (this.lastPoint) this.userPath.push({ ...this.lastPoint, t })
                this.onHoldProgress?.(Math.max(0, STEADINESS_HOLD_MS - t))
                if (t >= STEADINESS_HOLD_MS) this.finishCurrentTask()
            }, STEADINESS_SAMPLE_MS)
        }
    }

    handleTouchMove(x: number, y: number) {
        if (!this.isRunning || !this.isDrawing) return
        this.lastPoint = { x, y }
        // En estabilidad las muestras las toma el temporizador
        if (this.getCurrentTask() !== 'steadiness') {
            this.userPath.push({ x, y, t: performance.now() - this.taskStartTime })
        }
        this.onDrawingUpdate?.(this.userPath)
    }

    handleTouchEnd() {
        if (!this.isRunning || !this.isDrawing) return
        this.isDrawing = false

        // Un toque suelto no cierra la tarea: se puede volver a intentar
        if (this.getCurrentTask() !== 'steadiness' && this.userPath.length < MIN_STROKE_POINTS) {
            this.userPath = []
            this.onDrawingUpdate?.(this.userPath)
            return
        }
        this.finishCurrentTask()
    }

    private finishCurrentTask() {
        this.isDrawing = false
        if (this.holdTimer !== null) {
            clearInterval(this.holdTimer)
            this.holdTimer = null
        }

        const task = this.tasks[this.currentTaskIndex]
        this.taskResults.set(task, this.analyzeTask(task))
        this.currentTaskIndex++

        // Pausa breve y siguiente tarea
        this.nextTaskTimer = window.setTimeout(() => {
            this.nextTaskTimer = null
            if (this.isRunning) this.startCurrentTask()
        }, 1000)
    }

    private analyzeTask(task: PrecisionTask): Record<string, number> {
        const size = this.canvasSize
        if (task === 'steadiness') {
            const s = scoreSteadiness(this.userPath, size, STEADINESS_HOLD_MS)
            return { steadiness: s.steadiness, tremor: s.tremor, heldMs: s.heldMs }
        }

        const trace = scoreTrace(this.userPath, this.targetPath, size)
        const durationSec = this.userPath.length > 1
            ? (this.userPath[this.userPath.length - 1].t - this.userPath[0].t) / 1000
            : 0
        // Velocidad en % del lienzo por segundo (independiente de la pantalla)
        const speed = durationSec > 0 ? pathLength(this.userPath) / size * 100 / durationSec : 0
        return { quality: trace.quality, coverage: trace.coverage, speed }
    }

    private complete() {
        const durationSec = (performance.now() - this.startTime) / 1000
        this.stop()

        const tracing = this.taskResults.get('tracing')
        const steadiness = this.taskResults.get('steadiness')
        const spiral = this.taskResults.get('spiral')

        const tracingAccuracy = tracing?.quality ?? 0
        const steadinessScore = steadiness?.steadiness ?? 0
        const spiralQuality = spiral?.quality ?? 0

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'motor-precision',
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: Math.round(durationSec),
            score: Math.round((tracingAccuracy + steadinessScore + spiralQuality) / 3 / 10),
            metrics: {
                tracingAccuracy: Math.round(tracingAccuracy),
                tracingSpeed: Math.round(tracing?.speed ?? 0),
                steadinessScore: Math.round(steadinessScore),
                tremorIndex: Math.round((steadiness?.tremor ?? 0) * 10) / 10,
                spiralQuality: Math.round(spiralQuality)
            }
        }

        // Tareas apenas intentadas: no hay base para puntuar
        const coverageTooLow = (tracing?.coverage ?? 0) < 20 && (spiral?.coverage ?? 0) < 20
        if (coverageTooLow && (steadiness?.heldMs ?? 0) < 2000) {
            markInvalid(result, 'las tareas apenas se intentaron')
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    isActive(): boolean {
        return this.isRunning
    }
}
