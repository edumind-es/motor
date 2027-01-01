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
import { DAP_AVISO, DAP_ROTULO_PUNTUACION } from './orientativo'

export interface DAPInterpretation {
    summary: string
    methodology: string
    indicators: IndicatorExplanation[]
    developmentAreas: DevelopmentArea[]
    recommendations: string[]
    /** Aviso de prueba orientativa, se muestra en cabeza del detalle */
    warning: string
}

export interface IndicatorExplanation {
    name: string
    present: boolean
    description: string
    significance: string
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
        significance: 'Indica conciencia del propio cuerpo y su parte más reconocible'
    },
    hasTrunk: {
        name: 'Tronco/Cuerpo',
        description: 'Representación del cuerpo o torso diferenciado',
        significance: 'Muestra desarrollo del esquema corporal central'
    },
    hasArms: {
        name: 'Brazos',
        description: 'Presencia de extremidades superiores',
        significance: 'Indica conciencia de la capacidad de manipulación y alcance'
    },
    hasLegs: {
        name: 'Piernas',
        description: 'Presencia de extremidades inferiores',
        significance: 'Refleja conciencia de la locomoción y soporte corporal'
    },
    hasFacialFeatures: {
        name: 'Rasgos faciales',
        description: 'Presencia de ojos, nariz, boca u otros detalles faciales',
        significance: 'Indica desarrollo perceptivo y atención al detalle'
    },
    hasHands: {
        name: 'Manos/Dedos',
        description: 'Representación de manos diferenciadas o dedos',
        significance: 'Muestra desarrollo de motricidad fina y atención al detalle'
    },
    hasFeet: {
        name: 'Pies',
        description: 'Presencia de pies diferenciados',
        significance: 'Indica completitud del esquema corporal'
    },
    hasNeck: {
        name: 'Cuello',
        description: 'Conexión diferenciada entre cabeza y tronco',
        significance: 'Muestra comprensión de la estructura corporal compleja'
    },
    hasClothing: {
        name: 'Vestimenta',
        description: 'Indicación de ropa o detalles de vestuario',
        significance: 'Refleja conciencia social y contextual'
    },
    hasHair: {
        name: 'Cabello',
        description: 'Representación de pelo',
        significance: 'Indica atención a características personales'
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
        recommendations.push('Continuar con actividades de expresión artística.')
    }

    return {
        summary: `${DAP_ROTULO_PUNTUACION}: ${analysis.totalScore}/15. No es una medida validada ni permite comparar con ninguna edad.`,
        methodology: 'El análisis cuenta los píxeles oscuros de la imagen por zonas (arriba, centro, abajo, izquierda y derecha) y deduce de ahí si «hay trazo» donde suele estar cada parte de una figura. No reconoce formas: no distingue una cabeza de una mancha ni una figura de un garabato. No aplica ningún test baremado.',
        indicators,
        developmentAreas,
        recommendations,
        warning: DAP_AVISO
    }
}

export function formatDAPInterpretation(interpretation: DAPInterpretation): string {
    let html = `
    <div class="dap-interpretation">
      <p class="dap-aviso" role="note">⚠️ ${interpretation.warning}</p>

      <h3>📊 Resumen del Análisis</h3>
      <p>${interpretation.summary}</p>
      
      <h3>🔬 Metodología</h3>
      <p>${interpretation.methodology}</p>
      
      <h3>📋 Trazo por zonas (no son partes reconocidas)</h3>
      <ul>
  `

    for (const ind of interpretation.indicators) {
        const icon = ind.present ? '✅' : '❌'
        html += `<li>${icon} <strong>${ind.name}</strong>: ${ind.present ? 'hay trazo en esa zona de la imagen' : 'sin trazo suficiente en esa zona de la imagen'}</li>`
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
    </div>
  `

    return html
}
