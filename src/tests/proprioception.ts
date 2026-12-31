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
// Ψmotor EDUmind - Proprioception Test
// Body Position Awareness Assessment
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import type { LandmarkPoint } from '../calibration'
import { markInvalid } from '../validity'

// Ensayos con postura registrada mínimos para dar un resultado
const MIN_VALID_TRIALS = 3
// Visibilidad mínima de hombros y codos para aceptar la postura
const MIN_ARM_VISIBILITY = 0.5

export interface ProprioceptionMetrics {
    armAngleError: number         // degrees off target
    poseMatchScore: number        // % accuracy
    reproductionTime: number      // ms to reproduce
}

type Phase = 'show' | 'hide' | 'reproduce' | 'pause' | 'complete'

interface TargetPose {
    leftArmAngle: number   // degrees from horizontal
    rightArmAngle: number
}

export class ProprioceptionTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private trialCount: number
    private currentTrial = 0

    // Pose tracking
    private targetPose: TargetPose | null = null
    private reproducedPose: TargetPose | null = null
    private phase: Phase = 'show'
    private phaseStartTime = 0
    // Cada cambio de fase invalida los temporizadores de la fase anterior
    private phaseToken = 0
    private timers = new Set<number>()

    // Results
    private trialResults: Array<{
        targetPose: TargetPose
        reproducedPose: TargetPose
        error: number
        time: number
    }> = []

    // Timing
    private readonly SHOW_DURATION = 3000    // Show pose for 3s
    private readonly HIDE_DURATION = 2000    // Eyes closed for 2s
    private readonly REPRODUCE_TIMEOUT = 10000

    // Callbacks
    private onPhaseChange?: (phase: Phase, targetPose?: TargetPose) => void
    private onPoseUpdate?: (current: TargetPose) => void
    private onComplete?: (result: TestResult) => void

    constructor(identityOrSessionCode: ResultIdentity | string, trialCount = 5) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.trialCount = trialCount
    }

    setOnPhaseChange(callback: (phase: Phase, targetPose?: TargetPose) => void) {
        this.onPhaseChange = callback
    }

    setOnPoseUpdate(callback: (current: TargetPose) => void) {
        this.onPoseUpdate = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.currentTrial = 0
        this.trialResults = []

        this.startTrial()
    }

    stop() {
        this.isRunning = false
        this.timers.forEach(id => clearTimeout(id))
        this.timers.clear()
    }

    private enterPhase(phase: Phase) {
        this.phase = phase
        this.phaseStartTime = performance.now()
        this.phaseToken++
    }

    // Temporizador ligado a la fase actual: si la fase cambia antes
    // (p. ej. al confirmar), ya no hace nada
    private afterPhase(delayMs: number, fn: () => void) {
        const token = this.phaseToken
        const id = window.setTimeout(() => {
            this.timers.delete(id)
            if (this.isRunning && token === this.phaseToken) fn()
        }, delayMs)
        this.timers.add(id)
    }

    private startTrial() {
        if (this.currentTrial >= this.trialCount) {
            this.complete()
            return
        }

        // Generate random target pose
        this.targetPose = {
            leftArmAngle: this.randomAngle(),
            rightArmAngle: this.randomAngle()
        }

        this.enterPhase('show')
        this.onPhaseChange?.('show', this.targetPose)
        this.afterPhase(this.SHOW_DURATION, () => this.startHidePhase())
    }

    private randomAngle(): number {
        // Generate angle: 0 (horizontal), 90 (up), -45 (down), etc.
        const angles = [0, 30, 45, 60, 90, -30, -45]
        return angles[Math.floor(Math.random() * angles.length)]
    }

    private startHidePhase() {
        this.enterPhase('hide')
        this.onPhaseChange?.('hide')
        this.afterPhase(this.HIDE_DURATION, () => this.startReproducePhase())
    }

    private startReproducePhase() {
        this.enterPhase('reproduce')
        // La postura reproducida empieza vacía en cada ensayo
        this.reproducedPose = null
        this.onPhaseChange?.('reproduce')
        this.afterPhase(this.REPRODUCE_TIMEOUT, () => this.finishTrial())
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning) return

        const landmarks = frame.landmarks
        if (!landmarks || landmarks.length < 16) return

        // Calculate current arm angles
        const currentPose = this.calculateArmAngles(landmarks, frame.aspect)
        if (!currentPose) return

        this.onPoseUpdate?.(currentPose)

        // In reproduce phase, track the pose
        if (this.phase === 'reproduce') {
            this.reproducedPose = currentPose
        }
    }

    private calculateArmAngles(landmarks: LandmarkPoint[], aspect: number): TargetPose | null {
        // Left arm: shoulder (11) to elbow (13)
        // Right arm: shoulder (12) to elbow (14)
        const leftShoulder = landmarks[11]
        const leftElbow = landmarks[13]
        const rightShoulder = landmarks[12]
        const rightElbow = landmarks[14]

        const points = [leftShoulder, leftElbow, rightShoulder, rightElbow]
        if (points.some(p => !p || (p.visibility ?? 0) < MIN_ARM_VISIBILITY)) {
            return null
        }

        // Calculate angles from horizontal
        const leftAngle = this.calculateAngle(leftShoulder, leftElbow, aspect)
        const rightAngle = this.calculateAngle(rightShoulder, rightElbow, aspect)

        return {
            leftArmAngle: leftAngle,
            rightArmAngle: rightAngle
        }
    }

    private calculateAngle(shoulder: LandmarkPoint, elbow: LandmarkPoint, aspect: number): number {
        // Ángulo respecto a la horizontal (positivo = arriba, negativo = abajo).
        // Las x se corrigen con la relación de aspecto para que el ángulo sea real
        const dx = (elbow.x - shoulder.x) * aspect
        const dy = shoulder.y - elbow.y  // Inverted because Y increases downward
        return Math.atan2(dy, Math.abs(dx)) * (180 / Math.PI)
    }

    /**
     * User indicates they've matched the pose
     */
    confirmPose() {
        if (this.phase === 'reproduce') {
            this.finishTrial()
        }
    }

    private finishTrial() {
        // Solo se puede cerrar un ensayo en fase de reproducción (evita el
        // doble clic en «Confirmar» y el temporizador tardío)
        if (!this.targetPose || this.phase !== 'reproduce') return

        const reproduced = this.reproducedPose
        const time = performance.now() - this.phaseStartTime
        this.enterPhase('pause')
        this.currentTrial++

        // Sin postura registrada el ensayo no se puntúa (antes contaba como 0°)
        if (!reproduced) {
            this.afterPhase(1500, () => this.startTrial())
            return
        }

        // Calculate error
        const leftError = Math.abs(reproduced.leftArmAngle - this.targetPose.leftArmAngle)
        const rightError = Math.abs(reproduced.rightArmAngle - this.targetPose.rightArmAngle)
        const avgError = (leftError + rightError) / 2

        this.trialResults.push({
            targetPose: this.targetPose,
            reproducedPose: reproduced,
            error: avgError,
            time
        })

        // Pausa breve y siguiente ensayo
        this.afterPhase(1500, () => this.startTrial())
    }

    private complete() {
        this.stop()
        this.phase = 'complete'

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'proprioception',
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
                armAngleError: Math.round(metrics.armAngleError),
                poseMatchScore: Math.round(metrics.poseMatchScore),
                reproductionTime: Math.round(metrics.reproductionTime),
                trials: this.trialResults.length
            }
        }

        if (this.trialResults.length < MIN_VALID_TRIALS) {
            markInvalid(result, `solo se registró la postura en ${this.trialResults.length} de ${this.trialCount} ensayos`)
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): ProprioceptionMetrics {
        const metrics: ProprioceptionMetrics = {
            armAngleError: 0,
            poseMatchScore: 0,
            reproductionTime: 0
        }

        if (this.trialResults.length === 0) return metrics

        // Average error
        metrics.armAngleError = this.trialResults
            .reduce((sum, r) => sum + r.error, 0) / this.trialResults.length

        // Ajuste (inverso del error; 90° de error o más = 0)
        metrics.poseMatchScore = Math.max(0, 100 - (metrics.armAngleError / 90) * 100)

        // Average reproduction time
        metrics.reproductionTime = this.trialResults
            .reduce((sum, r) => sum + r.time, 0) / this.trialResults.length

        return metrics
    }

    private calculateScore(metrics: ProprioceptionMetrics): number {
        return Math.round(metrics.poseMatchScore / 10)
    }

    getCurrentPhase(): Phase {
        return this.phase
    }

    getTargetPose(): TargetPose | null {
        return this.targetPose
    }

    getProgress(): { current: number; total: number } {
        return { current: this.currentTrial, total: this.trialCount }
    }

    isActive(): boolean {
        return this.isRunning
    }
}
