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
// Ψmotor EDUmind - JSON Exporter
// ==========================================

import type { TestResult } from '../types'
import { getAllResults, getAllSessions } from '../storage'

export interface JSONExport {
    version: number
    exportDate: string
    application: string
    results: TestResult[]
    sessions: Array<{ sessionCode: string; createdAt: number }>
}

export async function exportAllToJSON(): Promise<void> {
    const results = await getAllResults()
    const sessions = await getAllSessions()

    const exportData: JSONExport = {
        version: 1,
        exportDate: new Date().toISOString(),
        application: 'Ψmotor EDUmind',
        results,
        sessions: sessions.map(s => ({
            sessionCode: s.sessionCode,
            createdAt: s.createdAt
        }))
    }

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json'
    })

    downloadBlob(blob, `psimotor-backup-${Date.now()}.json`)
}

export async function exportSessionToJSON(sessionCode: string): Promise<void> {
    const { getResultsBySession, getSession } = await import('../storage')
    const results = await getResultsBySession(sessionCode)
    const session = await getSession(sessionCode)

    const exportData = {
        version: 1,
        exportDate: new Date().toISOString(),
        application: 'Ψmotor EDUmind',
        sessionCode,
        session,
        results
    }

    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
        type: 'application/json'
    })

    downloadBlob(blob, `psimotor-${sessionCode}-${Date.now()}.json`)
}

function downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    URL.revokeObjectURL(url)
}
