# Spec 018 — herramientas de desarrollo sin fallos de seguridad conocidos

Estado: APROBADA por la propietaria el 2026-12-22 («Aprobar» a la lista de la auditoría interna). Fecha: 2026-12-22 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/018-dependencias`. Base: `33ade92` (main con 014 fusionada).
Segunda mejora de la auditoría interna pedida el 2026-12-22.

## Resultado de usuario e intención

Pedido de la propietaria (2026-12-22): «Realiza una auditoría del funcionamiento
de la app y apliquemos mejoras que no sean visibles para mí y que no hayamos
ajustado antes». Aprobó la lista que incluye actualizar Vite y tres librerías de
pruebas con fallos conocidos.

Como dueña del proyecto, quiero que las herramientas con las que se prueba y se
construye FitTrack no tengan fallos de seguridad publicados, sobre todo el
servidor de desarrollo que corre en mi computador.

Se mide así: ninguna versión del lockfile aparece en la base de avisos de npm.

## Evidencia (main `33ade92`, 2026-12-22)

Consulta del lockfile a la base de avisos de npm (`/-/npm/v1/security/advisories/bulk`):

- `vite` 6.4.3: crítico (<6.4.6, servidor de desarrollo expuesto en red permite
  ejecutar código), más avisos bajos y medios (≤6.4.3).
- `undici` 8.11.2 (vía jsdom): varios altos y medios (<8.12.2).
- `parse5` 8.0.1 (vía jsdom): alto (<8.1.1).
- `semver` 6.3.1 (vía @vitejs/plugin-react): medio (<6.3.2).
- GitHub avisa al empujar de 2 alertas en main (1 crítica, 1 media).

Todas son de desarrollo o de pruebas: ninguna entra en `dist/`. Precedentes:
`e20281b` (vite 6.4.3) y la anulación de `postcss` en `pnpm-workspace.yaml`.

## Alcance y restricciones

- `package.json` (vite ^6.4.6), `pnpm-workspace.yaml` (anulaciones de undici,
  parse5 y semver 6) y `pnpm-lock.yaml` regenerado con
  `pnpm install --lockfile-only --ignore-scripts`.
- Sin cambios en `src/`, datos, Supabase ni migraciones; nada visible cambia.
- Sin saltos de versión mayor (recharts 3, vite 7/8, React 19 quedan fuera).

## Requisitos

- FR-001 [CHANGE] El lockfile deberá resolver vite ≥6.4.6, undici ≥8.12.2,
  parse5 ≥8.1.1 y semver 6 ≥6.3.2.
- FR-002 [AS-IS] Pruebas, build y verificaciones SDD siguen en verde con las
  versiones nuevas (incluida la evidencia RLS, que CI regenera porque depende
  del lockfile).

## Pruebas

- `test/dependency-floor.test.js`: FR-001 (lectura de `pnpm-lock.yaml`).
- CI completo: FR-002.
- Evidencia de rojo previo: `evidence/red-before.txt` (ejecución local sobre el lockfile de main).

## Trazabilidad

| ID | Prueba | Estado |
| --- | --- | --- |
| FR-001 | test/dependency-floor.test.js | rojo previo registrado, verde en CI |
| FR-002 | CI test-and-build, rls-and-sdd-002 | verde en 80a2ddb |
