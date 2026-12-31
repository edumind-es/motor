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
// Ψmotor EDUmind - Registro de tests
// Ficha única por prueba: metadatos + lanzador. Sustituye a los
// mapas repartidos por main.ts y los exportadores. Añadir un test
// nuevo = ficha aquí + módulo en tests/ + lanzador en launchers/.
// ==========================================

import type { TestLauncher } from './launchers/context'

export type Mundo = 'fisico' | 'mental' | 'interior'

export interface TestDefinition {
    id: string
    /** Nombre corto para el hub */
    name: string
    /** Nombre completo para informes y modales */
    displayName: string
    icon: string
    focus: string
    mundo: Mundo
    maxScore: number
    requiresCamera: boolean
    /** Posición de la zona en el mapa del hub (porcentaje) */
    hub: { x: number; y: number }
    buttonId: string
    /** Carga diferida del lanzador (code-splitting); ausente en flujos
     *  especiales como DAP, que se inicia por subida de imagen */
    loadLauncher?: () => Promise<{ launch: TestLauncher }>
}

export const TEST_REGISTRY: TestDefinition[] = [
    {
        id: 'flamingo', name: 'Flamenco', displayName: 'Equilibrio Flamenco', icon: '🦩',
        focus: 'Equilibrio', mundo: 'fisico', maxScore: 10, requiresCamera: true,
        hub: { x: 18, y: 16 }, buttonId: 'testFlamingo',
        loadLauncher: () => import('./launchers/flamingo')
    },
    {
        id: 'harris', name: 'Harris', displayName: 'Lateralidad Harris', icon: '🎯',
        focus: 'Lateralidad', mundo: 'interior', maxScore: 10, requiresCamera: true,
        hub: { x: 36, y: 8 }, buttonId: 'testHarris',
        loadLauncher: () => import('./launchers/harris')
    },
    {
        id: 'dap', name: 'DAP', displayName: 'Dibujo Figura Humana', icon: '✏️',
        focus: 'Dibujo', mundo: 'interior', maxScore: 15, requiresCamera: false,
        hub: { x: 56, y: 8 }, buttonId: 'testDAP'
        // Sin lanzador: el flujo DAP arranca con la subida de imagen
    },
    {
        id: 'side-hop', name: 'Salto Lateral', displayName: 'Salto Lateral', icon: '🏃',
        focus: 'Coordinación', mundo: 'fisico', maxScore: 10, requiresCamera: true,
        hub: { x: 76, y: 16 }, buttonId: 'testSideHop',
        loadLauncher: () => import('./launchers/side-hop')
    },
    {
        id: 'dribble', name: 'Botes', displayName: 'Botes de Balón', icon: '🏀',
        focus: 'Óculo-manual', mundo: 'fisico', maxScore: 10, requiresCamera: true,
        hub: { x: 88, y: 32 }, buttonId: 'testDribble',
        loadLauncher: () => import('./launchers/dribble')
    },
    {
        id: 'gait', name: 'Marcha', displayName: 'Análisis de Marcha', icon: '🚶',
        focus: 'Patrón motor', mundo: 'fisico', maxScore: 10, requiresCamera: true,
        hub: { x: 88, y: 50 }, buttonId: 'testGait',
        loadLauncher: () => import('./launchers/gait')
    },
    {
        id: 'vertical-jump', name: 'Salto Vertical', displayName: 'Salto Vertical', icon: '🦘',
        focus: 'Potencia', mundo: 'fisico', maxScore: 10, requiresCamera: true,
        hub: { x: 80, y: 68 }, buttonId: 'testVerticalJump',
        loadLauncher: () => import('./launchers/vertical-jump')
    },
    {
        id: 'rhythm', name: 'Ritmo', displayName: 'Ritmo y Sincronización', icon: '🥁',
        focus: 'Sincronización', mundo: 'mental', maxScore: 10, requiresCamera: false,
        hub: { x: 64, y: 82 }, buttonId: 'testRhythm',
        loadLauncher: () => import('./launchers/rhythm')
    },
    {
        id: 'oculo-manual', name: 'Óculo-Manual', displayName: 'Coordinación Óculo-Manual', icon: '👁️',
        focus: 'Precisión', mundo: 'fisico', maxScore: 10, requiresCamera: true,
        hub: { x: 44, y: 84 }, buttonId: 'testOculoManual',
        loadLauncher: () => import('./launchers/oculo-manual')
    },
    {
        id: 'motor-precision', name: 'Precisión Motora', displayName: 'Precisión Motora', icon: '🎯',
        focus: 'Control fino', mundo: 'fisico', maxScore: 10, requiresCamera: false,
        hub: { x: 24, y: 76 }, buttonId: 'testMotorPrecision',
        loadLauncher: () => import('./launchers/motor-precision')
    },
    {
        id: 'reactive', name: 'Reactivo', displayName: 'Agilidad Reactiva', icon: '⚡',
        focus: 'Reacción', mundo: 'mental', maxScore: 10, requiresCamera: true,
        hub: { x: 12, y: 60 }, buttonId: 'testReactive',
        loadLauncher: () => import('./launchers/reactive')
    },
    {
        id: 'dual-task', name: 'Tarea Dual', displayName: 'Tarea Dual', icon: '🧠',
        focus: 'Cog+Motor', mundo: 'mental', maxScore: 10, requiresCamera: true,
        hub: { x: 10, y: 44 }, buttonId: 'testDualTask',
        loadLauncher: () => import('./launchers/dual-task')
    },
    {
        id: 'proprioception', name: 'Propiocepción', displayName: 'Propiocepción', icon: '🧘',
        focus: 'Esquema corporal', mundo: 'interior', maxScore: 10, requiresCamera: true,
        hub: { x: 18, y: 28 }, buttonId: 'testProprioception',
        loadLauncher: () => import('./launchers/proprioception')
    },
    {
        id: 'spatial-orientation', name: 'Orientación', displayName: 'Orientación Espacial', icon: '🧭',
        focus: 'Espacial', mundo: 'mental', maxScore: 10, requiresCamera: false,
        hub: { x: 70, y: 30 }, buttonId: 'testSpatialOrientation',
        loadLauncher: () => import('./launchers/spatial-orientation')
    }
]

const BY_ID = new Map(TEST_REGISTRY.map(def => [def.id, def]))

export function getTestDefinition(testId: string): TestDefinition | null {
    return BY_ID.get(testId) ?? null
}

/** Nombre para informes; cae al id si el tipo no está registrado */
export function testDisplayName(testId: string): string {
    return BY_ID.get(testId)?.displayName ?? testId
}

/** Icono para listados; genérico si el tipo no está registrado */
export function testIcon(testId: string): string {
    return BY_ID.get(testId)?.icon ?? '📋'
}

/** Puntuación máxima del test (10 por defecto) */
export function testMaxScore(testId: string): number {
    return BY_ID.get(testId)?.maxScore ?? 10
}
