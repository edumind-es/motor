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

// Lanzador del Test de Ritmo (sincronización sensoriomotora)
import { RhythmTest } from '../tests/rhythm'
import type { LauncherContext } from './context'

export function launch(ctx: LauncherContext): void {
    ctx.clearRuntimeState()
    const test = new RhythmTest(ctx.identity, [60, 90, 120], 16)
    ctx.setCurrentTest(test)

    test.setOnBeat((beatNum, isSyncing) => {
        const phase = isSyncing ? '🎵 ¡Toca al ritmo!' : '👂 Escucha...'
        ctx.updateStatus(`<strong>🥁 Test de Ritmo</strong><br>${phase}<br>Pulso: ${beatNum}`)
    })

    test.setOnTempoChange((tempo, isListening) => {
        ctx.updateStatus(`<strong>🥁 Test de Ritmo</strong><br>Tempo: ${tempo} BPM<br>${isListening ? '👂 Escucha primero...' : '🎵 ¡Ahora toca!'}`)
    })

    test.setOnComplete((result) => {
        ctx.showResult(result, '🥁 Test de Ritmo')
        ctx.refreshResults()
        ctx.finish()
    })

    // Tap con barra espaciadora o toque en pantalla
    ctx.registerRhythmTap(() => test.recordTap())

    test.start()
}
