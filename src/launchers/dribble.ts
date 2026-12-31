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

// Lanzador del Test de Botes (velocidad manual bilateral)
import { DribbleTest } from '../tests/dribble'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new DribbleTest({ duration: 30, ...ctx.identity })
    ctx.setCurrentTest(test)

    test.setUpdateCallback((state, time, instruction) => {
        ctx.updateStatus(`
            <strong>🏀 Test de Botes</strong><br>
            ${instruction}<br>
            ⏱️ Tiempo: ${Math.ceil(time)}s<br>
            🏀 Botes: ${state.cycleCount}
        `)
    })

    test.setCompleteCallback((result) => {
        if (result.valid === false) {
            ctx.updateStatus(`<strong>🏀 Test de Botes - No válido</strong><br>⚠️ ${result.invalidReason}. Repite la prueba.`)
            ctx.refreshResults()
            ctx.finish()
            return
        }
        const m = result.metrics
        const ratio = m.ratio
        const asimetria = ratio === 0
            ? 'no calculable (una mano sin botes)'
            : `${ratio.toFixed(2)} ${ratio > 1.5 ? '(diferencia notable entre manos)' : '(manos equilibradas)'}`
        ctx.updateStatus(`
            <strong>🏀 Test de Botes - Completado</strong><br>
            🏆 Puntuación: ${result.score}/10<br>
            ✋ Mano derecha: ${m.rightCount === 1 ? '1 bote' : `${m.rightCount} botes`}<br>
            🤚 Mano izquierda: ${m.leftCount === 1 ? '1 bote' : `${m.leftCount} botes`}<br>
            📊 Asimetría: ${asimetria}
        `)
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
}
