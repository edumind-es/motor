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
import { computeRhythmMetrics, MIN_MATCHED_TAPS } from '../rhythm-metrics'
import type { BeatRecord, RhythmMetrics } from '../rhythm-metrics'
import { markInvalid } from '../validity'


export class RhythmTest {
    private identity: ResultIdentity
    private isRunning = false
    private startTime = 0
    private tempos: number[]
    private beatsPerTempo: number
    private currentTempoIndex = 0

    // Beat tracking
    private taps: number[] = []            // Instantes de cada toque (fase de sincronización)
    private syncBeats: BeatRecord[] = []   // Pulsos que había que seguir
    private timers = new Set<number>()     // Temporizadores pendientes (se cancelan en stop)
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
        this.taps = []
        this.syncBeats = []

        // Initialize Web Audio
        this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()

        // Start with first tempo
        this.startTempo(this.tempos[0])
    }

    stop() {
        this.isRunning = false
        this.timers.forEach(id => clearTimeout(id))
        this.timers.clear()
        this.audioContext?.close()
        this.audioContext = null
    }

    // setTimeout que queda registrado para poder cancelarlo al parar
    private later(fn: () => void, delayMs: number) {
        const id = window.setTimeout(() => {
            this.timers.delete(id)
            fn()
        }, delayMs)
        this.timers.add(id)
    }

    private startTempo(tempo: number) {
        this.beatInterval = 60000 / tempo  // ms between beats
        this.currentBeat = 0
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

        this.later(() => {
            if (!this.isRunning) return

            this.currentBeat++
            // La rejilla nominal evita que el retraso de un temporizador se acumule
            this.lastBeatTime = nextBeatTime

            // Instante en que el pulso SUENA de verdad: ahora + latencia de salida de audio
            if (this.isSyncing) {
                const ctx = this.audioContext
                const latencyMs = ctx ? ((ctx.outputLatency || 0) + (ctx.baseLatency || 0)) * 1000 : 0
                this.syncBeats.push({ time: performance.now() + latencyMs, tempo: currentTempo })
            }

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
                    this.later(() => {
                        this.startTempo(this.tempos[this.currentTempoIndex])
                    }, 1500)
                } else {
                    // Margen para que el toque del último pulso llegue a registrarse
                    this.later(() => this.complete(), 600)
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

        // Se guarda el instante; el emparejamiento con los pulsos se hace al final
        const tapTime = performance.now()
        this.taps.push(tapTime)

        const lastBeat = this.syncBeats[this.syncBeats.length - 1]
        if (lastBeat) {
            // Aviso inmediato aproximado: respecto al último pulso o al siguiente
            let asynchrony = tapTime - lastBeat.time
            if (asynchrony > this.beatInterval / 2) asynchrony -= this.beatInterval
            this.onTap?.(asynchrony)
        }
    }

    private complete() {
        const durationSec = (performance.now() - this.startTime) / 1000
        this.stop()

        const metrics = computeRhythmMetrics(this.syncBeats, this.taps)
        const score = this.calculateScore(metrics)

        const result: TestResult = {
            id: crypto.randomUUID(),
            testType: 'rhythm',
            sessionCode: this.identity.sessionCode,
            participantId: this.identity.participantId,
            participantCode: this.identity.participantCode,
            participantAlias: this.identity.participantAlias,
            participantGroup: this.identity.participantGroup,
            participantAgeRange: this.identity.participantAgeRange,
            timestamp: Date.now(),
            duration: Math.round(durationSec),
            score,
            metrics: {
                meanAsynchrony: Math.round(metrics.meanAsynchrony),
                asynchronyVariability: Math.round(metrics.asynchronyVariability),
                synchronizationAccuracy: Math.round(metrics.synchronizationAccuracy),
                anticipationRatio: Math.round(metrics.anticipationRatio),
                driftRate: Math.round(metrics.driftRate * 10) / 10,
                bestTempo: metrics.bestTempo,
                matchedTaps: metrics.matchedTaps,
                totalBeats: metrics.totalBeats
            }
        }

        if (metrics.matchedTaps < MIN_MATCHED_TAPS) {
            markInvalid(result, `solo ${metrics.matchedTaps === 1 ? '1 toque' : `${metrics.matchedTaps} toques`} sobre ${metrics.totalBeats} pulsos`)
        }

        saveResult(result)
        this.onComplete?.(result)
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
