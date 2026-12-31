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

// Lanzador del Test de Harris (lateralidad)
import { HarrisTest } from '../tests/harris'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new HarrisTest({ ...ctx.identity })
    ctx.setCurrentTest(test)

    test.setUpdateCallback((state, instruction) => {
        // El ojo no se puede detectar por cámara: lo marca siempre el docente.
        // En mano y pie los botones son la alternativa si la cámara no reacciona.
        const part = { hand: 'la mano', foot: 'el pie', eye: 'el ojo' }[state.currentPhase]
        const prompt = state.currentPhase === 'eye'
            ? 'Observa y marca el ojo que usa:'
            : `Se detecta solo; si no reacciona, marca ${part} que usa:`
        ctx.updateStatus(`
            <strong>🎯 Test Harris - Lateralidad</strong><br><br>${instruction}<br><br>
            <small>${prompt}</small><br>
            <button class="btn btn--small" onclick="recordHarrisSide('L')">⬅️ Izquierda</button>
            <button class="btn btn--small" onclick="recordHarrisSide('R')">Derecha ➡️</button>
        `)
    })
    ctx.setGlobalAction('recordHarrisSide', (side: 'L' | 'R') => test.recordManualResult(side))

    test.setCompleteCallback((result) => {
        const m = result.metrics
        const lateralidad = { L: 'Izquierda', R: 'Derecha', A: 'Ambidiestro' }
        ctx.updateStatus(`
            <strong>🎯 Test Harris - Completado</strong><br>
            ✋ Mano dominante: ${lateralidad[m.dominantHand as keyof typeof lateralidad]}<br>
            🦶 Pie dominante: ${lateralidad[m.dominantFoot as keyof typeof lateralidad]}<br>
            👁️ Ojo dominante: ${lateralidad[m.dominantEye as keyof typeof lateralidad]}<br>
            ${m.crossedLaterality ? '⚠️ Lateralidad cruzada detectada' : '✅ Lateralidad homogénea'}
        `)
        ctx.refreshResults()
        ctx.finish()
    })

    test.start()
}
