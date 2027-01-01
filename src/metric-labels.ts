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
    balancedTime: 'Tiempo a la pata coja (ms)',
    maxHoldTime: 'Mejor racha (ms)',
    oscillationIndex: 'Inclinación media del tronco (fracción del cuerpo)',
    // Harris
    dominantHand: 'Mano dominante',
    dominantFoot: 'Pie dominante',
    dominantEye: 'Ojo dominante',
    crossedLaterality: 'Lateralidad cruzada',
    // DAP
    // (orientativo: trazo por zonas de la imagen, no partes reconocidas)
    hasHead: 'Trazo en la zona de la cabeza',
    hasTrunk: 'Trazo en la zona del tronco',
    hasArms: 'Trazo en las zonas de los brazos',
    hasLegs: 'Trazo en la zona de las piernas',
    hasFacialFeatures: 'Trazos sueltos en la zona de la cara',
    proportionScore: 'Reparto del trazo (0-10, orientativo)',
    detailScore: 'Cantidad de trazo (0-10, orientativo)',
    // Salto lateral
    totalJumps: 'Saltos totales',
    leftJumps: 'Saltos a la izquierda',
    rightJumps: 'Saltos a la derecha',
    avgJumpTime: 'Tiempo medio por salto (ms)',
    avgJumpAmplitudeCm: 'Amplitud media (cm)',
    // Botes
    dominantCount: 'Botes mano dominante',
    nonDominantCount: 'Botes mano no dominante',
    rightCount: 'Botes mano derecha',
    leftCount: 'Botes mano izquierda',
    ratio: 'Asimetría entre manos (mayor/menor)',
    // Marcha
    stepCount: 'Pasos',
    cadence: 'Cadencia (pasos/min)',
    strideTime: 'Tiempo de zancada (ms)',
    stepSymmetry: 'Simetría de paso (0-1)',
    stepTimeCv: 'Irregularidad del paso (CV)',
    lateralSway: 'Balanceo lateral (fracción del cuerpo)',
    verticalOscillation: 'Oscilación vertical (fracción del cuerpo)',
    lateralSwayCm: 'Balanceo lateral (cm)',
    verticalOscillationCm: 'Oscilación vertical (cm)',
    // Salto vertical
    jumpCount: 'Saltos realizados',
    bestJumpPctStature: 'Mejor salto (% de la estatura)',
    avgJumpPctStature: 'Salto medio (% de la estatura)',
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
    meanAsynchrony: 'Asincronía media (ms; negativo = se adelanta)',
    asynchronyVariability: 'Variabilidad de la asincronía (ms)',
    synchronizationAccuracy: 'Pulsos a tiempo (%)',
    anticipationRatio: 'Toques adelantados (%)',
    driftRate: 'Deriva dentro de cada tempo (ms)',
    bestTempo: 'Tempo con mejor ajuste (BPM)',
    matchedTaps: 'Pulsos con toque',
    totalBeats: 'Pulsos totales',
    // Óculo-manual / reactivo
    reactionTime: 'Tiempo de reacción (ms)',
    movementTime: 'Tiempo de movimiento (ms)',
    pathEfficiency: 'Eficiencia de la trayectoria (%)',
    hits: 'Dianas alcanzadas',
    totalTargets: 'Dianas totales',
    avgReactionTime: 'Tiempo de reacción medio (ms)',
    correctResponses: 'Respuestas correctas',
    omissions: 'Sin respuesta',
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
    tracingAccuracy: 'Calidad del trazado (0-100)',
    tracingSpeed: 'Velocidad de trazado (% del lienzo/s)',
    steadinessScore: 'Estabilidad (0-100)',
    tremorIndex: 'Movimiento con el dedo quieto (% del lienzo/s)',
    rotationAccuracy: 'Giros acertados (%)',
    rotationTime: 'Tiempo medio de respuesta (ms)',
    rotationTrials: 'Figuras presentadas',
    turnAccuracy: 'Error de giro corporal (grados)',
    turnTrials: 'Giros corporales',
    armAngleError: 'Error medio de los brazos (grados)',
    poseMatchScore: 'Ajuste de la postura (0-100)',
    reproductionTime: 'Tiempo en reproducir (ms)',
    trials: 'Ensayos válidos',
    motorScoreSingle: 'Equilibrio solo (0-100)',
    motorScoreDual: 'Equilibrio con resta (0-100)',
    motorDualTaskCost: 'Coste motor de la tarea doble (%)',
    cognitiveAccuracy: 'Restas correctas (%)',
    cognitiveSpeed: 'Respuestas por minuto',
    cognitiveDualTaskCost: 'Coste cognitivo de la tarea doble (%)',
    interferenceMagnitude: 'Interferencia global (%)',
    minReactionTime: 'Mejor tiempo de reacción (ms)',
    maxReactionTime: 'Peor tiempo de reacción (ms)',
    totalTrials: 'Ensayos',
    spiralQuality: 'Calidad de espiral (0-100)'
}

/**
 * Etiqueta docente de una métrica; si no hay traducción,
 * devuelve la clave original.
 */
export function metricLabel(key: string): string {
    return METRIC_LABELS[key] ?? key
}
