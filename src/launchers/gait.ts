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

// Lanzador del Análisis de Marcha
import { GaitTest } from '../tests/gait'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new GaitTest(ctx.identity, 30, ctx.participantHeightCm)
    ctx.setCurrentTest(test)

    // Mensajes de fase (calibración estática → marcha)
    test.setOnStatusChange((status) => {
        ctx.updateStatus(`<strong>🚶 Análisis de Marcha</strong><br>${status}`)
    })

    test.setOnUpdate((metrics) => {
        ctx.updateStatus(`
            <strong>🚶 Análisis de Marcha</strong><br>
            🦶 Pasos: ${metrics.stepCount || 0}<br>
            ⏱️ Cadencia: ${metrics.cadence || 0} pasos/min
        `)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🚶 Análisis de Marcha')
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
    ctx.updateStatus('🚶 <strong>Análisis de Marcha iniciado</strong><br>Camina de forma natural frente a la cámara')
}
