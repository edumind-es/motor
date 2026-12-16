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
// Ψmotor EDUmind - DAP Result Interpretation
// Explicación detallada de resultados DAP
// ==========================================

import type { DAPAnalysisResult } from './analyzer'

export interface DAPInterpretation {
    summary: string
    methodology: string
    indicators: IndicatorExplanation[]
    developmentAreas: DevelopmentArea[]
    recommendations: string[]
    ageComparison: string
}

export interface IndicatorExplanation {
    name: string
    present: boolean
    description: string
    significance: string
    typicalAge: string
}

export interface DevelopmentArea {
    area: string
    status: 'fortaleza' | 'adecuado' | 'mejorable'
    description: string
    activities: string[]
}

const INDICATOR_EXPLANATIONS: Record<string, Omit<IndicatorExplanation, 'present'>> = {
    hasHead: {
        name: 'Cabeza',
        description: 'Presencia de una forma reconocible como cabeza',
        significance: 'Indica conciencia del propio cuerpo y su parte más reconocible',
        typicalAge: 'Presente desde los 3 años'
    },
    hasTrunk: {
        name: 'Tronco/Cuerpo',
        description: 'Representación del cuerpo o torso diferenciado',
        significance: 'Muestra desarrollo del esquema corporal central',
        typicalAge: 'Presente desde los 4 años'
    },
    hasArms: {
        name: 'Brazos',
        description: 'Presencia de extremidades superiores',
        significance: 'Indica conciencia de la capacidad de manipulación y alcance',
        typicalAge: 'Presente desde los 4 años'
    },
    hasLegs: {
        name: 'Piernas',
        description: 'Presencia de extremidades inferiores',
        significance: 'Refleja conciencia de la locomoción y soporte corporal',
        typicalAge: 'Presente desde los 4 años'
    },
    hasFacialFeatures: {
        name: 'Rasgos faciales',
        description: 'Presencia de ojos, nariz, boca u otros detalles faciales',
        significance: 'Indica desarrollo perceptivo y atención al detalle',
        typicalAge: 'Detallados a partir de 4-5 años'
    },
    hasHands: {
        name: 'Manos/Dedos',
        description: 'Representación de manos diferenciadas o dedos',
        significance: 'Muestra desarrollo de motricidad fina y atención al detalle',
        typicalAge: 'Presente desde los 5 años'
    },
    hasFeet: {
        name: 'Pies',
        description: 'Presencia de pies diferenciados',
        significance: 'Indica completitud del esquema corporal',
        typicalAge: 'Presente desde los 5 años'
    },
    hasNeck: {
        name: 'Cuello',
        description: 'Conexión diferenciada entre cabeza y tronco',
        significance: 'Muestra comprensión de la estructura corporal compleja',
        typicalAge: 'Presente desde los 6 años'
    },
    hasClothing: {
        name: 'Vestimenta',
        description: 'Indicación de ropa o detalles de vestuario',
        significance: 'Refleja conciencia social y contextual',
        typicalAge: 'Presente desde los 6-7 años'
    },
    hasHair: {
        name: 'Cabello',
        description: 'Representación de pelo',
        significance: 'Indica atención a características personales',
        typicalAge: 'Presente desde los 5 años'
    }
}

export function interpretDAPResult(analysis: DAPAnalysisResult): DAPInterpretation {
    // Generate indicator explanations
    const indicators: IndicatorExplanation[] = [
        {
            ...INDICATOR_EXPLANATIONS.hasHead,
            present: analysis.hasHead
        },
        {
            ...INDICATOR_EXPLANATIONS.hasTrunk,
            present: analysis.hasTrunk
        },
        {
            ...INDICATOR_EXPLANATIONS.hasArms,
            present: analysis.hasArms
        },
        {
            ...INDICATOR_EXPLANATIONS.hasLegs,
            present: analysis.hasLegs
        },
        {
            ...INDICATOR_EXPLANATIONS.hasFacialFeatures,
            present: analysis.hasFacialFeatures
        },
        {
            ...INDICATOR_EXPLANATIONS.hasHands,
            present: analysis.hasHands
        },
        {
            ...INDICATOR_EXPLANATIONS.hasFeet,
            present: analysis.hasFeet
        },
        {
            ...INDICATOR_EXPLANATIONS.hasNeck,
            present: analysis.hasNeck
        },
        {
            ...INDICATOR_EXPLANATIONS.hasHair,
            present: analysis.hasHair
        }
    ]

    // Calculate development areas
    const developmentAreas: DevelopmentArea[] = []

    // Schema Corporal
    const bodyPartsPresent = [analysis.hasHead, analysis.hasTrunk, analysis.hasArms, analysis.hasLegs].filter(Boolean).length
    developmentAreas.push({
        area: 'Esquema Corporal Básico',
        status: bodyPartsPresent >= 4 ? 'fortaleza' : bodyPartsPresent >= 2 ? 'adecuado' : 'mejorable',
        description: bodyPartsPresent >= 4
            ? 'El niño/a muestra una representación completa de las partes principales del cuerpo.'
            : bodyPartsPresent >= 2
                ? 'Representa algunas partes del cuerpo pero faltan elementos importantes.'
                : 'La representación corporal es muy básica o incompleta.',
        activities: bodyPartsPresent >= 4
            ? ['Actividades de expresión corporal avanzadas', 'Baile y coreografías']
            : ['Juegos de identificación corporal frente al espejo', 'Canciones con movimiento (cabeza, hombros...)', 'Dibujar el contorno del cuerpo en papel grande']
    })

    // Fine details
    const fineDetails = [analysis.hasFacialFeatures, analysis.hasHands, analysis.hasFeet, analysis.hasNeck, analysis.hasHair].filter(Boolean).length
    developmentAreas.push({
        area: 'Atención al Detalle',
        status: fineDetails >= 4 ? 'fortaleza' : fineDetails >= 2 ? 'adecuado' : 'mejorable',
        description: fineDetails >= 4
            ? 'Excelente capacidad para representar detalles finos.'
            : fineDetails >= 2
                ? 'Incluye algunos detalles pero puede desarrollarse más.'
                : 'Los detalles son escasos; área de desarrollo prioritaria.',
        activities: fineDetails >= 4
            ? ['Dibujo de observación', 'Manualidades de precisión']
            : ['Actividades de motricidad fina (plastilina, recortar)', 'Dibujar partes específicas del cuerpo', 'Juegos de "Yo tengo..."']
    })

    // Proportions
    developmentAreas.push({
        area: 'Proporciones y Organización Espacial',
        status: analysis.proportionScore >= 7 ? 'fortaleza' : analysis.proportionScore >= 4 ? 'adecuado' : 'mejorable',
        description: analysis.proportionScore >= 7
            ? 'Buena comprensión de las proporciones corporales.'
            : analysis.proportionScore >= 4
                ? 'Las proporciones son reconocibles pero mejorables.'
                : 'Dificultad con las proporciones; puede indicar desarrollo perceptivo-motor.',
        activities: analysis.proportionScore >= 7
            ? ['Arte y expresión plástica avanzada']
            : ['Puzzles de figura humana', 'Comparar tamaños de partes del cuerpo', 'Mirarse en espejos de cuerpo completo']
    })

    // Generate recommendations
    const recommendations: string[] = []

    if (!analysis.hasHead || !analysis.hasTrunk) {
        recommendations.push('Reforzar el conocimiento del esquema corporal básico mediante juegos de identificación.')
    }
    if (!analysis.hasArms || !analysis.hasLegs) {
        recommendations.push('Trabajar la conciencia de las extremidades mediante actividades de movimiento dirigido.')
    }
    if (!analysis.hasFacialFeatures) {
        recommendations.push('Potenciar la atención al rostro mediante actividades de expresión facial y emociones.')
    }
    if (!analysis.hasHands || !analysis.hasFeet) {
        recommendations.push('Desarrollar la motricidad fina y la representación de detalles pequeños.')
    }
    if (analysis.proportionScore < 5) {
        recommendations.push('Trabajar la percepción espacial y las proporciones con puzzles y construcciones.')
    }
    if (recommendations.length === 0) {
        recommendations.push('El desarrollo del esquema corporal es adecuado para la edad. Continuar con actividades de expresión artística.')
    }

    // Age comparison
    let ageComparison: string
    if (analysis.estimatedMentalAge >= 7) {
        ageComparison = 'El nivel de detalle y organización corresponde a un desarrollo típico de 7 años o superior.'
    } else if (analysis.estimatedMentalAge >= 5) {
        ageComparison = `El dibujo muestra características típicas de niños/as de ${analysis.estimatedMentalAge.toFixed(0)}-${(analysis.estimatedMentalAge + 1).toFixed(0)} años.`
    } else {
        ageComparison = 'El nivel de representación es básico, típico de las primeras etapas del desarrollo gráfico.'
    }

    return {
        summary: `Puntuación total: ${analysis.totalScore}/15. Edad mental estimada: ${analysis.estimatedMentalAge.toFixed(1)} años. ${bodyPartsPresent >= 4 ? 'Esquema corporal completo.' : 'Esquema corporal en desarrollo.'}`,
        methodology: `El análisis se basa en el Test de Goodenough-Harris (DAP-IQ), que evalúa 23 indicadores en el dibujo de figura humana. Cada indicador presente suma puntos según su complejidad. La puntuación total se convierte a una edad mental estimada basada en los baremos estandarizados. El análisis heurístico de la imagen detecta: presencia de partes del cuerpo, proporciones relativas, densidad de tinta por regiones, y simetría del dibujo.`,
        indicators,
        developmentAreas,
        recommendations,
        ageComparison
    }
}

export function formatDAPInterpretation(interpretation: DAPInterpretation): string {
    let html = `
    <div class="dap-interpretation">
      <h3>📊 Resumen del Análisis</h3>
      <p>${interpretation.summary}</p>
      
      <h3>🔬 Metodología</h3>
      <p>${interpretation.methodology}</p>
      
      <h3>📋 Indicadores Evaluados</h3>
      <ul>
  `

    for (const ind of interpretation.indicators) {
        const icon = ind.present ? '✅' : '❌'
        html += `<li>${icon} <strong>${ind.name}</strong>: ${ind.description} (${ind.typicalAge})</li>`
    }

    html += `
      </ul>
      
      <h3>📈 Áreas de Desarrollo</h3>
  `

    for (const area of interpretation.developmentAreas) {
        const statusIcon = area.status === 'fortaleza' ? '🌟' : area.status === 'adecuado' ? '✓' : '⚠️'
        html += `
      <div class="development-area ${area.status}">
        <h4>${statusIcon} ${area.area}</h4>
        <p>${area.description}</p>
        <strong>Actividades sugeridas:</strong>
        <ul>
          ${area.activities.map(a => `<li>${a}</li>`).join('')}
        </ul>
      </div>
    `
    }

    html += `
      <h3>💡 Recomendaciones</h3>
      <ul>
        ${interpretation.recommendations.map(r => `<li>${r}</li>`).join('')}
      </ul>
      
      <h3>📅 Comparación por Edad</h3>
      <p>${interpretation.ageComparison}</p>
    </div>
  `

    return html
}
