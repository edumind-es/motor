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
// Ψmotor EDUmind - Participant System
// Generic Identification for Test Association
// ==========================================

export interface Participant {
    id: string                    // UUID interno
    code: string                  // Código anónimo (ej: "A001")
    alias?: string                // Alias opcional (sin datos personales)
    ageRange?: AgeRange           // Rango de edad
    gender?: Gender               // Género
    group?: string                // Grupo/Clase (ej: "3ºA")
    handedness?: Handedness       // Lateralidad conocida
    heightCm?: number             // Estatura en cm (opcional, para calibración espacial)
    notes?: string                // Notas adicionales
    createdAt: number             // Timestamp creación
}

export type AgeRange =
    | '3-5'     // Infantil
    | '6-8'     // Primaria inicial
    | '9-11'    // Primaria final
    | '12-14'   // ESO inicial
    | '15-17'   // ESO/Bachillerato
    | '18+'     // Adulto

export type Gender = 'M' | 'F' | 'O' | 'N'  // Masculino, Femenino, Otro, No indica

export type Handedness = 'L' | 'R' | 'A' | 'U'  // Izq, Der, Ambidiestro, Desconocido

// Storage key
const PARTICIPANTS_KEY = 'psimotor_participants'
const CURRENT_PARTICIPANT_KEY = 'psimotor_current_participant'

function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
}

function sanitizeParticipantCode(code?: string): string {
    return (code || '')
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 6)
}

function normalizeTextValue(value?: string, maxLength?: number): string | undefined {
    if (!value) return undefined
    const normalized = value.trim().replace(/\s+/g, ' ')
    if (!normalized) return undefined
    if (!maxLength || normalized.length <= maxLength) return normalized
    return normalized.slice(0, maxLength)
}

export function normalizeParticipantCode(code?: string): string {
    const normalized = sanitizeParticipantCode(code)
    return normalized || generateParticipantCode()
}

// Rango plausible de estatura para calibración (cm)
const MIN_HEIGHT_CM = 80
const MAX_HEIGHT_CM = 220

/**
 * Normaliza la estatura: entero dentro del rango plausible o undefined
 */
export function normalizeHeightCm(value?: number | string): number | undefined {
    if (value === undefined || value === null || value === '') return undefined
    const parsed = typeof value === 'number' ? value : Number(value)
    if (!Number.isFinite(parsed)) return undefined
    const rounded = Math.round(parsed)
    if (rounded < MIN_HEIGHT_CM || rounded > MAX_HEIGHT_CM) return undefined
    return rounded
}

/**
 * Generate a unique participant code
 */
export function generateParticipantCode(): string {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'  // Sin I, O para evitar confusión
    const letter = letters[Math.floor(Math.random() * letters.length)]
    const number = String(Math.floor(Math.random() * 900) + 100)  // 100-999
    return `${letter}${number}`
}

/**
 * Create a new participant
 */
export function createParticipant(data: Partial<Participant> = {}): Participant {
    const participant: Participant = {
        id: crypto.randomUUID(),
        code: normalizeParticipantCode(data.code),
        alias: normalizeTextValue(data.alias, 20),
        ageRange: data.ageRange,
        gender: data.gender,
        group: normalizeTextValue(data.group, 15),
        handedness: data.handedness,
        heightCm: normalizeHeightCm(data.heightCm),
        notes: normalizeTextValue(data.notes, 200),
        createdAt: Date.now()
    }

    saveParticipant(participant)
    return participant
}

/**
 * Save participant to storage
 */
export function saveParticipant(participant: Participant): void {
    const sanitizedParticipant: Participant = {
        ...participant,
        code: normalizeParticipantCode(participant.code),
        alias: normalizeTextValue(participant.alias, 20),
        group: normalizeTextValue(participant.group, 15),
        heightCm: normalizeHeightCm(participant.heightCm),
        notes: normalizeTextValue(participant.notes, 200)
    }
    const participants = getAllParticipants()
    const normalizedCode = sanitizeParticipantCode(sanitizedParticipant.code)
    const duplicateCode = participants.find(p =>
        p.id !== sanitizedParticipant.id &&
        sanitizeParticipantCode(p.code) === normalizedCode
    )
    if (duplicateCode) {
        throw new Error(`Participant code already exists: ${sanitizedParticipant.code}`)
    }

    const index = participants.findIndex(p => p.id === sanitizedParticipant.id)

    if (index >= 0) {
        participants[index] = sanitizedParticipant
    } else {
        participants.push(sanitizedParticipant)
    }

    localStorage.setItem(PARTICIPANTS_KEY, JSON.stringify(participants))
}

/**
 * Get all participants
 */
export function getAllParticipants(): Participant[] {
    const stored = localStorage.getItem(PARTICIPANTS_KEY)
    return stored ? JSON.parse(stored) : []
}

/**
 * Get participant by code
 */
export function getParticipantByCode(code: string): Participant | null {
    const normalizedCode = sanitizeParticipantCode(code)
    if (!normalizedCode) return null
    const participants = getAllParticipants()
    return participants.find(p => sanitizeParticipantCode(p.code) === normalizedCode) || null
}

/**
 * Get participant by ID
 */
export function getParticipantById(id: string): Participant | null {
    const participants = getAllParticipants()
    return participants.find(p => p.id === id) || null
}

/**
 * Set current active participant for testing session
 */
export function setCurrentParticipant(participant: Participant): void {
    const normalizedParticipant: Participant = {
        ...participant,
        code: normalizeParticipantCode(participant.code),
        alias: normalizeTextValue(participant.alias, 20),
        group: normalizeTextValue(participant.group, 15),
        heightCm: normalizeHeightCm(participant.heightCm),
        notes: normalizeTextValue(participant.notes, 200)
    }
    localStorage.setItem(CURRENT_PARTICIPANT_KEY, JSON.stringify(normalizedParticipant))
}

/**
 * Get current active participant
 */
export function getCurrentParticipant(): Participant | null {
    const stored = localStorage.getItem(CURRENT_PARTICIPANT_KEY)
    return stored ? JSON.parse(stored) : null
}

/**
 * Clear current participant (end session)
 */
export function clearCurrentParticipant(): void {
    localStorage.removeItem(CURRENT_PARTICIPANT_KEY)
}

/**
 * Clear all participant-related local data
 */
export function clearParticipantsData(): void {
    localStorage.removeItem(PARTICIPANTS_KEY)
    localStorage.removeItem(CURRENT_PARTICIPANT_KEY)
}

/**
 * Delete participant and optionally their results
 */
export function deleteParticipant(id: string, deleteResults = false): void {
    const participants = getAllParticipants()
    const filtered = participants.filter(p => p.id !== id)
    localStorage.setItem(PARTICIPANTS_KEY, JSON.stringify(filtered))

    if (deleteResults) {
        // This would need to be implemented in storage.ts
        // to delete results associated with this participant
    }
}

/**
 * Get age range label
 */
export function getAgeRangeLabel(range: AgeRange): string {
    const labels: Record<AgeRange, string> = {
        '3-5': '3-5 años (Infantil)',
        '6-8': '6-8 años (1º-2º Primaria)',
        '9-11': '9-11 años (3º-6º Primaria)',
        '12-14': '12-14 años (1º-2º ESO)',
        '15-17': '15-17 años (3º-4º ESO / Bach)',
        '18+': '18+ años (Adulto)'
    }
    return labels[range]
}

/**
 * Get gender label
 */
export function getGenderLabel(gender: Gender): string {
    const labels: Record<Gender, string> = {
        'M': 'Masculino',
        'F': 'Femenino',
        'O': 'Otro',
        'N': 'No indica'
    }
    return labels[gender]
}

// UI Helper: Create participant form HTML
export function getParticipantFormHTML(existing?: Participant): string {
    const p = existing || {} as Partial<Participant>
    const safeCode = escapeHtml(p.code ? normalizeParticipantCode(p.code) : generateParticipantCode())
    const safeAlias = escapeHtml(p.alias || '')
    const safeGroup = escapeHtml(p.group || '')
    const safeNotes = escapeHtml(p.notes || '')

    return `
        <div class="participant-form">
            <div class="form-group">
                <label for="participant-code">📋 Código</label>
                <input type="text" id="participant-code" 
                       value="${safeCode}" 
                       maxlength="6" 
                       placeholder="A001" />
                <small>Código anónimo para identificar al participante</small>
            </div>

            <div class="form-group">
                <label for="participant-alias">👤 Alias (opcional)</label>
                <input type="text" id="participant-alias" 
                       value="${safeAlias}" 
                       maxlength="20"
                       placeholder="Nombre de pila o apodo" />
            </div>

            <div class="form-row">
                <div class="form-group">
                    <label for="participant-age">📅 Edad</label>
                    <select id="participant-age">
                        <option value="">Seleccionar...</option>
                        <option value="3-5" ${p.ageRange === '3-5' ? 'selected' : ''}>3-5 años</option>
                        <option value="6-8" ${p.ageRange === '6-8' ? 'selected' : ''}>6-8 años</option>
                        <option value="9-11" ${p.ageRange === '9-11' ? 'selected' : ''}>9-11 años</option>
                        <option value="12-14" ${p.ageRange === '12-14' ? 'selected' : ''}>12-14 años</option>
                        <option value="15-17" ${p.ageRange === '15-17' ? 'selected' : ''}>15-17 años</option>
                        <option value="18+" ${p.ageRange === '18+' ? 'selected' : ''}>18+ años</option>
                    </select>
                </div>

                <div class="form-group">
                    <label for="participant-gender">⚧ Género</label>
                    <select id="participant-gender">
                        <option value="">No indica</option>
                        <option value="M" ${p.gender === 'M' ? 'selected' : ''}>Masculino</option>
                        <option value="F" ${p.gender === 'F' ? 'selected' : ''}>Femenino</option>
                        <option value="O" ${p.gender === 'O' ? 'selected' : ''}>Otro</option>
                    </select>
                </div>
            </div>

            <div class="form-group">
                <label for="participant-height">📏 Estatura en cm (opcional)</label>
                <input type="number" id="participant-height"
                       value="${p.heightCm ?? ''}"
                       min="80" max="220" step="1"
                       placeholder="Ej: 135" />
                <small>Permite convertir las medidas de los tests a centímetros reales</small>
            </div>

            <div class="form-group">
                <label for="participant-group">🏫 Grupo/Clase</label>
                <input type="text" id="participant-group" 
                       value="${safeGroup}" 
                       maxlength="15"
                       placeholder="Ej: 3ºA, Grupo 2..." />
            </div>

            <div class="form-group">
                <label for="participant-hand">🤚 Lateralidad conocida</label>
                <select id="participant-hand">
                    <option value="U" ${p.handedness === 'U' || !p.handedness ? 'selected' : ''}>Desconocida</option>
                    <option value="R" ${p.handedness === 'R' ? 'selected' : ''}>Diestro</option>
                    <option value="L" ${p.handedness === 'L' ? 'selected' : ''}>Zurdo</option>
                    <option value="A" ${p.handedness === 'A' ? 'selected' : ''}>Ambidiestro</option>
                </select>
            </div>

            <div class="form-group">
                <label for="participant-notes">📝 Notas</label>
                <textarea id="participant-notes" 
                          maxlength="200"
                          placeholder="Observaciones relevantes...">${safeNotes}</textarea>
            </div>
        </div>
    `
}

/**
 * Parse form data into Participant
 */
export function parseParticipantForm(): Partial<Participant> {
    const code = (document.getElementById('participant-code') as HTMLInputElement)?.value
    const alias = (document.getElementById('participant-alias') as HTMLInputElement)?.value
    const ageRange = (document.getElementById('participant-age') as HTMLSelectElement)?.value as AgeRange
    const gender = (document.getElementById('participant-gender') as HTMLSelectElement)?.value as Gender
    const group = (document.getElementById('participant-group') as HTMLInputElement)?.value
    const handedness = (document.getElementById('participant-hand') as HTMLSelectElement)?.value as Handedness
    const heightCm = (document.getElementById('participant-height') as HTMLInputElement)?.value
    const notes = (document.getElementById('participant-notes') as HTMLTextAreaElement)?.value

    return {
        code: normalizeParticipantCode(code),
        alias: normalizeTextValue(alias, 20),
        ageRange: ageRange || undefined,
        gender: gender || undefined,
        group: normalizeTextValue(group, 15),
        handedness: handedness || 'U',
        heightCm: normalizeHeightCm(heightCm),
        notes: normalizeTextValue(notes, 200)
    }
}
