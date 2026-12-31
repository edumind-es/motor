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
// Ψmotor EDUmind - CSV Exporter (iDoceo Compatible)
// ==========================================

import type { TestResult, CSVExportRow } from '../types'
import { getAllResults } from '../storage'
import { isDescriptiveTest } from '../score-presenter'

const TEST_NAMES: Record<string, string> = {
    flamingo: 'Equilibrio Flamenco',
    harris: 'Lateralidad Harris',
    dap: 'Dibujo Figura Humana',
    'side-hop': 'Salto Lateral',
    dribble: 'Botes de Balón',
    ktk: 'KTK Saltos Monopedales',
    'y-balance': 'Y-Balance',
    reactive: 'Agilidad Reactiva',
    timing: 'Coincident Timing',
    hexagon: 'Hexagon Test',
    bess: 'BESS'
}

function formatDate(timestamp: number): string {
    const date = new Date(timestamp)
    return date.toLocaleDateString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    })
}

function formatDuration(seconds: number): string {
    if (seconds < 60) return `${seconds}s`
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}m ${secs}s`
}

// No válida → texto (para que no entre en medias como un 0);
// prueba descriptiva (lateralidad) → sin nota
function csvScore(result: TestResult): string | number {
    if (result.valid === false) return 'No válido'
    if (isDescriptiveTest(result.testType)) return ''
    return result.score
}

function resultToCSVRow(result: TestResult): CSVExportRow {
    const participant = result.participantCode
        ? (result.participantAlias ? `${result.participantCode} (${result.participantAlias})` : result.participantCode)
        : ''

    return {
        codigo: result.sessionCode,
        participante: participant,
        test: TEST_NAMES[result.testType] || result.testType,
        fecha: formatDate(result.timestamp),
        puntuacion: csvScore(result),
        duracion: formatDuration(result.duration),
        notas: result.notes || ''
    }
}

function escapeCSV(value: string | number): string {
    const str = String(value)
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`
    }
    return str
}

export function resultsToCSV(results: TestResult[]): string {
    const headers = ['Código', 'Participante', 'Test', 'Fecha', 'Puntuación', 'Duración', 'Notas']
    const rows = results.map(resultToCSVRow)

    const headerLine = headers.join(';')
    const dataLines = rows.map(row =>
        [
            escapeCSV(row.codigo),
            escapeCSV(row.participante || ''),
            escapeCSV(row.test),
            escapeCSV(row.fecha),
            escapeCSV(row.puntuacion),
            escapeCSV(row.duracion),
            escapeCSV(row.notas)
        ].join(';')
    )

    return [headerLine, ...dataLines].join('\n')
}

export async function exportAllToCSV(): Promise<void> {
    const results = await getAllResults()
    const csv = resultsToCSV(results)
    downloadCSV(csv, `psimotor-resultados-${Date.now()}.csv`)
}

export async function exportSessionToCSV(sessionCode: string): Promise<void> {
    const { getResultsBySession } = await import('../storage')
    const results = await getResultsBySession(sessionCode)
    const csv = resultsToCSV(results)
    downloadCSV(csv, `psimotor-${sessionCode}-${Date.now()}.csv`)
}

function downloadCSV(content: string, filename: string): void {
    // Add BOM for Excel UTF-8 compatibility
    const bom = '\uFEFF'
    const blob = new Blob([bom + content], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()

    URL.revokeObjectURL(url)
}

// Extended CSV with all metrics for advanced analysis
export function resultsToDetailedCSV(results: TestResult[]): string {
    const headers = ['Código', 'Participante', 'Test', 'Fecha', 'Hora', 'Puntuación', 'Duración', 'Métricas', 'Notas']

    const dataLines = results.map(result => {
        const date = new Date(result.timestamp)
        const metricsStr = Object.entries(result.metrics)
            .map(([k, v]) => `${k}:${v}`)
            .join('|')

        return [
            escapeCSV(result.sessionCode),
            escapeCSV(result.participantCode
                ? (result.participantAlias ? `${result.participantCode} (${result.participantAlias})` : result.participantCode)
                : ''),
            escapeCSV(TEST_NAMES[result.testType] || result.testType),
            escapeCSV(date.toLocaleDateString('es-ES')),
            escapeCSV(date.toLocaleTimeString('es-ES')),
            escapeCSV(csvScore(result)),
            escapeCSV(result.duration),
            escapeCSV(metricsStr),
            escapeCSV(result.notes || '')
        ].join(';')
    })

    return [headers.join(';'), ...dataLines].join('\n')
}
