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
// Ψmotor EDUmind - Almacenamiento local (sin envío a servidor)
// IndexedDB: los datos se guardan en el propio dispositivo
// ==========================================

import { openDB } from 'idb'
import { sinEdadMental } from './drawing/orientativo'
import type { DBSchema, IDBPDatabase } from 'idb'
import type { TestResult, SessionConfig } from './types'

interface MotorDB extends DBSchema {
    results: {
        key: string
        value: TestResult
        indexes: {
            'by-session': string
            'by-type': string
            'by-date': number
        }
    }
    sessions: {
        key: string
        value: SessionConfig & { createdAt: number }
    }
}

const DB_NAME = 'motor_edumind_db'
const DB_VERSION = 1

let dbInstance: IDBPDatabase<MotorDB> | null = null

async function getDB(): Promise<IDBPDatabase<MotorDB>> {
    if (dbInstance) return dbInstance

    dbInstance = await openDB<MotorDB>(DB_NAME, DB_VERSION, {
        upgrade(db) {
            // Results store with indexes
            const resultsStore = db.createObjectStore('results', { keyPath: 'id' })
            resultsStore.createIndex('by-session', 'sessionCode')
            resultsStore.createIndex('by-type', 'testType')
            resultsStore.createIndex('by-date', 'timestamp')

            // Sessions store
            db.createObjectStore('sessions', { keyPath: 'sessionCode' })
        }
    })

    return dbInstance
}

// ==================== RESULTS ====================

// Enriquecedor opcional: permite a la app adjuntar datos transversales
// (calidad de señal, calibración) a todo resultado antes de persistirlo,
// sin que cada test tenga que conocerlos.
type ResultEnricher = (result: TestResult) => void
let resultEnricher: ResultEnricher | null = null

export function setResultEnricher(enricher: ResultEnricher | null): void {
    resultEnricher = enricher
}

// Aviso de fallo al guardar: las pruebas llaman a saveResult sin esperar,
// así que el error se entrega a la app en vez de perderse en silencio
type SaveErrorHandler = (error: unknown, result: TestResult) => void
let saveErrorHandler: SaveErrorHandler | null = null

export function setSaveErrorHandler(handler: SaveErrorHandler | null): void {
    saveErrorHandler = handler
}

export async function saveResult(result: TestResult): Promise<void> {
    if (resultEnricher) {
        try {
            resultEnricher(result)
        } catch {
            // El enriquecimiento nunca debe impedir guardar el resultado
        }
    }
    try {
        const db = await getDB()
        await db.put('results', result)
    } catch (error) {
        if (!saveErrorHandler) throw error
        saveErrorHandler(error, result)
    }
}

export async function getResult(id: string): Promise<TestResult | undefined> {
    const db = await getDB()
    const result = await db.get('results', id)
    return result ? sinEdadMental(result) : result
}

export async function getAllResults(): Promise<TestResult[]> {
    const db = await getDB()
    // Los resultados del dibujo de versiones anteriores llevaban un dato
    // retirado (ver drawing/orientativo): se filtra al leer
    return (await db.getAll('results')).map(sinEdadMental)
}

export async function getResultsBySession(sessionCode: string): Promise<TestResult[]> {
    const db = await getDB()
    return (await db.getAllFromIndex('results', 'by-session', sessionCode)).map(sinEdadMental)
}

export async function getResultsByType(testType: string): Promise<TestResult[]> {
    const db = await getDB()
    return (await db.getAllFromIndex('results', 'by-type', testType)).map(sinEdadMental)
}

export async function deleteResult(id: string): Promise<void> {
    const db = await getDB()
    await db.delete('results', id)
}

// ==================== SESSIONS ====================

export async function saveSession(session: SessionConfig): Promise<void> {
    const db = await getDB()
    await db.put('sessions', { ...session, createdAt: Date.now() })
}

export async function getSession(sessionCode: string): Promise<(SessionConfig & { createdAt: number }) | undefined> {
    const db = await getDB()
    return db.get('sessions', sessionCode)
}

export async function getAllSessions(): Promise<Array<SessionConfig & { createdAt: number }>> {
    const db = await getDB()
    return db.getAll('sessions')
}

// ==================== BORRADO Y PORTABILIDAD DE DATOS ====================

/**
 * Delete all results older than N days (Right to be forgotten)
 */
export async function pruneOldResults(daysToKeep: number = 365): Promise<number> {
    const db = await getDB()
    const cutoffDate = Date.now() - (daysToKeep * 24 * 60 * 60 * 1000)

    const tx = db.transaction('results', 'readwrite')
    const store = tx.objectStore('results')
    let deletedCount = 0

    for await (const cursor of store.iterate()) {
        if (cursor.value.timestamp < cutoffDate) {
            await cursor.delete()
            deletedCount++
        }
    }

    await tx.done
    return deletedCount
}

/**
 * Borra TODOS los datos guardados en el dispositivo
 */
export async function deleteAllData(): Promise<void> {
    const db = await getDB()
    const tx = db.transaction(['results', 'sessions'], 'readwrite')
    await tx.objectStore('results').clear()
    await tx.objectStore('sessions').clear()
    await tx.done
}

/**
 * Delete data for a specific session code
 */
export async function deleteSessionData(sessionCode: string): Promise<void> {
    const db = await getDB()
    const results = await getResultsBySession(sessionCode)

    const tx = db.transaction(['results', 'sessions'], 'readwrite')
    for (const result of results) {
        await tx.objectStore('results').delete(result.id)
    }
    await tx.objectStore('sessions').delete(sessionCode)
    await tx.done
}

/**
 * Exporta todos los datos a JSON (para llevárselos a otro sitio)
 */
export async function exportAllDataJSON(): Promise<string> {
    const results = await getAllResults()
    const sessions = await getAllSessions()

    const exportData = {
        exportDate: new Date().toISOString(),
        version: 1,
        results,
        sessions
    }

    return JSON.stringify(exportData, null, 2)
}

// ==================== UTILITY ====================

export function generateResultId(): string {
    return `result_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`
}

export function generateSessionCode(): string {
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const letter = letters[Math.floor(Math.random() * letters.length)]
    const number = String(Math.floor(Math.random() * 1000)).padStart(3, '0')
    return `${letter}${number}`
}
