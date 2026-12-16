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

// Lanzador del Salto Lateral (coordinación óculo-podal)
import { SideHopTest } from '../tests/side-hop'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    // La estatura habilita el umbral en cm reales y la amplitud calibrada
    const test = new SideHopTest({ duration: 30, ...ctx.identity, heightCm: ctx.participantHeightCm })
    ctx.setCurrentTest(test)

    test.setUpdateCallback((state, time) => {
        ctx.updateStatus(`
            <strong>🏃 Salto Lateral en curso</strong><br>
            ⏱️ Tiempo: ${Math.ceil(time)}s<br>
            ↔️ Saltos: ${state.totalJumps}<br>
            ⬅️ Izquierda: ${state.leftJumps} | ➡️ Derecha: ${state.rightJumps}
        `)
    })

    test.setCompleteCallback((result) => {
        ctx.updateStatus(`
            <strong>🏃 Salto Lateral - Completado</strong><br>
            🏆 Puntuación: ${result.score}/10<br>
            ↔️ Total saltos: ${result.metrics.totalJumps}<br>
            ⚡ Tiempo medio: ${result.metrics.avgJumpTime}ms
        `)
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
    ctx.updateStatus('🏃 <strong>Salto Lateral iniciado</strong><br>¡Salta de lado a lado cruzando la línea central!')
}
