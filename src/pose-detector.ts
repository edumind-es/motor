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
// Ψmotor EDUmind - Pose Detector
// MediaPipe Pose wrapper for psychomotor tests
// ==========================================

import { Pose, POSE_CONNECTIONS } from '@mediapipe/pose'
import type { Results } from '@mediapipe/pose'
import { drawConnectors, drawLandmarks } from '@mediapipe/drawing_utils'

export interface PoseFrame {
    landmarks: Results['poseLandmarks']
    worldLandmarks: Results['poseWorldLandmarks']
    /** Instante de captura del fotograma (ms, reloj de performance.now()) */
    timestamp: number
    /** Relación ancho/alto del vídeo: las x normalizadas valen `aspect` veces las y */
    aspect: number
}

export type PoseCallback = (frame: PoseFrame) => void

export class PoseDetector {
    private pose: Pose | null = null
    private callback: PoseCallback | null = null
    private isRunning = false
    private animationFrameId: number | null = null
    // Datos del fotograma enviado a inferencia: el resultado llega después,
    // así que la marca de tiempo se toma al capturar y no al terminar
    private pendingTimestamp = 0
    private pendingAspect = 4 / 3

    async initialize(): Promise<void> {
        this.pose = new Pose({
            locateFile: (file) => {
                return `${import.meta.env.BASE_URL}mediapipe/pose/${file}`
            }
        })

        this.pose.setOptions({
            modelComplexity: 1,        // 0=lite, 1=full, 2=heavy
            smoothLandmarks: true,
            enableSegmentation: false,
            smoothSegmentation: false,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        })

        this.pose.onResults((results) => {
            if (this.callback && results.poseLandmarks) {
                this.callback({
                    landmarks: results.poseLandmarks,
                    worldLandmarks: results.poseWorldLandmarks,
                    timestamp: this.pendingTimestamp,
                    aspect: this.pendingAspect
                })
            }
        })

        // Initialize the model
        await this.pose.initialize()
    }

    setCallback(callback: PoseCallback): void {
        this.callback = callback
    }

    async processFrame(video: HTMLVideoElement): Promise<void> {
        if (!this.pose || !video.videoWidth) return
        this.pendingTimestamp = performance.now()
        this.pendingAspect = video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 4 / 3
        await this.pose.send({ image: video })
    }

    startLoop(video: HTMLVideoElement): void {
        if (this.isRunning) return
        this.isRunning = true

        const loop = async () => {
            if (!this.isRunning) return
            await this.processFrame(video)
            this.animationFrameId = requestAnimationFrame(loop)
        }

        loop()
    }

    stopLoop(): void {
        this.isRunning = false
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId)
            this.animationFrameId = null
        }
    }

    close(): void {
        this.stopLoop()
        if (this.pose) {
            this.pose.close()
            this.pose = null
        }
    }

    // Draw skeleton on canvas
    static drawSkeleton(
        ctx: CanvasRenderingContext2D,
        landmarks: Results['poseLandmarks'],
        _canvasWidth: number,
        _canvasHeight: number
    ): void {
        ctx.save()

        // Draw connections
        drawConnectors(ctx, landmarks, POSE_CONNECTIONS, {
            color: '#00FF00',
            lineWidth: 2
        })

        // Draw landmarks
        drawLandmarks(ctx, landmarks, {
            color: '#FF0000',
            lineWidth: 1,
            radius: 3
        })

        ctx.restore()
    }

    // ==================== UTILITY CALCULATIONS ====================

    /**
     * Calculate center of gravity from hip landmarks
     */
    static calculateCenterOfGravity(landmarks: Results['poseLandmarks']): { x: number; y: number } | null {
        if (!landmarks || landmarks.length < 24) return null

        // Hip landmarks: 23 (left hip), 24 (right hip)
        const leftHip = landmarks[23]
        const rightHip = landmarks[24]

        if (!leftHip || !rightHip) return null

        return {
            x: (leftHip.x + rightHip.x) / 2,
            y: (leftHip.y + rightHip.y) / 2
        }
    }
}
