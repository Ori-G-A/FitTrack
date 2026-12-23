# Spec 019 — lo anotado se guarda aunque cierres la app o te quedes sin señal

Estado: APROBADA por la propietaria el 2026-12-22 («Apruebo la spec»). Fecha: 2026-12-22 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/019-guardado-seguro`. Base: `8238520` (main con 015, 016 y 017 fusionadas).
Tercera mejora de la auditoría interna pedida el 2026-12-22; la lista fue aprobada
ese día («Aprobar»).

## Resultado de usuario e intención

Pedido de la propietaria (2026-12-22): «Realiza una auditoría del funcionamiento
de la app y apliquemos mejoras que no sean visibles para mí y que no hayamos
ajustado antes».

Como persona que anota en el teléfono entre otras cosas, quiero que lo que acabo
de anotar quede guardado aunque cambie de app o la cierre enseguida, y que si no
había señal se guarde solo cuando vuelva, sin tener que tocar nada.

Se mide así: un cambio que espera sus 600 ms se envía en cuanto la app se oculta
o se cierra; un guardado fallido se vuelve a intentar con el último valor cuando
vuelve la conexión o la app vuelve a verse, y el aviso de error se quita cuando
ese intento guarda.

## Evidencia (main `8238520`)

- `src/data-sync.js` `useSyncedValue`: cada cambio espera 600 ms en un
  `setTimeout`; nada lo adelanta al ocultar o cerrar la app, así que un cambio
  hecho justo antes de cerrar puede no enviarse.
- `src/save-coordinator.js` `persistKey`: un fallo queda como error de esa clave
  hasta que esa misma clave cambie y se guarde; no hay reintento.
- Pruebas fijadas de 007 (`test/data-sync.test.js`, `test/save-state-asis.test.js`,
  `test/data-sync-hooks.test.js`) y las anclas de mutación
  (`scripts/check-save-state-mutations.js`, `test-support/build-harness.js`)
  describen la cola, los eventos, los 600 ms y la pureza del coordinador.

## Alcance y restricciones

- Solo `src/data-sync.js` (envoltura de navegador). `src/save-coordinator.js`
  sigue puro y sin cambios; sus anclas de mutación y la de
  `if (!enabled || !userId) return undefined;` se conservan.
- Reintento solo por eventos (`online` y vuelta a visible), sin temporizadores
  nuevos.
- Fuera de alcance: dejar de reescribir los 12 grupos de datos al abrir la app.
  Lo propuso la auditoría, pero muchas pruebas fijadas de 001, 007, 008 y 009
  usan esas escrituras como punto de sincronía; cambiarlo exige enmendarlas y no
  compensa.
- La transición de `src/data-sync.js` se registra con el mecanismo de 011
  (`scripts/recipe-pin-amendments.js`).

## Requisitos

- FR-001 [CHANGE] Cuando la página pase a oculta (`visibilitychange` con
  `visibilityState` `hidden`) o se cierre (`pagehide`), los guardados que esperan
  su retardo deberán enviarse de inmediato, cada uno una sola vez.
- FR-002 [CHANGE] Un guardado que falló deberá reintentarse con el último valor
  de esa clave cuando el navegador recupere la conexión (`online`) o la página
  vuelva a verse; al guardar, el error de esa clave se quita como en 007.
- FR-003 [CHANGE] Un guardado posterior correcto de la misma clave sustituye al
  fallido: no se reintenta el valor viejo.
- FR-004 [CHANGE] Al suspender los guardados de una persona (borrado de cuenta),
  se descartan sus reintentos pendientes; un reintento nunca escribe mientras
  esté suspendida.
- FR-005 [AS-IS] Retardo de 600 ms, cola por clave, eventos de estado, promesa
  que no rechaza ante fallo y limpieza al desmontar siguen como en 007.

## Pruebas

- `test/save-recovery.test.js`: FR-001 a FR-004 (montaje jsdom del hook con el
  Supabase simulado y `failWrites`).
- `test/data-sync.test.js`, `test/save-state-asis.test.js`,
  `test/data-sync-hooks.test.js` sin cambios: FR-005.
- Rojo previo en la CI del PR sobre el commit de pruebas.

## Trazabilidad

| ID | Prueba | Estado |
| --- | --- | --- |
| FR-001 | test/save-recovery.test.js | rojo previo registrado |
| FR-002 | test/save-recovery.test.js | rojo previo registrado |
| FR-003 | test/save-recovery.test.js | rojo previo registrado |
| FR-004 | test/save-recovery.test.js | verde antes y después |
| FR-005 | test/data-sync.test.js, test/save-state-asis.test.js, test/data-sync-hooks.test.js | verde antes y después |
