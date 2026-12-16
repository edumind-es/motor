# Validacion Funcional Fase 3 (2026-02-16)

## Objetivo
Verificar de forma sistematica los flujos criticos de permisos, interaccion y asociacion de resultados a participante.

## Precondiciones
- Build OK con `npm run build`.
- Navegador en HTTPS (o localhost seguro).
- Base de datos local vacia o entorno de pruebas controlado.

## Matriz de pruebas (ejecucion manual)

### Caso 1: Bloqueo total sin participante
1. Abrir app con almacenamiento limpio.
2. Sin configurar participante, intentar pulsar cualquier test.
- Esperado:
  - Botones deshabilitados salvo estados permitidos por UI.
  - Mensaje en estado: "Configura el participante...".
  - CTA visible para alta de participante.

### Caso 2: Alta de participante y desbloqueo DAP sin camara
1. Crear participante desde CTA.
2. No activar camara.
3. Comprobar botones.
- Esperado:
  - DAP habilitado.
  - Tests motrices deshabilitados hasta activar camara.
  - Mensaje: "Activa la camara... Tambien puedes usar DAP".

### Caso 3: Codigo duplicado
1. Crear participante A con codigo fijo (ej. A101).
2. Intentar crear participante B con mismo codigo.
- Esperado:
  - Bloqueo de guardado.
  - Mensaje de error visible en formulario.
  - No se sobrescribe participante previo.

### Caso 4: Normalizacion de codigo
1. Introducir codigo con minusculas y simbolos (ej. " a-1@0*1 ").
2. Guardar.
- Esperado:
  - Codigo persistido normalizado (ej. "A-101" o equivalente permitido).
  - Sin caracteres fuera de `[A-Z0-9_-]`.

### Caso 5: Asociacion de resultado
1. Con participante activo, ejecutar un test y guardar resultado.
2. Cambiar participante activo.
3. Abrir resultado previo.
- Esperado:
  - El resultado previo mantiene su participante original.
  - No muestra automaticamente el participante actual si no corresponde.

### Caso 6: Export PDF sesion con un participante
1. Ejecutar multiples tests con el mismo participante.
2. Exportar PDF de sesion.
- Esperado:
  - Cabecera con participante unico.
  - Grupo/rango de edad correctos cuando existan.

### Caso 7: Export PDF sesion con multiples participantes
1. Ejecutar tests de 2+ participantes en misma sesion.
2. Exportar PDF.
- Esperado:
  - Mensaje de informe agregado con numero de participantes.
  - No asignacion forzada a un participante concreto.

### Caso 8: Datos legacy sin participante
1. Cargar resultados antiguos sin `participantCode`.
2. Revisar listado/modal/export.
- Esperado:
  - Sin falsa atribucion al participante activo.
  - Resultado visible sin etiqueta de participante o en modo agregado.

## Criterios de salida de Fase 3
- 8/8 casos validados en entorno de pruebas.
- 0 fallos de asociacion detectados.
- 0 bloqueos funcionales en flujo docente.

## Estado actual
- Validacion tecnica automatizada: **completada** (`npm test` + `npm run build` OK).
- Validacion funcional con camara/dispositivo real: **pendiente de ejecucion manual** con la matriz anterior.

## Evidencia tecnica actual
- `npm run build`: OK (2026-02-16).
- `npm test`: OK (2026-02-16, 5 suites).
- Endurecimiento aplicado en:
  - `src/main.ts`
  - `src/participant.ts`
  - `src/exporters/pdf.ts`
