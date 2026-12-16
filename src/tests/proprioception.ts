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

export interface ProprioceptionMetrics {
    armAngleError: number         // degrees off target
    poseMatchScore: number        // % accuracy
    reproductionTime: number      // ms to reproduce
    confidenceScore: number       // how certain user was
}

type Phase = 'show' | 'hide' | 'reproduce' | 'complete'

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

        this.phase = 'show'
        this.phaseStartTime = performance.now()
        this.onPhaseChange?.('show', this.targetPose)

        // Timer for show phase
        setTimeout(() => {
            if (this.isRunning && this.phase === 'show') {
                this.startHidePhase()
            }
        }, this.SHOW_DURATION)
    }

    private randomAngle(): number {
        // Generate angle: 0 (horizontal), 90 (up), -45 (down), etc.
        const angles = [0, 30, 45, 60, 90, -30, -45]
        return angles[Math.floor(Math.random() * angles.length)]
    }

    private startHidePhase() {
        this.phase = 'hide'
        this.phaseStartTime = performance.now()
        this.onPhaseChange?.('hide')

        // Timer for hide phase
        setTimeout(() => {
            if (this.isRunning && this.phase === 'hide') {
                this.startReproducePhase()
            }
        }, this.HIDE_DURATION)
    }

    private startReproducePhase() {
        this.phase = 'reproduce'
        this.phaseStartTime = performance.now()
        this.onPhaseChange?.('reproduce')

        // Timeout for reproduction
        setTimeout(() => {
            if (this.isRunning && this.phase === 'reproduce') {
                this.finishTrial()
            }
        }, this.REPRODUCE_TIMEOUT)
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning) return

        const landmarks = frame.landmarks
        if (!landmarks || landmarks.length < 16) return

        // Calculate current arm angles
        const currentPose = this.calculateArmAngles(landmarks)
        if (!currentPose) return

        this.onPoseUpdate?.(currentPose)

        // In reproduce phase, track the pose
        if (this.phase === 'reproduce') {
            this.reproducedPose = currentPose
        }
    }

    private calculateArmAngles(landmarks: any[]): TargetPose | null {
        // Left arm: shoulder (11) to elbow (13)
        // Right arm: shoulder (12) to elbow (14)
        const leftShoulder = landmarks[11]
        const leftElbow = landmarks[13]
        const rightShoulder = landmarks[12]
        const rightElbow = landmarks[14]

        if (!leftShoulder || !leftElbow || !rightShoulder || !rightElbow) {
            return null
        }

        // Calculate angles from horizontal
        const leftAngle = this.calculateAngle(leftShoulder, leftElbow)
        const rightAngle = this.calculateAngle(rightShoulder, rightElbow)

        return {
            leftArmAngle: leftAngle,
            rightArmAngle: rightAngle
        }
    }

    private calculateAngle(shoulder: any, elbow: any): number {
        // Angle from horizontal (positive = up, negative = down)
        const dx = elbow.x - shoulder.x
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
        if (!this.targetPose) return

        const reproduced = this.reproducedPose || { leftArmAngle: 0, rightArmAngle: 0 }
        const time = performance.now() - this.phaseStartTime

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

        this.currentTrial++

        // Brief pause then next trial
        setTimeout(() => this.startTrial(), 1500)
    }

    private complete() {
        this.isRunning = false
        this.phase = 'complete'

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'proprioception' as any,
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

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): ProprioceptionMetrics {
        const metrics: ProprioceptionMetrics = {
            armAngleError: 0,
            poseMatchScore: 0,
            reproductionTime: 0,
            confidenceScore: 0
        }

        if (this.trialResults.length === 0) return metrics

        // Average error
        metrics.armAngleError = this.trialResults
            .reduce((sum, r) => sum + r.error, 0) / this.trialResults.length

        // Match score (inverse of error, max 180° possible)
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
