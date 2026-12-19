# Spec 013 — quitar el botón «Registrar» de la cabecera del Diario

Estado: APROBADA por la propietaria el 2026-12-19 («Aprobar»). Fecha: 2026-12-18 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/013-quitar-registrar`. Base: `8915592` (main con 012 fusionada).
Primera etapa del arreglo de fallas pedido el 2026-12-18.

## Resultado de usuario e intención

Decisión de la propietaria (2026-12-18): «el botón registrar sobra si todo se
carga con +».

Como persona que registra entrenos, comidas, peso, notas y medidas, quiero una
sola forma de añadir: el botón «+ Añadir» de la navegación. El botón «Registrar»
de la cabecera del Diario solo abre Entrenar y repite lo que «+ Añadir» ya hace.

Se mide así: en el Diario no hay botón «Registrar»; «+ Añadir» sigue abriendo la
hoja con entrenar, nutrición, peso, nota y medidas.

## Evidencia (main `8915592`)

- `src/DiarioScreen.jsx:252`: `<button className="ft-dc-btn" onClick={() => setTab("entrenar")}>Registrar</button>`
  en la cabecera, junto al botón de la cuenta.
- `src/AppNavigation.jsx:14` y `:52`: «+ Añadir» (rail y barra inferior) abre la
  hoja compartida; `src/FitTrack.jsx:404` la titula «Registrar» y lista
  `ADD_ROWS`, que incluye `entrenar` (`test/ui-regressions.test.js`).

## Alcance y restricciones

- Solo la cabecera del Diario. La hoja de «+ Añadir» conserva su título
  «Registrar» y sus filas; los botones «Registrar serie», «Registrar el periodo»,
  «Registrar peso» del Plan y «Registrar esta sesión» no son este botón y no cambian.
- Sin cambios de datos, Supabase ni migraciones.
- Las verificaciones congeladas de 009/010 se extienden con el mismo mecanismo
  de registro que 011/012 para aceptar el cambio de `src/DiarioScreen.jsx`; no se relajan.

## Historias y escenarios

### US1 — una sola forma de añadir (P1)

- US1-AS1: Al abrir el Diario, la cabecera mostrará el título, la fecha y el
  botón de la cuenta, y no mostrará un botón «Registrar».
- US1-AS2: Al tocar «+ Añadir» (barra inferior o rail), se abrirá la hoja con
  entrenar, nutrición, peso, nota y medidas, y elegir «entrenar» abrirá Entrenar.

## Requisitos

- FR-001 [CHANGE] El Diario no deberá mostrar en su cabecera un botón que lleve a Entrenar.
- FR-002 [AS-IS] «+ Añadir» deberá seguir abriendo la hoja compartida con las
  filas entrenar, nutrición, peso, nota y medidas.
- FR-003 [CHANGE] Las verificaciones congeladas de 009 y 010 deberán aceptar la
  transición de `src/DiarioScreen.jsx` solo si está registrada con el mecanismo
  de FR-014 de 011, y seguir rechazando cualquier otro cambio de `src/`.

## Exclusiones

- Rediseño de la cabecera del Diario o de la navegación.
- Avisos y notificaciones (pedido aparte).

## Pruebas

- `test/diario-header.test.js`: FR-001 (montaje jsdom del Diario) y FR-002.
- `test/recipe-pins.test.js`: FR-003.
- Evidencia de rojo previo: CI del PR sobre el commit de pruebas, resumida en `evidence/red-before.txt`.

## Trazabilidad

| ID | Prueba | Estado |
| --- | --- | --- |
| FR-001 / US1-AS1 | test/diario-header.test.js | rojo previo registrado |
| FR-002 / US1-AS2 | test/ui-regressions.test.js, test/diario-header.test.js | verde antes y después |
| FR-003 | test/recipe-pins.test.js | registrada |
