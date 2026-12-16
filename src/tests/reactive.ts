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
// Ψmotor EDUmind - Test de Agilidad Reactiva
// Reactive Agility Test with Visual Overlay
// ==========================================

import type { TestResult } from '../types'
import { PoseDetector } from '../pose-detector'
import type { PoseFrame } from '../pose-detector'
import { saveResult, generateResultId } from '../storage'

export interface ReactiveResult extends TestResult {
    testType: 'reactive'
    metrics: {
        avgReactionTime: number
        minReactionTime: number
        maxReactionTime: number
        correctResponses: number
        totalTrials: number
    }
}

export interface ReactiveTestConfig {
    trials: number
    sessionCode: string
    minDelay: number
    maxDelay: number
    participantId?: string
    participantCode?: string
    participantAlias?: string
    participantGroup?: string
    participantAgeRange?: string
}

export interface ReactiveTestState {
    isRunning: boolean
    currentTrial: number
    reactionTimes: number[]
    stimulusShown: boolean
    stimulusTime: number
    stimulusDirection: 'left' | 'right' | 'up' | null
    correctResponses: number
    baselinePosition: { x: number; y: number } | null
}

export class ReactiveTest {
    private config: ReactiveTestConfig
    private state: ReactiveTestState
    private onUpdate: ((state: ReactiveTestState, stimulus: string | null) => void) | null = null
    private onComplete: ((result: ReactiveResult) => void) | null = null
    private stimulusTimeout: number | null = null
    private overlayElement: HTMLDivElement | null = null

    constructor(config: Partial<ReactiveTestConfig> = {}) {
        this.config = {
            trials: config.trials ?? 10,
            sessionCode: config.sessionCode ?? 'ANON',
            minDelay: config.minDelay ?? 1000,
            maxDelay: config.maxDelay ?? 3000,
            participantId: config.participantId,
            participantCode: config.participantCode,
            participantAlias: config.participantAlias,
            participantGroup: config.participantGroup,
            participantAgeRange: config.participantAgeRange
        }
        this.state = this.getInitialState()
    }

    private getInitialState(): ReactiveTestState {
        return {
            isRunning: false,
            currentTrial: 0,
            reactionTimes: [],
            stimulusShown: false,
            stimulusTime: 0,
            stimulusDirection: null,
            correctResponses: 0,
            baselinePosition: null
        }
    }

    setUpdateCallback(callback: (state: ReactiveTestState, stimulus: string | null) => void): void {
        this.onUpdate = callback
    }

    setCompleteCallback(callback: (result: ReactiveResult) => void): void {
        this.onComplete = callback
    }

    // Create visual overlay on camera
    private createOverlay(): void {
        const cameraContainer = document.getElementById('cameraContainer')
        if (!cameraContainer) return

        this.overlayElement = document.createElement('div')
        this.overlayElement.className = 'reactive-overlay'
        this.overlayElement.innerHTML = `
      <div class="reactive-arrow reactive-arrow--left" id="arrowLeft">⬅️</div>
      <div class="reactive-arrow reactive-arrow--right" id="arrowRight">➡️</div>
      <div class="reactive-arrow reactive-arrow--up" id="arrowUp">⬆️</div>
      <div class="reactive-countdown" id="reactiveCountdown">PREPÁRATE</div>
    `
        cameraContainer.appendChild(this.overlayElement)
    }

    private removeOverlay(): void {
        this.overlayElement?.remove()
        this.overlayElement = null
    }

    private showArrow(direction: 'left' | 'right' | 'up'): void {
        const countdown = document.getElementById('reactiveCountdown')
        const arrows = {
            left: document.getElementById('arrowLeft'),
            right: document.getElementById('arrowRight'),
            up: document.getElementById('arrowUp')
        }

        // Hide countdown
        if (countdown) countdown.style.display = 'none'

        // Hide all arrows first
        Object.values(arrows).forEach(a => {
            if (a) a.classList.remove('active')
        })

        // Show the correct arrow
        const arrow = arrows[direction]
        if (arrow) {
            arrow.classList.add('active')
        }
    }

    private hideArrows(): void {
        const countdown = document.getElementById('reactiveCountdown')
        const arrows = document.querySelectorAll('.reactive-arrow')

        arrows.forEach(a => a.classList.remove('active'))

        if (countdown) {
            countdown.style.display = 'flex'
            countdown.textContent = '✓'
            countdown.style.color = '#4ade80'
        }
    }

    private showWaiting(): void {
        const countdown = document.getElementById('reactiveCountdown')
        const arrows = document.querySelectorAll('.reactive-arrow')

        arrows.forEach(a => a.classList.remove('active'))

        if (countdown) {
            countdown.style.display = 'flex'
            countdown.textContent = `${this.state.currentTrial + 1}/${this.config.trials}`
            countdown.style.color = '#3ddad7'
        }
    }

    start(): void {
        this.state = this.getInitialState()
        this.state.isRunning = true
        this.createOverlay()
        this.scheduleNextStimulus()
    }

    stop(): void {
        this.state.isRunning = false
        this.removeOverlay()

        if (this.stimulusTimeout) {
            clearTimeout(this.stimulusTimeout)
            this.stimulusTimeout = null
        }

        const result = this.calculateResult()
        saveResult(result)

        if (this.onComplete) {
            this.onComplete(result)
        }
    }

    private scheduleNextStimulus(): void {
        if (!this.state.isRunning || this.state.currentTrial >= this.config.trials) {
            this.stop()
            return
        }

        // Random delay before showing stimulus
        const delay = this.config.minDelay + Math.random() * (this.config.maxDelay - this.config.minDelay)

        this.showWaiting()

        if (this.onUpdate) {
            this.onUpdate(this.state, null)
        }

        this.stimulusTimeout = window.setTimeout(() => {
            this.showStimulus()
        }, delay)
    }

    private showStimulus(): void {
        const directions: Array<'left' | 'right' | 'up'> = ['left', 'right', 'up']
        this.state.stimulusDirection = directions[Math.floor(Math.random() * directions.length)]
        this.state.stimulusShown = true
        this.state.stimulusTime = performance.now()
        this.state.baselinePosition = null

        // Show visual arrow on camera
        this.showArrow(this.state.stimulusDirection)

        const stimulusText = {
            left: '⬅️ ¡IZQUIERDA!',
            right: '➡️ ¡DERECHA!',
            up: '⬆️ ¡ARRIBA!'
        }[this.state.stimulusDirection]

        if (this.onUpdate) {
            this.onUpdate(this.state, stimulusText)
        }
    }

    processPoseFrame(frame: PoseFrame): void {
        if (!this.state.isRunning || !frame.landmarks) return

        const cog = PoseDetector.calculateCenterOfGravity(frame.landmarks)
        if (!cog) return

        // Store baseline when stimulus is first shown
        if (this.state.stimulusShown && !this.state.baselinePosition) {
            this.state.baselinePosition = { x: cog.x, y: cog.y }
            return
        }

        // Detect movement in response to stimulus
        if (this.state.stimulusShown && this.state.baselinePosition) {
            const dx = cog.x - this.state.baselinePosition.x
            const dy = this.state.baselinePosition.y - cog.y // Inverted Y

            const threshold = 0.05
            let detectedDirection: 'left' | 'right' | 'up' | null = null

            if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) {
                if (Math.abs(dx) > Math.abs(dy)) {
                    detectedDirection = dx < 0 ? 'left' : 'right'
                } else if (dy > threshold) {
                    detectedDirection = 'up'
                }
            }

            if (detectedDirection) {
                const reactionTime = frame.timestamp - this.state.stimulusTime
                this.state.reactionTimes.push(reactionTime)

                if (detectedDirection === this.state.stimulusDirection) {
                    this.state.correctResponses++
                }

                this.state.currentTrial++
                this.state.stimulusShown = false
                this.state.stimulusDirection = null

                // Visual feedback
                this.hideArrows()

                // Next trial
                setTimeout(() => this.scheduleNextStimulus(), 800)
            }
        }
    }

    private calculateResult(): ReactiveResult {
        const times = this.state.reactionTimes
        const avg = times.length > 0 ? times.reduce((a, b) => a + b, 0) / times.length : 0
        const min = times.length > 0 ? Math.min(...times) : 0
        const max = times.length > 0 ? Math.max(...times) : 0

        // Score: faster reaction = higher score
        let score = 10
        if (avg > 300) score = Math.max(0, 10 - (avg - 300) / 120)

        return {
            id: generateResultId(),
            testType: 'reactive',
            sessionCode: this.config.sessionCode,
            participantId: this.config.participantId,
            participantCode: this.config.participantCode,
            participantAlias: this.config.participantAlias,
            participantGroup: this.config.participantGroup,
            participantAgeRange: this.config.participantAgeRange,
            timestamp: Date.now(),
            duration: 0,
            score: Math.round(score),
            metrics: {
                avgReactionTime: Math.round(avg),
                minReactionTime: Math.round(min),
                maxReactionTime: Math.round(max),
                correctResponses: this.state.correctResponses,
                totalTrials: this.state.currentTrial
            },
            notes: `Tiempo medio: ${Math.round(avg)}ms, ${this.state.correctResponses}/${this.state.currentTrial} correctas`
        }
    }

    isRunning(): boolean {
        return this.state.isRunning
    }
}
