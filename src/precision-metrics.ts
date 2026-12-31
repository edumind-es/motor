// ==========================================
// Ψmotor EDUmind - Métricas de precisión motora fina
// Lógica pura (sin DOM) para poder probarla en Node.
// Todas las distancias se expresan en proporción al tamaño del lienzo,
// así el resultado no depende del tamaño de la pantalla.
// ==========================================

export interface Point {
    x: number
    y: number
}

export interface TimedPoint extends Point {
    t: number   // ms desde el inicio de la tarea
}

// Desviación media (fracción del lienzo) a la que la precisión cae a 0
export const DEVIATION_ZERO_RATIO = 0.10
// Distancia (fracción del lienzo) a la que un punto del modelo se da por recorrido
export const COVERAGE_RATIO = 0.06
// Dispersión media (fracción del lienzo) a la que la estabilidad cae a 0
export const STEADINESS_ZERO_RATIO = 0.05

const nearestDistance = (point: Point, path: Point[]) => {
    let min = Infinity
    for (const p of path) {
        min = Math.min(min, Math.hypot(point.x - p.x, point.y - p.y))
    }
    return min
}

export function pathLength(path: Point[]): number {
    let length = 0
    for (let i = 1; i < path.length; i++) {
        length += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y)
    }
    return length
}

export interface TraceScore {
    precision: number   // 0-100: cercanía media del trazo al modelo
    coverage: number    // 0-100: parte del modelo que se ha recorrido
    quality: number     // 0-100: precisión × cobertura (un trazo corto no puntúa alto)
}

/**
 * Compara un trazo con el modelo a seguir.
 * @param size lado del lienzo (px)
 */
export function scoreTrace(user: Point[], target: Point[], size: number): TraceScore {
    if (user.length < 2 || target.length < 2 || size <= 0) {
        return { precision: 0, coverage: 0, quality: 0 }
    }

    const avgDeviation = user.reduce((sum, p) => sum + nearestDistance(p, target), 0) / user.length
    const precision = Math.max(0, 100 * (1 - avgDeviation / (DEVIATION_ZERO_RATIO * size)))

    const reach = COVERAGE_RATIO * size
    const covered = target.filter(p => nearestDistance(p, user) <= reach).length
    const coverage = covered / target.length * 100

    return { precision, coverage, quality: precision * coverage / 100 }
}

export interface SteadinessScore {
    steadiness: number   // 0-100: 100 = dedo inmóvil
    tremor: number       // recorrido del dedo por segundo (% del lienzo/s)
    heldMs: number       // tiempo que se mantuvo el dedo
}

/**
 * Valora cuánto se mueve el dedo al intentar dejarlo quieto.
 * Las muestras deben tomarse a intervalos regulares mientras el dedo
 * está apoyado (un dedo inmóvil no genera eventos de movimiento).
 * @param targetMs duración pedida; soltar antes reduce la puntuación
 */
export function scoreSteadiness(samples: TimedPoint[], size: number, targetMs: number): SteadinessScore {
    if (samples.length < 2 || size <= 0) return { steadiness: 0, tremor: 0, heldMs: 0 }

    const heldMs = samples[samples.length - 1].t - samples[0].t
    const avgX = samples.reduce((a, p) => a + p.x, 0) / samples.length
    const avgY = samples.reduce((a, p) => a + p.y, 0) / samples.length
    const dispersion = samples.reduce((a, p) => a + Math.hypot(p.x - avgX, p.y - avgY), 0) / samples.length

    const stillness = Math.max(0, 100 * (1 - dispersion / (STEADINESS_ZERO_RATIO * size)))
    const heldFraction = Math.min(1, heldMs / targetMs)
    const tremor = heldMs > 0 ? pathLength(samples) / size * 100 / (heldMs / 1000) : 0

    return { steadiness: stillness * heldFraction, tremor, heldMs }
}
