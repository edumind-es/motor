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

export interface RuntimeEventEntry {
  id: string
  eventType: string
  timestamp: number
  details: Record<string, unknown>
}

const RUNTIME_EVENTS_KEY = 'psimotor_runtime_events'
const MAX_RUNTIME_EVENTS = 100

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined'
}

function readRuntimeEvents(): RuntimeEventEntry[] {
  if (!canUseStorage()) return []

  try {
    const raw = localStorage.getItem(RUNTIME_EVENTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeRuntimeEvents(entries: RuntimeEventEntry[]): void {
  if (!canUseStorage()) return

  try {
    localStorage.setItem(RUNTIME_EVENTS_KEY, JSON.stringify(entries))
  } catch {
    // Ignore storage quota/serialization errors in runtime telemetry.
  }
}

export function logRuntimeEvent(
  eventType: string,
  details: Record<string, unknown> = {}
): RuntimeEventEntry {
  const entry: RuntimeEventEntry = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    eventType,
    timestamp: Date.now(),
    details
  }

  const entries = readRuntimeEvents()
  entries.push(entry)

  const trimmed = entries.length > MAX_RUNTIME_EVENTS
    ? entries.slice(entries.length - MAX_RUNTIME_EVENTS)
    : entries

  writeRuntimeEvents(trimmed)
  return entry
}

export function getRuntimeEvents(): RuntimeEventEntry[] {
  return readRuntimeEvents()
}

export function clearRuntimeEvents(): void {
  if (!canUseStorage()) return
  try {
    localStorage.removeItem(RUNTIME_EVENTS_KEY)
  } catch {
    // Ignore cleanup errors.
  }
}
