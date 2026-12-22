# Spec 022 — Cuenta: copia automática antes de importar y de borrar

Estado: APROBADA por la propietaria el 2026-12-22 («Apruebo la spec»). Fecha: 2026-12-22 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/022-copia-cuenta`. Base: `52efaee` (main con 015 fusionada).
Quinta etapa del arreglo de fallas. La propietaria eligió «Copia automática»
(2026-12-22) frente a «Dejar como está». El número 022 deja libres 017–021 para
la auditoría interna en curso.

## Resultado de usuario e intención

Como dueña de mis datos, quiero que antes de importar una copia o de borrar mi
cuenta la app descargue un archivo con todo lo que tengo en ese momento, para
poder restaurarlo si algo sale mal.

Se mide así: importar o borrar siempre deja en el teléfono un archivo
`fittrack-AAAA-MM-DD.json` con el estado anterior; si esa copia no se puede
crear, no se importa ni se borra nada.

## Evidencia (main `52efaee`)

- Importar (`src/app-data-lifecycle.js`, `importUserData`): tras un aviso,
  reemplaza cada colección incluida en la copia. No guarda antes el estado actual.
- Borrar la cuenta (`src/FitTrack.jsx` `deleteAllData` → flujo de borrado de
  008): borra fotos, datos y cierra sesión. No se puede deshacer y no guarda copia.
- La copia manual ya existe: «Exportar copia ahora» (`exportUserData`), que
  descarga el JSON con las fotos en formato de copia.

## Alcance y restricciones

- Se reutiliza la misma copia de «Exportar copia ahora»; el formato no cambia.
- El orden y las garantías del borrado de 008 (suspender guardados, fotos,
  datos, cierre de sesión) no cambian; la copia va antes de empezar.
- Sin cambios de Supabase ni migraciones. Ningún dato se modifica si la copia falla.
- Los archivos de `src/` se registran con el mecanismo de 011; si cambia alguna
  prueba fijada, con el registro de enmiendas posteriores de 014.

## Historias y escenarios

### US1 — copia antes de importar (P1)

- US1-AS1: Al confirmar una importación, la app descargará primero la copia del
  estado actual y después reemplazará las colecciones.
- US1-AS2: Si la copia no se puede crear, la app avisará y no importará nada.
- US1-AS3: Si se cancela el aviso, no se descarga copia ni se importa nada.

### US2 — copia antes de borrar la cuenta (P1)

- US2-AS1: Al confirmar el borrado, la app descargará primero la copia y después
  empezará el borrado de siempre.
- US2-AS2: Si la copia no se puede crear, la app avisará y no borrará nada.

## Requisitos

- FR-001 [CHANGE] Cuando se confirme una importación, el sistema deberá crear y
  descargar la copia del estado actual antes de aplicar cualquier colección.
- FR-002 [CHANGE] Si la copia previa falla, el sistema no deberá aplicar la
  importación y deberá avisar que no se importó nada.
- FR-003 [CHANGE] Cuando se pida borrar la cuenta, el sistema deberá crear y
  descargar la copia antes de iniciar el flujo de borrado de 008.
- FR-004 [CHANGE] Si esa copia falla, el sistema no deberá iniciar el borrado y
  deberá avisar que no se borró nada.
- FR-005 [AS-IS] La copia tendrá el mismo formato y nombre que «Exportar copia ahora».
- FR-006 [CHANGE] Las verificaciones congeladas deberán aceptar los cambios solo
  si están registrados.

## Exclusiones

- Importar sumando en vez de reemplazar.
- Cambiar el orden del borrado (fotos antes que datos, decidido en 008).
- Guardar la copia en la nube.

## Pruebas

- `test/account-backup.test.js`: FR-001–FR-005 (funciones de ciclo de datos con
  dobles y montaje de Cuenta).
- Verificaciones de pins: FR-006.
- Rojo previo en la CI del PR.

## Aclaraciones

- 2026-12-22, implementación (FR-004): la confirmación de borrado vive en
  Ajustes (escribir ELIMINAR). Si la copia previa falla, el error se propaga y
  Ajustes muestra «No se pudo guardar la copia antes de borrar; no se borró
  nada.» en lugar del mensaje genérico, y el botón vuelve a estar disponible.
