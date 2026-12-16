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

// Lanzador del Salto Vertical
import { VerticalJumpTest } from '../tests/vertical-jump'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    // La estatura del participante habilita las medidas en cm
    const test = new VerticalJumpTest(ctx.identity, 3, 60, ctx.participantHeightCm)
    ctx.setCurrentTest(test)

    test.setOnUpdate((status, jumpCount) => {
        ctx.updateStatus(`
            <strong>🦘 Salto Vertical</strong><br>
            ${status}<br>
            🏃 Saltos: ${jumpCount}/3
        `)
    })

    test.setOnJump((height) => {
        ctx.updateStatus(`<strong>🦘 ¡Salto detectado!</strong><br>Altura: ${Math.round(height)}%`)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🦘 Salto Vertical')
        ctx.refreshResults()
        ctx.finish()
    })

    void test.start()
}
