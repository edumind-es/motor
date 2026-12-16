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

// Lanzador del Test de Propiocepción (conciencia corporal)
import { ProprioceptionTest } from '../tests/proprioception'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new ProprioceptionTest(ctx.identity, 5)
    ctx.setCurrentTest(test)

    test.setOnPhaseChange((phase, targetPose) => {
        const phaseContent: Record<string, string> = {
            show: `👀 Observa la posición objetivo<br>Izq: ${targetPose?.leftArmAngle}° | Der: ${targetPose?.rightArmAngle}°`,
            hide: '🙈 Cierra los ojos...',
            reproduce: '🧘 ¡Reproduce la posición!<br><button onclick="confirmProprioception()">✅ Confirmar</button>',
            complete: '✅ Completado'
        }
        ctx.updateStatus(`<strong>🧘 Propiocepción</strong><br>${phaseContent[phase]}`)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🧘 Propiocepción')
        ctx.refreshResults()
        ctx.finish()
    })

    ctx.setGlobalAction('confirmProprioception', () => test.confirmPose())

    test.start()
}
