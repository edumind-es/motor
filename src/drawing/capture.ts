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
// Ψmotor EDUmind - DAP Drawing Capture
// Captura de dibujos de figura humana
// ==========================================

export interface CapturedDrawing {
    id: string
    imageData: ImageData
    blob: Blob
    timestamp: number
    dimensions: { width: number; height: number }
}

export class DrawingCapture {
    private videoEl: HTMLVideoElement | null = null
    private canvasEl: HTMLCanvasElement
    private ctx: CanvasRenderingContext2D

    constructor() {
        this.canvasEl = document.createElement('canvas')
        this.ctx = this.canvasEl.getContext('2d')!
    }

    setVideoElement(video: HTMLVideoElement): void {
        this.videoEl = video
    }

    /**
     * Capture current video frame as a drawing
     */
    captureFromVideo(): CapturedDrawing | null {
        if (!this.videoEl || this.videoEl.readyState < 2) return null

        const width = this.videoEl.videoWidth
        const height = this.videoEl.videoHeight

        this.canvasEl.width = width
        this.canvasEl.height = height

        this.ctx.drawImage(this.videoEl, 0, 0, width, height)

        const imageData = this.ctx.getImageData(0, 0, width, height)

        return new Promise<CapturedDrawing>((resolve) => {
            this.canvasEl.toBlob((blob) => {
                if (!blob) return resolve(null as any)

                resolve({
                    id: `drawing_${Date.now()}`,
                    imageData,
                    blob,
                    timestamp: Date.now(),
                    dimensions: { width, height }
                })
            }, 'image/png')
        }) as any
    }

    /**
     * Capture from file input
     */
    async captureFromFile(file: File): Promise<CapturedDrawing | null> {
        return new Promise((resolve) => {
            const img = new Image()
            const url = URL.createObjectURL(file)

            img.onload = () => {
                this.canvasEl.width = img.width
                this.canvasEl.height = img.height
                this.ctx.drawImage(img, 0, 0)

                const imageData = this.ctx.getImageData(0, 0, img.width, img.height)

                this.canvasEl.toBlob((blob) => {
                    URL.revokeObjectURL(url)

                    if (!blob) {
                        resolve(null)
                        return
                    }

                    resolve({
                        id: `drawing_${Date.now()}`,
                        imageData,
                        blob,
                        timestamp: Date.now(),
                        dimensions: { width: img.width, height: img.height }
                    })
                }, 'image/png')
            }

            img.onerror = () => {
                URL.revokeObjectURL(url)
                resolve(null)
            }

            img.src = url
        })
    }

    /**
     * Pre-process image for analysis (grayscale, contrast enhancement)
     */
    preprocessForAnalysis(imageData: ImageData): ImageData {
        const data = new Uint8ClampedArray(imageData.data)

        for (let i = 0; i < data.length; i += 4) {
            // Convert to grayscale
            const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]

            // Simple thresholding for line detection
            const threshold = gray < 128 ? 0 : 255

            data[i] = threshold
            data[i + 1] = threshold
            data[i + 2] = threshold
        }

        return new ImageData(data, imageData.width, imageData.height)
    }
}
