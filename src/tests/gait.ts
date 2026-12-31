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
// Ψmotor EDUmind - Análisis de marcha
// Cadencia, simetría temporal y balanceo a partir de MediaPipe Pose
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { measureShoulderAnkleSpan, SHOULDER_ANKLE_STATURE_RATIO } from '../calibration'
import { StepDetector, computeStepTiming, oscillationAmplitude } from '../gait-steps'
import { markInvalid } from '../validity'

export interface GaitMetrics {
    stepCount: number
    cadence: number             // pasos por minuto
    strideTime: number          // ms entre apoyos del mismo pie
    stepSymmetry: number        // 0-1 (1 = simetría temporal perfecta)
    stepTimeCv: number          // irregularidad del tiempo de paso
    lateralSway: number         // balanceo lateral de la cadera (fracción del tamaño corporal)
    verticalOscillation: number // oscilación vertical de la cadera (fracción del tamaño corporal)
}

// Pasos mínimos para que cadencia y simetría tengan sentido
const MIN_STEPS = 8

// Umbrales de puntuación ORIENTATIVOS (pendientes de validar en aula)
const SWAY_HIGH = 0.08
const SWAY_VERY_HIGH = 0.12
const CV_HIGH = 0.20
const CV_VERY_HIGH = 0.35

export class GaitTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private duration: number
    private heightCm?: number

    private stepDetector = new StepDetector()
    // Posición de la cadera en unidades de tamaño corporal: así no
    // cambia aunque el participante se acerque o aleje de la cámara
    private hipLateral: Array<{ t: number; v: number }> = []
    private hipHeight: Array<{ t: number; v: number }> = []
    // Reloj propio: la prueba termina aunque el detector pierda la pose
    private timer: number | null = null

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
        this.stepDetector = new StepDetector()
        this.hipLateral = []
        this.hipHeight = []
        this.timer = window.setInterval(() => {
            if (this.isRunning && performance.now() - this.startTime >= this.duration) {
                this.complete()
            }
        }, 200)
        this.onStatusChange?.('🚶 Camina de forma natural hacia la cámara')
    }

    stop() {
        this.isRunning = false
        if (this.timer !== null) {
            clearInterval(this.timer)
            this.timer = null
        }
    }

    processFrame(frame: PoseFrame) {
        if (!this.isRunning) return

        const landmarks = frame.landmarks
        const span = measureShoulderAnkleSpan(landmarks, frame.aspect)
        // Sin cuerpo completo visible el fotograma no se usa
        if (!landmarks || span === null) return

        const leftHip = landmarks[23]
        const rightHip = landmarks[24]
        const leftAnkle = landmarks[27]
        const rightAnkle = landmarks[28]
        if (!leftHip || !rightHip) return

        const t = frame.timestamp
        this.stepDetector.feed(t, (leftAnkle.y - rightAnkle.y) / span)

        const hipX = (leftHip.x + rightHip.x) / 2
        const hipY = (leftHip.y + rightHip.y) / 2
        // Lateral: respecto al centro de la imagen. Vertical: altura de la
        // cadera sobre el pie de apoyo (el tobillo más bajo en imagen)
        this.hipLateral.push({ t, v: (hipX - 0.5) * frame.aspect / span })
        this.hipHeight.push({ t, v: (Math.max(leftAnkle.y, rightAnkle.y) - hipY) / span })

        const timing = computeStepTiming(this.stepDetector.steps)
        this.onUpdate?.({ stepCount: timing.stepCount, cadence: Math.round(timing.cadence) })
    }

    private complete() {
        const elapsedSec = (performance.now() - this.startTime) / 1000
        this.stop()
        const metrics = this.calculateFinalMetrics()

        // Con estatura, el tamaño corporal en cm es conocido (Drillis & Contini)
        const spanCm = this.heightCm ? SHOULDER_ANKLE_STATURE_RATIO * this.heightCm : null

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'gait',
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: Math.round(elapsedSec),
            score: this.calculateScore(metrics),
            metrics: {
                stepCount: metrics.stepCount,
                cadence: Math.round(metrics.cadence),
                strideTime: Math.round(metrics.strideTime),
                stepSymmetry: Math.round(metrics.stepSymmetry * 100) / 100,
                stepTimeCv: Math.round(metrics.stepTimeCv * 100) / 100,
                lateralSway: Math.round(metrics.lateralSway * 1000) / 1000,
                verticalOscillation: Math.round(metrics.verticalOscillation * 1000) / 1000,
                ...(spanCm ? {
                    lateralSwayCm: Math.round(metrics.lateralSway * spanCm * 10) / 10,
                    verticalOscillationCm: Math.round(metrics.verticalOscillation * spanCm * 10) / 10
                } : {})
            }
        }

        if (metrics.stepCount < MIN_STEPS) {
            markInvalid(result, `${metrics.stepCount === 1 ? 'se detectó 1 paso' : `se detectaron ${metrics.stepCount} pasos`} (mínimo ${MIN_STEPS})`)
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateFinalMetrics(): GaitMetrics {
        const timing = computeStepTiming(this.stepDetector.steps)
        return {
            ...timing,
            lateralSway: oscillationAmplitude(this.hipLateral),
            verticalOscillation: oscillationAmplitude(this.hipHeight)
        }
    }

    private calculateScore(metrics: GaitMetrics): number {
        let score = 10

        // Asimetría temporal entre paso izquierdo y derecho
        if (metrics.stepSymmetry < 0.9) score -= 2
        if (metrics.stepSymmetry < 0.8) score -= 2

        // Balanceo lateral excesivo
        if (metrics.lateralSway > SWAY_HIGH) score -= 1
        if (metrics.lateralSway > SWAY_VERY_HIGH) score -= 1

        // Ritmo de paso irregular
        if (metrics.stepTimeCv > CV_HIGH) score -= 1
        if (metrics.stepTimeCv > CV_VERY_HIGH) score -= 1

        return Math.max(0, score)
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
