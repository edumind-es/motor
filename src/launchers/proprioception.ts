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

// Figura de palo con los brazos en el ángulo objetivo. Se dibuja como un
// espejo: el brazo del lado izquierdo de la pantalla es el brazo izquierdo
// del participante. Así la postura se percibe, no se lee en grados.
function poseFigure(leftArmAngle: number, rightArmAngle: number): string {
    const arm = (angle: number, direction: -1 | 1) => {
        const rad = angle * Math.PI / 180
        const x = 60 + direction * 34 * Math.cos(rad)
        const y = 52 - 34 * Math.sin(rad)
        return `<line x1="60" y1="52" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />`
    }
    return `
        <svg viewBox="0 0 120 150" width="150" height="188" role="img" aria-label="Postura objetivo de los brazos"
             fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round">
            <circle cx="60" cy="26" r="13" />
            <line x1="60" y1="40" x2="60" y2="98" />
            <line x1="60" y1="98" x2="44" y2="142" />
            <line x1="60" y1="98" x2="76" y2="142" />
            ${arm(leftArmAngle, -1)}
            ${arm(rightArmAngle, 1)}
        </svg>`
}

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new ProprioceptionTest(ctx.identity, 5)
    ctx.setCurrentTest(test)

    test.setOnPhaseChange((phase, targetPose) => {
        const phaseContent: Record<string, string> = {
            show: `👀 Observa la postura y cópiala como en un espejo<br>${targetPose ? poseFigure(targetPose.leftArmAngle, targetPose.rightArmAngle) : ''}`,
            hide: '🙈 Cierra los ojos...',
            reproduce: '🧘 Con los ojos cerrados, ¡coloca los brazos igual!<br><button class="btn btn--small" onclick="confirmProprioception()">✅ Confirmar</button>',
            pause: '⏳ Siguiente postura...',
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
