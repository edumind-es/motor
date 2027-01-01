/*
 * Copyright (C) 2024-2025 EDUmind - Los Mundos Edufis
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
// Ψmotor EDUmind - Prueba del dibujo: aviso y limpieza de «edad mental»
// La prueba del dibujo es orientativa: el análisis solo mide cómo se
// reparte el trazo en la imagen. No reconoce las partes del dibujo y
// no calcula ninguna «edad mental».
// Módulo sin dependencias para poder probarlo con node:test.
// ==========================================

/** Aviso que se muestra antes de empezar la prueba y junto al resultado */
export const DAP_AVISO =
    'Prueba orientativa, no diagnóstica. El análisis solo mide cómo se reparte el trazo en la imagen: ' +
    'no reconoce las partes del dibujo. No debe usarse para valorar a ningún alumno o alumna.'

/** Versión corta del aviso para el pie del PDF */
export const DAP_AVISO_PDF =
    'Dibujo de figura humana: puntuación orientativa (solo mide el reparto del trazo). No sirve para valorar a un alumno.'

/** Nota que acompaña al resultado en el PDF y en el CSV (cabe en la columna del PDF) */
export const DAP_NOTA = 'Orientativo, no diagnóstico'

/** Rótulo de la puntuación del dibujo */
export const DAP_ROTULO_PUNTUACION = 'Puntuación orientativa'

// Clave de la métrica que guardaban las versiones anteriores
const CLAVE_EDAD_MENTAL = 'estimatedMentalAge'

interface ResultadoGuardado {
    testType: string
    metrics: Record<string, unknown>
    notes?: string
}

/**
 * Quita la «edad mental» de un resultado del dibujo guardado por una
 * versión anterior: elimina la métrica y sustituye la nota.
 * Devuelve una copia; no modifica lo guardado en el dispositivo.
 * Los resultados de otras pruebas se devuelven tal cual.
 */
export function sinEdadMental<T extends ResultadoGuardado>(result: T): T {
    if (result.testType !== 'dap') return result

    const tieneMetrica = CLAVE_EDAD_MENTAL in result.metrics
    const tieneNota = typeof result.notes === 'string' && /edad mental/i.test(result.notes)
    if (!tieneMetrica && !tieneNota) return result

    const metrics = { ...result.metrics }
    delete metrics[CLAVE_EDAD_MENTAL]

    return {
        ...result,
        metrics,
        notes: tieneNota ? DAP_NOTA : result.notes
    }
}
