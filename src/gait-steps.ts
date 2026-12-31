// ==========================================
// Ψmotor EDUmind - Detección de pasos y métricas de marcha
// Lógica pura (sin DOM ni cámara) para poder probarla en Node.
//
// Señal usada: diferencia de altura entre tobillos dividida por el
// tamaño corporal (hombro-tobillo). Cambia de signo una vez por paso
// tanto al caminar hacia la cámara (el pie adelantado se ve más bajo)
// como al marchar en el sitio (el pie levantado se ve más alto), y no
// depende de la distancia a la cámara ni de los fps.
// ==========================================

// Diferencia mínima entre tobillos (fracción del tamaño corporal)
// para aceptar un cambio de pie: ~4 cm en un niño de 1,30 m
export const STEP_GAP_RATIO = 0.04
// Intervalo mínimo entre pasos (ms): descarta rebotes del detector
export const MIN_STEP_INTERVAL_MS = 200

export type Foot = 'left' | 'right'

export interface StepEvent {
    timestamp: number
    foot: Foot
}

export class StepDetector {
    readonly steps: StepEvent[] = []
    private sign: -1 | 0 | 1 = 0

    /**
     * @param timestampMs instante de captura del fotograma
     * @param ankleGap (tobilloIzq.y − tobilloDer.y) / tamaño corporal
     */
    feed(timestampMs: number, ankleGap: number): void {
        let next = this.sign
        if (ankleGap > STEP_GAP_RATIO) next = 1
        else if (ankleGap < -STEP_GAP_RATIO) next = -1
        if (next === this.sign) return

        const last = this.steps[this.steps.length - 1]
        if (last && timestampMs - last.timestamp < MIN_STEP_INTERVAL_MS) return

        this.sign = next
        // Tobillo izquierdo más bajo en imagen → el pie que acaba de
        // quedar de apoyo es el izquierdo
        this.steps.push({ timestamp: timestampMs, foot: next === 1 ? 'left' : 'right' })
    }
}

export interface StepTiming {
    stepCount: number
    cadence: number        // pasos por minuto
    strideTime: number     // ms entre apoyos del mismo pie
    stepSymmetry: number   // 0-1 (1 = pasos izquierdo y derecho igual de largos en tiempo)
    stepTimeCv: number     // irregularidad: coeficiente de variación del tiempo de paso
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

export function computeStepTiming(steps: StepEvent[]): StepTiming {
    const timing: StepTiming = { stepCount: steps.length, cadence: 0, strideTime: 0, stepSymmetry: 1, stepTimeCv: 0 }
    if (steps.length < 2) return timing

    // N pasos delimitan N−1 intervalos
    const totalMs = steps[steps.length - 1].timestamp - steps[0].timestamp
    if (totalMs > 0) timing.cadence = (steps.length - 1) / (totalMs / 60000)

    const intervals: number[] = []
    const leftIntervals: number[] = []
    const rightIntervals: number[] = []
    for (let i = 1; i < steps.length; i++) {
        const interval = steps[i].timestamp - steps[i - 1].timestamp
        intervals.push(interval)
        if (steps[i].foot === 'left') leftIntervals.push(interval)
        else rightIntervals.push(interval)
    }

    const strides: number[] = []
    for (let i = 2; i < steps.length; i++) {
        strides.push(steps[i].timestamp - steps[i - 2].timestamp)
    }
    if (strides.length > 0) timing.strideTime = mean(strides)

    // Simetría temporal: tiempo medio del paso izquierdo frente al derecho
    if (leftIntervals.length > 0 && rightIntervals.length > 0) {
        const left = mean(leftIntervals)
        const right = mean(rightIntervals)
        timing.stepSymmetry = Math.min(left, right) / Math.max(left, right)
    }

    const avg = mean(intervals)
    if (avg > 0) {
        const variance = mean(intervals.map(v => (v - avg) ** 2))
        timing.stepTimeCv = Math.sqrt(variance) / avg
    }
    return timing
}

/**
 * Amplitud de la oscilación de una señal quitando su tendencia lenta
 * (p. ej. la deriva al acercarse a la cámara): a cada muestra se le
 * resta la media de una ventana de ±windowMs/2 y se devuelve el rango
 * entre los percentiles 5 y 95 (robusto frente a fotogramas atípicos).
 */
export function oscillationAmplitude(samples: Array<{ t: number; v: number }>, windowMs = 1000): number {
    if (samples.length < 10) return 0
    const half = windowMs / 2
    const residuals: number[] = []
    let start = 0
    let end = 0
    let sum = 0
    for (let i = 0; i < samples.length; i++) {
        while (end < samples.length && samples[end].t <= samples[i].t + half) sum += samples[end++].v
        while (samples[start].t < samples[i].t - half) sum -= samples[start++].v
        residuals.push(samples[i].v - sum / (end - start))
    }
    residuals.sort((a, b) => a - b)
    const at = (p: number) => residuals[Math.min(residuals.length - 1, Math.floor(p * residuals.length))]
    return at(0.95) - at(0.05)
}
