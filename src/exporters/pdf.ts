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
// Ψmotor EDUmind - PDF Report Exporter
// ==========================================

import { PDFDocument, rgb, StandardFonts } from 'pdf-lib'
import { getResultsBySession } from '../storage'
import { getAgeRangeLabel, getParticipantById } from '../participant'
import { summarizeParticipantsInResults } from './participant-summary'
import { evaluateResultMetrics } from '../norms'
import type { NormBand } from '../norms'
import { testDisplayName } from '../test-registry'
import { scoreLabel } from '../score-presenter'
import { toEncodableText } from './pdf-text'
import { DAP_AVISO_PDF } from '../drawing/orientativo'

// Etiquetas cortas para el PDF (las fuentes estándar no admiten emojis)
const QUALITY_LABELS: Record<string, string> = {
    buena: 'Buena',
    aceptable: 'Aceptable',
    insuficiente: 'Insuf.'
}

const BAND_SHORT_LABELS: Record<NormBand, string> = {
    'muy-bajo': 'Muy bajo',
    'bajo': 'Bajo',
    'medio': 'Medio',
    'alto': 'Alto',
    'muy-alto': 'Muy alto'
}

export async function exportSessionToPDF(sessionCode: string): Promise<void> {
    const results = await getResultsBySession(sessionCode)
    const participantSummary = summarizeParticipantsInResults(results)
    const participant = participantSummary.mode === 'single'
        ? participantSummary.participant
        : null

    const pdfDoc = await PDFDocument.create()
    const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica)
    const helveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

    const page = pdfDoc.addPage([595, 842]) // A4
    const { width, height } = page.getSize()

    let y = height - 50

    // Todo texto pasa por aquí: se sustituyen solo los caracteres que la
    // fuente estándar no admite (p. ej. «Ψ» o un emoji en una nota), para
    // que un símbolo no deje al docente sin informe
    const encodable = new Set(helvetica.getCharacterSet())
    const drawText = (text: string, options: NonNullable<Parameters<typeof page.drawText>[1]>) =>
        page.drawText(toEncodableText(text, cp => encodable.has(cp)), options)

    // Header
    drawText('Ψmotor EDUmind', {
        x: 50,
        y,
        size: 24,
        font: helveticaBold,
        color: rgb(0.24, 0.85, 0.84)
    })

    y -= 30
    drawText('Informe de Evaluación Psicomotora', {
        x: 50,
        y,
        size: 14,
        font: helvetica,
        color: rgb(0.5, 0.5, 0.5)
    })

    y -= 40

    // Session info
    drawText(`Código de sesión: ${sessionCode}`, {
        x: 50,
        y,
        size: 12,
        font: helveticaBold
    })

    y -= 20

    // Participant info (if available)
    if (participant) {
        const participantLabel = participant.alias
            ? `${participant.alias} (${participant.code})`
            : participant.code

        drawText(`Participante: ${participantLabel}`, {
            x: 50,
            y,
            size: 11,
            font: helvetica,
            color: rgb(0.3, 0.3, 0.3)
        })
        y -= 16

        const details: string[] = []
        if (participant.group) details.push(`Grupo: ${participant.group}`)
        if (participant.ageRange) details.push(`Edad: ${getAgeRangeLabel(participant.ageRange as any)}`)

        if (details.length > 0) {
            drawText(details.join(' | '), {
                x: 50,
                y,
                size: 10,
                font: helvetica,
                color: rgb(0.5, 0.5, 0.5)
            })
            y -= 16
        }
    } else if (participantSummary.mode === 'multiple') {
        drawText(`Participantes en sesión: ${participantSummary.count} (informe agregado)`, {
            x: 50,
            y,
            size: 11,
            font: helvetica,
            color: rgb(0.3, 0.3, 0.3)
        })
        y -= 16
    }

    drawText(`Fecha de generación: ${new Date().toLocaleDateString('es-ES')}`, {
        x: 50,
        y,
        size: 10,
        font: helvetica,
        color: rgb(0.4, 0.4, 0.4)
    })

    y -= 30

    // Results table header
    page.drawRectangle({
        x: 50,
        y: y - 5,
        width: width - 100,
        height: 25,
        color: rgb(0.9, 0.9, 0.9)
    })

    drawText('Test', { x: 55, y, size: 10, font: helveticaBold })
    drawText('Fecha', { x: 175, y, size: 10, font: helveticaBold })
    drawText('Punt.', { x: 245, y, size: 10, font: helveticaBold })
    drawText('Señal', { x: 295, y, size: 10, font: helveticaBold })
    drawText('Referencia por edad', { x: 355, y, size: 10, font: helveticaBold })

    y -= 30

    let hasNormEvaluations = false

    // Results
    for (const result of results.slice(0, 15)) { // Max 15 results per page
        const testName = testDisplayName(result.testType)
        const date = new Date(result.timestamp).toLocaleDateString('es-ES')
        const maxScore = result.testType === 'dap' ? 15 : 10

        drawText(testName.substring(0, 26), { x: 55, y, size: 9, font: helvetica })
        drawText(date, { x: 175, y, size: 9, font: helvetica })
        drawText(scoreLabel(result, maxScore), { x: 245, y, size: result.testType === 'harris' ? 7 : 9, font: helvetica })

        // Calidad de señal registrada durante la prueba (Fase A)
        const qualityLabel = result.signalQuality
            ? QUALITY_LABELS[result.signalQuality.rating] || '-'
            : '-'
        const qualityColor = result.signalQuality?.rating === 'insuficiente'
            ? rgb(0.85, 0.33, 0.33)
            : rgb(0.3, 0.3, 0.3)
        drawText(qualityLabel, { x: 295, y, size: 8, font: helvetica, color: qualityColor })

        // Evaluación normativa (Fase B): primer percentil disponible
        const gender = result.participantId ? getParticipantById(result.participantId)?.gender : undefined
        const evaluations = result.valid === false ? [] : evaluateResultMetrics(
            result.testType, result.metrics, result.participantAgeRange, gender
        )
        if (evaluations.length > 0) {
            hasNormEvaluations = true
            const ev = evaluations[0]
            drawText(`P${ev.percentile} (${BAND_SHORT_LABELS[ev.band]})`, {
                x: 355, y, size: 8, font: helvetica, color: rgb(0.3, 0.3, 0.3)
            })
        } else {
            const notes = (result.notes || '').substring(0, 28)
            drawText(notes, { x: 355, y, size: 8, font: helvetica, color: rgb(0.4, 0.4, 0.4) })
        }

        y -= 20
    }

    // Footer
    y = 62
    if (hasNormEvaluations) {
        drawText('Referencia por edad: percentil sobre baremos orientativos pendientes de validación local. No constituye diagnóstico.', {
            x: 50,
            y,
            size: 7,
            font: helvetica,
            color: rgb(0.5, 0.5, 0.5)
        })
    }

    // Aviso de la prueba del dibujo: su puntuación es solo orientativa
    if (results.slice(0, 15).some(r => r.testType === 'dap')) {
        drawText(DAP_AVISO_PDF, {
            x: 50,
            y: hasNormEvaluations ? 72 : 62,
            size: 7,
            font: helvetica,
            color: rgb(0.5, 0.5, 0.5)
        })
    }

    y = 50
    drawText('Este informe contiene datos de una persona: trátalo como confidencial.', {
        x: 50,
        y,
        size: 8,
        font: helvetica,
        color: rgb(0.5, 0.5, 0.5)
    })

    drawText('motor.edumind.es', {
        x: width - 120,
        y,
        size: 8,
        font: helvetica,
        color: rgb(0.24, 0.85, 0.84)
    })

    // Save
    const pdfBytes = await pdfDoc.save()
    const blob = new Blob([pdfBytes as unknown as ArrayBuffer], { type: 'application/pdf' })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `informe-${sessionCode}-${Date.now()}.pdf`
    link.click()
    URL.revokeObjectURL(url)
}
