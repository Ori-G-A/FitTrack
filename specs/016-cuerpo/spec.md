# Spec 016 — Cuerpo: nota del día al día y sección que no queda en blanco

Estado: APROBADA por la propietaria el 2026-12-22 («Apruebo la spec»). Fecha: 2026-12-20 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/016-cuerpo`. Base: `33ade92` (main con 014 fusionada; independiente de 015).
Cuarta etapa del arreglo de fallas («pasamos a cuerpo», 2026-12-19). Trata
BODY-002 y BODY-003; PHOTO-001 se revisó y no es una falla (ver Exclusiones).

## Resultado de usuario e intención

Como persona que anota sueño, pulso y pasos, quiero que la nota del día muestre
lo guardado aunque llegue después de abrir la pantalla, sin borrar lo que estoy
escribiendo; y que Cuerpo nunca quede en blanco si la sección abierta deja de
existir.

## Evidencia (main `33ade92`)

- BODY-002 (`src/BodyScreen.jsx`): el borrador de la nota del día solo se carga
  al cambiar de fecha (`useEffect(..., [welDate])`). Si lo guardado para esa
  fecha cambia con la pantalla abierta (llega la sincronización o se guarda en
  otro dispositivo), el formulario sigue mostrando lo anterior. La prueba fijada
  `test/body-wellness.test.js` protege a propósito que un borrador escrito no se
  pise; eso se conserva.
- BODY-003 (`src/BodyScreen.jsx`): si la sección abierta es CHECK-IN y el ciclo
  deja de registrarse (por ejemplo, al cambiar el sexo en el perfil), la sección
  sigue siendo `checkin` pero ya no existe: no hay pestaña marcada y la pantalla
  queda sin contenido. `test/body-routing.test.js` fija hoy ese estado.

## Alcance y restricciones

- Solo `src/BodyScreen.jsx`. Sin cambios de datos, Supabase ni migraciones.
- El borrador escrito nunca se reemplaza por una sincronización (AS-IS de 005).
- La aserción fijada de `test/body-routing.test.js` cambia citando FR-002, con el
  registro de enmiendas posteriores de 014; el archivo de src se registra con el
  mecanismo de 011.

## Historias y escenarios

### US1 — nota del día al día (P2)

- US1-AS1: Con la nota del día abierta sin tocar, si llega lo guardado para esa
  fecha, el formulario lo mostrará.
- US1-AS2: Con un borrador escrito, si llega lo guardado para esa fecha, el
  borrador se conservará (como hoy).

### US2 — Cuerpo no queda en blanco (P2)

- US2-AS1: Con CHECK-IN abierto, si el ciclo deja de registrarse, Cuerpo pasará
  a PESO.

## Requisitos

- FR-001 [CHANGE] Mientras el borrador de la nota del día no se haya editado,
  el sistema deberá actualizarlo cuando cambie lo guardado para esa fecha.
- FR-002 [CHANGE] Cuando la sección abierta de Cuerpo deje de estar disponible,
  el sistema deberá mostrar PESO.
- FR-003 [AS-IS] Un borrador editado no deberá reemplazarse por un cambio de lo
  guardado; cambiar de fecha sí lo recarga.
- FR-004 [CHANGE] Las verificaciones congeladas deberán aceptar el cambio de
  `src/BodyScreen.jsx` y de la aserción de `test/body-routing.test.js` solo si
  están registrados.

## Exclusiones

- PHOTO-001: la foto elegida (hasta 25 MB) se reduce a 820 px y JPEG antes de
  subirla, así que el archivo subido queda muy por debajo del límite de 5 MB del
  almacenamiento. No se cambia.
- Fotos HEIC en navegadores que no las leen: queda anotado en el roadmap.

## Pruebas

- `test/body-note-sync.test.js`: FR-001, FR-003.
- `test/body-routing.test.js` (aserción fijada cambiada citando FR-002): FR-002.
- `test/later-pins.test.js` y verificaciones congeladas: FR-004.
- Rojo previo en la CI del PR.

## Aclaraciones

- 2026-12-22, implementación (FR-004): el registro de enmiendas posteriores de
  014 se generaliza para que cada enmienda guarde su recibo y su original en la
  carpeta de evidencia de su propia spec y declare su commit base. La enmienda
  PIN-016-001 cambia dos aserciones de `test/body-routing.test.js` citando FR-002.
- 2026-12-22, implementación (FR-004): la verificación de fuente de 010 exigía
  que sus tres archivos siguieran idénticos a su versión de 010. Se registra
  PIN-016-002, encadenada sobre PIN-014-004, para que mida los archivos
  registrados con su original de 010, igual que el resto de esa verificación.
