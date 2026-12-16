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
// Ψmotor EDUmind - Etiquetas de métricas
// Nombres docentes en español para las claves internas de metrics.
// Compartido por el modal de resultados y las exportaciones.
// ==========================================

const METRIC_LABELS: Record<string, string> = {
    // Flamenco
    balanceLosses: 'Pérdidas de equilibrio',
    maxHoldTime: 'Mejor racha (ms)',
    oscillationIndex: 'Índice de oscilación',
    // Harris
    dominantHand: 'Mano dominante',
    dominantFoot: 'Pie dominante',
    dominantEye: 'Ojo dominante',
    crossedLaterality: 'Lateralidad cruzada',
    // DAP
    hasHead: 'Cabeza presente',
    hasTrunk: 'Tronco presente',
    hasArms: 'Brazos presentes',
    hasLegs: 'Piernas presentes',
    hasFacialFeatures: 'Rasgos faciales',
    proportionScore: 'Proporción (0-10)',
    detailScore: 'Detalle (0-10)',
    estimatedMentalAge: 'Edad estimada (años)',
    // Salto lateral
    totalJumps: 'Saltos totales',
    leftJumps: 'Saltos a la izquierda',
    rightJumps: 'Saltos a la derecha',
    avgJumpTime: 'Tiempo medio por salto (ms)',
    avgJumpAmplitudeCm: 'Amplitud media (cm)',
    // Botes
    dominantCount: 'Botes mano dominante',
    nonDominantCount: 'Botes mano no dominante',
    ratio: 'Relación dominante/no dominante',
    // Marcha
    stepCount: 'Pasos',
    cadence: 'Cadencia (pasos/min)',
    strideTime: 'Tiempo de zancada (ms)',
    stepSymmetry: 'Simetría de paso (0-1)',
    lateralSway: 'Balanceo lateral',
    verticalOscillation: 'Oscilación vertical',
    lateralSwayCm: 'Balanceo lateral (cm)',
    verticalOscillationCm: 'Oscilación vertical (cm)',
    // Salto vertical
    jumpCount: 'Saltos realizados',
    bestJumpHeight: 'Mejor salto (% cuadro)',
    avgJumpHeight: 'Salto medio (% cuadro)',
    bestFlightTime: 'Mejor tiempo de vuelo (ms)',
    flightTimeHeightCm: 'Altura por tiempo de vuelo (cm)',
    bestJumpHeightCm: 'Mejor salto (cm)',
    avgJumpHeightCm: 'Salto medio (cm)',
    takeoffVelocity: 'Velocidad de despegue (m/s)',
    // Ritmo
    accuracy: 'Precisión',
    variability: 'Variabilidad',
    // Óculo-manual / reactivo
    reactionTime: 'Tiempo de reacción (ms)',
    movementTime: 'Tiempo de movimiento (ms)',
    avgReactionTime: 'Tiempo de reacción medio (ms)',
    correctResponses: 'Respuestas correctas',
    consistency: 'Consistencia',
    // Dual task
    motorOnlyScore: 'Puntuación solo motora',
    cognitiveOnlyScore: 'Puntuación solo cognitiva',
    dualCost: 'Coste de la tarea dual',
    // Propiocepción
    angularError: 'Error angular (°)',
    // Orientación espacial
    mentalRotationAccuracy: 'Precisión rotación mental',
    physicalRotationError: 'Error de giro físico (°)',
    // Precisión motora
    tracingPrecision: 'Precisión de trazado',
    tremor: 'Temblor',
    spiralQuality: 'Calidad de espiral'
}

/**
 * Etiqueta docente de una métrica; si no hay traducción,
 * devuelve la clave original.
 */
export function metricLabel(key: string): string {
    return METRIC_LABELS[key] ?? key
}
