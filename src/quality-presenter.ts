/*
 * Copyright (C) 2024-2026 EDUmind - Los Mundos Edufis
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
// Ψmotor EDUmind - Presentador de calidad
// Textos compartidos por la UI y el PDF para mostrar la calidad
// de señal y la calibración de un resultado.
// ==========================================

import type { CalibrationInfo, SignalQualityReport } from './types'

export interface SignalQualityPresentation {
    icon: string       // Indicador visual corto (semáforo)
    label: string      // Etiqueta legible
    summary: string    // Detalle técnico compacto
}

export function describeSignalQuality(report: SignalQualityReport): SignalQualityPresentation {
    const byRating: Record<SignalQualityReport['rating'], { icon: string; label: string }> = {
        buena: { icon: '🟢', label: 'Buena' },
        aceptable: { icon: '🟡', label: 'Aceptable' },
        insuficiente: { icon: '🔴', label: 'Insuficiente' }
    }

    const { icon, label } = byRating[report.rating]
    const visibilityPct = Math.round(report.avgVisibility * 100)
    const dropoutText = report.dropouts === 1 ? '1 corte' : `${report.dropouts} cortes`

    return {
        icon,
        label,
        summary: `${report.avgFps} fps · visibilidad ${visibilityPct}% · ${dropoutText}`
    }
}

export function describeCalibration(calibration: CalibrationInfo): string {
    return `Medidas en cm calibradas con estatura ${calibration.heightCm} cm (${calibration.samples} muestras)`
}

/**
 * Aviso breve cuando un resultado con señal insuficiente debe
 * interpretarse con cautela.
 */
export function signalQualityWarning(report: SignalQualityReport): string | null {
    if (report.rating !== 'insuficiente') return null
    return 'Señal de cámara insuficiente durante la prueba: interpretar el resultado con cautela o repetir la medición.'
}
