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

import type { TestResult } from '../types'

type ParticipantResultIdentity = Pick<
  TestResult,
  'participantCode' | 'participantAlias' | 'participantGroup' | 'participantAgeRange'
>

export interface ParticipantSummary {
  code: string
  alias?: string
  group?: string
  ageRange?: string
}

export interface SessionParticipantSummary {
  mode: 'none' | 'single' | 'multiple'
  participant: ParticipantSummary | null
  count: number
}

export function summarizeParticipantsInResults(
  results: ParticipantResultIdentity[]
): SessionParticipantSummary {
  const participants = Array.from(
    new Map(
      results
        .filter((result) => Boolean(result.participantCode))
        .map((result) => [
          result.participantCode!,
          {
            code: result.participantCode!,
            alias: result.participantAlias,
            group: result.participantGroup,
            ageRange: result.participantAgeRange
          }
        ])
    ).values()
  )

  if (participants.length === 0) {
    return { mode: 'none', participant: null, count: 0 }
  }

  if (participants.length === 1) {
    return { mode: 'single', participant: participants[0], count: 1 }
  }

  return { mode: 'multiple', participant: null, count: participants.length }
}
