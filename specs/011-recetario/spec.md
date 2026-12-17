# Spec 011 — recetario en la biblioteca

Estado: BORRADOR para revisión de la propietaria. Fecha: 2026-12-17 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/project-thread-ksfpat`. Base: `e427682`.

## Resultado de usuario e intención

Como persona que cocina y registra lo que come, poder tener todo su recetario
dentro de la biblioteca: organizado por las mismas pestañas y grupos que usa
fuera de la app, con su etiqueta de plan, con la receta completa (ingredientes
como los escribe, preparación, horno) y con macros totales y por porción que se
ajustan al cambiar las porciones o la cantidad de un ingrediente. Poder sumar
un recetario desde un archivo sin perder ni duplicar lo que ya tiene.

Los macros estimados desde texto son una aproximación con el catálogo de la app
y una tabla de referencia corta; se marcan como estimados y no validan nada
nutricionalmente.

## Alcance y restricciones

- Solo la pestaña RECETAS de Bibliotecas, el editor de recetas y la lista de
  recetas que ofrece Nutrición al registrar.
- La forma de receta existente `{ id, name, servings, items }` no cambia: todo
  lo nuevo es opcional. Una receta vieja se lee y se registra igual que antes.
- Sin migraciones ni cambios de Supabase: las recetas siguen en `app_data`
  (clave `recipes`) por usuario.
- Importar un recetario es aditivo: nunca borra ni reemplaza recetas; la copia
  de seguridad completa (Ajustes) no cambia.
- Cálculos en módulos puros sin React, DOM ni Supabase (P4):
  `src/recipe-book.js` y `src/recipe-estimate.js`.

## Historias y escenarios

### US1 — encontrar una receta como la tengo organizada (P1)

- US1-AS1: Dadas recetas con pestaña, grupo y plan, al abrir RECETAS se verán
  fichas por pestaña con su número, los grupos de la pestaña elegida y filtros
  por plan y por recetas propias.
- US1-AS2: Al buscar, coincidirán el nombre, los ingredientes escritos y los
  ingredientes con macros, sin importar tildes ni mayúsculas.

### US2 — leer y escalar una receta (P1)

- US2-AS1: Al abrir una receta con texto se leerá (no se edita): etiquetas,
  porciones, macros totales y por porción, ingredientes por subtítulo,
  preparación numerada, horno o cocción, fuente y pendiente.
- US2-AS2: Al cambiar las porciones con − y +, se escalarán macros, gramos y
  cantidades escritas; la porción conserva sus macros. «Guardar con N porciones»
  guarda la receta escalada.
- US2-AS3: Una receta sin macros lo dirá y no aparecerá para registrar en
  Nutrición; una con macros parciales o estimados lo indicará.

### US3 — ajustar y completar (P1)

- US3-AS1: En «Editar» se podrá cambiar la cantidad de cada ingrediente con
  macros y se recalcularán sus macros desde sus valores por 100 g/ml.
- US3-AS2: Se podrán escribir ingredientes (con subtítulos «Masa:»),
  preparación y horno, y elegir pestaña, grupo, plan y si es propia.
- US3-AS3: «Estimar macros desde este texto» creará ingredientes con macros
  estimados cuando la receta no tenga ingredientes armados a mano.

### US4 — sumar un recetario (P1)

- US4-AS1: Al elegir un archivo `.json` válido, las recetas nuevas se añadirán,
  las que ya existen con el mismo nombre solo completarán datos que les falten,
  y las repetidas dentro del archivo se omitirán. Se mostrará el conteo.
- US4-AS2: Un archivo que no es JSON o con una receta inválida no cambiará nada
  y se explicará el motivo.

## Requisitos

- FR-001 [CHANGE] El sistema deberá ofrecer las nueve pestañas del recetario,
  con los grupos de Postres (3) y Comidas (12), y las etiquetas de plan «Día a
  día», «Con ajustes» y «Para darse un gusto».
- FR-002 [CHANGE] El sistema deberá calcular macros totales y por porción de una
  receta e informar su estado: completos, parciales (cuántos ingredientes
  escritos no tienen macros, sin contar sal, especias, agua y similares) o sin
  macros; y si alguno es estimado.
- FR-003 [CHANGE] Cuando se cambien las porciones, el sistema deberá escalar con
  el mismo factor gramos, macros y cantidades escritas (incluidos rangos «2 a 3»
  y cantidades al final «200 g»), sin escalar lo que no tiene cantidad, y
  rechazar porciones ≤ 0.
- FR-004 [CHANGE] Cuando se cambie la cantidad de un ingrediente con macros, el
  sistema deberá recalcular sus macros desde sus valores por 100 g/ml (dados o
  deducidos de sus gramos actuales).
- FR-005 [CHANGE] El sistema deberá filtrar por pestaña (o sin pestaña), grupo,
  plan y propias, y buscar en nombre e ingredientes ignorando tildes.
- FR-006 [CHANGE] Cuando se importe un recetario, el sistema deberá validarlo
  entero antes de modificar nada: lista de recetas (máx. 2000), nombre
  obligatorio, porciones > 0, macros finitos no negativos, pestaña, grupo y plan
  solo de los valores conocidos, y descartar campos desconocidos.
- FR-007 [CHANGE] La importación deberá ser aditiva y por nombre normalizado: no
  borrará ni reemplazará recetas; en una receta existente solo completará campos
  vacíos, conservará sus ingredientes con macros y no enlazará a ciegas texto
  ajeno a ellos; volver a importar no duplicará.
- FR-008 [CHANGE] El sistema deberá estimar macros desde líneas de ingredientes
  (cantidad, unidad, alimento del catálogo o de la tabla de referencia, peso de
  cucharadas, tazas y unidades) y marcar cada uno como estimado con su fuente.
- FR-009 [CHANGE] Nutrición deberá ofrecer para registrar solo recetas con
  ingredientes con macros; las recetas viejas se registrarán como antes.
- FR-010 [CHANGE] Los cálculos del recetario deberán vivir en módulos puros.
- FR-011 [CHANGE] La biblioteca deberá mostrar las fichas y filtros de US1 y la
  vista de lectura y escalado de US2.
- FR-012 [CHANGE] La biblioteca deberá ofrecer el botón de importación aditiva
  de US4 con su conteo y sus errores.
- FR-013 [CHANGE] El editor deberá ofrecer la estimación de US3-AS3 solo cuando
  no haya ingredientes armados a mano.
- FR-014 [CHANGE] Las verificaciones congeladas de 009 y 010 deberán aceptar la
  transición de fuente de 011 solo si está registrada en
  `specs/011-recetario/evidence/source-transition.json`, con los originales de 010
  archivados, y deberán seguir rechazando cualquier otro cambio de `src/`.

## Exclusiones

- Rehacer Nutrición, la copia de seguridad o el borrado.
- Fotos de recetas, enlaces a videos y listas de compras.
- Validar nutricionalmente la tabla de referencia.

## Pruebas

- `test/recipe-book.test.js`: FR-001–FR-010 (módulos puros).
- `test/recipe-library.test.js`: FR-011–FR-013 (montaje jsdom de Bibliotecas).
- `test/recipe-pins.test.js`: FR-014 (registro de la transición y enmiendas).
- Las pruebas existentes de recetas (`nutrition-recipes`, `nutrition-amount`,
  `nutrition-search`, `ui-regressions`, `browser-tests/nutrition.spec.js`) se
  conservan sin cambios.

## Verificadores congelados (decisión del 17 de diciembre)

Tres pruebas de 009/010 y los pasos `test:sdd:complete` de 009 y 010 exigían que
`src/` fuera exactamente el estado de 010. La propietaria decidió registrar la
spec 011 en esas verificaciones sin relajarlas (FR-014):

- `scripts/recipe-pin-amendments.js` archiva los originales de 010 de
  `src/LibraryScreen.jsx` y `src/nutrition-model.js`, registra los cuatro archivos
  del recetario y reconstruye el estado de 010 para comprobar que nada más cambió.
- Tres archivos fijados reciben una enmienda canónica por anclas exactas, con su
  firma anterior y posterior en `evidence/pin-011-00N.json`:
  `scripts/body-inputs-pin-amendments.js`, `scripts/body-inputs-evidence.js` y
  `test/body-inputs-architecture.test.js`. Ninguna otra aserción cambia.
- Cada cambio posterior de fuente de 011 exige volver a ejecutar
  `node scripts/recipe-pin-amendments.js` para registrarlo.
