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
import { MotorPrecisionTest } from '../tests/motor-precision'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new MotorPrecisionTest(ctx.identity, ['tracing', 'steadiness', 'spiral'])
    ctx.setCurrentTest(test)

    test.setOnTaskStart((task) => {
        const taskNames: Record<string, string> = {
            tracing: '✏️ Trazado - Sigue la línea',
            steadiness: '🎯 Estabilidad - Mantén quieto',
            spiral: '🌀 Espiral - Dibuja hacia afuera'
        }
        ctx.updateStatus(`<strong>🎯 Precisión Motora</strong><br>${taskNames[task]}`)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🎯 Precisión Motora')
        ctx.refreshResults()
        ctx.finish()
    })

    // Nota: requiere entrada táctil sobre canvas propio
    ctx.updateStatus('<strong>🎯 Precisión Motora</strong><br>⚠️ Requiere pantalla táctil')
}
