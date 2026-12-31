/*
 * Copyright (C) 2024-2026 EDUmind - Los Mundos Edufis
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

// Lanzador de Precisión Motora (control motor fino)
// Prueba táctil: dibuja su propio lienzo en el panel de estado y no usa cámara.
import { MotorPrecisionTest } from '../tests/motor-precision'
import type { PrecisionTask } from '../tests/motor-precision'
import type { Point } from '../precision-metrics'
import type { LauncherContext } from './context'

const TASK_TEXT: Record<PrecisionTask, string> = {
    tracing: '✏️ Repasa la línea de izquierda a derecha sin levantar el dedo',
    steadiness: '🎯 Apoya el dedo en el punto y mantenlo quieto 10 segundos',
    spiral: '🌀 Repasa la espiral desde el centro hacia fuera sin levantar el dedo'
}

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new MotorPrecisionTest(ctx.identity, ['tracing', 'steadiness', 'spiral'])
    ctx.setCurrentTest(test)

    let canvas: HTMLCanvasElement | null = null
    let size = 0
    let target: Point[] = []
    let task: PrecisionTask = 'tracing'

    const cssVar = (name: string, fallback: string) =>
        getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

    const draw = (userPath: Point[]) => {
        const g = canvas?.getContext('2d')
        if (!canvas || !g) return
        g.clearRect(0, 0, size, size)
        g.lineCap = 'round'
        g.lineJoin = 'round'

        // Modelo a seguir
        g.strokeStyle = cssVar('--lm-rule-strong', '#888')
        g.fillStyle = cssVar('--lm-rule-strong', '#888')
        if (task === 'steadiness') {
            g.beginPath()
            g.arc(target[0].x, target[0].y, size * 0.04, 0, Math.PI * 2)
            g.fill()
        } else {
            g.lineWidth = size * 0.03
            g.beginPath()
            target.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)))
            g.stroke()
            // Punto de inicio
            g.beginPath()
            g.arc(target[0].x, target[0].y, size * 0.03, 0, Math.PI * 2)
            g.fill()
        }

        // Trazo del participante
        if (userPath.length > 0) {
            g.strokeStyle = cssVar('--accent-primary', '#3f7d99')
            g.lineWidth = size * 0.012
            g.beginPath()
            userPath.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)))
            g.stroke()
        }
    }

    test.setOnTaskStart((nextTask, targetPath) => {
        task = nextTask
        target = targetPath
        const label = document.getElementById('precisionTask')
        if (label) label.textContent = TASK_TEXT[nextTask]
        draw([])
    })
    test.setOnDrawingUpdate(draw)
    test.setOnHoldProgress((remainingMs) => {
        const label = document.getElementById('precisionTask')
        if (label) label.textContent = `🎯 Mantén el dedo quieto… ${Math.ceil(remainingMs / 1000)} s`
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🎯 Precisión Motora')
        ctx.refreshResults()
        ctx.finish()
    })

    ctx.updateStatus(`
        <strong>🎯 Precisión Motora</strong>
        <p id="precisionTask" aria-live="polite"></p>
        <canvas id="precisionCanvas" class="precision-canvas" aria-label="Lienzo para dibujar con el dedo"></canvas>
    `)

    canvas = document.getElementById('precisionCanvas') as HTMLCanvasElement | null
    if (!canvas) return

    // Lienzo cuadrado nítido en pantallas de alta densidad
    size = Math.round(canvas.getBoundingClientRect().width) || 320
    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    canvas.getContext('2d')?.scale(dpr, dpr)
    test.setCanvasSize(size)

    // Pointer Events: dedo, lápiz táctil y ratón con el mismo código
    const position = (e: PointerEvent) => {
        const rect = canvas!.getBoundingClientRect()
        return { x: (e.clientX - rect.left) * size / rect.width, y: (e.clientY - rect.top) * size / rect.height }
    }
    canvas.addEventListener('pointerdown', (e) => {
        canvas!.setPointerCapture(e.pointerId)
        const p = position(e)
        test.handleTouchStart(p.x, p.y)
    })
    canvas.addEventListener('pointermove', (e) => {
        const p = position(e)
        test.handleTouchMove(p.x, p.y)
    })
    canvas.addEventListener('pointerup', () => test.handleTouchEnd())
    canvas.addEventListener('pointercancel', () => test.handleTouchEnd())

    test.start()
}
