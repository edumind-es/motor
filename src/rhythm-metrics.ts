// ==========================================
// Ψmotor EDUmind - Métricas de sincronización rítmica
// Lógica pura (sin audio ni DOM) para poder probarla en Node.
//
// La precisión se calcula sobre los PULSOS que había que seguir, no
// sobre los toques dados: dejar pulsos sin tocar baja la precisión.
// ==========================================

// Margen (ms) para considerar un toque «a tiempo».
// ORIENTATIVO: pendiente de validar con alumnado real.
export const SYNC_TOLERANCE_MS = 80
// Toques emparejados mínimos para que el resultado sea interpretable
export const MIN_MATCHED_TAPS = 8

export interface BeatRecord {
    time: number    // Instante en que suena el pulso (ms)
    tempo: number   // BPM
}

export interface RhythmMetrics {
    meanAsynchrony: number          // Media toque−pulso (ms; negativo = se adelanta)
    asynchronyVariability: number   // Desviación típica (ms)
    synchronizationAccuracy: number // % de pulsos con toque dentro del margen
    anticipationRatio: number       // % de toques adelantados
    driftRate: number               // Cambio medio de la asincronía dentro de cada tempo (ms)
    bestTempo: number               // BPM con mejor ajuste
    matchedTaps: number             // Pulsos que recibieron un toque
    totalBeats: number              // Pulsos que había que seguir
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

/**
 * Empareja cada pulso con su toque más cercano (a menos de medio
 * intervalo y sin reutilizar toques) y devuelve la asincronía de cada
 * pulso, o null si se quedó sin toque.
 */
export function matchTapsToBeats(beats: BeatRecord[], taps: number[]): Array<number | null> {
    const sortedTaps = [...taps].sort((a, b) => a - b)
    const used = new Array<boolean>(sortedTaps.length).fill(false)

    return beats.map((beat) => {
        const halfInterval = 60000 / beat.tempo / 2
        let best = -1
        let bestDistance = halfInterval
        for (let i = 0; i < sortedTaps.length; i++) {
            if (used[i]) continue
            const distance = Math.abs(sortedTaps[i] - beat.time)
            if (distance < bestDistance) {
                best = i
                bestDistance = distance
            }
        }
        if (best === -1) return null
        used[best] = true
        return sortedTaps[best] - beat.time
    })
}

export function computeRhythmMetrics(beats: BeatRecord[], taps: number[]): RhythmMetrics {
    const metrics: RhythmMetrics = {
        meanAsynchrony: 0,
        asynchronyVariability: 0,
        synchronizationAccuracy: 0,
        anticipationRatio: 0,
        driftRate: 0,
        bestTempo: beats[0]?.tempo ?? 0,
        matchedTaps: 0,
        totalBeats: beats.length
    }
    if (beats.length === 0) return metrics

    const perBeat = matchTapsToBeats(beats, taps)
    const asyncs = perBeat.filter((a): a is number => a !== null)
    metrics.matchedTaps = asyncs.length
    if (asyncs.length === 0) return metrics

    metrics.meanAsynchrony = mean(asyncs)
    metrics.asynchronyVariability = Math.sqrt(mean(asyncs.map(a => (a - metrics.meanAsynchrony) ** 2)))
    // Sobre el total de pulsos: los pulsos sin toque cuentan como fallo
    metrics.synchronizationAccuracy = asyncs.filter(a => Math.abs(a) <= SYNC_TOLERANCE_MS).length / beats.length * 100
    metrics.anticipationRatio = asyncs.filter(a => a < 0).length / asyncs.length * 100

    // Por tempo: mejor ajuste y deriva (segunda mitad − primera mitad)
    const tempos = [...new Set(beats.map(b => b.tempo))]
    const drifts: number[] = []
    let bestError = Infinity
    for (const tempo of tempos) {
        const tempoAsyncs = perBeat.filter((a, i): a is number => a !== null && beats[i].tempo === tempo)
        if (tempoAsyncs.length === 0) continue

        const error = mean(tempoAsyncs.map(Math.abs))
        if (error < bestError) {
            bestError = error
            metrics.bestTempo = tempo
        }
        if (tempoAsyncs.length >= 4) {
            const half = Math.floor(tempoAsyncs.length / 2)
            drifts.push(mean(tempoAsyncs.slice(half)) - mean(tempoAsyncs.slice(0, half)))
        }
    }
    if (drifts.length > 0) metrics.driftRate = mean(drifts)

    return metrics
}
