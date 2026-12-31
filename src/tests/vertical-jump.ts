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
// Ψmotor EDUmind - Salto vertical
// Altura por elevación de la cadera y por tiempo de vuelo
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { CalibrationInfo, ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'
import { CalibrationSampler, measureShoulderAnkleSpan, SHOULDER_ANKLE_STATURE_RATIO, toCm } from '../calibration'
import type { LandmarkPoint } from '../calibration'
import { markInvalid } from '../validity'

export interface JumpMetrics {
    jumpCount: number
    bestRise: number          // Mejor elevación de cadera (fracción del tamaño corporal)
    avgRise: number
    bestRiseUnits: number     // Ídem en unidades de altura de encuadre (para pasar a cm)
    avgRiseUnits: number
    flightTime: number        // Tiempo de vuelo del mejor salto (ms); 0 si no se pudo medir
}

interface JumpRecord {
    rise: number              // Elevación máxima de cadera / tamaño corporal
    riseUnits: number         // Elevación máxima en unidades de altura de encuadre
    flightTime: number        // ms; 0 si los pies no se vieron bien
}

// Umbrales relativos al tamaño corporal (hombro-tobillo): no dependen
// de la distancia a cámara
const TAKEOFF_RATIO = 0.08       // la cadera sube más de un 8 % → está saltando
const LANDING_RATIO = 0.03       // vuelve a menos de un 3 % → ha aterrizado
const FEET_OFF_RATIO = 0.03      // las puntas de los pies suben más de un 3 % → en el aire
const MIN_AIR_MS = 100           // descarta falsos saltos
const MIN_FOOT_VISIBILITY = 0.5
const G = 9.81

export class VerticalJumpTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private duration: number
    private maxAttempts: number

    private jumps: JumpRecord[] = []

    // Línea base de pie y quieto
    private isCalibrated = false
    private hipSamples: number[] = []
    private toeSamples: number[] = []
    private hipBaseline = 0
    private toeBaseline: number | null = null
    private bodySpan = 0
    private readonly CALIBRATION_SAMPLES = 30

    // Salto en curso
    private jumping = false
    private jumpStartTime = 0
    private peakRise = 0
    // Tiempo de vuelo: cruces de las puntas de los pies con su umbral,
    // interpolados entre fotogramas (mejor que la resolución de 33 ms)
    private prevToe: { t: number; lift: number } | null = null
    private feetOffTime: number | null = null
    private feetOnTime: number | null = null

    // Calibración espacial (opcional, requiere estatura del participante)
    private heightCm?: number
    private scaleSampler = new CalibrationSampler()
    private calibrationInfo: CalibrationInfo | null = null
    // Reloj propio: la prueba termina aunque el detector pierda la pose
    private timer: number | null = null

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
        this.hipSamples = []
        this.toeSamples = []
        this.jumping = false
        this.scaleSampler.reset()

        this.timer = window.setInterval(() => {
            if (this.isRunning && performance.now() - this.startTime >= this.duration) {
                this.complete()
            }
        }, 200)

        this.onUpdate?.('📏 Permanece de pie quieto para calibrar...', 0)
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
        if (!landmarks || landmarks.length < 29) return

        const leftHip = landmarks[23]
        const rightHip = landmarks[24]
        if (!leftHip || !rightHip) return
        const hipY = (leftHip.y + rightHip.y) / 2
        const toeY = this.toeHeight(landmarks)

        if (!this.isCalibrated) {
            this.calibrate(frame, hipY, toeY)
            return
        }

        // Elevación sobre la línea base (y crece hacia abajo), relativa al cuerpo
        const rise = (this.hipBaseline - hipY) / this.bodySpan
        const toeLift = toeY !== null && this.toeBaseline !== null
            ? (this.toeBaseline - toeY) / this.bodySpan
            : null

        this.trackFlight(frame.timestamp, toeLift)
        this.detectJump(frame.timestamp, rise)
    }

    /** Altura media de las puntas de los pies, o null si no se ven bien */
    private toeHeight(landmarks: LandmarkPoint[]): number | null {
        const left = landmarks[31]
        const right = landmarks[32]
        if (!left || !right) return null
        if ((left.visibility ?? 0) < MIN_FOOT_VISIBILITY || (right.visibility ?? 0) < MIN_FOOT_VISIBILITY) return null
        return (left.y + right.y) / 2
    }

    private calibrate(frame: PoseFrame, hipY: number, toeY: number | null) {
        // Solo cuentan los fotogramas con el cuerpo completo visible
        if (measureShoulderAnkleSpan(frame.landmarks, frame.aspect) === null) return

        this.scaleSampler.addFrame(frame.landmarks, frame.aspect)
        this.hipSamples.push(hipY)
        if (toeY !== null) this.toeSamples.push(toeY)

        if (this.hipSamples.length < this.CALIBRATION_SAMPLES) return

        const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
        this.hipBaseline = mean(this.hipSamples)
        this.toeBaseline = this.toeSamples.length >= this.CALIBRATION_SAMPLES / 2 ? mean(this.toeSamples) : null
        this.bodySpan = this.scaleSampler.medianSpan()
        this.isCalibrated = true

        // Escala en cm si hay estatura
        if (this.heightCm) {
            this.calibrationInfo = this.scaleSampler.createCalibration(this.heightCm)
        }

        this.onUpdate?.('🚀 ¡SALTA! Realiza tu mejor salto vertical', this.jumps.length)
    }

    /** Registra despegue y aterrizaje de los pies con interpolación entre fotogramas */
    private trackFlight(t: number, toeLift: number | null) {
        if (toeLift === null) {
            this.prevToe = null
            return
        }
        const prev = this.prevToe
        this.prevToe = { t, lift: toeLift }
        if (!prev) return

        // Instante en que la señal cruzó el umbral entre los dos fotogramas
        const crossing = () => prev.t + (t - prev.t) * (FEET_OFF_RATIO - prev.lift) / (toeLift - prev.lift)

        if (prev.lift <= FEET_OFF_RATIO && toeLift > FEET_OFF_RATIO) {
            this.feetOffTime = crossing()
            this.feetOnTime = null
        } else if (prev.lift > FEET_OFF_RATIO && toeLift <= FEET_OFF_RATIO && this.feetOffTime !== null) {
            this.feetOnTime = crossing()
        }
    }

    private detectJump(t: number, rise: number) {
        if (!this.jumping) {
            if (rise > TAKEOFF_RATIO) {
                this.jumping = true
                this.jumpStartTime = t
                this.peakRise = rise
                this.onUpdate?.('🦘 ¡En el aire!', this.jumps.length)
            }
            return
        }

        this.peakRise = Math.max(this.peakRise, rise)
        if (rise >= LANDING_RATIO) return

        // Aterrizaje
        this.jumping = false
        if (t - this.jumpStartTime >= MIN_AIR_MS) {
            const flightTime = this.feetOffTime !== null && this.feetOnTime !== null
                ? this.feetOnTime - this.feetOffTime
                : 0
            this.jumps.push({
                rise: this.peakRise,
                riseUnits: this.peakRise * this.bodySpan,
                flightTime: flightTime >= MIN_AIR_MS ? flightTime : 0
            })

            const pct = this.toStaturePct(this.peakRise)
            this.onJump?.(pct)

            const remaining = this.maxAttempts - this.jumps.length
            if (remaining > 0) {
                this.onUpdate?.(
                    `✅ Salto ${this.jumps.length}: ${pct}% de la estatura - ${remaining === 1 ? 'Queda 1 intento' : `Quedan ${remaining} intentos`}`,
                    this.jumps.length
                )
            } else {
                this.complete()
            }
        }
        this.feetOffTime = null
        this.feetOnTime = null
    }

    /** Elevación relativa al tamaño corporal → % de la estatura (Drillis & Contini) */
    private toStaturePct(rise: number): number {
        return Math.round(rise * SHOULDER_ANKLE_STATURE_RATIO * 1000) / 10
    }

    private complete() {
        const elapsedSec = (performance.now() - this.startTime) / 1000
        this.stop()

        const metrics = this.calculateMetrics()

        // Altura por tiempo de vuelo: h = g·t²/8 (t en segundos → cm)
        const flightTimeSec = metrics.flightTime / 1000
        const flightTimeHeightCm = Math.round(100 * G * flightTimeSec * flightTimeSec / 8 * 10) / 10

        // Altura por elevación de la cadera, en cm si hay estatura
        const cmMetrics: Record<string, number> = {}
        if (this.calibrationInfo) {
            cmMetrics.bestJumpHeightCm = Math.round(toCm(metrics.bestRiseUnits, this.calibrationInfo.cmPerUnit) * 10) / 10
            cmMetrics.avgJumpHeightCm = Math.round(toCm(metrics.avgRiseUnits, this.calibrationInfo.cmPerUnit) * 10) / 10
        }

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'vertical-jump',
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
                jumpCount: metrics.jumpCount,
                bestJumpPctStature: this.toStaturePct(metrics.bestRise),
                avgJumpPctStature: this.toStaturePct(metrics.avgRise),
                // Solo si se vieron los pies durante el salto
                ...(metrics.flightTime > 0 ? {
                    bestFlightTime: Math.round(metrics.flightTime),
                    flightTimeHeightCm,
                    // Velocidad de despegue a partir del tiempo de vuelo: v = g·t/2
                    takeoffVelocity: Math.round(G * flightTimeSec / 2 * 100) / 100
                } : {}),
                ...cmMetrics
            },
            calibration: this.calibrationInfo ?? undefined
        }

        if (metrics.jumpCount === 0) {
            markInvalid(result, this.isCalibrated
                ? 'no se detectó ningún salto'
                : 'no se vio al participante de cuerpo entero para calibrar')
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): JumpMetrics {
        const metrics: JumpMetrics = {
            jumpCount: this.jumps.length,
            bestRise: 0,
            avgRise: 0,
            bestRiseUnits: 0,
            avgRiseUnits: 0,
            flightTime: 0
        }
        if (this.jumps.length === 0) return metrics

        const best = this.jumps.reduce((a, b) => (b.rise > a.rise ? b : a))
        const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

        metrics.bestRise = best.rise
        metrics.bestRiseUnits = best.riseUnits
        metrics.avgRise = mean(this.jumps.map(j => j.rise))
        metrics.avgRiseUnits = mean(this.jumps.map(j => j.riseUnits))
        metrics.flightTime = best.flightTime
        return metrics
    }

    /**
     * Puntuación por altura del mejor salto en % de la estatura
     * (independiente de la distancia a cámara y del tamaño del participante).
     * Tramos ORIENTATIVOS, pendientes de validar en aula.
     */
    private calculateScore(metrics: JumpMetrics): number {
        if (metrics.jumpCount === 0) return 0
        const pct = this.toStaturePct(metrics.bestRise)

        if (pct >= 30) return 10
        if (pct >= 27) return 9
        if (pct >= 24) return 8
        if (pct >= 21) return 7
        if (pct >= 18) return 6
        if (pct >= 15) return 5
        if (pct >= 12) return 4
        if (pct >= 9) return 3
        if (pct >= 6) return 2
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
