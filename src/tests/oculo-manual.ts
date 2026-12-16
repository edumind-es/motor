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
// Ψmotor EDUmind - Oculo-Manual Coordination Test
// Eye-Hand Tracking with Canvas Targets
// ==========================================

import type { PoseFrame } from '../pose-detector'
import { PoseDetector } from '../pose-detector'
import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'

export interface OculoManualMetrics {
    reactionTime: number      // ms to start movement
    movementTime: number      // ms to reach target
    accuracy: number          // % targets hit
    overshoots: number        // times went past target
    pathEfficiency: number    // actual vs optimal path
    totalTargets: number
    hits: number
}

interface TargetRecord {
    targetShownTime: number
    movementStartTime: number | null
    hitTime: number | null
    targetPosition: { x: number; y: number }
    hitPosition: { x: number; y: number } | null
    pathLength: number
    wasHit: boolean
}

export class OculoManualTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private targetCount: number
    private currentTargetIndex = 0

    // Target tracking
    private targetRecords: TargetRecord[] = []
    private currentTarget: { x: number; y: number } | null = null
    private targetShownTime = 0
    private movementStarted = false
    private movementStartTime = 0
    private handStartPosition: { x: number; y: number } | null = null
    private handPath: Array<{ x: number; y: number }> = []

    // Canvas dimensions (normalized 0-1)
    private hitRadius = 0.08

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

        // Show first target after brief delay
        setTimeout(() => this.showNextTarget(), 1000)
    }

    stop() {
        this.isRunning = false
    }

    private showNextTarget() {
        if (!this.isRunning || this.currentTargetIndex >= this.targetCount) {
            this.complete()
            return
        }

        // Generate random target position (avoiding edges)
        const margin = 0.15
        const x = margin + Math.random() * (1 - 2 * margin)
        const y = margin + Math.random() * (1 - 2 * margin)

        this.currentTarget = { x, y }
        this.targetShownTime = performance.now()
        this.movementStarted = false
        this.handPath = []
        this.handStartPosition = null

        this.onTargetShow?.(x, y)
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning || !this.currentTarget) return

        const landmarks = frame.landmarks
        if (!landmarks) return

        // Track hand position (using wrist as proxy)
        const hand = PoseDetector.getHandSide(landmarks, 'right')
        if (!hand) return

        this.onHandMove?.(hand.x, hand.y)

        // Record start position
        if (!this.handStartPosition) {
            this.handStartPosition = { x: hand.x, y: hand.y }
        }

        // Track path
        this.handPath.push({ x: hand.x, y: hand.y })

        // Detect movement start
        if (!this.movementStarted && this.handStartPosition) {
            const movement = Math.hypot(
                hand.x - this.handStartPosition.x,
                hand.y - this.handStartPosition.y
            )
            if (movement > 0.03) {  // 3% movement threshold
                this.movementStarted = true
                this.movementStartTime = performance.now()
            }
        }

        // Check if hand is on target
        const distToTarget = Math.hypot(
            hand.x - this.currentTarget.x,
            hand.y - this.currentTarget.y
        )

        if (distToTarget < this.hitRadius) {
            this.recordHit(hand)
        }
    }

    /**
     * Called when touch/click is used instead of pose
     */
    handleTouch(x: number, y: number) {
        if (!this.isRunning || !this.currentTarget) return

        const distToTarget = Math.hypot(
            x - this.currentTarget.x,
            y - this.currentTarget.y
        )

        const hitPosition = { x, y }
        const wasHit = distToTarget < this.hitRadius

        this.recordHitManual(hitPosition, wasHit)
    }

    private recordHit(handPosition: { x: number; y: number }) {
        const now = performance.now()

        const record: TargetRecord = {
            targetShownTime: this.targetShownTime,
            movementStartTime: this.movementStarted ? this.movementStartTime : null,
            hitTime: now,
            targetPosition: this.currentTarget!,
            hitPosition: handPosition,
            pathLength: this.calculatePathLength(),
            wasHit: true
        }

        this.targetRecords.push(record)
        this.currentTargetIndex++

        const reactionTime = this.movementStarted
            ? this.movementStartTime - this.targetShownTime
            : now - this.targetShownTime

        this.onHit?.(true, reactionTime)

        // Next target after brief delay
        setTimeout(() => this.showNextTarget(), 500)
    }

    private recordHitManual(position: { x: number; y: number }, wasHit: boolean) {
        const now = performance.now()

        const record: TargetRecord = {
            targetShownTime: this.targetShownTime,
            movementStartTime: null,
            hitTime: now,
            targetPosition: this.currentTarget!,
            hitPosition: position,
            pathLength: 0,
            wasHit
        }

        this.targetRecords.push(record)
        this.currentTargetIndex++

        this.onHit?.(wasHit, now - this.targetShownTime)

        setTimeout(() => this.showNextTarget(), 500)
    }

    private calculatePathLength(): number {
        if (this.handPath.length < 2) return 0

        let length = 0
        for (let i = 1; i < this.handPath.length; i++) {
            length += Math.hypot(
                this.handPath[i].x - this.handPath[i - 1].x,
                this.handPath[i].y - this.handPath[i - 1].y
            )
        }
        return length
    }

    private complete() {
        this.isRunning = false
        this.currentTarget = null

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'oculo-manual' as any,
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
                reactionTime: Math.round(metrics.reactionTime),
                movementTime: Math.round(metrics.movementTime),
                accuracy: Math.round(metrics.accuracy),
                pathEfficiency: Math.round(metrics.pathEfficiency),
                hits: metrics.hits,
                totalTargets: metrics.totalTargets
            }
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): OculoManualMetrics {
        const metrics: OculoManualMetrics = {
            reactionTime: 0,
            movementTime: 0,
            accuracy: 0,
            overshoots: 0,
            pathEfficiency: 0,
            totalTargets: this.targetRecords.length,
            hits: 0
        }

        if (this.targetRecords.length === 0) return metrics

        // Hits
        metrics.hits = this.targetRecords.filter(r => r.wasHit).length
        metrics.accuracy = (metrics.hits / metrics.totalTargets) * 100

        // Reaction times
        const reactionTimes = this.targetRecords
            .filter(r => r.movementStartTime !== null)
            .map(r => r.movementStartTime! - r.targetShownTime)

        if (reactionTimes.length > 0) {
            metrics.reactionTime = reactionTimes.reduce((a, b) => a + b, 0) / reactionTimes.length
        }

        // Movement times
        const movementTimes = this.targetRecords
            .filter(r => r.movementStartTime !== null && r.hitTime !== null)
            .map(r => r.hitTime! - r.movementStartTime!)

        if (movementTimes.length > 0) {
            metrics.movementTime = movementTimes.reduce((a, b) => a + b, 0) / movementTimes.length
        }

        // Path efficiency
        const efficiencies = this.targetRecords
            .filter(r => r.pathLength > 0)
            .map(r => {
                const optimalPath = Math.hypot(
                    r.targetPosition.x - (r.hitPosition?.x || 0),
                    r.targetPosition.y - (r.hitPosition?.y || 0)
                )
                return r.pathLength > 0 ? (optimalPath / r.pathLength) * 100 : 100
            })

        if (efficiencies.length > 0) {
            metrics.pathEfficiency = efficiencies.reduce((a, b) => a + b, 0) / efficiencies.length
        }

        return metrics
    }

    private calculateScore(metrics: OculoManualMetrics): number {
        let score = Math.round(metrics.accuracy / 10)
        if (metrics.reactionTime < 300) score += 1
        if (metrics.movementTime < 500) score += 1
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
