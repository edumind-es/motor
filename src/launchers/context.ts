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

// ==========================================
// Ψmotor EDUmind - Contrato de lanzadores
// Cada test tiene un lanzador (src/launchers/<test>.ts) que recibe
// este contexto con los servicios del shell. Así la lógica de cada
// prueba vive junto a su test y main.ts queda como orquestador.
// ==========================================

import type { PoseFrame } from '../pose-detector'
import type { ResultIdentity, TestResult } from '../types'

// Interfaz mínima que el shell necesita de una prueba activa
export type ActiveTest = {
    stop?: () => void
    /** Detiene sin guardar resultado (cancelación del usuario) */
    cancel?: () => void
    processPoseFrame?: (frame: PoseFrame) => void
    processFrame?: (frame: PoseFrame) => void
    getCurrentTarget?: () => { x: number; y: number } | null
}

// Acciones globales que algunos tests exponen a botones inline
export type GlobalActionName = 'submitCognitiveResponse' | 'confirmProprioception' | 'submitRotation' | 'recordHarrisSide'

export interface LauncherContext {
    /** Identidad de sesión/participante para asociar el resultado */
    identity: ResultIdentity
    /** Estatura del participante en cm, si está registrada (calibración) */
    participantHeightCm?: number

    /** Registra la prueba activa en el shell (frames, calidad, parada) */
    setCurrentTest(test: ActiveTest): void
    /** Limpia estado runtime previo (llamar antes de crear el test) */
    clearRuntimeState(): void

    /** Pinta el panel de estado de la prueba (HTML confiable, no user input) */
    updateStatus(html: string): void
    /** Muestra el modal de resultado estándar */
    showResult(result: TestResult, title: string): void
    /** Refresca el listado de resultados */
    refreshResults(): void
    /** Cierra la prueba: progreso, batería y retorno al hub */
    finish(): void

    /** Canvas de overlay sobre el vídeo (puede no existir aún) */
    getOverlayCtx(): CanvasRenderingContext2D | null

    /** Registra el tap de ritmo (teclado espacio + touch); el shell lo retira al terminar */
    registerRhythmTap(onTap: () => void): void
    /** Publica una acción global usada por botones inline del panel de estado */
    setGlobalAction(name: GlobalActionName, fn: (...args: never[]) => void): void
}

export type TestLauncher = (ctx: LauncherContext) => void | Promise<void>
