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
// Ψmotor EDUmind - Dual Task Test
// Cognitive-Motor Interference Assessment
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { SingleLegStanceTracker } from '../balance'
import { markInvalid } from '../validity'

// Apoyo monopodal mínimo en la fase «solo equilibrio» para tener una
// línea base con la que comparar
const MIN_BASELINE_BALANCED_MS = 5000

export interface DualTaskMetrics {
    motorScoreSingle: number      // Balance score alone
    motorScoreDual: number        // Balance score with cognitive load
    motorDualTaskCost: number     // % degradation
    cognitiveAccuracy: number     // % correct responses
    cognitiveSpeed: number        // responses per minute
    cognitiveDualTaskCost: number // % degradation vs single
    interferenceMagnitude: number // Combined effect
}

type Phase = 'motor-only' | 'cognitive-only' | 'dual-task'

export class DualTaskTest {
    private identity: ResultIdentity
    private isRunning = false
    private phaseStartTime = 0
    private phaseDuration: number
    private currentPhase: Phase = 'motor-only'

    // Seguimiento motor (apoyo monopodal), uno nuevo por fase
    private stance = new SingleLegStanceTracker()
    private baselineBalancedMs = 0
    private cognitiveOnlyResponses = 0
    // Reloj propio: las fases avanzan aunque el detector pierda la pose
    private tickInterval: number | null = null

    // Cognitive tracking (serial subtraction)
    private currentNumber = 0
    private cognitiveResponses = 0
    private cognitiveErrors = 0
    private expectedAnswer = 0

    // Phase results
    private motorOnlyScore = 0
    private cognitiveOnlyScore = 0
    private motorDualScore = 0
    private cognitiveDualResponses = 0

    // Callbacks
    private onUpdate?: (phase: Phase, status: string, cognitive?: { number: number; prompt: string }) => void
    private onComplete?: (result: TestResult) => void
    private onPhaseChange?: (phase: Phase) => void

    constructor(identityOrSessionCode: ResultIdentity | string, phaseDuration = 20) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.phaseDuration = phaseDuration * 1000
    }

    setOnUpdate(callback: (phase: Phase, status: string, cognitive?: { number: number; prompt: string }) => void) {
        this.onUpdate = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    setOnPhaseChange(callback: (phase: Phase) => void) {
        this.onPhaseChange = callback
    }

    start() {
        this.isRunning = true
        this.startPhase('motor-only')
        this.tickInterval = window.setInterval(() => this.tick(), 200)
    }

    stop() {
        this.isRunning = false
        if (this.tickInterval !== null) {
            clearInterval(this.tickInterval)
            this.tickInterval = null
        }
    }

    private tick() {
        if (!this.isRunning) return
        if (performance.now() - this.phaseStartTime >= this.phaseDuration) {
            this.endCurrentPhase()
        }
    }

    private startPhase(phase: Phase) {
        this.currentPhase = phase
        this.phaseStartTime = performance.now()
        this.stance = new SingleLegStanceTracker()

        if (phase !== 'motor-only') {
            this.setupCognitiveTask()
        }

        this.onPhaseChange?.(phase)

        switch (phase) {
            case 'motor-only':
                this.onUpdate?.(phase, '🦩 Mantén el equilibrio sobre una pierna')
                break
            case 'cognitive-only':
                this.onUpdate?.(phase, '🧮 Resta de 7 en 7 (permanece de pie relajado)', {
                    number: this.currentNumber,
                    prompt: `Resta 7 desde ${this.currentNumber}`
                })
                break
            case 'dual-task':
                this.onUpdate?.(phase, '🧠 Equilibrio + Resta simultáneamente', {
                    number: this.currentNumber,
                    prompt: `Resta 7 desde ${this.currentNumber}`
                })
                break
        }
    }

    private setupCognitiveTask() {
        // Serial subtraction by 7 from a random number 90-100
        this.currentNumber = 90 + Math.floor(Math.random() * 11)
        this.expectedAnswer = this.currentNumber - 7
        this.cognitiveResponses = 0
        this.cognitiveErrors = 0
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning) return

        // El equilibrio se mide en todas las fases menos «solo resta»
        if (this.currentPhase !== 'cognitive-only') {
            this.stance.feed(frame.landmarks, frame.aspect, frame.timestamp)
        }
    }

    /**
     * Called when user submits a cognitive response
     */
    submitCognitiveResponse(answer: number) {
        if (!this.isRunning || this.currentPhase === 'motor-only') return

        this.cognitiveResponses++

        if (answer === this.expectedAnswer) {
            // Correct
            this.currentNumber = this.expectedAnswer
            this.expectedAnswer = this.currentNumber - 7
        } else {
            // Wrong
            this.cognitiveErrors++
        }

        // Update UI
        if (this.expectedAnswer > 0) {
            this.onUpdate?.(this.currentPhase,
                this.currentPhase === 'dual-task'
                    ? '🧠 Continúa con el equilibrio y la resta'
                    : '🧮 Continúa restando',
                {
                    number: this.currentNumber,
                    prompt: `${this.currentNumber} - 7 = ?`
                }
            )
        }
    }

    private endCurrentPhase() {
        // Save phase results
        switch (this.currentPhase) {
            case 'motor-only':
                this.motorOnlyScore = this.calculateMotorScore()
                this.baselineBalancedMs = this.stance.balancedTimeMs
                this.startPhase('cognitive-only')
                break
            case 'cognitive-only':
                this.cognitiveOnlyScore = this.calculateCognitiveScore()
                this.cognitiveOnlyResponses = this.cognitiveResponses
                this.startPhase('dual-task')
                break
            case 'dual-task':
                this.motorDualScore = this.calculateMotorScore()
                this.cognitiveDualResponses = this.cognitiveResponses
                this.complete()
                break
        }
    }

    /**
     * Puntuación motora de la fase (0-100): proporción del tiempo a la
     * pata coja, menos penalización por inclinación del tronco y por
     * cada vez que se apoya el pie. Estar sobre dos pies puntúa 0.
     */
    private calculateMotorScore(): number {
        const balancedFraction = Math.min(1, this.stance.balancedTimeMs / this.phaseDuration)
        const score = 100 * balancedFraction - 250 * this.stance.averageSway - 5 * this.stance.losses
        return Math.max(0, Math.min(100, score))
    }

    private calculateCognitiveScore(): number {
        if (this.cognitiveResponses === 0) return 0

        const accuracy = (this.cognitiveResponses - this.cognitiveErrors) / this.cognitiveResponses
        const speed = this.cognitiveResponses / (this.phaseDuration / 1000 / 60) // per minute

        return accuracy * 50 + Math.min(speed * 5, 50)
    }

    private complete() {
        this.stop()

        const cognitiveDualScore = this.calculateCognitiveScore()

        // Calculate dual task costs
        const motorCost = this.motorOnlyScore > 0
            ? ((this.motorOnlyScore - this.motorDualScore) / this.motorOnlyScore) * 100
            : 0
        const cognitiveCost = this.cognitiveOnlyScore > 0
            ? ((this.cognitiveOnlyScore - cognitiveDualScore) / this.cognitiveOnlyScore) * 100
            : 0

        const metrics: DualTaskMetrics = {
            motorScoreSingle: Math.round(this.motorOnlyScore),
            motorScoreDual: Math.round(this.motorDualScore),
            motorDualTaskCost: Math.round(motorCost * 10) / 10,
            cognitiveAccuracy: this.cognitiveResponses > 0
                ? Math.round((this.cognitiveResponses - this.cognitiveErrors) / this.cognitiveResponses * 100)
                : 0,
            cognitiveSpeed: Math.round(this.cognitiveDualResponses / (this.phaseDuration / 1000 / 60)),
            cognitiveDualTaskCost: Math.round(cognitiveCost * 10) / 10,
            interferenceMagnitude: Math.round((motorCost + cognitiveCost) / 2 * 10) / 10
        }

        // Score inversely proportional to interference
        const score = Math.max(0, Math.min(10, 10 - metrics.interferenceMagnitude / 10))

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'dual-task',
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: (this.phaseDuration * 3) / 1000,
            score: Math.round(score),
            metrics: { ...metrics }
        }

        // Sin línea base (equilibrio solo y resta sola) no hay coste que calcular
        if (this.baselineBalancedMs < MIN_BASELINE_BALANCED_MS) {
            markInvalid(result, 'no se detectó equilibrio sobre un pie en la fase 1')
        } else if (this.cognitiveOnlyResponses === 0) {
            markInvalid(result, 'no se registró ninguna respuesta en la fase de resta')
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    getCurrentPhase(): Phase {
        return this.currentPhase
    }

    getRemainingTime(): number {
        if (!this.isRunning) return 0
        const phaseElapsed = performance.now() - this.phaseStartTime
        return Math.max(0, this.phaseDuration - phaseElapsed)
    }

    isActive(): boolean {
        return this.isRunning
    }
}
