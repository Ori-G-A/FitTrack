# Spec 014 — reloj de Entrenar: sesión guiada con el teléfono bloqueado y una sola regla de duración

Estado: BORRADOR, pendiente de aprobación de la propietaria. Fecha: 2026-12-19 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/014-reloj-entrenar`. Base: `6d40d14` (main con 013 fusionada).
Segunda etapa del arreglo de fallas aprobado el 2026-12-19. Cierra TRAIN-001,
TRAIN-002 y TRAIN-003 del [survey de entrenamiento](../../docs/sdd/entrenamiento-survey.md),
que 003 conservó como AS-IS.

## Resultado de usuario e intención

Como persona que entrena con el teléfono en la mano y lo bloquea entre series,
quiero que el reloj de la sesión guiada siga contando el tiempo real y que la
duración del día se guarde siempre con la misma regla, use el cronómetro de
Duración o la sesión guiada.

Se mide así: una sesión guiada de 40 minutos con la pantalla bloqueada guarda
40 minutos; salir y volver a entrar a la sesión guiada no pierde el primer tramo.

## Evidencia (main `6d40d14`)

- Sesión guiada (`src/SessionScreen.jsx`): `setInterval(() => setElapsed((s) => s + 1), 1000)`.
  Cuenta ticks; con el teléfono bloqueado el navegador frena los intervalos y el
  reloj se atrasa (TRAIN-002, fijado en `test/training-guided.test.js`).
- Cronómetro de Duración (`src/use-training-timer.js`): ya calcula con la hora
  real (`now() - startedAt`); no se atrasa.
- Al guardar (`src/TrainingScreen.jsx`): el cronómetro **suma** sus minutos a la
  duración del día (`commitT`), y la sesión guiada **reemplaza** la duración solo
  si su tramo es mayor (`onExit`). Salir y volver a entrar a la guiada pierde el
  tramo más corto (TRAIN-003).
- Carga del cronómetro: si cambia el usuario antes de que llegue la respuesta, la
  respuesta vieja sobrescribe el cronómetro del nuevo (TRAIN-001, reproducido en
  `test/training-timer.test.js`).

## Alcance y restricciones

- Sesión guiada, tarjeta Duración y carga del cronómetro. La fórmula de redondeo
  a minutos (`Math.round(segundos / 60)`) y el campo de duración escrito a mano
  no cambian.
- Sin cambios de Supabase ni migraciones; las sesiones guardadas no cambian.
- Las verificaciones congeladas de 009/010 se extienden con el mecanismo de
  registro de 011/012/013 para los archivos de `src/` y las pruebas fijadas que
  cambian; no se relajan. Cada aserción fijada que cambia cita su FR.

## Historias y escenarios

### US1 — la sesión guiada cuenta el tiempo real (P1)

- US1-AS1: Dada una sesión guiada abierta, cuando el teléfono se bloquea 10
  minutos y se desbloquea, el reloj de la sesión mostrará 10 minutos más.
- US1-AS2: Al salir, la sesión guiada usará ese tiempo real para la duración.

### US2 — una sola regla de duración (P1)

- US2-AS1: Al guardar el cronómetro de Duración, sus minutos se sumarán a la
  duración del día (como hoy).
- US2-AS2: Al salir de la sesión guiada, sus minutos se sumarán a la duración
  del día, igual que el cronómetro. [NEEDS CLARIFICATION: sumar (propuesta) o
  quedarse con el mayor en los dos casos]
- US2-AS3: Salir y volver a entrar a la sesión guiada sumará los dos tramos.

### US3 — el cronómetro es de quien lo usa (P2)

- US3-AS1: Si la cuenta cambia mientras carga el cronómetro, la respuesta de la
  cuenta anterior se descartará y el cronómetro mostrará el de la cuenta nueva.

## Requisitos

- FR-001 [CHANGE] La sesión guiada deberá calcular su tiempo como la diferencia
  entre la hora actual y la hora en que se abrió, y refrescarlo cada segundo.
- FR-002 [CHANGE] Al salir de la sesión guiada con al menos un minuto redondeado,
  el sistema deberá sumar esos minutos a la duración del día.
- FR-003 [AS-IS] Al guardar el cronómetro de Duración, el sistema deberá sumar
  sus minutos redondeados a la duración del día y reiniciarlo.
- FR-004 [CHANGE] El sistema deberá descartar la respuesta de carga del
  cronómetro si el usuario cambió o la pantalla se desmontó antes de que llegara.
- FR-005 [CHANGE] Las verificaciones congeladas de 009 y 010 deberán aceptar los
  cambios de `src/SessionScreen.jsx`, `src/TrainingScreen.jsx`,
  `src/use-training-timer.js` y de las aserciones fijadas de TRAIN-001/002/003
  solo si están registrados, y seguir rechazando cualquier otro cambio.

## Exclusiones

- Guardar la duración si la app se cierra dentro de la sesión guiada sin pulsar
  Salir (hoy tampoco se guarda).
- Usar el cronómetro y la sesión guiada a la vez: con la regla de sumar, ese
  tiempo contaría dos veces; la duración se puede corregir a mano.
- Rediseño de la pantalla de Entrenar o de la sesión guiada.

## Pruebas

- `test/training-guided.test.js`: FR-001, FR-002 (aserción TRAIN-002 cambiada
  citando FR-001; duración esperada cambiada citando FR-002).
- `test/training-timer.test.js`: FR-003 y FR-004 (aserción TRAIN-001 cambiada
  citando FR-004).
- Prueba de registro de fuente y pins: FR-005.
- Evidencia de rojo previo: CI del PR sobre el commit de pruebas.
