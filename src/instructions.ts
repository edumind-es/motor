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
// Ψmotor EDUmind - Test Instructions
// Guía interactiva para el examinador
// ==========================================

import { DAP_AVISO } from './drawing/orientativo'

export interface TestInstruction {
    id: string
    name: string
    icon: string
    phase: 1 | 2 | 3
    duration: string
    description: string
    materials: string[]
    setup: string[]
    procedure: string[]
    scoring: string
    /** Aviso destacado al principio de la ficha (p. ej. prueba orientativa) */
    warning?: string
    tips: string[]
    contraindications: string[]
}

export const TEST_INSTRUCTIONS: Record<string, TestInstruction> = {
    flamingo: {
        id: 'flamingo',
        name: 'Test de Flamenco',
        icon: '🦩',
        phase: 1,
        duration: '60 segundos',
        description: 'Evalúa el equilibrio estático general midiendo la capacidad de mantener una postura monopodal durante un minuto.',
        materials: [
            'Espacio despejado de 2x2 metros',
            'Dispositivo con cámara (móvil/tablet)',
            'Superficie estable y antideslizante'
        ],
        setup: [
            'Coloca el dispositivo a 2 metros del alumno/a',
            'Asegura que la cámara capture el cuerpo completo',
            'El alumno/a debe estar descalzo/a o con calzado deportivo',
            'Elimina distracciones del entorno'
        ],
        procedure: [
            'El alumno/a se coloca de pie con los pies juntos',
            'Al iniciar el test, levanta un pie y lo apoya en la rodilla contraria',
            'Los brazos pueden estar en cruz o en las caderas',
            'Debe mantener la posición el máximo tiempo posible',
            'Si pierde el equilibrio, vuelve a la posición lo antes posible',
            'El test dura 60 segundos'
        ],
        scoring: 'Puntuación 0-10: cada vez que el pie levantado toca el suelo cuenta como una pérdida y resta 1 punto. La prueba solo es válida si se mantiene el apoyo sobre un pie al menos 5 segundos en total.',
        tips: [
            'Permite un intento de práctica antes del test',
            'Anima al alumno/a sin dar instrucciones durante el test',
            'Asegura buena iluminación para la detección'
        ],
        contraindications: [
            'Lesiones en extremidades inferiores',
            'Problemas vestibulares agudos',
            'Mareos o vértigo'
        ]
    },

    harris: {
        id: 'harris',
        name: 'Test de Harris (Lateralidad)',
        icon: '🎯',
        phase: 1,
        duration: '2-3 minutos',
        description: 'Determina la dominancia lateral (mano, pie, ojo) mediante acciones espontáneas ante estímulos visuales.',
        materials: [
            'Dispositivo con cámara',
            'Espacio para movimiento'
        ],
        setup: [
            'El alumno/a debe estar de pie frente a la cámara',
            'Distancia de 2 metros',
            'Brazos relajados a los lados'
        ],
        procedure: [
            'Se presentan 3 instrucciones para cada parte del cuerpo (mano, pie, ojo)',
            'El alumno/a realiza la acción de forma natural',
            'MANO y PIE: la cámara detecta qué lado se levanta; si no reacciona, márcalo con los botones',
            'MANO: "Saluda", "Coge un vaso", "Señala algo"',
            'PIE: "Da una patada", "Pisa un bicho", "Sube a un escalón"',
            'OJO: "Mira por un agujero", "Usa un telescopio", "Mira por una cámara"',
            'OJO: la cámara no puede detectarlo; observa qué ojo usa y márcalo con los botones'
        ],
        scoring: 'Se determina dominancia si ≥66% de las acciones son con el mismo lado. No se puntúa: la lateralidad se describe (perfil mano/pie/ojo), no es mejor ni peor.',
        tips: [
            'No indicar qué mano/pie usar',
            'Las instrucciones deben ser sorpresivas',
            'Observar la primera reacción, no la corregida'
        ],
        contraindications: [
            'Ninguna específica'
        ]
    },

    dap: {
        id: 'dap',
        name: 'Dibujo de Figura Humana (orientativo)',
        icon: '✏️',
        phase: 1,
        duration: '10-15 minutos (dibujo) + análisis',
        description: 'Analiza de forma orientativa la foto de un dibujo de figura humana: mide cómo se reparte el trazo por zonas de la imagen.',
        warning: DAP_AVISO,
        materials: [
            'Papel blanco A4',
            'Lápiz o bolígrafo',
            'Cámara para fotografiar el dibujo'
        ],
        setup: [
            'Proporciona papel y lápiz al alumno/a',
            'Mesa con buena iluminación',
            'Sin modelos o referencias visuales'
        ],
        procedure: [
            'Indica: "Dibuja una persona completa, lo mejor que puedas"',
            'No dar más indicaciones ni ayudar',
            'Tiempo libre (normalmente 10-15 minutos)',
            'Al terminar, fotografía el dibujo',
            'Sube la imagen a la aplicación para análisis'
        ],
        scoring: 'Puntuación orientativa de 0 a 15 según la cantidad de trazo en cada zona de la imagen (arriba, centro, abajo, lados). No reconoce las partes del dibujo y no es una medida validada: un garabato puede puntuar más que una figura completa.',
        tips: [
            'No comentar el dibujo durante la ejecución',
            'Fotografiar con buena luz y sin sombras',
            'El dibujo debe llenar gran parte del papel'
        ],
        contraindications: [
            'Problemas motores severos que impidan dibujar'
        ]
    },

    'side-hop': {
        id: 'side-hop',
        name: 'Test de Salto Lateral',
        icon: '🏃',
        phase: 2,
        duration: '30 segundos',
        description: 'Evalúa la coordinación óculo-podal y resistencia mediante saltos laterales sobre una línea central.',
        materials: [
            'Cinta adhesiva o línea en el suelo',
            'Espacio de 2x2 metros',
            'Dispositivo con cámara'
        ],
        setup: [
            'Marca una línea central en el suelo',
            'El alumno/a se coloca a un lado de la línea',
            'Cámara frontal capturando cuerpo completo'
        ],
        procedure: [
            'Al iniciar, el alumno/a salta de lado a lado cruzando la línea',
            'Los pies deben cruzar completamente la línea en cada salto',
            'Saltar lo más rápido posible durante 30 segundos',
            'Contar el número total de cruces'
        ],
        scoring: 'Se cuenta el número de saltos completados. Mayor número = mejor coordinación.',
        tips: [
            'Demostrar el ejercicio antes',
            'Asegurar superficie no resbaladiza',
            'Permitir un intento de calentamiento'
        ],
        contraindications: [
            'Lesiones en rodillas o tobillos',
            'Problemas cardíacos'
        ]
    },

    dribble: {
        id: 'dribble',
        name: 'Test de Botes de Balón',
        icon: '🏀',
        phase: 2,
        duration: '60 segundos (30s por mano)',
        description: 'Evalúa la velocidad manual y el control motor comparando la mano derecha con la izquierda.',
        materials: [
            'Balón de baloncesto o similar',
            'Espacio despejado',
            'Buena iluminación'
        ],
        setup: [
            'El alumno/a de pie con balón',
            'Cámara capturando desde el frente, de cuerpo entero'
        ],
        procedure: [
            'FASE 1: Botar con la mano DERECHA durante 30 segundos',
            'Pausa de 5 segundos para cambiar el balón de mano',
            'FASE 2: Botar con la mano IZQUIERDA durante 30 segundos',
            'Se compara el rendimiento de ambas manos'
        ],
        scoring: 'Botes con cada mano y asimetría (mano con más botes / mano con menos). Una asimetría cercana a 1 indica manos equilibradas.',
        tips: [
            'El balón debe botar a altura de cintura',
            'Asegurar muy buena iluminación',
            'Evitar movimientos bruscos de cámara'
        ],
        contraindications: [
            'Lesiones en muñecas o brazos'
        ]
    },

    reactive: {
        id: 'reactive',
        name: 'Test de Agilidad Reactiva',
        icon: '⚡',
        phase: 3,
        duration: '2-3 minutos',
        description: 'Evalúa el tiempo de reacción y toma de decisiones ante estímulos visuales direccionales.',
        materials: [
            'Dispositivo con pantalla visible',
            'Espacio para moverse lateralmente'
        ],
        setup: [
            'El alumno/a de pie frente a la pantalla',
            'Distancia para ver claramente los estímulos',
            'Espacio libre a izquierda, derecha y adelante'
        ],
        procedure: [
            'Aparecen estímulos direccionales aleatorios (←, →, ↑)',
            'El alumno/a debe moverse en la dirección indicada lo más rápido posible',
            'Se mide el tiempo desde que aparece el estímulo hasta que inicia el movimiento',
            'Se realizan 10 intentos'
        ],
        scoring: 'Tiempo medio de reacción en milisegundos. <400ms = excelente, 400-600ms = bueno, >600ms = mejorable.',
        tips: [
            'Explicar claramente las direcciones antes',
            'Hacer 2-3 intentos de práctica',
            'Mantener la atención en la pantalla'
        ],
        contraindications: [
            'Problemas visuales no corregidos',
            'Fatiga extrema'
        ]
    },

    // ==================== ADVANCED TESTS (Phase 2) ====================

    gait: {
        id: 'gait',
        name: 'Análisis de Marcha',
        icon: '🚶',
        phase: 2,
        duration: '30 segundos',
        description: 'Evalúa patrones de marcha: cadencia, simetría de pasos, balanceo lateral y vertical.',
        materials: [
            'Pasillo despejado de 6+ metros',
            'Dispositivo con cámara',
            'Superficie plana y antideslizante'
        ],
        setup: [
            'Coloca el dispositivo al final del pasillo',
            'El alumno/a comienza en el extremo opuesto',
            'Asegura captura de cuerpo completo durante la caminata'
        ],
        procedure: [
            'El alumno/a camina hacia la cámara de forma natural',
            'Mantener velocidad constante y cómoda',
            'Dar la vuelta y regresar',
            'Se analizan al menos 10 pasos'
        ],
        scoring: 'Se evalúa: cadencia (pasos/min), simetría L/R, balanceo lateral. Puntuación 0-10.',
        tips: [
            'No dar indicaciones sobre cómo caminar',
            'Evitar calzado con tacón',
            'Buena iluminación lateral'
        ],
        contraindications: [
            'Lesiones activas en piernas',
            'Ayudas técnicas (muletas, etc.)'
        ]
    },

    'vertical-jump': {
        id: 'vertical-jump',
        name: 'Salto Vertical',
        icon: '🦘',
        phase: 2,
        duration: '2-3 minutos (3 intentos)',
        description: 'Mide la altura de salto, tiempo de vuelo y potencia explosiva.',
        materials: [
            'Espacio despejado con techo alto',
            'Dispositivo con cámara',
            'Móvil con acelerómetro (opcional)'
        ],
        setup: [
            'Cámara frontal capturando cuerpo completo',
            'Distancia de 2-3 metros',
            'Superficie estable y no resbaladiza'
        ],
        procedure: [
            'Calibración: el alumno/a permanece de pie 3 segundos',
            'Al indicar, realiza el mejor salto vertical posible',
            'Brazos libres para impulsarse',
            'Se realizan 3 intentos con descanso entre ellos'
        ],
        scoring: 'Se registra el mejor salto como elevación de la cadera en % de la estatura (y en cm si se ha indicado la estatura). Si se ven los pies, también el tiempo de vuelo.',
        tips: [
            'Calentamiento previo de 2 minutos',
            'Permitir movimiento natural de brazos',
            'Descanso de 30s entre intentos'
        ],
        contraindications: [
            'Lesiones en rodillas/tobillos',
            'Problemas cardiovasculares'
        ]
    },

    'dual-task': {
        id: 'dual-task',
        name: 'Test de Tarea Dual',
        icon: '🧠',
        phase: 3,
        duration: '1 minuto (3 fases de 20s)',
        description: 'Evalúa la interferencia cognitivo-motora realizando equilibrio y resta mental simultáneamente.',
        materials: [
            'Dispositivo con cámara',
            'Espacio para equilibrio monopodal'
        ],
        setup: [
            'El alumno/a de pie frente a la cámara',
            'Captura de cuerpo completo',
            'Pantalla visible para responder'
        ],
        procedure: [
            'FASE 1: Solo motor - equilibrio sobre una pierna (20s)',
            'FASE 2: Solo cognitivo - resta de 7 en 7 relajado (20s)',
            'FASE 3: Dual - equilibrio + resta simultáneo (20s)',
            'Se comparan rendimientos'
        ],
        scoring: 'Se calcula el coste dual-task: % de degradación motor y cognitivo bajo condición dual.',
        tips: [
            'Explicar claramente la resta antes',
            'No ayudar con los cálculos',
            'Registrar respuestas en voz alta'
        ],
        contraindications: [
            'Discalculia severa',
            'Ansiedad matemática alta'
        ]
    },

    rhythm: {
        id: 'rhythm',
        name: 'Test de Ritmo',
        icon: '🥁',
        phase: 2,
        duration: '2-3 minutos',
        description: 'Evalúa la sincronización sensoriomotora siguiendo un metrónomo a diferentes tempos.',
        materials: [
            'Dispositivo con audio',
            'Auriculares (recomendado)',
            'Teclado, pantalla táctil o barra espaciadora'
        ],
        setup: [
            'Volumen adecuado para escuchar clicks',
            'El alumno/a con acceso a tecla/pantalla',
            'Sin distracciones auditivas'
        ],
        procedure: [
            'Fase 1: Escuchar el ritmo (4 pulsos)',
            'Fase 2: Tocar al ritmo (16 pulsos)',
            'Se repite a 3 tempos: 60, 90, 120 BPM',
            'Tocar la pantalla o barra espaciadora en cada pulso'
        ],
        scoring: 'Precisión = % de pulsos con un toque a menos de ±80 ms (los pulsos sin toque cuentan como fallo). Variabilidad = desviación estándar de la asincronía.',
        tips: [
            'Empezar por tempo lento',
            'El alumno/a debe anticipar ligeramente',
            'Usar auriculares para mejor precisión'
        ],
        contraindications: [
            'Problemas auditivos no corregidos'
        ]
    },

    'oculo-manual': {
        id: 'oculo-manual',
        name: 'Coordinación Óculo-Manual',
        icon: '👁️',
        phase: 2,
        duration: '2-3 minutos',
        description: 'Evalúa la coordinación ojo-mano mediante el seguimiento y toque de objetivos móviles.',
        materials: [
            'Dispositivo con cámara y pantalla visible para el alumno/a'
        ],
        setup: [
            'El alumno/a de pie frente a la cámara, de cuerpo entero',
            'Debe poder ver la pantalla (cámara frontal o pantalla proyectada)',
            'Buena iluminación'
        ],
        procedure: [
            'Aparecen dianas sobre la imagen, al alcance del brazo',
            'El alumno/a lleva la mano (cualquiera de las dos) a cada diana lo más rápido posible',
            'Se presentan 15 dianas; cada una dispone de 5 segundos antes de contar como fallo',
            'Se mide tiempo de reacción, tiempo de movimiento y aciertos'
        ],
        scoring: 'Tiempo de reacción medio, tiempo de movimiento, % de aciertos, eficiencia de trayectoria.',
        tips: [
            'Mirar directamente los objetivos',
            'Evitar distracciones visuales'
        ],
        contraindications: [
            'Problemas visuales no corregidos',
            'Temblor severo en manos'
        ]
    },

    'motor-precision': {
        id: 'motor-precision',
        name: 'Test de Precisión Motora',
        icon: '🎯',
        phase: 2,
        duration: '3-5 minutos',
        description: 'Evalúa el control motor fino mediante trazado, mantenimiento de posición y dibujo de espirales.',
        materials: [
            'Dispositivo con pantalla táctil',
            'Lápiz stylus (opcional)',
            'Superficie estable'
        ],
        setup: [
            'Dispositivo en horizontal sobre mesa',
            'El alumno/a sentado cómodamente',
            'Brazo apoyado si es necesario'
        ],
        procedure: [
            'Tarea 1: Trazar una línea curva siguiendo el patrón',
            'Tarea 2: Mantener el dedo quieto en un punto 10 segundos',
            'Tarea 3: Dibujar una espiral desde el centro hacia afuera',
            'Se analiza precisión, estabilidad y temblor'
        ],
        scoring: 'Precisión de trazado, índice de temblor, calidad de espiral. Puntuación 0-10.',
        tips: [
            'No apoyar la mano sobre la pantalla',
            'Concentrarse en cada tarea',
            'Respiración tranquila durante estabilidad'
        ],
        contraindications: [
            'Temblor patológico diagnosticado'
        ]
    },

    proprioception: {
        id: 'proprioception',
        name: 'Test de Propiocepción',
        icon: '🧘',
        phase: 3,
        duration: '3-4 minutos',
        description: 'Evalúa la conciencia corporal mediante la reproducción de posiciones articulares sin referencia visual.',
        materials: [
            'Dispositivo con cámara',
            'Espacio para movimiento de brazos',
            'Opcional: venda para ojos'
        ],
        setup: [
            'El alumno/a de pie frente a la cámara',
            'Brazos libres a los lados',
            'Captura de cuerpo superior completo'
        ],
        procedure: [
            'Se muestra una posición de brazos objetivo',
            'El alumno/a observa 3 segundos',
            'Cierra los ojos (o venda) durante 2 segundos',
            'Reproduce la posición de memoria',
            'Se realizan 5 ensayos'
        ],
        scoring: 'Error angular medio (grados). <10° = excelente, 10-20° = bueno, >20° = mejorable.',
        tips: [
            'Asegurar que realmente cierra los ojos',
            'No dar feedback entre ensayos',
            'Variar posiciones entre ensayos'
        ],
        contraindications: [
            'Lesiones en hombros',
            'Vértigo o mareos'
        ]
    },

    'spatial-orientation': {
        id: 'spatial-orientation',
        name: 'Orientación Espacial',
        icon: '🧭',
        phase: 3,
        duration: '3-4 minutos',
        description: 'Evalúa la capacidad de rotación mental: reconocer cómo ha girado una figura.',
        materials: [
            'Dispositivo con pantalla'
        ],
        setup: [
            'El alumno/a sentado frente a la pantalla',
            'Sin girar el dispositivo ni la cabeza'
        ],
        procedure: [
            'Se muestra una figura «antes» y la misma figura girada «después»',
            'El alumno/a indica cómo ha girado: un cuarto de vuelta a la derecha, media vuelta o un cuarto a la izquierda',
            'Se realizan 10 pares de figuras'
        ],
        scoring: 'Porcentaje de giros acertados y tiempo medio de respuesta. Puntuación 0-10.',
        tips: [
            'Explicar bien las opciones de giro con un ejemplo',
            'Tiempo suficiente para responder'
        ],
        contraindications: [
            'Problemas vestibulares',
            'Vértigo o mareos'
        ]
    }
}

export function getTestInstruction(testId: string): TestInstruction | null {
    return TEST_INSTRUCTIONS[testId] || null
}

export function getTestsByPhase(phase: 1 | 2 | 3): TestInstruction[] {
    return Object.values(TEST_INSTRUCTIONS).filter(t => t.phase === phase)
}

