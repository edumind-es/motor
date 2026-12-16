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

// Lanzador de Orientación Espacial (rotación mental)
import { SpatialOrientationTest } from '../tests/spatial-orientation'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new SpatialOrientationTest(ctx.identity, ['mental-rotation'])
    ctx.setCurrentTest(test)

    test.setOnRotationShow((original, rotated, options) => {
        const optionButtons = options.map(o =>
            `<button onclick="submitRotation(${o})" style="margin:5px;padding:10px;font-size:1.2em">${o}°</button>`
        ).join('')

        ctx.updateStatus(`
            <strong>🧭 Orientación Espacial</strong><br>
            <div style="font-size:1.5em">Figura original: ${original}° → Rotada: ${rotated}°</div>
            <div style="margin-top:10px">¿Cuántos grados de rotación?</div>
            <div>${optionButtons}</div>
        `)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🧭 Orientación Espacial')
        ctx.refreshResults()
        ctx.finish()
    })

    ctx.setGlobalAction('submitRotation', (degrees: number) => test.submitRotationAnswer(degrees))

    void test.start()
}
