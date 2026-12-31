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
// Ψmotor EDUmind - Main Entry Point
// Psychomotor Analysis PWA - Complete UI with Instructions
// ==========================================

import './style.css'
import { CameraManager } from './camera'
import type { PoseDetector as PoseDetectorType, PoseFrame } from './pose-detector'
import type { ResultIdentity, TestResult } from './types'
import { TEST_REGISTRY, getTestDefinition, testIcon, testMaxScore, testDisplayName } from './test-registry'
import type { ActiveTest, LauncherContext } from './launchers/context'
// Participant system
import {
  getCurrentParticipant, getAllParticipants, getParticipantByCode, getParticipantById, setCurrentParticipant, createParticipant,
  saveParticipant, clearCurrentParticipant, clearParticipantsData, getParticipantFormHTML, parseParticipantForm
} from './participant'
import { DrawingCapture } from './drawing/capture'
import { DAPAnalyzer } from './drawing/analyzer'
import { interpretDAPResult, formatDAPInterpretation } from './drawing/interpretation'
import { DAP_AVISO, DAP_ROTULO_PUNTUACION } from './drawing/orientativo'
import { getTestInstruction } from './instructions'
import { generateSessionCode, getAllResults, getResultsBySession, deleteAllData, setResultEnricher, setSaveErrorHandler } from './storage'
import { SignalQualityMonitor } from './signal-quality'
import { CalibrationSampler } from './calibration'
import { describeSignalQuality, describeCalibration, signalQualityWarning } from './quality-presenter'
import { evaluateResultMetrics } from './norms'
import { FramingChecker } from './protocol'
import { metricLabel } from './metric-labels'
import { scoreLabel, isDescriptiveTest } from './score-presenter'
import { isValidResult } from './validity'
import { BATTERIES, getBattery, nextBatteryTest, summarizeLateralidadBattery, summarizeCrossedLaterality } from './batteries'
import { exportAllToCSV } from './exporters/csv'
import { exportAllToJSON } from './exporters/json'
import {
  CAMERA_OPTIONAL_TEST_IDS,
  getDefaultTestStatusMessage,
  isTestEnabled,
  resolveResultParticipantLabel
} from './session-rules'
import { logRuntimeEvent } from './runtime-monitor'

// Zonas del hub derivadas del registro central de tests
const HUB_ZONES = TEST_REGISTRY.map((def) => ({
  buttonId: def.buttonId,
  testId: def.id,
  icon: def.icon,
  name: def.name,
  focus: def.focus,
  mundo: def.mundo,
  x: def.hub.x,
  y: def.hub.y
}))

const HUB_ZONE_BY_TEST_ID = new Map(HUB_ZONES.map((zone) => [zone.testId, zone]))
// Pruebas en las que el participante mira la pantalla y responde a lo que ve
// en ella: su imagen se muestra en espejo (vídeo y esqueleto volteados con CSS)
const MIRRORED_TEST_TYPES = new Set(['reactive'])

const CAMERA_OPTIONAL_TEST_TYPES = new Set(
  TEST_REGISTRY.filter((def) => !def.requiresCamera).map((def) => def.id)
)

// App state
let camera: CameraManager | null = null
let poseDetector: PoseDetectorType | null = null
let drawingCapture: DrawingCapture
let dapAnalyzer: DAPAnalyzer
let drawPoseSkeleton: ((
  ctx: CanvasRenderingContext2D,
  landmarks: PoseFrame['landmarks'],
  canvasWidth: number,
  canvasHeight: number
) => void) | null = null

let currentTest: ActiveTest | null = null
let activeExecutionTestId: string | null = null
let returnToHubTimer: number | null = null
let completedTestsInSession = new Set<string>()
let sessionCode = generateSessionCode()
let showAllHistory = false  // Toggle between current session and all history
let overlayCtx: CanvasRenderingContext2D | null = null
let rhythmKeydownHandler: ((e: KeyboardEvent) => void) | null = null
let rhythmTouchHandler: ((e: TouchEvent) => void) | null = null
let isCameraReady = false
let cameraActivationInProgress = false
let lastCameraActivationAttempt = 0
const CAMERA_ACTIVATION_COOLDOWN_MS = 1500

// Fase A: calidad de señal y calibración espacial por prueba
let signalMonitor = new SignalQualityMonitor()
let calibrationSampler = new CalibrationSampler()

// Fase C: chequeo de encuadre previo a la prueba
const framingChecker = new FramingChecker()
let lastFramingUpdate = 0
const FRAMING_UPDATE_INTERVAL_MS = 500

// Puerta de preparación: encuadre correcto + cuenta atrás antes de medir
let preparationInProgress = false
const FRAMING_WAIT_TIMEOUT_MS = 20000

// Batería activa (sistema plugin): pruebas completadas dentro de ella
let activeBatteryId: string | null = null
let batteryCompletedTests = new Set<string>()

// Adjunta calidad de señal y calibración a todo resultado que se persista
// mientras hay una prueba activa (registrado como enriquecedor en storage)
function enrichResultWithRunQuality(result: TestResult): void {
  if (!currentTest) return

  const report = signalMonitor.getReport()
  if (report) {
    result.signalQuality = report
  }

  // No pisar la calibración calculada por el propio test (más precisa)
  const heightCm = getCurrentParticipant()?.heightCm
  if (heightCm && !result.calibration) {
    const calibration = calibrationSampler.createCalibration(heightCm)
    if (calibration) {
      result.calibration = calibration
    }
  }
}

setResultEnricher(enrichResultWithRunQuality)

// Si el navegador no deja guardar (almacenamiento lleno, modo privado…),
// el docente debe saberlo: el resultado no quedará en el historial
setSaveErrorHandler((error, result) => {
  logRuntimeEvent('storage.save.failed', {
    testType: result.testType,
    message: error instanceof Error ? error.message : String(error)
  })
  updateTestStatus('❌ <strong>No se pudo guardar el resultado</strong> en este dispositivo. Anótalo a mano y revisa el espacio de almacenamiento del navegador.')
})

const app = document.getElementById('app')!

function renderHubZones(): string {
  return HUB_ZONES.map((zone) => `
    <button
      class="hub-zone hub-zone--pending"
      id="${zone.buttonId}"
      data-test="${zone.testId}"
      data-mundo="${zone.mundo}"
      style="--zone-x:${zone.x}%; --zone-y:${zone.y}%; --zone-mundo:var(--lm-${zone.mundo}); --zone-mundo-text:var(--lm-${zone.mundo}-text)"
      aria-label="${zone.name} (${zone.focus})">
      <span class="hub-zone__icon">${zone.icon}</span>
      <span class="hub-zone__name">${zone.name}</span>
      <span class="hub-zone__focus">${zone.focus}</span>
      <span class="hub-zone__state">Pendiente</span>
    </button>
  `).join('')
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getResultIdentity(): ResultIdentity {
  const participant = getCurrentParticipant()
  return {
    sessionCode,
    participantId: participant?.id,
    participantCode: participant?.code,
    participantAlias: participant?.alias,
    participantGroup: participant?.group,
    participantAgeRange: participant?.ageRange
  }
}

function clearGlobalTestActions(): void {
  delete (window as any).submitCognitiveResponse
  delete (window as any).confirmProprioception
  delete (window as any).submitRotation
  delete (window as any).recordHarrisSide
}

function detachRhythmInputListeners(): void {
  if (rhythmKeydownHandler) {
    document.removeEventListener('keydown', rhythmKeydownHandler)
    rhythmKeydownHandler = null
  }
  if (rhythmTouchHandler) {
    document.removeEventListener('touchstart', rhythmTouchHandler)
    rhythmTouchHandler = null
  }
}

function clearTestRuntimeState(): void {
  detachRhythmInputListeners()
  clearGlobalTestActions()
  // Cada prueba arranca con medición de calidad y calibración limpias
  signalMonitor.reset()
  calibrationSampler.reset()

  // Registrar si la prueba arranca sin encuadre correcto (trazabilidad)
  const framing = framingChecker.getStatus()
  if (framing.sampled && !framing.ready) {
    logRuntimeEvent('test.start.framing.notready', { issues: framing.issues.join(' | ') })
  }
  framingChecker.reset()
  hideFramingStatus()
}

function finishCurrentTest(options: { autoReturn?: boolean; delayMs?: number; markCompleted?: boolean } = {}): void {
  const { autoReturn = true, delayMs = 1800, markCompleted = true } = options
  clearTestRuntimeState()
  if (markCompleted && activeExecutionTestId) {
    completedTestsInSession.add(activeExecutionTestId)

    // Avance de la batería activa: registrar y ofrecer la siguiente
    if (activeBatteryId) {
      const battery = getBattery(activeBatteryId)
      if (battery?.testIds.includes(activeExecutionTestId)) {
        batteryCompletedTests.add(activeExecutionTestId)
        const remaining = nextBatteryTest(battery, batteryCompletedTests)
        if (!remaining) {
          void finishBattery(battery.id)
        } else {
          updateBatteryBanner()
        }
      }
    }
  }
  currentTest = null
  updateHubProgressIndicators()

  if (autoReturn) {
    scheduleReturnToHub(delayMs)
  }
}

function stopCapturePipeline(): void {
  poseDetector?.close()
  poseDetector = null
  drawPoseSkeleton = null
  framingChecker.reset()
  hideFramingStatus()

  camera?.stop()
  camera = null
  isCameraReady = false
  cameraActivationInProgress = false

  const cameraControls = document.getElementById('cameraControls')
  if (cameraControls) {
    cameraControls.style.display = 'none'
  }

  const cameraOverlay = document.getElementById('cameraOverlay')
  if (cameraOverlay) {
    cameraOverlay.style.display = 'flex'
    cameraOverlay.innerHTML = `
      <p>📷 Haz clic para activar la cámara</p>
      <p class="camera-overlay__hint">Se usará la cámara trasera por defecto para mejor análisis</p>
    `
  }

  const cameraStatus = document.getElementById('cameraStatus')
  if (cameraStatus) {
    cameraStatus.textContent = 'Cámara inactiva'
  }

  const overlayEl = document.getElementById('overlay') as HTMLCanvasElement | null
  if (overlayEl) {
    const ctx = overlayEl.getContext('2d')
    ctx?.clearRect(0, 0, overlayEl.width, overlayEl.height)
    overlayCtx = ctx
  } else {
    overlayCtx = null
  }
}

function enterExecutionMode(testId: string): void {
  if (returnToHubTimer !== null) {
    window.clearTimeout(returnToHubTimer)
    returnToHubTimer = null
  }

  activeExecutionTestId = testId

  const hubView = document.getElementById('hubView')
  const executionView = document.getElementById('executionView')
  const executionTitle = document.getElementById('executionTitle')
  const executionCameraStage = document.getElementById('executionCameraStage')
  const executionDAPStage = document.getElementById('executionDAPStage')
  const zone = HUB_ZONE_BY_TEST_ID.get(testId)
  const usesCamera = !CAMERA_OPTIONAL_TEST_TYPES.has(testId)

  hubView?.classList.add('hub-view--hidden')
  executionView?.classList.remove('execution-view--hidden')

  if (executionTitle) {
    executionTitle.textContent = zone
      ? `${zone.icon} ${zone.name} · ${zone.focus}`
      : 'Prueba psicomotriz'
  }

  executionCameraStage?.classList.toggle('execution-stage--hidden', !usesCamera)
  // Imagen en espejo solo de presentación (CSS): el participante se ve como
  // en un espejo. Las coordenadas que usa la corrección no cambian.
  document.getElementById('cameraContainer')?.classList.toggle('camera-container--mirror', MIRRORED_TEST_TYPES.has(testId))
  executionDAPStage?.classList.toggle('execution-stage--hidden', testId !== 'dap')

  if (usesCamera) {
    const cameraOverlay = document.getElementById('cameraOverlay')
    const cameraStatus = document.getElementById('cameraStatus')
    if (cameraOverlay) {
      cameraOverlay.style.display = 'flex'
    }
    if (cameraStatus) {
      cameraStatus.textContent = 'Preparando cámara para la prueba...'
    }
  } else {
    stopCapturePipeline()
    if (testId === 'dap') {
      updateTestStatus('✏️ Sube la foto del dibujo. Prueba orientativa, no diagnóstica.')
    }
  }

  updateHubProgressIndicators()
  updateTestAvailability()
}

function exitExecutionMode(): void {
  if (returnToHubTimer !== null) {
    window.clearTimeout(returnToHubTimer)
    returnToHubTimer = null
  }

  clearTestRuntimeState()
  currentTest = null
  activeExecutionTestId = null

  stopCapturePipeline()

  const hubView = document.getElementById('hubView')
  const executionView = document.getElementById('executionView')
  executionView?.classList.add('execution-view--hidden')
  hubView?.classList.remove('hub-view--hidden')

  updateHubProgressIndicators()
  updateTestAvailability()
}

function scheduleReturnToHub(delayMs = 1800): void {
  if (returnToHubTimer !== null) {
    window.clearTimeout(returnToHubTimer)
  }

  returnToHubTimer = window.setTimeout(() => {
    returnToHubTimer = null
    exitExecutionMode()
  }, delayMs)
}

function updateHubProgressIndicators(): void {
  const participantReady = Boolean(getCurrentParticipant())
  const executionLocked = Boolean(currentTest || activeExecutionTestId)

  HUB_ZONES.forEach((zone) => {
    const btn = document.getElementById(zone.buttonId) as HTMLButtonElement | null
    if (!btn) return

    const completed = completedTestsInSession.has(zone.testId)
    const active = activeExecutionTestId === zone.testId
    const enabled = isTestEnabled(zone.buttonId, participantReady, isCameraReady, CAMERA_OPTIONAL_TEST_IDS) && !executionLocked

    btn.disabled = !enabled
    btn.classList.toggle('hub-zone--completed', completed)
    btn.classList.toggle('hub-zone--pending', !completed)
    btn.classList.toggle('hub-zone--active', active)

    const stateEl = btn.querySelector<HTMLElement>('.hub-zone__state')
    if (stateEl) {
      stateEl.textContent = completed ? 'Realizada' : 'Pendiente'
    }
  })

  const completedCount = completedTestsInSession.size
  const totalCount = HUB_ZONES.length

  const hubProgress = document.getElementById('hubProgress')
  if (hubProgress) {
    hubProgress.textContent = `${completedCount}/${totalCount} pruebas completadas en la sesión`
  }
}

function syncOverlayToCamera(): void {
  const overlayEl = document.getElementById('overlay') as HTMLCanvasElement | null
  if (!overlayEl || !camera) return

  const dims = camera.getDimensions()
  if (dims.width > 0 && dims.height > 0) {
    overlayEl.width = dims.width
    overlayEl.height = dims.height
  }
}

function getResultParticipantLabel(result: TestResult): string | null {
  return resolveResultParticipantLabel(result)
}

function getCameraPreflightIssue(): string | null {
  if (!window.isSecureContext) {
    return '❌ La cámara requiere HTTPS seguro. Abre la app en https://'
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return '❌ Este navegador no soporta acceso a cámara (getUserMedia)'
  }

  return null
}

async function getCameraPermissionState(): Promise<PermissionState | 'unknown'> {
  if (!('permissions' in navigator) || !navigator.permissions?.query) return 'unknown'
  try {
    const status = await navigator.permissions.query({ name: 'camera' as PermissionName })
    return status.state
  } catch {
    return 'unknown'
  }
}

function updateParticipantCTAVisibility() {
  const ctaEl = document.getElementById('participantCTA')
  if (!ctaEl) return

  ctaEl.classList.toggle('participant-cta--hidden', Boolean(getCurrentParticipant()))
}

function updateTestAvailability() {
  const participantReady = Boolean(getCurrentParticipant())
  const executionLocked = Boolean(currentTest || activeExecutionTestId)

  document.querySelectorAll<HTMLButtonElement>('.hub-zone').forEach((btn) => {
    const enabled = isTestEnabled(btn.id, participantReady, isCameraReady, CAMERA_OPTIONAL_TEST_IDS) && !executionLocked
    btn.disabled = !enabled
  })

  updateHubProgressIndicators()

  if (currentTest || activeExecutionTestId) return
  updateTestStatus(getDefaultTestStatusMessage(participantReady, isCameraReady))
}

function ensureParticipantBeforeTest(): boolean {
  if (getCurrentParticipant()) return true

  updateTestStatus('👤 Añade los datos del participante antes de iniciar la prueba.')
  showParticipantModal()
  return false
}

function startTestFlow(testId: string, onStart: () => void | Promise<void>) {
  if (!ensureParticipantBeforeTest()) return
  showTestInstructions(testId, () => {
    void onStart()
  })
}

// ==================== BATERÍAS GUIADAS ====================

function startBattery(batteryId: string): void {
  if (!ensureParticipantBeforeTest()) return
  const battery = getBattery(batteryId)
  if (!battery || currentTest || preparationInProgress) return

  activeBatteryId = batteryId
  batteryCompletedTests = new Set()
  updateBatteryBanner()
  launchNextBatteryTest()
}

function cancelBattery(): void {
  activeBatteryId = null
  batteryCompletedTests = new Set()
  updateBatteryBanner()
}

function launchNextBatteryTest(): void {
  if (!activeBatteryId) return
  const battery = getBattery(activeBatteryId)
  if (!battery) return

  const nextId = nextBatteryTest(battery, batteryCompletedTests)
  if (!nextId) {
    void finishBattery(battery.id)
    return
  }
  startTestFlow(nextId, () => beginExecutionForTest(nextId))
}

// Aviso persistente de progreso de la batería en el panel lateral
function updateBatteryBanner(): void {
  const banner = document.getElementById('batteryBanner')
  if (!banner) return

  if (!activeBatteryId) {
    banner.hidden = true
    banner.innerHTML = ''
    return
  }

  const battery = getBattery(activeBatteryId)
  if (!battery) return

  const done = battery.testIds.filter(id => batteryCompletedTests.has(id)).length
  const nextId = nextBatteryTest(battery, batteryCompletedTests)
  const nextZone = nextId ? HUB_ZONE_BY_TEST_ID.get(nextId) : null

  banner.hidden = false
  banner.innerHTML = `
    <strong>${battery.icon} ${battery.name}</strong>
    <span>${done}/${battery.testIds.length} pruebas</span>
    ${nextZone ? `<button class="btn btn--primary btn--small" id="batteryNextButton">Siguiente: ${nextZone.icon} ${nextZone.name}</button>` : ''}
    <button class="btn btn--small" id="batteryCancelButton">Cancelar</button>
  `
  document.getElementById('batteryNextButton')?.addEventListener('click', launchNextBatteryTest)
  document.getElementById('batteryCancelButton')?.addEventListener('click', cancelBattery)
}

async function finishBattery(batteryId: string): Promise<void> {
  const battery = getBattery(batteryId)
  activeBatteryId = null
  batteryCompletedTests = new Set()
  updateBatteryBanner()
  if (!battery) return

  if (battery.summaryKind === 'lateralidad') {
    // Resumen del cribado con los resultados de esta sesión
    const sessionResults = await getResultsBySession(sessionCode)
    const participant = getCurrentParticipant()
    const relevant = participant
      ? sessionResults.filter(r => r.participantId === participant.id)
      : sessionResults
    const summary = summarizeLateralidadBattery(relevant)

    const indicatorsHTML = summary.indicators.map(i => `
      <div class="result-norms__item">
        <span>${i.detected ? '🔶' : '✅'} <strong>${escapeHtml(i.label)}</strong></span>
        <small>${escapeHtml(i.detail)}</small>
      </div>
    `).join('')

    showModal(`${battery.icon} ${battery.name} — Resumen`, `
      <div class="result-modal">
        <div class="result-status ${summary.flagged >= 2 ? 'result-status--warning' : 'result-status--success'}">
          ${escapeHtml(summary.levelLabel)} (${summary.flagged}/${summary.evaluated} indicadores)
        </div>
        <div class="result-norms">
          ${indicatorsHTML}
        </div>
        <p class="battery-recommendation">${escapeHtml(summary.recommendation)}</p>
        <small class="result-norms__disclaimer">${escapeHtml(summary.disclaimer)}</small>
      </div>
    `)
  } else if (battery.summaryKind === 'lateralidad-cruzada') {
    // Perfil lateral descriptivo con los resultados de esta sesión
    const sessionResults = await getResultsBySession(sessionCode)
    const participant = getCurrentParticipant()
    const relevant = participant
      ? sessionResults.filter(r => r.participantId === participant.id)
      : sessionResults
    const summary = summarizeCrossedLaterality(relevant)
    const sideName = { L: 'Izquierda', R: 'Derecha', A: 'Sin preferencia clara' }

    const profileHTML = summary.profile ? `
      <table class="result-metrics">
        <thead><tr><th>Segmento</th><th>Lado preferido</th></tr></thead>
        <tbody>
          <tr><td>✋ Mano</td><td><strong>${sideName[summary.profile.hand]}</strong></td></tr>
          <tr><td>🦶 Pie</td><td><strong>${sideName[summary.profile.foot]}</strong></td></tr>
          <tr><td>👁️ Ojo</td><td><strong>${sideName[summary.profile.eye]}</strong></td></tr>
        </tbody>
      </table>` : ''
    const performanceHTML = summary.handPerformance ? `
      <div class="result-norms">
        <div class="result-norms__item">
          <span><strong>Rendimiento manual (botes)</strong></span>
          <small>${escapeHtml(summary.handPerformance.detail)}</small>
        </div>
      </div>` : ''

    showModal(`${battery.icon} ${battery.name} — Resumen`, `
      <div class="result-modal">
        <div class="result-status ${summary.pattern === 'homogenea' ? 'result-status--success' : 'result-status--warning'}">
          ${escapeHtml(summary.patternLabel)}
        </div>
        ${profileHTML}
        ${performanceHTML}
        <p class="battery-recommendation">${escapeHtml(summary.recommendation)}</p>
        <small class="result-norms__disclaimer">${escapeHtml(summary.disclaimer)}</small>
      </div>
    `)
  } else {
    updateTestStatus(`✅ <strong>${battery.icon} ${battery.name} completada.</strong> Revisa los resultados en el panel derecho o exporta el informe.`)
  }
}

// ==================== MODAL SYSTEM ====================

function showModal(title: string, content: string, onConfirm?: () => void) {
  const modal = document.createElement('div')
  modal.className = 'modal-overlay'
  modal.innerHTML = `
    <div class="modal">
      <div class="modal__header">
        <h2>${title}</h2>
        <button class="modal__close" aria-label="Cerrar">&times;</button>
      </div>
      <div class="modal__content">${content}</div>
      <div class="modal__footer">
        ${onConfirm ? '<button class="btn btn--primary modal__confirm">▶️ Iniciar Test</button>' : ''}
        <button class="btn modal__cancel">${onConfirm ? 'Cancelar' : 'Cerrar'}</button>
      </div>
    </div>
  `

  document.body.appendChild(modal)

  modal.querySelector('.modal__close')!.addEventListener('click', () => modal.remove())
  modal.querySelector('.modal__cancel')!.addEventListener('click', () => modal.remove())

  if (onConfirm) {
    modal.querySelector('.modal__confirm')!.addEventListener('click', () => {
      modal.remove()
      void onConfirm()
    })
  }

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.remove()
  })
}

function showTestInstructions(testId: string, onStart: () => void) {
  const test = getTestInstruction(testId)
  if (!test) return onStart()

  const content = `
    <div class="instruction-modal">
      ${test.warning ? `<p class="dap-aviso" role="note">⚠️ ${test.warning}</p>` : ''}
      <p class="instruction-desc">${test.description}</p>
      
      <div class="instruction-section">
        <h3>⏱️ Duración</h3>
        <p>${test.duration}</p>
      </div>
      
      <div class="instruction-section">
        <h3>📦 Materiales necesarios</h3>
        <ul>${test.materials.map(m => `<li>${m}</li>`).join('')}</ul>
      </div>
      
      <div class="instruction-section">
        <h3>🔧 Preparación</h3>
        <ol>${test.setup.map(s => `<li>${s}</li>`).join('')}</ol>
      </div>
      
      <div class="instruction-section">
        <h3>📋 Procedimiento</h3>
        <ol>${test.procedure.map(p => `<li>${p}</li>`).join('')}</ol>
      </div>
      
      <div class="instruction-section">
        <h3>📊 Puntuación</h3>
        <p>${test.scoring}</p>
      </div>
      
      <div class="instruction-section">
        <h3>💡 Consejos</h3>
        <ul>${test.tips.map(t => `<li>${t}</li>`).join('')}</ul>
      </div>
      
      ${test.contraindications.length > 0 ? `
        <div class="instruction-section instruction-section--warning">
          <h3>⚠️ Contraindicaciones</h3>
          <ul>${test.contraindications.map(c => `<li>${c}</li>`).join('')}</ul>
        </div>
      ` : ''}
    </div>
  `

  showModal(`${test.icon} ${test.name}`, content, onStart)
}

function showDAPResult(analysis: ReturnType<DAPAnalyzer['analyzeDrawing']>) {
  const interpretation = interpretDAPResult(analysis)
  const content = formatDAPInterpretation(interpretation)
  showModal('✏️ Dibujo de figura humana - Resultado orientativo', content)
}

// ==================== RENDER UI ====================

function renderApp() {
  app.innerHTML = `
    <nav class="navbar" role="navigation" aria-label="Navegación principal">
      <div class="navbar__container">
        <a href="https://edumind.es" class="navbar__brand" aria-label="EDUmind® - Ir a inicio">
          <span class="navbar__logo-text">Ψmotor</span>
          <span class="navbar__subtitle">EDUmind®</span>
        </a>
        <div class="navbar__session">
          <span class="navbar__code">Sesión: <strong id="sessionCode">${sessionCode}</strong></span>
          <button class="btn btn--icon" id="newSession" title="Nueva sesión" aria-label="Nueva sesión">🔄</button>
        </div>
      </div>
    </nav>

    <a href="#main-content" class="skip-link">Saltar al contenido principal</a>

    <main id="main-content" class="main">
      <header class="header">
        <div class="header__pill">
          <span>🧠</span>
          <span>Análisis Psicomotor · Datos en este dispositivo</span>
        </div>
        
        <div class="beta-disclaimer" role="note">
          <span class="beta-badge">ß</span>
          <div class="beta-content">
            <strong>Herramienta Experimental</strong>
            <p>Desarrollada mediante <em>vibe coding</em> y experiencia didáctica. 
            Los resultados son orientativos y no constituyen diagnóstico clínico.</p>
          </div>
        </div>
        
        <h1 class="title">Ψmotor <span class="title__accent">EDUmind®</span></h1>
        <p class="subtitle">Evaluación psicomotriz con visión por computadora. Sin envío de datos a servidor.</p>
        
        <div class="lopd-notice">
          <span>🔒</span>
          <span>Los datos se guardan en este dispositivo · La app no los envía a ningún servidor</span>
        </div>
      </header>

      <section class="workspace workspace--hub">
        <div class="workspace-shell">
          <section class="hub-view" id="hubView">
            <div class="hub-sidebar">
              <div class="participant-cta" id="participantCTA">
                <span class="participant-cta__icon">🧩</span>
                <div class="participant-cta__content">
                  <strong>Registra al participante antes de evaluar</strong>
                  <p>Introduce código, alias o grupo para vincular correctamente cada resultado.</p>
                </div>
                <div class="participant-cta__actions">
                  <button class="btn btn--primary btn--small" id="participantCTAButton">Añadir datos</button>
                  <button class="btn btn--small" id="participantExpressButton" title="Crea un participante solo con código anónimo para empezar ya">⚡ Express</button>
                </div>
              </div>

              <button class="btn btn--secondary btn--full" id="configParticipant">
                👤 Configurar Participante
              </button>

              <div class="participant-current" id="participantInfo">
                <span>No hay participante activo</span>
              </div>

              <p class="hub-progress" id="hubProgress">0/${HUB_ZONES.length} pruebas completadas en la sesión</p>
              <p class="hub-hint">
                Selecciona una zona del cuerpo/psique para ver instrucciones, confirmar y comenzar la prueba.
              </p>

              <div class="battery-banner" id="batteryBanner" hidden></div>

              <p class="lm-sub">Baterías guiadas</p>
              <div class="battery-list">
                ${BATTERIES.map(b => `
                  <div class="battery-card">
                    <div class="battery-card__head">
                      <span>${b.icon} <strong>${b.name}</strong></span>
                      <span class="battery-card__duration">${b.durationMin}′</span>
                    </div>
                    <p>${b.description}</p>
                    <button class="btn btn--small battery-start" data-battery="${b.id}">Iniciar batería</button>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="hub-stage">
            <div class="hub-canvas">
              <div class="hub-core">
                <span class="hub-core__badge">Sujeto evaluado</span>
                <div class="hub-core__body">🧍</div>
                <div class="hub-core__psyche">🧠</div>
                <p class="hub-core__participant" id="hubParticipantSummary">Sin participante activo</p>
              </div>
              ${renderHubZones()}
            </div>
            </div>
          </section>

          <section class="execution-view execution-view--hidden" id="executionView">
            <div class="execution-header">
              <h2 id="executionTitle">Prueba psicomotriz</h2>
              <button class="btn btn--secondary btn--small" id="cancelExecution">↩️ Volver al mapa</button>
            </div>

            <div class="execution-stage" id="executionCameraStage">
              <div class="camera-container" id="cameraContainer">
                <div class="camera-controls" id="cameraControls" style="display: none;">
                  <div class="camera-controls__facing">
                    <button class="camera-btn" id="btnCameraFront" title="Cámara frontal (selfie)">
                      <span>📱</span> Frontal
                    </button>
                    <button class="camera-btn camera-btn--active" id="btnCameraBack" title="Cámara trasera (mejor calidad)">
                      <span>📷</span> Trasera
                    </button>
                    <button class="camera-btn" id="btnCameraSwitch" title="Cambiar cámara" aria-label="Cambiar cámara">🔄</button>
                  </div>
                  <select class="camera-select" id="cameraSelect" title="Seleccionar cámara">
                    <option value="">Cargando cámaras...</option>
                  </select>
                </div>

                <video id="camera" playsinline muted></video>
                <canvas id="overlay"></canvas>
                <div class="camera-overlay" id="cameraOverlay">
                  <p>📷 Haz clic para activar la cámara</p>
                  <p class="camera-overlay__hint">Se usará la cámara trasera por defecto para mejor análisis</p>
                </div>
                <div class="camera-status" id="cameraStatus">Cámara inactiva</div>
                <div class="framing-status" id="framingStatus" hidden></div>
              </div>
            </div>

            <div class="execution-stage execution-stage--hidden" id="executionDAPStage">
              <div class="dap-upload-stage">
                <h3>✏️ Dibujo de figura humana (orientativo)</h3>
                <p class="dap-aviso" role="note">⚠️ ${DAP_AVISO}</p>
                <p>Sube la foto del dibujo para iniciar el análisis.</p>
                <button class="btn btn--primary" id="triggerDAPUpload">Seleccionar imagen</button>
                <input type="file" id="dapFileInput" accept="image/*" hidden />
              </div>
            </div>

            <div class="test-status" id="testStatus">
              <p>Selecciona una prueba para comenzar.</p>
            </div>
          </section>
        </div>

        <div class="results-panel">
          <div class="results-panel__header">
            <h2 class="results-panel__title">Resultados</h2>
            <button class="btn btn--small" id="toggleHistory" title="Ver historial completo">📚 Historial</button>
          </div>
          <p class="results-panel__session" id="sessionInfo">Sesión: <strong>${sessionCode}</strong></p>
          <div class="results-list" id="resultsList">
            <p class="results-list__empty">Sin resultados</p>
          </div>
          
          <div class="export-buttons">
            <button class="btn btn--accent btn--full" id="exportPDF">📄 Descargar Informe PDF</button>
            <div class="export-buttons__secondary">
              <button class="btn" id="exportCSV">📊 CSV</button>
              <button class="btn" id="exportJSON">💾 JSON</button>
              <button class="btn btn--danger" id="clearData" title="Borrar todos los datos" aria-label="Borrar todos los datos">🗑️</button>
            </div>
            <p class="form-error" id="exportNotice" role="alert"></p>
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <div class="footer__container">
        <p>Ψmotor EDUmind® · <a href="https://edumind.es/privacidad">Privacidad</a> · <a href="https://edumind.es">EDUmind®</a></p>
        <p class="footer__note">Marca registrada en España (OEPM) · Titular: Luis Vilela Acuña · Puedes compartir gratis esta app con su nombre y su logo.</p>
        <p class="footer__note">Datos procesados y almacenados únicamente en tu dispositivo.</p>
        <p class="footer__note">Software libre. Si publicas una versión modificada, ponle otro nombre y otro logo. Uso comercial de la marca: con permiso.</p>
        <p class="footer__note"><a href="mailto:contacto@edumind.es">contacto@edumind.es</a> · <a href="https://edumind.es/es/legal" target="_blank" rel="noopener noreferrer">Brand / Legal</a></p>
        <div style="margin-top: 0.5rem; display: flex; justify-content: center; gap: 1rem; flex-wrap: wrap; font-size: 0.9rem;">
            <a href="https://t.me/EDUmind_es" target="_blank" rel="noopener noreferrer" style="color: #0088cc; text-decoration: none;">📢 Telegram</a>
            <a href="https://instagram.com/edumind_es" target="_blank" rel="noopener noreferrer" style="color: #E1306C; text-decoration: none;">📸 Instagram</a>
            <a href="https://x.com/edumind_es" target="_blank" rel="noopener noreferrer" style="color: #94a3b8; text-decoration: none;">𝕏 Twitter</a>
            <a href="https://mastodon.social/@EDUmind" target="_blank" rel="noopener noreferrer" style="color: #6364FF; text-decoration: none;">🐘 Mastodon</a>
            <a href="https://blog.edumind.es" target="_blank" rel="noopener noreferrer" style="color: #10b981; text-decoration: none;">📝 Blog</a>
        </div>
      </div>
    </footer>
  `

  initializeEventListeners()
  loadResults()

  drawingCapture = new DrawingCapture()
  dapAnalyzer = new DAPAnalyzer()
}

// ==================== EVENT LISTENERS ====================

// Contexto que reciben los lanzadores: servicios del shell sin
// exponer el estado global de main.ts
function buildLauncherContext(): LauncherContext {
  return {
    identity: getResultIdentity(),
    participantHeightCm: getCurrentParticipant()?.heightCm,
    setCurrentTest: (test: ActiveTest) => { currentTest = test },
    clearRuntimeState: clearTestRuntimeState,
    updateStatus: updateTestStatus,
    showResult: showResultModal,
    refreshResults: () => { void loadResults() },
    finish: () => finishCurrentTest(),
    getOverlayCtx: () => overlayCtx,
    registerRhythmTap: (onTap) => {
      const handleTap = (e: KeyboardEvent | TouchEvent) => {
        if (e instanceof KeyboardEvent) {
          // Solo espacio, y sin la repetición automática al mantenerlo pulsado
          if (e.code !== 'Space' || e.repeat) return
          e.preventDefault()
        } else if ((e.target as Element | null)?.closest?.('button, a, input, select')) {
          // Tocar un botón (p. ej. «Volver al mapa») no es un toque de ritmo
          return
        }
        onTap()
      }
      rhythmKeydownHandler = (e) => handleTap(e)
      rhythmTouchHandler = (e) => handleTap(e)
      document.addEventListener('keydown', rhythmKeydownHandler)
      document.addEventListener('touchstart', rhythmTouchHandler)
    },
    setGlobalAction: (name, fn) => { (window as unknown as Record<string, unknown>)[name] = fn }
  }
}

// Despacho por registro: carga diferida del lanzador del test
async function runTestById(testId: string): Promise<void> {
  const def = getTestDefinition(testId)
  if (!def) {
    updateTestStatus('❌ No se encontró la implementación de esta prueba.')
    return
  }

  if (!def.loadLauncher) {
    // Flujo especial (DAP): se inicia con la subida de la imagen
    updateTestStatus('✏️ Sube la imagen del dibujo para iniciar el análisis (orientativo).')
    return
  }

  try {
    const { launch } = await def.loadLauncher()
    await launch(buildLauncherContext())
  } catch (error) {
    console.error(`Test launcher error (${testId}):`, error)
    logRuntimeEvent('test.module.load.failed', {
      testType: testId,
      message: error instanceof Error ? error.message : String(error)
    })
    updateTestStatus(`❌ No se pudo cargar la prueba ${def.name}. Reintenta.`)
  }
}

async function ensureCameraReadyForExecution(testId: string): Promise<boolean> {
  if (CAMERA_OPTIONAL_TEST_TYPES.has(testId)) return true
  if (isCameraReady) return true

  await activateCamera('environment')
  return isCameraReady
}

// Espera a que el participante esté bien encuadrado y lanza una
// cuenta atrás 3-2-1 antes de empezar a medir. Devuelve false si la
// preparación se interrumpe (el usuario salió de la vista de ejecución).
async function prepareBeforeMeasuring(testId: string): Promise<boolean> {
  preparationInProgress = true
  try {
    const waitStart = performance.now()

    // Fase 1: encuadre correcto (con límite para no bloquear la sesión)
    let noDetectionLogged = false
    while (true) {
      if (activeExecutionTestId !== testId) return false

      const status = framingChecker.getStatus()
      if (status.sampled && status.ready) break

      const timedOut = performance.now() - waitStart >= FRAMING_WAIT_TIMEOUT_MS
      if (timedOut && status.sampled) {
        // Hay alguien, pero mal encuadrado: no bloquear la clase,
        // empezar igualmente dejando rastro
        logRuntimeEvent('test.start.framing.timeout', { testId })
        break
      }

      // Sin detección suficiente no se mide: el detector solo entrega
      // fotogramas cuando ve a una persona, así que «sin muestra» tras el
      // plazo significa que no hay nadie ante la cámara (0 fotogramas) o
      // que apenas se le ve. Se sigue esperando; se sale con «Volver al mapa».
      const nobody = timedOut && !status.sampled
      if (nobody && !noDetectionLogged) {
        noDetectionLogged = true
        logRuntimeEvent('test.start.blocked.nodetection', { testId, frames: framingChecker.sampleCount })
      }

      const hint = nobody
        ? (framingChecker.sampleCount === 0
          ? '⚠️ No se detecta a nadie ante la cámara'
          : '⚠️ Apenas se detecta al participante (la cámara va muy lenta o se le ve a ratos)')
        : status.sampled && status.issues.length > 0
          ? `⚠️ ${status.issues[0]}`
          : 'Colócate de cuerpo entero frente a la cámara'
      updateTestStatus(`
        <strong>📐 Preparando la medición</strong><br>
        ${hint}<br>
        <small>${nobody
          ? 'La prueba no empezará hasta que se vea al participante. Revisa el encuadre y la luz, o pulsa «Volver al mapa».'
          : 'La prueba empezará cuando el encuadre sea correcto'}</small>
      `)
      await new Promise(resolve => setTimeout(resolve, 300))
    }

    // Fase 2: cuenta atrás para que el participante esté listo
    for (const n of [3, 2, 1]) {
      if (activeExecutionTestId !== testId) return false
      updateTestStatus(`<div class="countdown-number">${n}</div>`)
      await new Promise(resolve => setTimeout(resolve, 1000))
    }

    return activeExecutionTestId === testId
  } finally {
    preparationInProgress = false
  }
}

async function beginExecutionForTest(testId: string): Promise<void> {
  if (currentTest || preparationInProgress) return

  enterExecutionMode(testId)

  if (!CAMERA_OPTIONAL_TEST_TYPES.has(testId)) {
    const ready = await ensureCameraReadyForExecution(testId)
    if (!ready) {
      updateTestStatus('❌ No se pudo activar la cámara. Volviendo al panel principal.')
      scheduleReturnToHub(2200)
      return
    }

    // Puerta de calidad: encuadre + cuenta atrás antes de medir
    const prepared = await prepareBeforeMeasuring(testId)
    if (!prepared) return
  }

  await runTestById(testId)
}

function initializeEventListeners() {
  const cameraOverlay = document.getElementById('cameraOverlay')
  if (cameraOverlay) {
    cameraOverlay.addEventListener('click', () => void activateCamera())
  }

  document.getElementById('cameraContainer')?.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).id === 'cameraOverlay') {
      void activateCamera()
    }
  })

  HUB_ZONES.forEach((zone) => {
    document.getElementById(zone.buttonId)?.addEventListener('click', () => {
      startTestFlow(zone.testId, () => beginExecutionForTest(zone.testId))
    })
  })

  document.getElementById('dapFileInput')?.addEventListener('change', (e) => {
    void handleDAPUpload(e)
  })

  document.getElementById('triggerDAPUpload')?.addEventListener('click', () => {
    document.getElementById('dapFileInput')?.click()
  })

  document.getElementById('cancelExecution')?.addEventListener('click', () => {
    // Cancelar no debe guardar resultados parciales como si fueran válidos
    if (currentTest?.cancel) {
      currentTest.cancel()
    } else if (currentTest?.stop) {
      currentTest.stop()
    }
    finishCurrentTest({ autoReturn: false, markCompleted: false })
    exitExecutionMode()
  })

  // Participant config
  document.getElementById('configParticipant')?.addEventListener('click', showParticipantModal)
  document.getElementById('participantCTAButton')?.addEventListener('click', showParticipantModal)

  // Participante express: solo código anónimo, para empezar sin fricción
  document.getElementById('participantExpressButton')?.addEventListener('click', () => {
    try {
      const participant = createParticipant({})
      setCurrentParticipant(participant)
      updateParticipantInfo()
      updateTestStatus(`⚡ Participante express <strong>${escapeHtml(participant.code)}</strong> creado. Puedes completar sus datos más tarde en «Configurar Participante».`)
    } catch (error) {
      logRuntimeEvent('participant.express.failed', {
        message: error instanceof Error ? error.message : String(error)
      })
    }
  })

  // Arranque de baterías guiadas
  document.querySelectorAll<HTMLButtonElement>('.battery-start').forEach((btn) => {
    btn.addEventListener('click', () => {
      const batteryId = btn.dataset.battery
      if (batteryId) startBattery(batteryId)
    })
  })
  updateParticipantInfo()

  // Export
  document.getElementById('exportCSV')?.addEventListener('click', () => void handleExportCSV())
  document.getElementById('exportJSON')?.addEventListener('click', () => void handleExportJSON())
  document.getElementById('exportPDF')?.addEventListener('click', () => void handleExportPDF())
  document.getElementById('clearData')?.addEventListener('click', () => void handleClearData())
  document.getElementById('newSession')?.addEventListener('click', handleNewSession)

  // Toggle history view
  document.getElementById('toggleHistory')?.addEventListener('click', async () => {
    showAllHistory = !showAllHistory
    updateHistoryButton()
    await loadResults()
  })

  updateHubProgressIndicators()
}

// ==================== CAMERA ====================

async function activateCamera(facingMode: 'user' | 'environment' | 'any' = 'environment') {
  const videoEl = document.getElementById('camera') as HTMLVideoElement
  const cameraOverlay = document.getElementById('cameraOverlay')!
  const cameraStatus = document.getElementById('cameraStatus')!
  const cameraControls = document.getElementById('cameraControls')!
  const now = Date.now()

  if (cameraActivationInProgress) {
    cameraStatus.textContent = '⏳ Activación de cámara en curso...'
    return
  }

  const elapsed = now - lastCameraActivationAttempt
  if (elapsed < CAMERA_ACTIVATION_COOLDOWN_MS) {
    const waitSeconds = ((CAMERA_ACTIVATION_COOLDOWN_MS - elapsed) / 1000).toFixed(1)
    cameraStatus.textContent = `⏳ Espera ${waitSeconds}s para reintentar cámara`
    logRuntimeEvent('camera.activation.throttled', {
      waitMs: CAMERA_ACTIVATION_COOLDOWN_MS - elapsed
    })
    return
  }

  cameraActivationInProgress = true
  lastCameraActivationAttempt = now

  try {
    const preflightIssue = getCameraPreflightIssue()

    if (preflightIssue) {
      isCameraReady = false
      cameraStatus.textContent = preflightIssue
      cameraOverlay.style.display = 'flex'
      cameraOverlay.innerHTML = `<p>${preflightIssue}</p>`
      logRuntimeEvent('camera.preflight.failed', { reason: preflightIssue })
      updateTestAvailability()
      return
    }

    isCameraReady = false
    cameraStatus.textContent = 'Solicitando cámara...'
    cameraOverlay.style.display = 'none'

    camera = new CameraManager(videoEl)
    const started = await camera.startWithFacingMode(facingMode)

    if (!started) {
      isCameraReady = false
      const permissionState = await getCameraPermissionState()
      const permissionMsg = permissionState === 'denied'
        ? '❌ Permiso de cámara denegado. Actívalo en ajustes del navegador.'
        : '❌ Error de cámara. Verifica permisos y disponibilidad de dispositivo.'
      cameraStatus.textContent = permissionMsg
      cameraOverlay.style.display = 'flex'
      cameraOverlay.innerHTML = `<p>${permissionMsg}</p>`
      logRuntimeEvent('camera.start.failed', {
        permissionState,
        reason: permissionMsg
      })
      updateTestAvailability()
      return
    }

    isCameraReady = true

    // Show camera controls
    cameraControls.style.display = 'flex'

    // Update active button
    updateCameraButtons(facingMode)

    // Populate camera selector
    await populateCameraSelector()

    // Setup camera control listeners
    setupCameraControlListeners()

    overlayCtx = (document.getElementById('overlay') as HTMLCanvasElement).getContext('2d')
    syncOverlayToCamera()

    cameraStatus.textContent = 'Cargando IA...'
    drawingCapture.setVideoElement(videoEl)

    try {
      const poseModule = await import('./pose-detector')
      const PoseDetectorClass = poseModule.PoseDetector
      drawPoseSkeleton = PoseDetectorClass.drawSkeleton
      poseDetector = new PoseDetectorClass()
      await poseDetector.initialize()
      poseDetector.setCallback(handlePoseFrame)
      poseDetector.startLoop(videoEl)
      cameraStatus.textContent = '✅ Listo'
      updateTestAvailability()
    } catch (error) {
      console.error('Pose detector error:', error)
      logRuntimeEvent('camera.ai.init.failed', {
        message: error instanceof Error ? error.message : String(error)
      })
      cameraStatus.textContent = '⚠️ IA limitada'
      updateTestAvailability()
    }
  } catch (error) {
    isCameraReady = false
    const fallbackMsg = '❌ Error inesperado al activar la cámara'
    cameraStatus.textContent = fallbackMsg
    cameraOverlay.style.display = 'flex'
    cameraOverlay.innerHTML = `<p>${fallbackMsg}</p>`
    logRuntimeEvent('camera.activation.unexpected', {
      message: error instanceof Error ? error.message : String(error)
    })
    updateTestAvailability()
  } finally {
    cameraActivationInProgress = false
  }
}

function updateCameraButtons(facing: 'user' | 'environment' | 'any') {
  const btnFront = document.getElementById('btnCameraFront')
  const btnBack = document.getElementById('btnCameraBack')

  btnFront?.classList.toggle('camera-btn--active', facing === 'user')
  btnBack?.classList.toggle('camera-btn--active', facing === 'environment')
}

async function populateCameraSelector() {
  const select = document.getElementById('cameraSelect') as HTMLSelectElement
  if (!select || !camera) return

  const devices = await camera.getDevices()
  const currentId = camera.getCurrentDeviceId()

  select.innerHTML = devices.map(d =>
    `<option value="${d.deviceId}" ${d.deviceId === currentId ? 'selected' : ''}>${d.label}</option>`
  ).join('')

  if (devices.length === 0) {
    select.innerHTML = '<option value="">No se detectaron cámaras</option>'
  }
}

function setupCameraControlListeners() {
  const btnFront = document.getElementById('btnCameraFront')
  const btnBack = document.getElementById('btnCameraBack')
  const btnSwitch = document.getElementById('btnCameraSwitch')
  const select = document.getElementById('cameraSelect') as HTMLSelectElement

  // Remove old listeners by cloning
  btnFront?.replaceWith(btnFront.cloneNode(true))
  btnBack?.replaceWith(btnBack.cloneNode(true))
  btnSwitch?.replaceWith(btnSwitch.cloneNode(true))

  // Re-get elements after clone
  document.getElementById('btnCameraFront')?.addEventListener('click', async () => {
    await switchCamera('user')
  })

  document.getElementById('btnCameraBack')?.addEventListener('click', async () => {
    await switchCamera('environment')
  })

  document.getElementById('btnCameraSwitch')?.addEventListener('click', async () => {
    if (camera) {
      await camera.toggleFacingMode()
      updateCameraButtons(camera.getCurrentFacing())
      await populateCameraSelector()
      syncOverlayToCamera()
    }
  })

  select?.addEventListener('change', async () => {
    if (select.value && camera) {
      const status = document.getElementById('cameraStatus')!
      status.textContent = 'Cambiando cámara...'
      await camera.start(select.value)
      status.textContent = '✅ Listo'
      updateCameraButtons('any')
      syncOverlayToCamera()
    }
  })
}

async function switchCamera(facing: 'user' | 'environment') {
  if (!camera) return

  const status = document.getElementById('cameraStatus')!
  status.textContent = `Cambiando a cámara ${facing === 'user' ? 'frontal' : 'trasera'}...`

  await camera.startWithFacingMode(facing)
  updateCameraButtons(facing)
  await populateCameraSelector()
  syncOverlayToCamera()

  status.textContent = '✅ Listo'
}

function handlePoseFrame(frame: PoseFrame) {
  if (overlayCtx && frame.landmarks) {
    const canvas = overlayCtx.canvas
    overlayCtx.clearRect(0, 0, canvas.width, canvas.height)
    drawPoseSkeleton?.(overlayCtx, frame.landmarks, canvas.width, canvas.height)

    if (currentTest?.getCurrentTarget) {
      const target = currentTest.getCurrentTarget()
      if (target) {
        overlayCtx.fillStyle = 'rgba(255, 0, 0, 0.7)'
        overlayCtx.beginPath()
        overlayCtx.arc(target.x * canvas.width, target.y * canvas.height, 30, 0, Math.PI * 2)
        overlayCtx.fill()
      }
    }
  }

  if (currentTest) {
    // Registro transversal de calidad de señal y muestras de calibración
    signalMonitor.recordFrame(frame.timestamp, frame.landmarks)
    calibrationSampler.addFrame(frame.landmarks, frame.aspect)
  } else {
    // Sin prueba activa: evaluar encuadre para preparar la medición
    framingChecker.feed(frame.landmarks)
    updateFramingStatus(frame.timestamp)
  }

  if (currentTest?.processPoseFrame) {
    currentTest.processPoseFrame(frame)
  }
  if (currentTest?.processFrame) {
    currentTest.processFrame(frame)
  }
}

// Actualiza el indicador de encuadre (throttled para no saturar el DOM)
function updateFramingStatus(timestamp: number): void {
  if (timestamp - lastFramingUpdate < FRAMING_UPDATE_INTERVAL_MS) return
  lastFramingUpdate = timestamp

  const el = document.getElementById('framingStatus')
  if (!el) return

  const status = framingChecker.getStatus()
  if (!status.sampled) {
    el.hidden = true
    return
  }

  el.hidden = false
  if (status.ready) {
    el.textContent = '✅ Encuadre correcto: listo para evaluar'
    el.classList.remove('framing-status--warning')
  } else {
    el.textContent = `⚠️ ${status.issues[0]}`
    el.classList.add('framing-status--warning')
  }
}

function hideFramingStatus(): void {
  const el = document.getElementById('framingStatus')
  if (el) el.hidden = true
}

// ==================== TEST EXECUTION ====================


async function handleDAPUpload(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.length) return
  if (!ensureParticipantBeforeTest()) {
    input.value = ''
    return
  }

  if (activeExecutionTestId !== 'dap') {
    enterExecutionMode('dap')
  }

  updateTestStatus('<strong>✏️ Analizando dibujo...</strong><br>Procesando imagen...')

  const drawing = await drawingCapture.captureFromFile(input.files[0])
  if (!drawing) {
    updateTestStatus('❌ Error al cargar imagen')
    return
  }

  const analysis = dapAnalyzer.analyzeDrawing(drawing)
  const result = await dapAnalyzer.saveAnalysis(analysis, getResultIdentity())

  // Show summary in status
  updateTestStatus(`
    <strong>✏️ Análisis del dibujo completado</strong><br>
    📊 ${DAP_ROTULO_PUNTUACION}: ${result.score}/15<br>
    <span class="dap-aviso" role="note">⚠️ ${DAP_AVISO}</span><br>
    <button class="btn btn--small" id="showDAPDetail">📋 Ver análisis detallado</button>
  `)

  // El resumen solo se ve un par de segundos antes de volver al mapa:
  // el detalle (con el aviso en cabeza) se abre solo y queda hasta cerrarlo
  showDAPResult(analysis)

  // Add listener for detailed view
  setTimeout(() => {
    document.getElementById('showDAPDetail')?.addEventListener('click', () => {
      showDAPResult(analysis)
    })
  }, 100)

  completedTestsInSession.add('dap')
  updateHubProgressIndicators()
  await loadResults()
  scheduleReturnToHub(2200)
  input.value = ''
}

function updateTestStatus(html: string) {
  const statusEl = document.getElementById('testStatus')
  if (statusEl) {
    statusEl.innerHTML = html
  }
}

// ==================== RESULTS ====================

function updateHistoryButton() {
  const btn = document.getElementById('toggleHistory')
  if (btn) {
    btn.textContent = showAllHistory ? '📋 Solo sesión' : '📚 Historial'
    btn.title = showAllHistory ? 'Mostrar solo resultados de esta sesión' : 'Ver historial completo'
  }
  const sessionInfo = document.getElementById('sessionInfo')
  if (sessionInfo) {
    sessionInfo.innerHTML = showAllHistory
      ? '<span style="color: var(--accent)">📚 Mostrando historial completo</span>'
      : `Sesión: <strong>${sessionCode}</strong>`
  }
}

async function loadResults() {
  const resultsList = document.getElementById('resultsList')!

  // Fetch results based on toggle state
  const results = showAllHistory
    ? await getAllResults()
    : await getResultsBySession(sessionCode)

  const sessionResults = showAllHistory
    ? await getResultsBySession(sessionCode)
    : results

  completedTestsInSession = new Set(sessionResults.map((result) => result.testType))
  updateHubProgressIndicators()

  if (results.length === 0) {
    resultsList.innerHTML = showAllHistory
      ? '<p class="results-list__empty">Sin resultados en el historial</p>'
      : '<p class="results-list__empty">Sin resultados en esta sesión</p>'
    return
  }

  results.sort((a, b) => b.timestamp - a.timestamp)

  const displayResults = showAllHistory ? results.slice(0, 12) : results.slice(0, 8)

  resultsList.innerHTML = displayResults.map(r => {
    const historyLabel = `${escapeHtml(r.sessionCode)}${r.participantCode ? ` · ${escapeHtml(r.participantCode)}` : ''}`
    const defaultLabel = escapeHtml(testDisplayName(r.testType))
    const itemLabel = showAllHistory ? historyLabel : defaultLabel

    const qualityBadge = r.signalQuality
      ? `<span class="result-item__quality" title="Calidad de señal: ${describeSignalQuality(r.signalQuality).label}">${describeSignalQuality(r.signalQuality).icon}</span>`
      : ''

    return `
      <div class="result-item ${r.sessionCode === sessionCode ? 'result-item--current' : ''}">
        <span class="result-item__icon">${testIcon(r.testType)}</span>
        <div class="result-item__info">
          <strong>${itemLabel}</strong>
          <span>${new Date(r.timestamp).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        ${qualityBadge}
        ${r.testType === 'dap' ? `<span class="result-item__tag" title="${escapeHtml(DAP_AVISO)}">orientativo</span>` : ''}
        <span class="result-item__score">${escapeHtml(scoreLabel(r, testMaxScore(r.testType)))}</span>
      </div>
    `
  }).join('')
}


// ==================== PARTICIPANT MODAL ====================

function showParticipantModal() {
  const current = getCurrentParticipant()
  const formHTML = getParticipantFormHTML(current || undefined)

  // Participantes ya guardados en este dispositivo: permite volver a uno
  // anterior (p. ej. para repetirle una prueba) sin reescribir sus datos
  const others = getAllParticipants().filter(p => p.id !== current?.id)
  const existingHTML = others.length > 0 ? `
    <div class="participant-form">
      <div class="form-group">
        <label for="participant-existing">👥 Participantes guardados</label>
        <select id="participant-existing">
          <option value="">Elegir uno ya guardado…</option>
          ${others.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(
            [p.code, p.alias, p.group].filter(Boolean).join(' · ')
          )}</option>`).join('')}
        </select>
        <small>Al elegirlo pasa a ser el participante activo${current ? `; ${escapeHtml(current.code)} sigue guardado` : ''}.</small>
      </div>
    </div>
  ` : ''

  const content = `
    ${existingHTML}
    ${formHTML}
    <p id="participantFormError" class="form-error" aria-live="polite"></p>
    <div id="participantCodeChange" hidden>
      <p class="form-error" id="participantCodeChangeText"></p>
      <div class="modal-actions" style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn--primary" id="saveAsNewParticipant">➕ Crear participante nuevo</button>
        <button class="btn" id="renameParticipant">✏️ Cambiar el código</button>
      </div>
    </div>
    <div class="modal-actions" id="participantMainActions" style="margin-top:20px;display:flex;gap:10px">
      <button class="btn btn--primary" id="saveParticipant">💾 Guardar</button>
      ${current ? '<button class="btn btn--danger" id="clearParticipant">🗑️ Limpiar</button>' : ''}
    </div>
  `

  showModal('👤 Configurar Participante', content)

  setTimeout(() => {
    // Volver a un participante ya guardado
    document.getElementById('participant-existing')?.addEventListener('change', (e) => {
      const chosen = getParticipantById((e.target as HTMLSelectElement).value)
      if (!chosen) return
      setCurrentParticipant(chosen)
      updateParticipantInfo()
      updateTestStatus(`✅ Participante activo: <strong>${escapeHtml(chosen.code)}</strong>.`)
      document.querySelector('.modal-overlay')?.remove()
    })

    // mode: 'ask' = botón Guardar; 'new' / 'rename' = respuesta del docente
    // cuando ha cambiado el código del participante activo
    const save = (mode: 'ask' | 'new' | 'rename') => {
      const formErrorEl = document.getElementById('participantFormError')
      try {
        const data = parseParticipantForm()
        const existing = data.code ? getParticipantByCode(data.code) : null

        if (existing && existing.id !== current?.id) {
          if (formErrorEl) {
            formErrorEl.textContent = `El código ${data.code} ya existe. Elígelo arriba, en «Participantes guardados», o usa un código nuevo.`
          }
          return
        }

        if (formErrorEl) {
          formErrorEl.textContent = ''
        }

        // Cambiar el código del participante activo ya no lo renombra sin
        // avisar: se pregunta si es otro alumno o una corrección del código
        const codeChanged = !!current && data.code !== current.code
        if (codeChanged && mode === 'ask') {
          const box = document.getElementById('participantCodeChange')
          const text = document.getElementById('participantCodeChangeText')
          if (text) {
            text.textContent = `Has cambiado el código de ${current.code} a ${data.code}. ¿Es otro participante, o quieres cambiarle el código a ${current.code}? Los resultados ya guardados seguirán con el código ${current.code}. Si es otro participante, revisa antes el alias y el resto de datos.`
          }
          if (box) box.hidden = false
          // (el contenedor lleva display en línea: «hidden» no bastaría)
          const mainActions = document.getElementById('participantMainActions')
          if (mainActions) mainActions.style.display = 'none'
          return
        }

        const participant = current && !(codeChanged && mode === 'new')
          ? { ...current, ...data }
          : createParticipant(data)
        if (participant.id === current?.id) {
          saveParticipant(participant)
        }
        setCurrentParticipant(participant)
        updateParticipantInfo()
        updateTestStatus('✅ Participante configurado. Ya puedes iniciar las pruebas.')
        document.querySelector('.modal-overlay')?.remove()
      } catch (error) {
        console.error('Participant save error:', error)
        if (formErrorEl) {
          formErrorEl.textContent = 'No se pudo guardar el participante. Revisa el código y vuelve a intentarlo.'
        }
      }
    }

    document.getElementById('saveParticipant')?.addEventListener('click', () => save('ask'))
    document.getElementById('saveAsNewParticipant')?.addEventListener('click', () => save('new'))
    document.getElementById('renameParticipant')?.addEventListener('click', () => save('rename'))

    document.getElementById('clearParticipant')?.addEventListener('click', () => {
      clearCurrentParticipant()
      updateParticipantInfo()
      document.querySelector('.modal-overlay')?.remove()
    })
  }, 100)
}

function updateParticipantInfo() {
  const infoEl = document.getElementById('participantInfo')
  const hubSummaryEl = document.getElementById('hubParticipantSummary')
  if (!infoEl) return

  const participant = getCurrentParticipant()
  if (participant) {
    const code = escapeHtml(participant.code)
    const alias = participant.alias ? escapeHtml(participant.alias) : null
    const ageRange = participant.ageRange ? escapeHtml(participant.ageRange) : null
    const group = participant.group ? escapeHtml(participant.group) : null
    infoEl.innerHTML = `
      <span class="participant-badge">
        👤 <strong>${code}</strong>
        ${alias ? ` (${alias})` : ''}
        ${ageRange ? ` · ${ageRange}` : ''}
        ${group ? ` · ${group}` : ''}
      </span>
    `
    if (hubSummaryEl) {
      hubSummaryEl.innerHTML = `
        <strong>${code}</strong>
        ${alias ? ` · ${alias}` : ''}
        ${group ? ` · ${group}` : ''}
      `
    }
  } else {
    infoEl.innerHTML = '<span>No hay participante activo</span>'
    if (hubSummaryEl) {
      hubSummaryEl.textContent = 'Sin participante activo'
    }
  }

  updateParticipantCTAVisibility()
  updateTestAvailability()
}

// ==================== RESULT MODAL ====================

function showResultModal(result: TestResult, testName: string) {
  const valid = isValidResult(result)
  const descriptive = isDescriptiveTest(result.testType)
  const success = valid && (descriptive || result.score >= 5)
  const participantLabel = getResultParticipantLabel(result)
  const safeParticipantLabel = participantLabel ? escapeHtml(participantLabel) : null

  const metricsHTML = Object.entries(result.metrics)
    .map(([key, value]) => `<tr><td>${escapeHtml(metricLabel(key))}</td><td><strong>${escapeHtml(String(value))}</strong></td></tr>`)
    .join('')

  // Calidad de señal y calibración (Fase A)
  let qualityHTML = ''
  if (result.signalQuality) {
    const quality = describeSignalQuality(result.signalQuality)
    const warning = signalQualityWarning(result.signalQuality)
    qualityHTML = `
      <div class="result-quality">
        <span>${quality.icon} Calidad de señal: <strong>${escapeHtml(quality.label)}</strong></span>
        <small>${escapeHtml(quality.summary)}</small>
        ${warning ? `<small class="result-quality__warning">⚠️ ${escapeHtml(warning)}</small>` : ''}
      </div>
    `
  }
  if (result.calibration) {
    qualityHTML += `
      <div class="result-quality">
        <small>📏 ${escapeHtml(describeCalibration(result.calibration))}</small>
      </div>
    `
  }

  // Evaluación normativa (Fase B): percentil y banda por edad
  const gender = result.participantId ? getParticipantById(result.participantId)?.gender : undefined
  // Un resultado no válido no se compara con baremos
  const evaluations = valid
    ? evaluateResultMetrics(result.testType, result.metrics, result.participantAgeRange, gender)
    : []
  const normsHTML = evaluations.length > 0 ? `
    <div class="result-norms">
      <h4>Referencia por edad</h4>
      ${evaluations.map(ev => `
        <div class="result-norms__item">
          <span>${escapeHtml(metricLabel(ev.metric))}: <strong>P${ev.percentile}</strong> (z ${ev.zScore >= 0 ? '+' : ''}${ev.zScore})</span>
          <small>${escapeHtml(ev.bandLabel)} · ${escapeHtml(ev.source)}</small>
        </div>
      `).join('')}
      <small class="result-norms__disclaimer">Baremos orientativos, pendientes de validación local. No constituyen diagnóstico.</small>
    </div>
  ` : ''

  const content = `
    <div class="result-modal">
      <div class="result-status ${success ? 'result-status--success' : 'result-status--warning'}">
        ${!valid
          ? `⚠️ Prueba no válida: ${escapeHtml(result.invalidReason ?? 'datos insuficientes')}. Conviene repetirla.`
          : success ? '✅ Test completado correctamente' : '⚠️ Test completado - Revisar resultados'}
      </div>
      
      ${safeParticipantLabel ? `
        <div class="result-participant">
          👤 Participante: <strong>${safeParticipantLabel}</strong>
        </div>
      ` : ''}
      
      ${result.testType === 'dap' ? `<p class="dap-aviso" role="note">⚠️ ${escapeHtml(DAP_AVISO)}</p>` : ''}

      ${valid && !descriptive ? `
      <div class="result-score">
        <span class="result-score__value">${result.score}</span>
        <span class="result-score__max">/ ${testMaxScore(result.testType)}</span>
      </div>` : ''}
      
      <table class="result-metrics">
        <thead><tr><th>Métrica</th><th>Valor</th></tr></thead>
        <tbody>${metricsHTML}</tbody>
      </table>

      ${normsHTML}
      ${qualityHTML}

      <div class="result-meta">
        <small>📅 ${new Date(result.timestamp).toLocaleString('es-ES')}</small>
        <small>⏱️ Duración: ${Math.round(result.duration)}s</small>
      </div>
    </div>
  `

  showModal(`${testName} - Resultado`, content)
}

// ==================== HANDLERS ====================

// Aviso junto a los botones de exportar: el panel de estado de la prueba
// está oculto en el mapa, así que un error escrito allí no se ve
function showExportNotice(message: string): void {
  const el = document.getElementById('exportNotice')
  if (el) el.textContent = message
}

async function handleExportCSV() {
  try {
    showExportNotice('')
    await exportAllToCSV()
  } catch (error) {
    logRuntimeEvent('export.csv.failed', {
      scope: 'all',
      message: error instanceof Error ? error.message : String(error)
    })
    updateTestStatus('❌ Error al exportar CSV.')
    showExportNotice('❌ No se pudo exportar el CSV. Vuelve a intentarlo.')
  }
}

async function handleExportJSON() {
  try {
    showExportNotice('')
    await exportAllToJSON()
  } catch (error) {
    logRuntimeEvent('export.json.failed', {
      scope: 'all',
      message: error instanceof Error ? error.message : String(error)
    })
    updateTestStatus('❌ Error al exportar JSON.')
    showExportNotice('❌ No se pudo exportar el JSON. Vuelve a intentarlo.')
  }
}

async function handleExportPDF() {
  try {
    showExportNotice('')
    // Carga diferida: pdf-lib solo se descarga al pedir el informe
    const { exportSessionToPDF } = await import('./exporters/pdf')
    await exportSessionToPDF(sessionCode)
  } catch (error) {
    logRuntimeEvent('export.pdf.failed', {
      sessionCode,
      message: error instanceof Error ? error.message : String(error)
    })
    updateTestStatus('❌ Error al exportar PDF.')
    showExportNotice('❌ No se pudo generar el informe PDF. Vuelve a intentarlo; si se repite, exporta en CSV o JSON.')
  }
}

async function handleClearData() {
  if (currentTest) {
    updateTestStatus('⚠️ Finaliza el test en curso antes de borrar datos.')
    return
  }
  if (!confirm('¿Borrar TODOS los datos?')) return
  await deleteAllData()
  clearParticipantsData()
  completedTestsInSession = new Set()
  exitExecutionMode()
  updateParticipantInfo()
  showAllHistory = false
  updateHistoryButton()
  await loadResults()
}

function handleNewSession() {
  if (currentTest) {
    updateTestStatus('⚠️ Finaliza el test en curso antes de crear una nueva sesión.')
    return
  }
  clearTestRuntimeState()
  sessionCode = generateSessionCode()
  completedTestsInSession = new Set()
  document.getElementById('sessionCode')!.textContent = sessionCode
  showAllHistory = false
  exitExecutionMode()
  updateHistoryButton()
  void loadResults()
}

// ==================== INIT ====================
renderApp()
