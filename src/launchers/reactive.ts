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

// Lanzador del Test Reactivo (tiempo de reacción direccional)
import { ReactiveTest } from '../tests/reactive'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new ReactiveTest({ trials: 10, ...ctx.identity })
    ctx.setCurrentTest(test)

    test.setUpdateCallback((state, stimulus) => {
        const content = stimulus
            ? `<div style="font-size:3em;text-align:center;padding:20px">${stimulus}</div>`
            : `<strong>⚡ Test Reactivo</strong><br><br>Prepárate para el estímulo... (${state.currentTrial}/10)`
        ctx.updateStatus(content)
    })

    test.setCompleteCallback((result) => {
        if (result.valid === false) {
            ctx.updateStatus(`<strong>⚡ Test Reactivo - No válido</strong><br>⚠️ ${result.invalidReason}. Repite la prueba.`)
            ctx.refreshResults()
            ctx.finish()
            return
        }
        const m = result.metrics
        let valoracion = '⚡ Excelente'
        if (m.avgReactionTime > 400) valoracion = '✅ Bueno'
        if (m.avgReactionTime > 600) valoracion = '🔄 Mejorable'

        ctx.updateStatus(`
            <strong>⚡ Test Reactivo - Completado</strong><br>
            🏆 Puntuación: ${result.score}/10<br>
            ⏱️ Tiempo medio: ${m.avgReactionTime}ms ${valoracion}<br>
            🎯 Aciertos: ${m.correctResponses}/${m.totalTrials}<br>
            📉 Mejor: ${m.minReactionTime}ms | Peor: ${m.maxReactionTime}ms
        `)
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
    ctx.updateStatus('⚡ <strong>Test Reactivo iniciado</strong><br>¡Muévete en la dirección que aparezca!')
}
