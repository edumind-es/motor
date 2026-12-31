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

// Lanzador del Test de Tarea Dual (interferencia cognitivo-motora)
import { DualTaskTest } from '../tests/dual-task'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new DualTaskTest(ctx.identity, 20)
    ctx.setCurrentTest(test)

    test.setOnPhaseChange((phase) => {
        const phaseNames = {
            'motor-only': '🦩 Fase 1: Solo equilibrio',
            'cognitive-only': '🧮 Fase 2: Solo resta',
            'dual-task': '🧠 Fase 3: Equilibrio + Resta'
        }
        ctx.updateStatus(`<strong>🧠 Test de Tarea Dual</strong><br>${phaseNames[phase]}`)
    })

    test.setOnUpdate((_phase, status, cognitive) => {
        let content = `<strong>🧠 Test de Tarea Dual</strong><br>${status}`
        if (cognitive) {
            content += `<br><div style="font-size:2em;margin-top:10px">${cognitive.number} - 7 = ?</div>`
            content += `<input type="number" id="cognitiveInput" style="font-size:1.5em;width:100px;margin-top:10px" />`
            content += `<button onclick="submitCognitiveResponse()" style="margin-left:10px">Enviar</button>`
        }
        ctx.updateStatus(content)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🧠 Test de Tarea Dual')
        ctx.refreshResults()
        ctx.finish()
    })

    // Acción global para el botón inline de respuesta cognitiva
    ctx.setGlobalAction('submitCognitiveResponse', () => {
        const input = document.getElementById('cognitiveInput') as HTMLInputElement
        if (input?.value) {
            test.submitCognitiveResponse(parseInt(input.value))
            input.value = ''
        }
    })

    test.start()
}
