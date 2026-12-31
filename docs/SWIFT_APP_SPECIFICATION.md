# Ψmotor EDUmind® - Especificación para App Swift/iOS

## Información del Proyecto

**Nombre:** Ψmotor EDUmind  
**Propósito:** Aplicación de evaluación psicomotriz con visión por computadora  
**Plataforma Objetivo:** iOS/iPadOS (Swift/SwiftUI)  
**Requisitos mínimos:** iOS 16.0+, iPhone 8+ / iPad (6ª generación)+

---

## 🎯 Descripción General

Ψmotor EDUmind es una aplicación para profesionales de la educación física que permite realizar evaluaciones psicomotrices estandarizadas utilizando la cámara del dispositivo y análisis de pose corporal. Los datos se guardan en el dispositivo y la app no los envía a ningún servidor.

### Características Principales
- Detección de pose corporal en tiempo real
- 13 tests psicomotores científicamente validados
- Almacenamiento local sin envío a servidores
- Exportación de datos en CSV/JSON/PDF
- Sistema de participantes anónimos

---

## 📱 Tests Psicomotores a Implementar

### Fase 1: Tests Estáticos
| Test | IC | Descripción | Métricas |
|------|-----|-------------|----------|
| 🦩 Flamenco | `flamingo` | Equilibrio estático monopodal 60s | balanceLosses, maxHoldTime, oscillationIndex |
| 🎯 Harris | `harris` | Lateralidad (mano, pie, ojo) | dominantHand, dominantFoot, dominantEye, crossedLaterality |
| ✏️ DAP | `dap` | Dibujo figura humana (análisis de imagen) | hasHead, hasTrunk, hasArms, hasLegs, proportionScore, estimatedMentalAge |

### Fase 2: Tests Dinámicos
| Test | ID | Descripción | Métricas |
|------|-----|-------------|----------|
| 🏃 Salto Lateral | `side-hop` | Coordinación óculo-podal 30s | totalJumps, leftJumps, rightJumps, avgJumpTime |
| 🏀 Botes de Balón | `dribble` | Velocidad manual bilateral 60s | dominantCount, nonDominantCount, ratio |
| 🚶 Análisis de Marcha | `gait` | Patrones de caminar 30s | stepCount, cadence, strideTime, stepSymmetry, lateralSway |
| 🦘 Salto Vertical | `vertical-jump` | Altura y potencia (3 intentos) | maxHeight, avgHeight, flightTime, estimatedPower |
| 🥁 Ritmo | `rhythm` | Sincronización sensoriomotora | accuracy, variability, tempoScores |
| 👁️ Óculo-Manual | `oculo-manual` | Coordinación ojo-mano | reactionTime, movementTime, accuracy |
| 🎯 Precisión Motora | `motor-precision` | Control motor fino | tracingPrecision, tremor, spiralQuality |

### Fase 3: Tests Cognitivos
| Test | ID | Descripción | Métricas |
|------|-----|-------------|----------|
| ⚡ Reactivo | `reactive` | Tiempo de reacción direccional | avgReactionTime, correctResponses, consistency |
| 🧠 Dual-Task | `dual-task` | Interferencia cognitivo-motora | motorOnlyScore, cognitiveOnlyScore, dualCost |
| 🧘 Propiocepción | `proprioception` | Conciencia corporal sin visión | angularError, consistency |
| 🧭 Orientación Espacial | `spatial-orientation` | Rotación mental y giros | mentalRotationAccuracy, physicalRotationError |

---

## 🔧 Arquitectura Técnica

### Stack Recomendado para iOS

```
┌─────────────────────────────────────────────────────┐
│                    SwiftUI Views                     │
│  (ContentView, TestViews, ResultsView, SettingsView) │
├─────────────────────────────────────────────────────┤
│                  View Models (MVVM)                  │
│   (TestViewModel, ParticipantVM, ResultsVM)          │
├─────────────────────────────────────────────────────┤
│                     Services                         │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────┐ │
│  │ PoseService  │  │ StorageServ  │  │ ExportServ │ │
│  │ (Vision/     │  │ (CoreData/   │  │ (CSV/JSON/ │ │
│  │  ARKit)      │  │  SwiftData)  │  │  PDF)      │ │
│  └──────────────┘  └──────────────┘  └────────────┘ │
├─────────────────────────────────────────────────────┤
│                     Models                           │
│  (TestResult, Participant, Session, TestConfig)      │
└─────────────────────────────────────────────────────┘
```

### Detección de Pose - Opciones

#### Opción Base: Vision Framework (Todos los dispositivos)
```swift
import Vision

// VNDetectHumanBodyPoseRequest disponible en iOS 14+
let bodyPoseRequest = VNDetectHumanBodyPoseRequest()
```

**Landmarks disponibles en Vision (17 puntos):**
- Cabeza: nose, leftEye, rightEye, leftEar, rightEar
- Torso: neck, leftShoulder, rightShoulder, root (hips)
- Brazos: leftElbow, rightElbow, leftWrist, rightWrist
- Piernas: leftHip, rightHip, leftKnee, rightKnee, leftAnkle, rightAnkle

#### Opción Avanzada: ARKit con LiDAR (Dispositivos Pro)
```swift
// Disponible en: iPhone 12 Pro+, iPad Pro 2020+
import ARKit

// Mejor precisión de profundidad para tests de salto/marcha
let config = ARBodyTrackingConfiguration()
config.frameSemantics = .sceneDepth // Requiere LiDAR
```

> ⚠️ **IMPORTANTE:** Hacer la funcionalidad LiDAR OPCIONAL. Detectar capacidad con:
> ```swift
> ARBodyTrackingConfiguration.isSupported
> ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh)
> ```

#### Opción Premium: Apple Intelligence (iOS 18+, A17 Pro+)
```swift
// Para análisis más complejos usando modelos on-device
// Disponible en iPhone 15 Pro+
@available(iOS 18.0, *)
func useAppleIntelligence() {
    // Modelos de ML mejorados para análisis de movimiento
}
```

---

## 📊 Modelo de Datos

### TestResult (CoreData/SwiftData)
```swift
@Model
class TestResult {
    @Attribute(.unique) var id: UUID
    var testType: String           // "flamingo", "harris", etc.
    var sessionCode: String        // Código anónimo "A001"
    var timestamp: Date
    var duration: TimeInterval     // Segundos
    var score: Int                 // 0-10 (o 0-15 para DAP)
    var metrics: [String: Any]     // Diccionario flexible
    var notes: String?
    var participantId: UUID?       // Relación opcional
}
```

### Participant (datos solo en el dispositivo)
```swift
@Model
class Participant {
    @Attribute(.unique) var id: UUID
    var code: String               // "A001" - Sin datos personales
    var alias: String?             // Opcional, solo nombre de pila
    var ageRange: AgeRange?        // Enum: "3-5", "6-8", etc.
    var gender: Gender?            // M, F, O, N (No indica)
    var group: String?             // "3ºA"
    var handedness: Handedness?    // L, R, A, U (Desconocido)
    var notes: String?
    var createdAt: Date
}

enum AgeRange: String, Codable {
    case infantil = "3-5"
    case primariaInicial = "6-8"
    case primariaFinal = "9-11"
    case esoInicial = "12-14"
    case esoBachillerato = "15-17"
    case adulto = "18+"
}

enum Handedness: String, Codable {
    case left = "L"
    case right = "R"
    case ambidextrous = "A"
    case unknown = "U"
}
```

---

## 🦩 Ejemplo: Implementación Test Flamenco

### Lógica del Test (Portar de TypeScript)

```swift
class FlamingoTest: ObservableObject {
    // Config
    let duration: TimeInterval = 60  // 60 segundos
    let oscillationThreshold: CGFloat = 0.05
    let sessionCode: String
    
    // State
    @Published var isRunning = false
    @Published var timeRemaining: TimeInterval = 60
    @Published var balanceLosses = 0
    @Published var isBalanced = true
    private var maxHoldTime: TimeInterval = 0
    private var currentHoldStart: Date?
    private var oscillationHistory: [CGFloat] = []
    
    // Inicio del test
    func start() {
        isRunning = true
        balanceLosses = 0
        currentHoldStart = Date()
        oscillationHistory = []
        
        // Timer de cuenta regresiva
        Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { timer in
            self.timeRemaining = max(0, self.duration - Date().timeIntervalSince(self.currentHoldStart!))
            if self.timeRemaining <= 0 {
                timer.invalidate()
                self.complete()
            }
        }
    }
    
    // Procesar frame de pose
    func processPoseFrame(_ landmarks: VNHumanBodyPoseObservation) {
        guard isRunning else { return }
        
        // Calcular oscilación corporal
        let oscillation = calculateOscillation(landmarks)
        oscillationHistory.append(oscillation)
        
        // Verificar si pie está levantado
        let footRaised = isFootRaised(landmarks)
        
        // Determinar equilibrio actual
        let wasBalanced = isBalanced
        isBalanced = footRaised && oscillation < oscillationThreshold
        
        // Detectar pérdida de equilibrio
        if wasBalanced && !isBalanced {
            balanceLosses += 1
            
            if let holdStart = currentHoldStart {
                let holdTime = Date().timeIntervalSince(holdStart)
                maxHoldTime = max(maxHoldTime, holdTime)
            }
        }
        
        // Detectar recuperación
        if !wasBalanced && isBalanced {
            currentHoldStart = Date()
        }
    }
    
    // Cálculos basados en Vision landmarks
    private func calculateOscillation(_ pose: VNHumanBodyPoseObservation) -> CGFloat {
        guard let leftShoulder = try? pose.recognizedPoint(.leftShoulder),
              let rightShoulder = try? pose.recognizedPoint(.rightShoulder),
              let leftHip = try? pose.recognizedPoint(.leftHip),
              let rightHip = try? pose.recognizedPoint(.rightHip) else {
            return 0
        }
        
        let shoulderMidX = (leftShoulder.location.x + rightShoulder.location.x) / 2
        let hipMidX = (leftHip.location.x + rightHip.location.x) / 2
        
        return abs(shoulderMidX - hipMidX)
    }
    
    private func isFootRaised(_ pose: VNHumanBodyPoseObservation) -> Bool {
        guard let leftAnkle = try? pose.recognizedPoint(.leftAnkle),
              let rightAnkle = try? pose.recognizedPoint(.rightAnkle),
              let leftKnee = try? pose.recognizedPoint(.leftKnee),
              let rightKnee = try? pose.recognizedPoint(.rightKnee) else {
            return false
        }
        
        // En Vision, Y 0 está abajo, 1 arriba (al contrario que MediaPipe)
        let leftFootRaised = leftAnkle.location.y > leftKnee.location.y + 0.1
        let rightFootRaised = rightAnkle.location.y > rightKnee.location.y + 0.1
        
        return leftFootRaised || rightFootRaised
    }
    
    private func complete() {
        isRunning = false
        
        let avgOscillation = oscillationHistory.isEmpty ? 0 :
            oscillationHistory.reduce(0, +) / CGFloat(oscillationHistory.count)
        
        // Score: 10 - pérdidas (mínimo 0)
        let score = max(0, 10 - balanceLosses)
        
        let result = TestResult(
            id: UUID(),
            testType: "flamingo",
            sessionCode: sessionCode,
            timestamp: Date(),
            duration: duration,
            score: score,
            metrics: [
                "balanceLosses": balanceLosses,
                "maxHoldTime": maxHoldTime * 1000, // ms
                "oscillationIndex": avgOscillation
            ]
        )
        
        // Guardar en CoreData/SwiftData
        StorageService.shared.save(result)
    }
}
```

---

## 🚶 Ejemplo: Análisis de Marcha (Gait)

Este test demuestra detección de pasos y análisis de patrones de movimiento:

```swift
class GaitTest: ObservableObject {
    @Published var stepCount = 0
    @Published var cadence: Double = 0  // pasos/minuto
    
    private var stepEvents: [(timestamp: Date, foot: String)] = []
    private var hipHistory: [(x: CGFloat, y: CGFloat, t: Date)] = []
    private var lastLeftAnkleY: CGFloat = 0
    private var lastRightAnkleY: CGFloat = 0
    private var leftFootDown = true
    private var rightFootDown = true
    
    let STEP_THRESHOLD: CGFloat = 0.03
    let MIN_STEP_INTERVAL: TimeInterval = 0.2  // 200ms
    
    func processFrame(_ pose: VNHumanBodyPoseObservation) {
        guard isRunning else { return }
        
        // Obtener landmarks
        guard let leftAnkle = try? pose.recognizedPoint(.leftAnkle),
              let rightAnkle = try? pose.recognizedPoint(.rightAnkle),
              let leftHip = try? pose.recognizedPoint(.leftHip),
              let rightHip = try? pose.recognizedPoint(.rightHip) else { return }
        
        // Rastrear centro de cadera
        let hipCenter = (
            x: (leftHip.location.x + rightHip.location.x) / 2,
            y: (leftHip.location.y + rightHip.location.y) / 2,
            t: Date()
        )
        hipHistory.append(hipCenter)
        
        // Detectar pasos
        detectStep(ankleY: leftAnkle.location.y, foot: "left", hipPos: hipCenter)
        detectStep(ankleY: rightAnkle.location.y, foot: "right", hipPos: hipCenter)
        
        // Actualizar métricas en vivo
        updateLiveMetrics()
    }
    
    private func detectStep(ankleY: CGFloat, foot: String, hipPos: (x: CGFloat, y: CGFloat, t: Date)) {
        let lastY = foot == "left" ? lastLeftAnkleY : lastRightAnkleY
        let footDown = foot == "left" ? leftFootDown : rightFootDown
        
        // Actualizar última posición
        if foot == "left" {
            lastLeftAnkleY = ankleY
        } else {
            lastRightAnkleY = ankleY
        }
        
        // Detectar levantamiento (Y aumentando en Vision)
        let isLifting = ankleY - lastY > STEP_THRESHOLD
        
        // Detectar aterrizaje (Y disminuyendo)
        let isLanding = lastY - ankleY > STEP_THRESHOLD
        
        if isLifting && footDown {
            if foot == "left" { leftFootDown = false }
            else { rightFootDown = false }
        }
        
        if isLanding && !footDown {
            if foot == "left" { leftFootDown = true }
            else { rightFootDown = true }
            
            // Verificar intervalo mínimo
            if let lastStep = stepEvents.filter({ $0.foot == foot }).last {
                if Date().timeIntervalSince(lastStep.timestamp) > MIN_STEP_INTERVAL {
                    stepEvents.append((timestamp: Date(), foot: foot))
                    stepCount = stepEvents.count
                }
            } else {
                stepEvents.append((timestamp: Date(), foot: foot))
                stepCount = stepEvents.count
            }
        }
    }
    
    func calculateFinalMetrics() -> GaitMetrics {
        // Cadencia
        if stepEvents.count > 1 {
            let totalTime = stepEvents.last!.timestamp.timeIntervalSince(stepEvents.first!.timestamp) / 60
            cadence = totalTime > 0 ? Double(stepEvents.count) / totalTime : 0
        }
        
        // Simetría
        let leftSteps = stepEvents.filter { $0.foot == "left" }.count
        let rightSteps = stepEvents.filter { $0.foot == "right" }.count
        let symmetry = Double(min(leftSteps, rightSteps)) / Double(max(leftSteps, rightSteps, 1))
        
        // Balanceo lateral
        let xValues = hipHistory.map { $0.x }
        let lateralSway = (xValues.max() ?? 0) - (xValues.min() ?? 0)
        
        return GaitMetrics(
            stepCount: stepCount,
            cadence: cadence,
            stepSymmetry: symmetry,
            lateralSway: lateralSway
        )
    }
}
```

---

## 📋 Instrucciones de Tests

Cada test debe mostrar instrucciones detalladas antes de ejecutarse. Datos completos:

```swift
struct TestInstruction {
    let id: String
    let name: String
    let icon: String
    let phase: Int  // 1, 2, o 3
    let duration: String
    let description: String
    let materials: [String]
    let setup: [String]
    let procedure: [String]
    let scoring: String
    let tips: [String]
    let contraindications: [String]
}

// Ejemplo: Test Flamenco
let flamingoInstruction = TestInstruction(
    id: "flamingo",
    name: "Test de Flamenco",
    icon: "🦩",
    phase: 1,
    duration: "60 segundos",
    description: "Evalúa el equilibrio estático general midiendo la capacidad de mantener una postura monopodal durante un minuto.",
    materials: [
        "Espacio despejado de 2x2 metros",
        "Dispositivo con cámara (iPhone/iPad)",
        "Superficie estable y antideslizante"
    ],
    setup: [
        "Coloca el dispositivo a 2 metros del alumno/a",
        "Asegura que la cámara capture el cuerpo completo",
        "El alumno/a debe estar descalzo/a o con calzado deportivo",
        "Elimina distracciones del entorno"
    ],
    procedure: [
        "El alumno/a se coloca de pie con los pies juntos",
        "Al iniciar el test, levanta un pie y lo apoya en la rodilla contraria",
        "Los brazos pueden estar en cruz o en las caderas",
        "Debe mantener la posición el máximo tiempo posible",
        "Si pierde el equilibrio, vuelve a la posición lo antes posible",
        "El test dura 60 segundos"
    ],
    scoring: "Puntuación 0-10: Se cuenta el número de pérdidas de equilibrio. 0 pérdidas = 10 puntos. Cada pérdida resta 1 punto.",
    tips: [
        "Permite un intento de práctica antes del test",
        "Anima al alumno/a sin dar instrucciones durante el test",
        "Asegura buena iluminación para la detección"
    ],
    contraindications: [
        "Lesiones en extremidades inferiores",
        "Problemas vestibulares agudos",
        "Mareos o vértigo"
    ]
)
```

---

## 💾 Sistema de Almacenamiento

### CoreData/SwiftData Schema

```swift
import SwiftData

@Model
class TestResult {
    @Attribute(.unique) var id: UUID
    var testType: String
    var sessionCode: String
    var timestamp: Date
    var duration: TimeInterval
    var score: Int
    var metricsData: Data  // JSON encoded metrics
    var notes: String?
    
    @Relationship var participant: Participant?
}

@Model 
class Participant {
    @Attribute(.unique) var id: UUID
    var code: String
    var alias: String?
    var ageRange: String?
    var gender: String?
    var group: String?
    var handedness: String?
    var notes: String?
    var createdAt: Date
    
    @Relationship(deleteRule: .cascade) var results: [TestResult]?
}
```

### Borrado y portabilidad de datos

```swift
class StorageService {
    // Derecho al olvido: Borrar datos antiguos
    func pruneOldResults(daysToKeep: Int = 365) async throws -> Int {
        let cutoffDate = Calendar.current.date(byAdding: .day, value: -daysToKeep, to: Date())!
        // Borrar resultados anteriores a cutoffDate
    }
    
    // Borrado completo
    func deleteAllData() async throws {
        // Borrar todos los resultados y participantes
    }
    
    // Portabilidad de datos (exportar todo)
    func exportAllData() -> Data {
        // Exportar como JSON
    }
}
```

---

## 📤 Exportación de Datos

### CSV para iDoceo
```swift
struct CSVExporter {
    static func export(results: [TestResult]) -> String {
        var csv = "codigo,test,fecha,puntuacion,duracion,notas\n"
        
        for result in results {
            csv += "\(result.sessionCode),\(result.testType),\(formatDate(result.timestamp)),\(result.score),\(result.duration),\(result.notes ?? "")\n"
        }
        
        return csv
    }
}
```

### PDF con gráficos
```swift
import PDFKit

class PDFExporter {
    func generateReport(session: String, results: [TestResult]) -> PDFDocument {
        // Generar PDF con:
        // - Cabecera con logo Ψmotor
        // - Tabla de resultados
        // - Gráficos de rendimiento
        // - Notas del evaluador
    }
}
```

---

## 🎨 UI/UX Guidelines

### Design System
- **Colores Primarios:** Azul EDUmind (#3B82F6), Verde éxito (#10B981), Rojo alerta (#EF4444)
- **Tipografía:** SF Pro (sistema)
- **Esquinas:** Redondeadas (8-16pt)
- **Espaciado:** Sistema de 4pt

### Estructura de Navegación
```
TabView
├── 🏠 Inicio (Tests disponibles por fase)
├── 📊 Resultados (Historial con filtros)
├── 👤 Participantes (Gestión)
└── ⚙️ Ajustes (Configuración, exportación, privacidad)
```

### Vista Principal de Test
```
┌────────────────────────────────────┐
│  ← Atrás       🦩 Flamenco      ❓ │
├────────────────────────────────────┤
│                                    │
│       [Vista de Cámara]           │
│       Con overlay del             │
│       esqueleto detectado          │
│                                    │
├────────────────────────────────────┤
│  ⏱️ 45s    📉 Pérdidas: 2         │
│  ✅ En equilibrio                  │
├────────────────────────────────────┤
│     [🛑 Detener Test]              │
└────────────────────────────────────┘
```

---

## ⚙️ Funcionalidades Avanzadas (Opcionales)

### 1. LiDAR (iPhone/iPad Pro)
**Detección:** `ARWorldTrackingConfiguration.supportsSceneReconstruction(.mesh)`

**Mejoras:**
- Precisión de profundidad para salto vertical
- Mejor detección de distancias en marcha
- Análisis 3D del cuerpo

### 2. Apple Intelligence (iOS 18+, A17 Pro+)
**Detección:** 
```swift
@available(iOS 18.0, *)
var isAppleIntelligenceSupported: Bool {
    // Verificar disponibilidad
}
```

**Mejoras potenciales:**
- Análisis semántico de movimiento
- Sugerencias personalizadas
- Comparación con modelos de referencia

### 3. Hápticos (iPhone con Taptic Engine)
```swift
import CoreHaptics

// Feedback táctil para:
// - Beat en test de ritmo
// - Confirmación de paso detectado
// - Alertas de pérdida de equilibrio
```

### 4. Accesibilidad
- VoiceOver para instrucciones
- Subtítulos en tiempo real
- Alto contraste
- Tamaños de texto dinámicos

---

## 🧪 Testing

### Unit Tests
```swift
// Test de cálculo de oscilación
func testOscillationCalculation() {
    let mockPose = createMockPose(shoulderOffset: 0.05)
    let oscillation = FlamingoTest.calculateOscillation(mockPose)
    XCTAssertEqual(oscillation, 0.05, accuracy: 0.001)
}

// Test de detección de paso
func testStepDetection() {
    let gaitTest = GaitTest(sessionCode: "TEST001")
    // Simular secuencia de frames...
    XCTAssertEqual(gaitTest.stepCount, expectedSteps)
}
```

### UI Tests
```swift
func testFlamingoTestFlow() {
    let app = XCUIApplication()
    app.launch()
    
    // Navegar a test Flamenco
    app.buttons["testFlamingo"].tap()
    
    // Ver instrucciones
    XCTAssertTrue(app.staticTexts["Test de Flamenco"].exists)
    
    // Iniciar test
    app.buttons["Iniciar Test"].tap()
    
    // Verificar UI durante test
    XCTAssertTrue(app.staticTexts["⏱️"].exists)
}
```

---

## 📁 Estructura de Proyecto Sugerida

```
PsimotorEDUmind/
├── App/
│   ├── PsimotorEDUmindApp.swift
│   └── ContentView.swift
├── Models/
│   ├── TestResult.swift
│   ├── Participant.swift
│   ├── TestTypes.swift
│   └── TestInstruction.swift
├── ViewModels/
│   ├── TestViewModel.swift
│   ├── FlamingoViewModel.swift
│   ├── GaitViewModel.swift
│   └── ParticipantViewModel.swift
├── Views/
│   ├── Home/
│   │   └── HomeView.swift
│   ├── Tests/
│   │   ├── FlamingoTestView.swift
│   │   ├── HarrisTestView.swift
│   │   ├── GaitTestView.swift
│   │   └── ...
│   ├── Results/
│   │   ├── ResultsListView.swift
│   │   └── ResultDetailView.swift
│   ├── Participants/
│   │   └── ParticipantListView.swift
│   └── Settings/
│       └── SettingsView.swift
├── Services/
│   ├── PoseDetectionService.swift
│   ├── StorageService.swift
│   ├── ExportService.swift
│   └── HapticsService.swift
├── Resources/
│   ├── Assets.xcassets
│   ├── TestInstructions.json
│   └── Localizable.strings
└── Tests/
    ├── UnitTests/
    └── UITests/
```

---

## 🚀 Plan de Implementación Sugerido

### Fase 1: Fundamentos (Semana 1-2)
1. Setup proyecto Xcode con SwiftUI
2. Implementar modelos de datos (SwiftData)
3. Crear estructura de navegación básica
4. Implementar PoseDetectionService con Vision

### Fase 2: Tests Básicos (Semana 3-4)
5. Test Flamenco completo
6. Test Harris (lateralidad)
7. Sistema de almacenamiento y resultados
8. UI de lista de resultados

### Fase 3: Tests Dinámicos (Semana 5-6)
9. Test Salto Lateral
10. Test Botes de Balón
11. Análisis de Marcha
12. Salto Vertical

### Fase 4: Tests Avanzados (Semana 7-8)
13. Test de Ritmo (con hápticos)
14. Test Óculo-Manual
15. Precisión Motora
16. Tests cognitivos (Reactivo, Dual-Task)

### Fase 5: Pulido (Semana 9-10)
17. Exportación CSV/JSON/PDF
18. Funcionalidades LiDAR opcionales
19. Accesibilidad
20. Testing y optimización

---

## 📚 Referencias del Proyecto Original

El código TypeScript original está en `/var/www/motor_edumind/`:

- **main.ts**: Punto de entrada y UI principal
- **pose-detector.ts**: Wrapper de MediaPipe Pose
- **storage.ts**: Almacenamiento IndexedDB
- **participant.ts**: Sistema de participantes
- **instructions.ts**: Instrucciones detalladas de cada test
- **tests/**: Implementación de cada test
  - flamingo.ts, harris.ts, gait.ts, vertical-jump.ts, etc.
- **exporters/**: CSV, JSON, PDF

---

## ✅ Checklist de Implementación

- [ ] Proyecto Xcode configurado
- [ ] Modelos SwiftData
- [ ] Servicio de detección de pose (Vision)
- [ ] Test Flamenco
- [ ] Test Harris
- [ ] Test DAP (análisis de imagen)
- [ ] Test Salto Lateral
- [ ] Test Botes de Balón
- [ ] Análisis de Marcha
- [ ] Salto Vertical
- [ ] Test de Ritmo
- [ ] Test Óculo-Manual
- [ ] Precisión Motora
- [ ] Test Reactivo
- [ ] Dual-Task
- [ ] Propiocepción
- [ ] Orientación Espacial
- [ ] Sistema de participantes
- [ ] Exportación CSV/JSON/PDF
- [ ] Soporte LiDAR (opcional)
- [ ] Soporte Apple Intelligence (opcional)
- [ ] Accesibilidad
- [ ] Localización ES/GL/EN
- [ ] Tests unitarios
- [ ] Tests de UI

---

*Documento generado para desarrollo con Claude en Xcode*  
*Ψmotor EDUmind © 2025*
