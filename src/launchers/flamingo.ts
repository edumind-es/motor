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

// Lanzador del Test de Flamenco (equilibrio estático)
import { FlamingoTest } from '../tests/flamingo'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new FlamingoTest({ duration: 60, ...ctx.identity })
    ctx.setCurrentTest(test)

    test.setUpdateCallback((state, time) => {
        ctx.updateStatus(`
            <strong>🦩 Test Flamenco en curso</strong><br>
            ⏱️ Tiempo restante: ${Math.ceil(time)}s<br>
            📉 Pérdidas de equilibrio: ${state.balanceLosses}<br>
            ${state.isBalanced ? '✅ A la pata coja' : '⚠️ Levanta un pie para empezar a contar'}
        `)
    })

    test.setCompleteCallback((result) => {
        if (result.valid === false) {
            ctx.updateStatus(`<strong>🦩 Test Flamenco - No válido</strong><br>⚠️ ${result.invalidReason}. Repite la prueba.`)
            ctx.refreshResults()
            ctx.finish()
            return
        }
        ctx.updateStatus(`
            <strong>🦩 Test Flamenco - Completado</strong><br>
            🏆 Puntuación: ${result.score}/10<br>
            📉 Total pérdidas: ${result.metrics.balanceLosses}<br>
            ⏱️ Mejor racha: ${(result.metrics.maxHoldTime / 1000).toFixed(1)}s
        `)
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
    ctx.updateStatus('🦩 <strong>Test Flamenco iniciado</strong><br>Ponte a la pata coja y mantén el equilibrio')
}
