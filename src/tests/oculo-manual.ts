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
// Ψmotor EDUmind - Coordinación óculo-manual
// Alcanzar dianas con la mano (muñeca) frente a la cámara
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { measureShoulderAnkleSpan } from '../calibration'
import type { LandmarkPoint } from '../calibration'
import { markInvalid } from '../validity'

export interface OculoManualMetrics {
    reactionTime: number      // ms hasta iniciar el movimiento
    movementTime: number      // ms desde que se mueve hasta que toca
    accuracy: number          // % de dianas alcanzadas a tiempo
    pathEfficiency: number    // recta inicio→diana / camino recorrido (%)
    totalTargets: number
    hits: number
}

interface TargetRecord {
    reactionTime: number | null
    movementTime: number | null
    pathEfficiency: number | null
    wasHit: boolean
}

// Seguimiento de una mano durante una diana
interface HandTrack {
    start: { x: number; y: number } | null
    last: { x: number; y: number } | null
    pathLength: number
    movementStartTime: number | null
}

// Todas las distancias van en unidades de altura de encuadre y, cuando se
// ve el cuerpo completo, en proporción al tamaño corporal (hombro-tobillo):
// así la dificultad no depende de la distancia a cámara
const HIT_RADIUS_RATIO = 0.12        // radio de acierto
const MOVE_START_RATIO = 0.05        // desplazamiento que marca el inicio del movimiento
const REACH_MIN_RATIO = 0.25         // distancia mínima de la diana al centro de hombros
const REACH_MAX_RATIO = 0.50         // distancia máxima (al alcance del brazo)
const FALLBACK_SPAN = 0.5            // tamaño corporal supuesto si no se ve entero
const TARGET_TIMEOUT_MS = 5000       // tiempo límite por diana (después cuenta como fallo)
const MIN_WRIST_VISIBILITY = 0.5

export class OculoManualTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private targetCount: number
    private currentTargetIndex = 0

    private targetRecords: TargetRecord[] = []
    private currentTarget: { x: number; y: number } | null = null
    private targetShownTime = 0
    private hands: Record<'left' | 'right', HandTrack> = { left: this.newTrack(), right: this.newTrack() }
    private timers = new Set<number>()

    // Última pose vista: sirve para colocar la diana al alcance del brazo
    private lastLandmarks: LandmarkPoint[] | null = null
    private lastAspect = 4 / 3
    private lastSpan: number | null = null

    // Callbacks
    private onTargetShow?: (x: number, y: number) => void
    private onHit?: (success: boolean, time: number) => void
    private onComplete?: (result: TestResult) => void
    private onHandMove?: (x: number, y: number) => void

    constructor(identityOrSessionCode: ResultIdentity | string, targetCount = 15) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.targetCount = targetCount
    }

    private newTrack(): HandTrack {
        return { start: null, last: null, pathLength: 0, movementStartTime: null }
    }

    setOnTargetShow(callback: (x: number, y: number) => void) {
        this.onTargetShow = callback
    }

    setOnHit(callback: (success: boolean, time: number) => void) {
        this.onHit = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnHandMove(callback: (x: number, y: number) => void) {
        this.onHandMove = callback
    }

    start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.currentTargetIndex = 0
        this.targetRecords = []

        this.later(() => this.showNextTarget(), 1000)
    }

    stop() {
        this.isRunning = false
        this.currentTarget = null
        this.timers.forEach(id => clearTimeout(id))
        this.timers.clear()
    }

    // setTimeout registrado para poder cancelarlo al parar
    private later(fn: () => void, delayMs: number): number {
        const id = window.setTimeout(() => {
            this.timers.delete(id)
            if (this.isRunning) fn()
        }, delayMs)
        this.timers.add(id)
        return id
    }

    private get span(): number {
        return this.lastSpan ?? FALLBACK_SPAN
    }

    private showNextTarget() {
        if (this.currentTargetIndex >= this.targetCount) {
            this.complete()
            return
        }

        this.currentTarget = this.pickTargetPosition()
        this.targetShownTime = performance.now()
        this.hands = { left: this.newTrack(), right: this.newTrack() }
        this.onTargetShow?.(this.currentTarget.x, this.currentTarget.y)

        // Sin acierto en el tiempo límite: la diana cuenta como fallo
        const index = this.currentTargetIndex
        this.later(() => {
            if (this.currentTarget && this.currentTargetIndex === index) {
                this.finishTarget({ reactionTime: null, movementTime: null, pathEfficiency: null, wasHit: false })
            }
        }, TARGET_TIMEOUT_MS)
    }

    /**
     * Coloca la diana al alcance del brazo: alrededor del centro de los
     * hombros, a los lados y por encima (no por debajo de la cintura).
     * Sin pose todavía, posición aleatoria evitando los bordes.
     */
    private pickTargetPosition(): { x: number; y: number } {
        const margin = 0.08
        const clamp = (v: number) => Math.min(1 - margin, Math.max(margin, v))
        const lm = this.lastLandmarks
        const leftShoulder = lm?.[11]
        const rightShoulder = lm?.[12]

        if (!leftShoulder || !rightShoulder) {
            return { x: 0.15 + Math.random() * 0.7, y: 0.15 + Math.random() * 0.7 }
        }

        const cx = (leftShoulder.x + rightShoulder.x) / 2
        const cy = (leftShoulder.y + rightShoulder.y) / 2
        const reach = (REACH_MIN_RATIO + Math.random() * (REACH_MAX_RATIO - REACH_MIN_RATIO)) * this.span
        // De −20° (algo por debajo de la horizontal) a 200°, pasando por arriba
        const angle = (-20 + Math.random() * 220) * Math.PI / 180
        return {
            x: clamp(cx + reach * Math.cos(angle) / this.lastAspect),
            y: clamp(cy - reach * Math.sin(angle))
        }
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning || !frame.landmarks) return

        this.lastLandmarks = frame.landmarks
        this.lastAspect = frame.aspect
        const span = measureShoulderAnkleSpan(frame.landmarks, frame.aspect)
        if (span !== null) this.lastSpan = span

        if (!this.currentTarget) return
        const target = this.currentTarget
        const aspect = frame.aspect
        // Distancia en unidades de altura de encuadre
        const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
            Math.hypot((a.x - b.x) * aspect, a.y - b.y)

        // Vale cualquiera de las dos manos (15 = izquierda, 16 = derecha)
        for (const [side, index] of [['left', 15], ['right', 16]] as const) {
            const wrist = frame.landmarks[index]
            if (!wrist || (wrist.visibility ?? 0) < MIN_WRIST_VISIBILITY) continue

            const pos = { x: wrist.x, y: wrist.y }
            const track = this.hands[side]
            if (!track.start) track.start = pos
            if (track.last) track.pathLength += dist(pos, track.last)
            track.last = pos

            if (track.movementStartTime === null && dist(pos, track.start) > MOVE_START_RATIO * this.span) {
                track.movementStartTime = frame.timestamp
            }

            if (dist(pos, target) < HIT_RADIUS_RATIO * this.span) {
                this.onHandMove?.(pos.x, pos.y)
                const straight = dist(track.start, target)
                this.finishTarget({
                    reactionTime: track.movementStartTime !== null
                        ? track.movementStartTime - this.targetShownTime
                        : null,
                    movementTime: track.movementStartTime !== null
                        ? frame.timestamp - track.movementStartTime
                        : null,
                    // Si la mano ya estaba encima no hay camino que valorar
                    pathEfficiency: track.pathLength > 0
                        ? Math.min(100, straight / track.pathLength * 100)
                        : null,
                    wasHit: true
                }, frame.timestamp - this.targetShownTime)
                return
            }
        }
    }

    private finishTarget(record: TargetRecord, elapsedMs = TARGET_TIMEOUT_MS) {
        this.targetRecords.push(record)
        this.currentTargetIndex++
        // Retirar la diana: si no, cada fotograma dentro del radio durante
        // la pausa contaría como un acierto nuevo
        this.currentTarget = null
        this.onHit?.(record.wasHit, elapsedMs)
        this.later(() => this.showNextTarget(), 500)
    }

    private complete() {
        const durationSec = (performance.now() - this.startTime) / 1000
        this.stop()

        const metrics = this.calculateMetrics()

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'oculo-manual',
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: Math.round(durationSec),
            score: this.calculateScore(metrics),
            metrics: {
                reactionTime: Math.round(metrics.reactionTime),
                movementTime: Math.round(metrics.movementTime),
                accuracy: Math.round(metrics.accuracy),
                pathEfficiency: Math.round(metrics.pathEfficiency),
                hits: metrics.hits,
                totalTargets: metrics.totalTargets
            }
        }

        if (metrics.hits === 0) {
            markInvalid(result, 'no se alcanzó ninguna diana (¿se veían las manos en el encuadre?)')
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): OculoManualMetrics {
        const average = (values: Array<number | null>) => {
            const valid = values.filter((v): v is number => v !== null)
            return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : 0
        }
        const records = this.targetRecords
        const hits = records.filter(r => r.wasHit).length

        return {
            reactionTime: average(records.map(r => r.reactionTime)),
            movementTime: average(records.map(r => r.movementTime)),
            accuracy: records.length > 0 ? hits / records.length * 100 : 0,
            pathEfficiency: average(records.map(r => r.pathEfficiency)),
            totalTargets: records.length,
            hits
        }
    }

    private calculateScore(metrics: OculoManualMetrics): number {
        let score = Math.round(metrics.accuracy / 10)
        if (metrics.hits > 0 && metrics.reactionTime < 300) score += 1
        if (metrics.hits > 0 && metrics.movementTime < 500) score += 1
        return Math.max(0, Math.min(10, score))
    }

    getCurrentTarget(): { x: number; y: number } | null {
        return this.currentTarget
    }

    getProgress(): { current: number; total: number } {
        return { current: this.currentTargetIndex, total: this.targetCount }
    }

    isActive(): boolean {
        return this.isRunning
    }
}
