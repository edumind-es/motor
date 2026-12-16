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

// Lanzador de Coordinación Óculo-Manual
import { OculoManualTest } from '../tests/oculo-manual'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new OculoManualTest(ctx.identity, 15)
    ctx.setCurrentTest(test)

    test.setOnTargetShow((x, y) => {
        // Pinta el objetivo en el overlay del vídeo
        const overlayCtx = ctx.getOverlayCtx()
        if (overlayCtx) {
            const canvas = overlayCtx.canvas
            overlayCtx.fillStyle = 'rgba(255, 0, 0, 0.7)'
            overlayCtx.beginPath()
            overlayCtx.arc(x * canvas.width, y * canvas.height, 30, 0, Math.PI * 2)
            overlayCtx.fill()
        }
    })

    test.setOnHit((success, time) => {
        const progress = test.getProgress()
        ctx.updateStatus(`<strong>👁️ Coordinación Óculo-Manual</strong><br>${success ? '✅' : '❌'} ${Math.round(time)}ms<br>Objetivos: ${progress.current}/${progress.total}`)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '👁️ Coordinación Óculo-Manual')
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
}
