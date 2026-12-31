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
// Ψmotor EDUmind - Test de Harris
// Lateralidad (Mano/Pie/Ojo dominante)
// ==========================================

import type { HarrisResult } from '../types'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'
import { measureShoulderAnkleSpan } from '../calibration'

// Elevación mínima (fracción del tamaño corporal) para aceptar el gesto
const HAND_RAISE_RATIO = 0.20
const FOOT_RAISE_RATIO = 0.10
// Ventaja mínima de un lado sobre el otro para decidir cuál se usó
const SIDE_MARGIN_RATIO = 0.04

export type LateralityType = 'hand' | 'foot' | 'eye'
export type DominantSide = 'L' | 'R' | 'A'  // Left, Right, Ambidextrous

export interface HarrisTestConfig {
    sessionCode: string
    trialsPerAction: number  // Number of trials per laterality check
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface HarrisTestState {
    isRunning: boolean
    currentPhase: LateralityType
    currentTrial: number
    handResults: Array<'L' | 'R'>
    footResults: Array<'L' | 'R'>
    eyeResults: Array<'L' | 'R'>
    waitingForAction: boolean
    lastActionTime: number
}

export class HarrisTest {
    private config: HarrisTestConfig
    private state: HarrisTestState
    private onUpdate: ((state: HarrisTestState, instruction: string) => void) | null = null
    private onComplete: ((result: HarrisResult) => void) | null = null
    private baselineWristPositions: { left: number; right: number } | null = null
    private baselineAnklePositions: { left: number; right: number } | null = null

    constructor(config: Partial<HarrisTestConfig> = {}) {
        this.config = {
            sessionCode: config.sessionCode ?? 'ANON',
            trialsPerAction: config.trialsPerAction ?? 3,
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange
        }
        this.state = this.getInitialState()
    }

    private getInitialState(): HarrisTestState {
        return {
            isRunning: false,
            currentPhase: 'hand',
            currentTrial: 0,
            handResults: [],
            footResults: [],
            eyeResults: [],
            waitingForAction: false,
            lastActionTime: 0
        }
    }

    setUpdateCallback(callback: (state: HarrisTestState, instruction: string) => void): void {
        this.onUpdate = callback
    }

    setCompleteCallback(callback: (result: HarrisResult) => void): void {
        this.onComplete = callback
    }

    private startTime = 0

    start(): void {
        this.state = this.getInitialState()
        this.state.isRunning = true
        this.startTime = performance.now()
        this.nextTrial()
    }

    // Cancelación por el usuario: detiene sin guardar ni notificar resultado
    private cancelled = false

    cancel(): void {
        this.cancelled = true
        this.stop()
    }

    stop(): void {
        this.state.isRunning = false
        if (this.cancelled) return

        const result = this.calculateResult()
        saveResult(result)
        if (this.onComplete) {
            this.onComplete(result)
        }
    }

    private nextTrial(): void {
        // Un temporizador pendiente no debe reanudar una prueba ya detenida
        if (!this.state.isRunning) return

        const { currentPhase, handResults, footResults, eyeResults } = this.state
        const trialsNeeded = this.config.trialsPerAction

        // Check if current phase is complete
        if (currentPhase === 'hand' && handResults.length >= trialsNeeded) {
            this.state.currentPhase = 'foot'
            this.state.currentTrial = 0
        } else if (currentPhase === 'foot' && footResults.length >= trialsNeeded) {
            this.state.currentPhase = 'eye'
            this.state.currentTrial = 0
        } else if (currentPhase === 'eye' && eyeResults.length >= trialsNeeded) {
            // All phases complete
            this.stop()
            return
        }

        this.state.waitingForAction = true
        this.state.lastActionTime = performance.now()
        this.baselineWristPositions = null
        this.baselineAnklePositions = null

        // Send instruction
        const instruction = this.getInstruction()
        if (this.onUpdate) {
            this.onUpdate(this.state, instruction)
        }
    }

    private getInstruction(): string {
        const phase = this.state.currentPhase
        const trial = this.state.currentTrial + 1
        const total = this.config.trialsPerAction

        const instructions: Record<LateralityType, string[]> = {
            hand: [
                '🤚 ¡Levanta la mano como si fueras a saludar!',
                '✋ ¡Haz como que coges un vaso para beber!',
                '👋 ¡Señala algo en la pantalla!'
            ],
            foot: [
                // Las tres consignas hacen LEVANTAR el pie preferido (un salto a
                // la pata coja levantaría el contrario al que se quiere medir)
                '🦶 ¡Da una patada a un balón imaginario!',
                '🐜 ¡Pisa fuerte un bicho imaginario!',
                '🪜 ¡Sube un pie a un escalón imaginario!'
            ],
            eye: [
                '👁️ ¡Cierra un ojo y mira por un agujero imaginario!',
                '🔭 ¡Mira por un telescopio imaginario!',
                '📷 ¡Haz como que miras por una cámara!'
            ]
        }

        const phaseInstructions = instructions[phase]
        const idx = Math.min(trial - 1, phaseInstructions.length - 1)
        return `(${trial}/${total}) ${phaseInstructions[idx]}`
    }

    processPoseFrame(frame: PoseFrame): void {
        if (!this.state.isRunning || !this.state.waitingForAction || !frame.landmarks) return

        const now = performance.now()
        const timeSincePrompt = now - this.state.lastActionTime

        // Wait at least 500ms before detecting action
        if (timeSincePrompt < 500) return

        if (this.state.currentPhase === 'eye') return

        // Umbrales relativos al tamaño corporal (hombro-tobillo): no dependen
        // de la distancia a cámara. Sin cuerpo completo visible no se detecta
        // (el docente puede marcar el lado con los botones).
        const span = measureShoulderAnkleSpan(frame.landmarks, frame.aspect)
        if (span === null) return

        const isHand = this.state.currentPhase === 'hand'
        const left = frame.landmarks[isHand ? 15 : 27]
        const right = frame.landmarks[isHand ? 16 : 28]
        if (!left || !right) return

        // Línea base = posición más BAJA vista en este ensayo (y crece hacia
        // abajo). Así no importa si al dar la consigna aún había un brazo arriba.
        const baseline = isHand ? this.baselineWristPositions : this.baselineAnklePositions
        if (!baseline) {
            const initial = { left: left.y, right: right.y }
            if (isHand) this.baselineWristPositions = initial
            else this.baselineAnklePositions = initial
            return
        }
        baseline.left = Math.max(baseline.left, left.y)
        baseline.right = Math.max(baseline.right, right.y)

        const leftDelta = (baseline.left - left.y) / span
        const rightDelta = (baseline.right - right.y) / span
        const threshold = isHand ? HAND_RAISE_RATIO : FOOT_RAISE_RATIO

        // Detect which side moved
        let detectedSide: 'L' | 'R' | null = null
        if (leftDelta > threshold && leftDelta > rightDelta + SIDE_MARGIN_RATIO) {
            detectedSide = 'L'
        } else if (rightDelta > threshold && rightDelta > leftDelta + SIDE_MARGIN_RATIO) {
            detectedSide = 'R'
        }

        // Record result if detected
        if (detectedSide) {
            if (this.state.currentPhase === 'hand') {
                this.state.handResults.push(detectedSide)
            } else if (this.state.currentPhase === 'foot') {
                this.state.footResults.push(detectedSide)
            } else if (this.state.currentPhase === 'eye') {
                this.state.eyeResults.push(detectedSide)
            }

            this.state.currentTrial++
            this.state.waitingForAction = false

            // Brief pause before next trial
            setTimeout(() => this.nextTrial(), 1000)
        }
    }

    private determineDominance(results: Array<'L' | 'R'>): DominantSide {
        if (results.length === 0) return 'A'

        const leftCount = results.filter(r => r === 'L').length
        const rightCount = results.filter(r => r === 'R').length
        const total = results.length

        // If >66% one side, dominant; else ambidextrous
        if (leftCount / total >= 0.66) return 'L'
        if (rightCount / total >= 0.66) return 'R'
        return 'A'
    }

    private calculateResult(): HarrisResult {
        const dominantHand = this.determineDominance(this.state.handResults)
        const dominantFoot = this.determineDominance(this.state.footResults)
        const dominantEye = this.determineDominance(this.state.eyeResults)

        // Crossed laterality: hand and eye are on different sides
        const crossedLaterality = (dominantHand !== 'A' && dominantEye !== 'A' && dominantHand !== dominantEye) ? 1 : 0

        // La lateralidad es descriptiva: no hay perfiles «mejores» ni «peores»,
        // así que no se puntúa (la app muestra el perfil mano/pie/ojo)
        const score = 0

        return {
            id: generateResultId(),
            testType: 'harris',
            sessionCode: this.config.sessionCode,
            participantId: this.config.participantId,
            participantCode: this.config.participantCode,
            participantAlias: this.config.participantAlias,
            participantGroup: this.config.participantGroup,
            participantAgeRange: this.config.participantAgeRange,
            timestamp: Date.now(),
            duration: Math.round((performance.now() - this.startTime) / 1000),
            score,
            metrics: {
                dominantHand,
                dominantFoot,
                dominantEye,
                crossedLaterality
            },
            notes: `Lateralidad: Mano ${dominantHand}, Pie ${dominantFoot}, Ojo ${dominantEye}`
        }
    }

    isRunning(): boolean {
        return this.state.isRunning
    }

    getCurrentState(): HarrisTestState {
        return { ...this.state }
    }

    /**
     * Registro manual por el docente. Imprescindible para el ojo (no se
     * puede detectar por cámara) y alternativa para mano y pie si la
     * detección automática no reacciona.
     */
    recordManualResult(side: 'L' | 'R'): void {
        if (!this.state.isRunning || !this.state.waitingForAction) return

        const results = {
            hand: this.state.handResults,
            foot: this.state.footResults,
            eye: this.state.eyeResults
        }[this.state.currentPhase]
        results.push(side)
        this.state.currentTrial++
        this.state.waitingForAction = false
        setTimeout(() => this.nextTrial(), 500)
    }
}
