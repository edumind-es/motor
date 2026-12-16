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
// Ψmotor EDUmind - Rhythm & Timing Test
// Sensorimotor Synchronization Assessment
// ==========================================

import type { ResultIdentity, TestResult } from '../types'
import { saveResult } from '../storage'

export interface RhythmMetrics {
    meanAsynchrony: number        // Average tap-beat difference (ms)
    asynchronyVariability: number // Standard deviation
    synchronizationAccuracy: number // % taps within threshold
    anticipationRatio: number     // % of early taps
    driftRate: number             // Tendency to speed up/slow down
    bestTempo: number             // BPM with best performance
}

interface TapRecord {
    tapTime: number      // When user tapped
    beatTime: number     // When beat occurred
    asynchrony: number   // Difference in ms
    tempo: number
}

export class RhythmTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private tempos: number[]
    private beatsPerTempo: number
    private currentTempoIndex = 0

    // Beat tracking
    private tapRecords: TapRecord[] = []
    private beatTimes: number[] = []
    private lastBeatTime = 0
    private beatInterval = 0
    private currentBeat = 0
    private isListening = false  // Listen-only phase
    private isSyncing = false    // Sync phase

    // Audio
    private audioContext: AudioContext | null = null

    // Callbacks
    private onBeat?: (beatNumber: number, isSyncPhase: boolean) => void
    private onTap?: (asynchrony: number) => void
    private onTempoChange?: (tempo: number, isListening: boolean) => void
    private onComplete?: (result: TestResult) => void

    constructor(
        identityOrSessionCode: ResultIdentity | string,
        tempos: number[] = [60, 90, 120],
        beatsPerTempo = 16
    ) {
        this.identity = typeof identityOrSessionCode === 'string'
            ? { sessionCode: identityOrSessionCode }
            : identityOrSessionCode
        this.tempos = tempos
        this.beatsPerTempo = beatsPerTempo
    }

    setOnBeat(callback: (beatNumber: number, isSyncPhase: boolean) => void) {
        this.onBeat = callback
    }

    setOnTap(callback: (asynchrony: number) => void) {
        this.onTap = callback
    }

    setOnTempoChange(callback: (tempo: number, isListening: boolean) => void) {
        this.onTempoChange = callback
    }

    setOnComplete(callback: (result: TestResult) => void) {
        this.onComplete = callback
    }

    async start() {
        this.isRunning = true
        this.startTime = performance.now()
        this.currentTempoIndex = 0
        this.tapRecords = []

        // Initialize Web Audio
        this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()

        // Start with first tempo
        this.startTempo(this.tempos[0])
    }

    stop() {
        this.isRunning = false
        this.audioContext?.close()
        this.audioContext = null
    }

    private startTempo(tempo: number) {
        this.beatInterval = 60000 / tempo  // ms between beats
        this.currentBeat = 0
        this.beatTimes = []
        this.lastBeatTime = 0

        // Listen phase first (4 beats)
        this.isListening = true
        this.isSyncing = false
        this.onTempoChange?.(tempo, true)

        this.scheduleBeat()
    }

    private scheduleBeat() {
        if (!this.isRunning || !this.audioContext) return

        const currentTempo = this.tempos[this.currentTempoIndex]
        const now = performance.now()

        // Schedule beat
        if (this.lastBeatTime === 0) {
            this.lastBeatTime = now
        }

        const nextBeatTime = this.lastBeatTime + this.beatInterval
        const delay = Math.max(0, nextBeatTime - now)

        setTimeout(() => {
            if (!this.isRunning) return

            this.currentBeat++
            this.lastBeatTime = nextBeatTime
            this.beatTimes.push(nextBeatTime)

            // Play click sound
            this.playClick()

            // Notify UI
            this.onBeat?.(this.currentBeat, this.isSyncing)

            // Check phase transitions
            if (this.isListening && this.currentBeat >= 4) {
                // Switch to sync phase
                this.isListening = false
                this.isSyncing = true
                this.currentBeat = 0
                this.onTempoChange?.(currentTempo, false)
            } else if (this.isSyncing && this.currentBeat >= this.beatsPerTempo) {
                // Move to next tempo
                this.currentTempoIndex++

                if (this.currentTempoIndex < this.tempos.length) {
                    // Brief pause then next tempo
                    setTimeout(() => {
                        this.startTempo(this.tempos[this.currentTempoIndex])
                    }, 1500)
                } else {
                    // All tempos complete
                    this.complete()
                }
                return
            }

            // Schedule next beat
            this.scheduleBeat()
        }, delay)
    }

    private playClick() {
        if (!this.audioContext) return

        const oscillator = this.audioContext.createOscillator()
        const gainNode = this.audioContext.createGain()

        oscillator.connect(gainNode)
        gainNode.connect(this.audioContext.destination)

        oscillator.frequency.value = 800  // Hz
        oscillator.type = 'sine'

        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.05)

        oscillator.start(this.audioContext.currentTime)
        oscillator.stop(this.audioContext.currentTime + 0.05)
    }

    /**
     * Called when user taps (spacebar, touch, etc.)
     */
    recordTap() {
        if (!this.isRunning || !this.isSyncing) return

        const tapTime = performance.now()

        // Find nearest beat
        if (this.beatTimes.length === 0) return

        const lastBeat = this.beatTimes[this.beatTimes.length - 1]
        let asynchrony = tapTime - lastBeat

        // Check if closer to next beat
        const nextBeatExpected = lastBeat + this.beatInterval
        const distToNext = nextBeatExpected - tapTime

        if (Math.abs(distToNext) < Math.abs(asynchrony)) {
            // Anticipating next beat
            asynchrony = -distToNext
        }

        const record: TapRecord = {
            tapTime,
            beatTime: lastBeat,
            asynchrony,
            tempo: this.tempos[this.currentTempoIndex]
        }

        this.tapRecords.push(record)
        this.onTap?.(asynchrony)
    }

    private complete() {
        this.isRunning = false
        this.audioContext?.close()
        this.audioContext = null

        const metrics = this.calculateMetrics()
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'rhythm' as any,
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
                meanAsynchrony: Math.round(metrics.meanAsynchrony),
                asynchronyVariability: Math.round(metrics.asynchronyVariability),
                synchronizationAccuracy: Math.round(metrics.synchronizationAccuracy),
                anticipationRatio: Math.round(metrics.anticipationRatio),
                driftRate: Math.round(metrics.driftRate * 10) / 10,
                bestTempo: metrics.bestTempo
            }
        }

        saveResult(result)
        this.onComplete?.(result)
    }

    private calculateMetrics(): RhythmMetrics {
        const metrics: RhythmMetrics = {
            meanAsynchrony: 0,
            asynchronyVariability: 0,
            synchronizationAccuracy: 0,
            anticipationRatio: 0,
            driftRate: 0,
            bestTempo: this.tempos[0]
        }

        if (this.tapRecords.length === 0) return metrics

        const asyncs = this.tapRecords.map(r => r.asynchrony)

        // Mean asynchrony
        metrics.meanAsynchrony = asyncs.reduce((a, b) => a + b, 0) / asyncs.length

        // Variability (standard deviation)
        const mean = metrics.meanAsynchrony
        const variance = asyncs.map(a => (a - mean) ** 2).reduce((a, b) => a + b, 0) / asyncs.length
        metrics.asynchronyVariability = Math.sqrt(variance)

        // Accuracy (% within 50ms threshold)
        const threshold = 50
        const accurate = asyncs.filter(a => Math.abs(a) < threshold).length
        metrics.synchronizationAccuracy = (accurate / asyncs.length) * 100

        // Anticipation ratio (negative asynchrony = early)
        const anticipations = asyncs.filter(a => a < 0).length
        metrics.anticipationRatio = (anticipations / asyncs.length) * 100

        // Drift rate (change over time)
        if (asyncs.length > 4) {
            const firstHalf = asyncs.slice(0, Math.floor(asyncs.length / 2))
            const secondHalf = asyncs.slice(Math.floor(asyncs.length / 2))
            const firstMean = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length
            const secondMean = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length
            metrics.driftRate = secondMean - firstMean
        }

        // Best tempo (lowest mean absolute asynchrony)
        const tempoScores = new Map<number, number>()
        for (const tempo of this.tempos) {
            const tempoTaps = this.tapRecords.filter(r => r.tempo === tempo)
            if (tempoTaps.length > 0) {
                const avgAbs = tempoTaps.map(t => Math.abs(t.asynchrony)).reduce((a, b) => a + b, 0) / tempoTaps.length
                tempoScores.set(tempo, avgAbs)
            }
        }

        let bestScore = Infinity
        for (const [tempo, score] of tempoScores) {
            if (score < bestScore) {
                bestScore = score
                metrics.bestTempo = tempo
            }
        }

        return metrics
    }

    private calculateScore(metrics: RhythmMetrics): number {
        // Score based on synchronization accuracy
        if (metrics.synchronizationAccuracy >= 90) return 10
        if (metrics.synchronizationAccuracy >= 80) return 9
        if (metrics.synchronizationAccuracy >= 70) return 8
        if (metrics.synchronizationAccuracy >= 60) return 7
        if (metrics.synchronizationAccuracy >= 50) return 6
        if (metrics.synchronizationAccuracy >= 40) return 5
        if (metrics.synchronizationAccuracy >= 30) return 4
        if (metrics.synchronizationAccuracy >= 20) return 3
        if (metrics.synchronizationAccuracy >= 10) return 2
        return 1
    }

    getCurrentTempo(): number {
        return this.tempos[this.currentTempoIndex] || 0
    }

    isActive(): boolean {
        return this.isRunning
    }

    isSyncPhase(): boolean {
        return this.isSyncing
    }
}
