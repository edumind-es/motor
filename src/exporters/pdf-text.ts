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
// Ψmotor EDUmind - Texto seguro para el PDF
// Las fuentes estándar del PDF (Helvetica, codificación WinAnsi) no
// admiten letras griegas ni emojis: un solo carácter fuera de la tabla
// hace fallar todo el informe. Aquí se sustituyen SOLO los caracteres
// que la fuente no puede escribir; tildes, ñ, º y « » se conservan.
// ==========================================

// Equivalencias legibles para símbolos que usa la propia app
const REPLACEMENTS: Record<string, string> = {
    'Ψ': 'Psi',   // «Ψmotor» → «Psimotor» (nombre de la app sin símbolo)
    'ψ': 'psi',
    '→': '->',
    '≥': '>=',
    '≤': '<='
}

/**
 * Devuelve el texto con los caracteres no codificables sustituidos.
 * `canEncode` indica si la fuente admite un punto de código Unicode.
 * - Símbolo con equivalencia conocida → su equivalencia
 * - Letra con diacrítico no admitido → la letra base (si se admite)
 * - Resto (emojis, etc.) → se omite
 */
export function toEncodableText(text: string, canEncode: (codePoint: number) => boolean): string {
    let out = ''
    for (const char of text) {
        const codePoint = char.codePointAt(0)!
        if (canEncode(codePoint)) {
            out += char
            continue
        }
        // Saltos de línea y tabuladores: un espacio (drawText escribe una línea)
        if (/\s/.test(char)) {
            out += ' '
            continue
        }
        const replacement = REPLACEMENTS[char]
        if (replacement !== undefined) {
            out += replacement
            continue
        }
        const base = char.normalize('NFD')[0]
        if (base !== char && canEncode(base.codePointAt(0)!)) {
            out += base
        }
    }
    // Al quitar un emoji pueden quedar dos espacios seguidos o uno inicial
    return out.replace(/ {2,}/g, ' ').trim()
}
