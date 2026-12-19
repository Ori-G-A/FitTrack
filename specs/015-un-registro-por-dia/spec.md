# Spec 015 — Diario y Métricas: un solo registro por día

Estado: APROBADA por la propietaria el 2026-12-19 («Aprobar»). Fecha: 2026-12-19 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/015-diario-metricas`. Base: `33ade92` (main con 014 fusionada).
Tercera etapa del arreglo de fallas. La propietaria pidió hacerla aunque hoy no
se note («hacemos igual», 2026-12-19). Cubre la parte de BODY-005 que toca a
Diario y Métricas.

## Resultado de usuario e intención

Como persona que puede tener datos viejos importados de una copia, quiero que,
si un día quedó con dos registros de peso, medidas, nota del día o entreno,
Diario y Métricas muestren siempre el mismo: el último guardado.

Se mide así: con dos pesos el mismo día, el PESO de la cabecera, la entrada del
día en el Diario y la gráfica de Métricas muestran el mismo valor, y la gráfica
tiene un solo punto para ese día.

## Evidencia (main `33ade92`)

- La app nunca crea dos registros del mismo día: guardar reemplaza el del día
  (`src/body-records.js` `replace*Record`, `src/training-records.js`). Solo
  pueden llegar con datos importados de una copia antigua.
- Dentro del mismo Diario las reglas difieren: el PESO de la cabecera usa el
  último del día (`latestWeight`, `src/goals-model.js`), mientras la entrada del
  día y los pasos usan el primero (`bodyFeedEntries` y `stepsToday`,
  `src/body-metrics.js`, con `find`). Métricas dibuja los dos puntos.

## Alcance y restricciones

- Lo que reciben Diario y Métricas de pesos, medidas, notas del día y entrenos.
  Las comidas no cambian: un día tiene varias a propósito.
- No cambia ningún dato guardado ni la copia de seguridad: la regla se aplica al
  leer. No hay migración ni cambios de Supabase.
- Cuerpo, Plan, Entrenar y la inferencia del ciclo no cambian en esta etapa
  (005 conserva su regla de primer registro en la inferencia).
- Cálculo en un módulo puro sin React, DOM ni Supabase (P4): `src/day-records.js`.
- El registro de 011/013/014 se extiende para `src/FitTrack.jsx` y el módulo nuevo.

## Historias y escenarios

### US1 — el mismo registro en Diario y Métricas (P1)

- US1-AS1: Con dos pesos el mismo día, la cabecera del Diario, la entrada del
  día y Métricas mostrarán el peso guardado en último lugar.
- US1-AS2: Con dos notas del día el mismo día, los pasos de la cabecera y la
  entrada del día mostrarán la nota guardada en último lugar.
- US1-AS3: Con un solo registro por día, nada cambia.

## Requisitos

- FR-001 [CHANGE] El sistema deberá reducir pesos, medidas, notas del día y
  entrenos a un registro por fecha, el último del orden guardado, antes de
  pasarlos a Diario y Métricas.
- FR-002 [CHANGE] La reducción deberá ser una función pura que no modifica la
  lista recibida y conserva el orden por fecha.
- FR-003 [AS-IS] Las comidas y los datos de ciclo deberán llegar sin cambios.
- FR-004 [CHANGE] Las verificaciones congeladas deberán aceptar el cambio de
  `src/FitTrack.jsx` y el módulo nuevo solo si están registrados.

## Exclusiones

- Rendimiento de Métricas (PERF-001): no hay medición ni queja concreta; queda
  en el roadmap hasta que se note lento en el teléfono.
- Limpiar los duplicados guardados o cambiar la importación (etapa de Cuenta).
- Cuerpo, Plan, Entrenar e inferencia del ciclo.

## Pruebas

- `test/day-records.test.js`: FR-001, FR-002, FR-003 (módulo puro y montaje del Diario).
- Verificaciones de pins: FR-004.
- Evidencia de rojo previo: CI del PR sobre el commit de pruebas.
