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

// Figura asimétrica (una «F») girada el ángulo indicado en sentido horario.
// Al no tener simetrías, cada giro produce una imagen distinta.
function rotationFigure(angle: number): string {
    return `
        <svg viewBox="0 0 100 100" width="110" height="110" role="img" aria-label="Figura"
             fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="square">
            <g transform="rotate(${angle} 50 50)">
                <line x1="38" y1="22" x2="38" y2="78" />
                <line x1="38" y1="22" x2="68" y2="22" />
                <line x1="38" y1="48" x2="58" y2="48" />
            </g>
        </svg>`
}

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new SpatialOrientationTest(ctx.identity, ['mental-rotation'])
    ctx.setCurrentTest(test)

    test.setOnRotationShow((original, rotated, options) => {
        // Giros nombrados como vueltas, no como grados: lo entiende el alumnado
        // de Primaria y obliga a rotar la figura mentalmente
        const turnLabels: Record<number, string> = {
            90: '↻ Un cuarto de vuelta a la derecha',
            180: '⟳ Media vuelta',
            270: '↺ Un cuarto de vuelta a la izquierda'
        }
        const optionButtons = options.map(o =>
            `<button class="btn btn--small" onclick="submitRotation(${o})" style="margin:4px">${turnLabels[o] ?? `${o}°`}</button>`
        ).join('')

        ctx.updateStatus(`
            <strong>🧭 Orientación Espacial</strong><br>
            <div style="display:flex;justify-content:center;align-items:center;gap:1.5rem;margin:10px 0">
                <figure style="margin:0;text-align:center">${rotationFigure(original)}<figcaption>Antes</figcaption></figure>
                <span style="font-size:1.6em" aria-hidden="true">→</span>
                <figure style="margin:0;text-align:center">${rotationFigure(rotated)}<figcaption>Después</figcaption></figure>
            </div>
            <div>¿Cómo ha girado la figura?</div>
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
