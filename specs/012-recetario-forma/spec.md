# Spec 012 — forma del recetario: ingredientes, rinde, entrada y lectura

Estado: APROBADA por la propietaria el 2026-12-18 («Aprobar la spec»). Fecha: 2026-12-18 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/project-thread-ksfpat`. Base: `5a631ac` (main con 011 fusionada).
Antecedente: [spec 011](../011-recetario/spec.md). Esta spec cambia la forma de
la receta en la biblioteca; las pestañas, grupos, planes y el cálculo de macros
de 011 se conservan.

## Resultado de usuario e intención

Decisión de la propietaria (2026-12-17): «el problema no es de contenido sino de
forma … debo hacer cambios en la plataforma»; el 2026-12-18 aprobó escribir esta
spec con cuatro cambios.

Como persona que cocina y registra lo que come, quiero que una receta en
FitTrack tenga la misma forma que en mi recetario: una sola lista de
ingredientes, cuánto rinde, la preparación y la cocción, que se lea como una
ficha y que se pueda añadir escribiéndola, pegándola o desde un archivo,
revisando antes qué entra, qué se repite y qué reemplaza a qué.

Se mide así: el recetario de 301 recetas entra en una sola importación que
retira las 18 entradas agrupadas; ninguna receta muestra kcal por porción si no
se sabe cuánto rinde; y ninguna receta pide los mismos ingredientes dos veces.

## Problemas observados en 011 (evidencia)

- El editor tiene dos listas: «Ingredientes con macros» (solo desde alimentos
  guardados) e «Ingredientes como los escribes» (`src/LibraryScreen.jsx`,
  `RecipeDetail`). La misma receta se escribe dos veces.
- Toda receta tiene `servings` (1 por defecto), así que una receta importada sin
  rinde muestra las kcal del lote entero como kcal por porción.
- La entrada es una fila al final de la lista que solo acepta `.json` y solo
  suma (`mergeRecipeBook`, FR-007 de 011): no puede retirar ni reemplazar.
- Una receta con texto abre para leer, pero editar abre un formulario largo con
  todo a la vez.

## Alcance y restricciones

- Pestaña RECETAS de Bibliotecas, su editor y su entrada de recetas, y la lista
  de recetas que ofrece Nutrición.
- Sin cambios de Supabase ni migraciones: las recetas siguen en `app_data`
  (clave `recipes`) por usuario. La forma guardada sigue siendo compatible:
  `items` se conserva y se deriva de la lista única al guardar, para que
  Nutrición y los registros existentes no cambien.
- Ninguna receta guardada cambia por abrir la app. Solo cambia la que la
  propietaria edita, o las que confirma en la revisión de una entrada.
- Retirar recetas solo ocurre en la revisión de una entrada y con confirmación
  explícita; la copia de seguridad completa (Ajustes) no cambia.
- Cálculos en módulos puros sin React, DOM ni Supabase (P4): `src/recipe-book.js`,
  `src/recipe-estimate.js` y un módulo nuevo `src/recipe-intake.js`.
- Las verificaciones congeladas de 009/010 se extienden con el mismo mecanismo de
  011 (FR-014 de 011) para registrar la nueva fuente; no se relajan.

## Historias y escenarios

### US1 — una sola lista de ingredientes (P1)

- US1-AS1: Dada una receta, al abrirla y al editarla cada ingrediente aparecerá
  una sola vez, con su texto («250 g de harina de trigo»), su subtítulo si lo
  tiene («Masa») y, si tiene macros, sus kcal y proteína junto a la línea.
- US1-AS2: Al escribir o cambiar una línea con cantidad, la app propondrá sus
  macros (catálogo, mis alimentos o tabla de referencia) marcados como
  estimados; la propietaria podrá aceptarlos, elegir otro alimento o dejar la
  línea sin macros. No hará falta guardar el alimento antes.
- US1-AS3: Al cambiar la cantidad de una línea con macros, cambiarán su texto y
  sus macros a la vez.
- US1-AS4: Una receta vieja hecha solo con alimentos mostrará cada alimento como
  una línea («Pechuga de pollo: 200 g») con sus macros, sin cambios guardados
  hasta que se edite.

### US2 — rinde (P1)

- US2-AS1: Una receta con rinde mostrará macros totales y por porción, y el
  control de porciones de 011.
- US2-AS2: Una receta sin rinde mostrará solo los macros de toda la receta, la
  marca «Falta el rinde» y un campo para escribirlo; la lista no mostrará
  «1 porción» ni kcal por porción para ella.
- US2-AS3: Al registrar en Nutrición una receta sin rinde, la cantidad será una
  fracción de la receta entera (½, ¼, o la que se escriba).

### US3 — añadir recetas (P1)

- US3-AS1: En RECETAS habrá un botón «Añadir» visible arriba con tres caminos:
  escribir una receta, pegar recetas en texto, o elegir un archivo.
- US3-AS2: Al pegar texto con la forma del recetario (encabezado de pestaña o
  grupo con `#`, nombre de receta con `##`, líneas `Plan:`, `Rinde:`,
  `Fuente:`, `Pendiente:`, secciones `### Ingredientes`, `### Preparación` y
  `### Cocción`), se reconocerán una o varias recetas con sus campos.
- US3-AS3: Antes de guardar, una revisión mostrará cada receta como nueva,
  igual a una existente (se omite), distinta de una existente con el mismo
  nombre (elegir: conservar la mía o usar la nueva) o que reemplaza a otras
  (las que reemplaza se nombran y se retiran al confirmar).
- US3-AS4: Nada cambia hasta pulsar «Confirmar»; al confirmar se mostrará el
  conteo de añadidas, actualizadas, omitidas y retiradas. Repetir la misma
  entrada no cambia nada más.
- US3-AS5: Un texto o archivo sin ninguna receta reconocible, o con una receta
  inválida, no cambiará nada y dirá qué línea o receta falló.

### US4 — leer y editar por partes (P2)

- US4-AS1: Una receta abrirá como ficha: nombre, etiquetas, rinde, macros,
  ingredientes por subtítulo, preparación numerada, cocción, fuente y pendiente.
- US4-AS2: Cada parte de la ficha (datos, ingredientes, preparación, cocción y
  notas) tendrá su propio «Editar» que abre solo esa parte, con «Guardar» y
  «Cancelar».
- US4-AS3: «Nueva receta» abrirá la ficha vacía con el nombre y los ingredientes
  listos para escribir.

## Requisitos

- FR-001 [CHANGE] El sistema deberá presentar los ingredientes de una receta
  como una lista única de líneas, cada una con texto, subtítulo opcional y
  macros opcionales, derivada de `ingredients` e `items` sin duplicar los
  enlazados y sin modificar lo guardado al leer.
- FR-002 [CHANGE] Cuando se guarde una receta desde la lista única, el sistema
  deberá escribir `ingredients` con todas las líneas e `items` con exactamente
  las líneas con macros, enlazadas una a una, de modo que Nutrición calcule lo
  mismo que la lista muestra.
- FR-003 [CHANGE] Cuando se escriba o cambie una línea con cantidad, el sistema
  deberá proponer macros desde mis alimentos, el catálogo o la tabla de
  referencia (en ese orden) marcados como estimados con su fuente, y permitir
  aceptarlos, cambiar el alimento o quitarlos.
- FR-004 [CHANGE] Cuando cambie la cantidad de una línea con macros, el sistema
  deberá actualizar a la vez su texto y sus macros (con la regla de FR-004 de 011).
- FR-005 [CHANGE] El sistema deberá tratar el rinde como opcional: `servings`
  ausente significa «rinde desconocido». Las recetas guardadas con `servings`
  conservan su valor.
- FR-006 [CHANGE] Mientras el rinde sea desconocido, el sistema deberá mostrar
  solo macros totales, la marca «Falta el rinde» y un campo para fijarlo, y no
  mostrar porciones ni kcal por porción en la ficha ni en la lista.
- FR-007 [CHANGE] Cuando se registre en Nutrición una receta sin rinde, el
  sistema deberá pedir la fracción de la receta y calcular macros como
  fracción × total.
- FR-008 [CHANGE] El sistema deberá ofrecer arriba en RECETAS un botón «Añadir»
  con escribir, pegar texto y elegir archivo; la fila de importación al final de
  la lista desaparece.
- FR-009 [CHANGE] El sistema deberá reconocer en texto pegado una o varias
  recetas con la forma de US3-AS2, asignar pestaña y grupo por el encabezado
  `#` más cercano cuando coincida con los de 011, y estimar macros de las
  líneas con cantidad (FR-008 de 011).
- FR-010 [CHANGE] El sistema deberá aceptar en un archivo de recetas el campo
  opcional `replaces` (nombres de recetas a las que reemplaza) y `servings`
  ausente; el resto de la validación de FR-006 de 011 se conserva.
- FR-011 [CHANGE] Cuando llegue una entrada (texto o archivo), el sistema deberá
  calcular en un módulo puro un plan de revisión que clasifique cada receta
  como nueva, igual, distinta o reemplazo, por nombre normalizado, sin modificar
  nada.
- FR-012 [CHANGE] Cuando se confirme la revisión, el sistema deberá aplicar el
  plan una sola vez: añadir las nuevas, aplicar la elección en las distintas,
  retirar las recetas nombradas en `replaces` que existan, y mostrar el conteo.
  Aplicar dos veces el mismo plan deberá dejar el mismo resultado.
- FR-013 [CHANGE] Si la entrada no tiene recetas reconocibles o alguna es
  inválida, el sistema no deberá cambiar nada y deberá decir qué línea o receta
  falló.
- FR-014 [CHANGE] El sistema deberá abrir cada receta como ficha de lectura y
  permitir editar cada parte por separado (US4).
- FR-015 [CHANGE] Las verificaciones congeladas de 009 y 010 deberán aceptar la
  transición de fuente de 012 solo si está registrada con el mecanismo de
  FR-014 de 011, y seguir rechazando cualquier otro cambio de `src/`.

## Exclusiones

- Variantes dentro de una receta (por ejemplo, tres salsas para el mismo pollo):
  se quedan como una receta con subtítulos.
- Fotos de recetas, enlaces a videos y listas de compras.
- Editar el Claude Doc «Mi recetario» desde la app o sincronizarlo.
- Cambiar pestañas, grupos, planes o la tabla de referencia de 011.

## Pruebas

- `test/recipe-intake.test.js`: FR-009–FR-013 (módulo puro de entrada y revisión).
- `test/recipe-form.test.js`: FR-001–FR-007 (lista única, rinde, Nutrición).
- `test/recipe-library.test.js`: FR-001–FR-004, FR-006, FR-008, FR-010–FR-014
  (montaje jsdom de Bibliotecas).
- `test/recipe-pins.test.js`: FR-015.
- Las pruebas de 011 que fijan el comportamiento reemplazado (dos listas,
  `servings` obligatorio en importación, importación solo aditiva, fila al final)
  se cambian citando el FR de 012 correspondiente; ninguna otra aserción cambia.
- Evidencia de rojo previo: `evidence/red-before.txt`.

## Aclaraciones

- 2026-12-18, aprobadas con la spec: la fracción por defecto al registrar una
  receta sin rinde es la receta entera (1), con atajos ¼, ½ y 1; en una receta
  distinta con el mismo nombre la elección por defecto es «conservar la mía».
- 2026-12-18, implementación (FR-008): la prueba fijada de navegador de 004
  exige un botón «Nueva receta» en la cabecera, así que «Añadir» son tres botones
  juntos arriba: «Nueva receta» (escribir), «Pegar recetas» y «Desde un archivo».
- 2026-12-18, implementación (FR-014): una receta armada solo con tus alimentos
  (sin pasos y con cada ingrediente enlazado a macros) abre con su lista de
  ingredientes en edición, como abría antes, porque la prueba fijada de 004 la
  edita al abrirla. Las demás abren para leer.
- 2026-12-18, implementación (FR-011): la revisión trae un selector «Para todas
  las distintas» además del de cada receta, porque un recetario que ya estaba
  cargado con el rinde por defecto de 011 llega casi entero como «distinta».
- 2026-12-18, implementación (FR-015): `src/recipe-intake.js` se añade a la
  lista de archivos nuevos del registro de 011 (`scripts/recipe-pin-amendments.js`);
  el registro sigue nombrando la spec 011 y su FR-014, y ningún otro archivo de
  `src/` cambia (Nutrición no se toca: ya divide por `servings || 1`).
