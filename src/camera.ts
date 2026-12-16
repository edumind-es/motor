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
// Ψmotor EDUmind - Camera Manager
// Adapted from motion_v1 for pose detection
// ==========================================

export type CameraFacing = 'user' | 'environment' | 'any'

export interface CameraDevice {
    deviceId: string
    label: string
    facing: CameraFacing
}

export class CameraManager {
    private videoEl: HTMLVideoElement
    private stream: MediaStream | null = null
    private currentDeviceId: string | undefined
    private currentFacing: CameraFacing = 'any'

    constructor(videoEl: HTMLVideoElement) {
        this.videoEl = videoEl
    }

    /**
     * Start camera with specific device ID
     */
    async start(deviceId?: string): Promise<boolean> {
        this.stop()

        // Lower resolution for real-time pose detection (saves battery)
        const constraints: MediaStreamConstraints = {
            video: {
                deviceId: deviceId ? { exact: deviceId } : undefined,
                facingMode: deviceId ? undefined : { ideal: 'environment' }, // Back camera for biomechanics
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 30 }
            },
            audio: false
        }

        try {
            this.stream = await navigator.mediaDevices.getUserMedia(constraints)
            this.videoEl.srcObject = this.stream
            await this.videoEl.play()
            this.currentDeviceId = deviceId
            return true
        } catch (error) {
            console.warn('Error starting camera, trying fallback:', error)
            // Fallback: any available camera
            try {
                this.stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
                this.videoEl.srcObject = this.stream
                await this.videoEl.play()
                return true
            } catch (fallbackError) {
                console.error('Fatal error starting camera:', fallbackError)
                return false
            }
        }
    }

    /**
     * Start camera with specific facing mode
     * Uses 'exact' constraint first for reliable mobile camera switching,
     * with fallback to 'ideal' and then 'any' camera
     */
    async startWithFacingMode(facing: CameraFacing): Promise<boolean> {
        this.stop()
        this.currentFacing = facing

        // Helper to setup stream after successful getUserMedia
        const setupStream = async (stream: MediaStream): Promise<boolean> => {
            this.stream = stream
            this.videoEl.srcObject = stream
            await this.videoEl.play()

            const track = stream.getVideoTracks()[0]
            if (track) {
                const settings = track.getSettings()
                this.currentDeviceId = settings.deviceId
            }
            return true
        }

        // Base video constraints
        const videoBase = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }

        // For 'any' mode, just use basic constraints
        if (facing === 'any') {
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: videoBase, audio: false })
                return await setupStream(stream)
            } catch (error) {
                console.error('Fatal error starting camera:', error)
                return false
            }
        }

        // Strategy 1: Try with 'exact' facingMode (forces the specific camera)
        try {
            const exactConstraints: MediaStreamConstraints = {
                video: { ...videoBase, facingMode: { exact: facing } },
                audio: false
            }
            const stream = await navigator.mediaDevices.getUserMedia(exactConstraints)
            console.log(`Camera started with exact ${facing} mode`)
            return await setupStream(stream)
        } catch (exactError) {
            console.warn(`Exact ${facing} camera not available, trying ideal:`, exactError)
        }

        // Strategy 2: Fallback to 'ideal' facingMode (preference, may be ignored)
        try {
            const idealConstraints: MediaStreamConstraints = {
                video: { ...videoBase, facingMode: { ideal: facing } },
                audio: false
            }
            const stream = await navigator.mediaDevices.getUserMedia(idealConstraints)
            console.log(`Camera started with ideal ${facing} mode`)
            return await setupStream(stream)
        } catch (idealError) {
            console.warn(`Ideal ${facing} camera failed, trying any camera:`, idealError)
        }

        // Strategy 3: Last resort - any available camera
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
            console.log('Camera started with fallback (any camera)')
            return await setupStream(stream)
        } catch (fallbackError) {
            console.error('Fatal error starting camera:', fallbackError)
            return false
        }
    }


    stop(): void {
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop())
            this.stream = null
        }
        this.videoEl.srcObject = null
    }

    /**
     * Get all video input devices with readable labels
     */
    async getDevices(): Promise<CameraDevice[]> {
        if (!navigator.mediaDevices?.enumerateDevices) return []

        // First request permission to get labels
        try {
            const tempStream = await navigator.mediaDevices.getUserMedia({ video: true })
            tempStream.getTracks().forEach(t => t.stop())
        } catch { /* ignore */ }

        const devices = await navigator.mediaDevices.enumerateDevices()
        const videoDevices = devices.filter(d => d.kind === 'videoinput')

        return videoDevices.map((d, index) => {
            let label = d.label || `Cámara ${index + 1}`
            let facing: CameraFacing = 'any'

            // Try to detect facing from label
            const labelLower = label.toLowerCase()
            if (labelLower.includes('front') || labelLower.includes('user') ||
                labelLower.includes('facetime') || labelLower.includes('selfie') ||
                labelLower.includes('delantera') || labelLower.includes('frontal')) {
                facing = 'user'
                label = `📱 ${label} (Frontal)`
            } else if (labelLower.includes('back') || labelLower.includes('rear') ||
                labelLower.includes('environment') || labelLower.includes('trasera') ||
                labelLower.includes('principal')) {
                facing = 'environment'
                label = `📷 ${label} (Trasera)`
            } else if (labelLower.includes('webcam') || labelLower.includes('usb') ||
                labelLower.includes('external') || labelLower.includes('logitech') ||
                labelLower.includes('microsoft')) {
                label = `🎥 ${label} (Externa)`
            }

            return {
                deviceId: d.deviceId,
                label,
                facing
            }
        })
    }

    /**
     * Get raw device list
     */
    async getRawDevices(): Promise<MediaDeviceInfo[]> {
        if (!navigator.mediaDevices?.enumerateDevices) return []
        const devices = await navigator.mediaDevices.enumerateDevices()
        return devices.filter(d => d.kind === 'videoinput')
    }

    getVideoElement(): HTMLVideoElement {
        return this.videoEl
    }

    isReady(): boolean {
        return this.videoEl.readyState >= 2 && this.videoEl.videoWidth > 0
    }

    getDimensions(): { width: number; height: number } {
        return {
            width: this.videoEl.videoWidth,
            height: this.videoEl.videoHeight
        }
    }

    getCurrentDeviceId(): string | undefined {
        return this.currentDeviceId
    }

    getCurrentFacing(): CameraFacing {
        return this.currentFacing
    }

    // Switch between front and back camera
    async toggleFacingMode(): Promise<boolean> {
        const newFacing = this.currentFacing === 'user' ? 'environment' : 'user'
        return this.startWithFacingMode(newFacing)
    }

    // Capture current frame as ImageData for analysis
    captureFrame(): ImageData | null {
        if (!this.isReady()) return null

        const canvas = document.createElement('canvas')
        canvas.width = this.videoEl.videoWidth
        canvas.height = this.videoEl.videoHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return null

        ctx.drawImage(this.videoEl, 0, 0)
        return ctx.getImageData(0, 0, canvas.width, canvas.height)
    }

    // Capture as Blob (for drawing analysis)
    async captureAsBlob(): Promise<Blob | null> {
        if (!this.isReady()) return null

        const canvas = document.createElement('canvas')
        canvas.width = this.videoEl.videoWidth
        canvas.height = this.videoEl.videoHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return null

        ctx.drawImage(this.videoEl, 0, 0)

        return new Promise(resolve => {
            canvas.toBlob(blob => resolve(blob), 'image/png', 0.92)
        })
    }
}

