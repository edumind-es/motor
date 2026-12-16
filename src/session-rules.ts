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

import type { TestResult } from './types'

export const CAMERA_OPTIONAL_TEST_IDS = new Set(['testDAP'])

export function resolveResultParticipantLabel(
  result: Pick<TestResult, 'participantCode' | 'participantAlias'>
): string | null {
  if (!result.participantCode) return null

  return result.participantAlias
    ? `${result.participantCode} (${result.participantAlias})`
    : result.participantCode
}

export function isTestEnabled(
  buttonId: string,
  participantReady: boolean,
  _cameraReady: boolean,
  cameraOptionalTestIds: ReadonlySet<string> = CAMERA_OPTIONAL_TEST_IDS
): boolean {
  // In hub-first UX, camera is requested only after test confirmation.
  // So buttons depend on participant readiness, not on camera readiness.
  if (!participantReady) return false

  // Keep reference to optional camera set for future configurability.
  void cameraOptionalTestIds.has(buttonId)
  return true
}

export function getDefaultTestStatusMessage(
  participantReady: boolean,
  _cameraReady: boolean
): string {
  if (!participantReady) {
    return '👤 Configura el participante antes de iniciar cualquier prueba.'
  }
  return 'Selecciona una zona del cuerpo/psique para iniciar una prueba.'
}
