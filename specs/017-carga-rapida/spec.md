# Spec 017 — la app abre más rápido sin cambiar nada en pantalla

Estado: APROBADA por la propietaria el 2026-12-22 («Aprobar»). Fecha: 2026-12-22 (Bogotá).
Propietaria: usuaria del proyecto. Gobierno: [constitución 1.0.3](../../.specify/memory/constitution.md).
Rama: `claude/017-carga-rapida`. Base: `33ade92` (main con 014 fusionada).
Primera mejora de la auditoría interna pedida el 2026-12-22.

## Resultado de usuario e intención

Pedido de la propietaria (2026-12-22): «Realiza una auditoría del funcionamiento
de la app y apliquemos mejoras que no sean visibles para mí y que no hayamos
ajustado antes».

Como persona que abre FitTrack varias veces al día desde el teléfono, quiero que
la app abra sin volver a pedir al servidor los archivos que ya tengo, y que una
actualización solo me haga descargar lo que cambió.

Se mide así: los archivos con huella de `dist/assets/` se guardan en el
navegador un año sin revalidar; `index.html` sigue revalidándose en cada visita,
así que una versión nueva llega igual que hoy; React y Supabase quedan en
archivos propios que no cambian cuando solo cambia el código de la app.

## Evidencia (main `33ade92`)

- `vercel.json` solo define cabeceras de seguridad para `/(.*)`; no fija
  `Cache-Control`. Según la documentación de Vercel
  (https://vercel.com/docs/caching/cache-control-headers), el valor por defecto
  es `public, max-age=0, must-revalidate`: el navegador vuelve a preguntar por
  cada archivo JS en cada apertura.
- Build de CI del 2026-12-19 (`pnpm build`): `index-*.js` 512,33 kB
  (149,25 kB gzip) con React, ReactDOM y Supabase dentro; cualquier cambio de
  código cambia su huella y obliga a descargarlo entero.
- PERF-001 (roadmap) sigue abierto: no se fija presupuesto de tamaño aquí; esta
  spec no reduce el código, solo cómo se guarda y se reparte.

## Alcance y restricciones

- Solo `vercel.json` y `vite.config.js`. Sin cambios en `src/`, datos,
  Supabase ni migraciones; nada visible cambia.
- Las cabeceras de seguridad actuales se conservan tal cual
  (`test/security-headers.test.js` sin cambios).
- `index.html` y el resto de rutas no reciben caché larga.

## Requisitos

- FR-001 [CHANGE] Vercel deberá responder a `/assets/(.*)` con
  `Cache-Control: public, max-age=31536000, immutable`.
- FR-002 [AS-IS] Ninguna otra regla deberá fijar caché larga; `index.html`
  conserva el valor por defecto de Vercel y las cabeceras de seguridad de `/(.*)`
  no cambian.
- FR-003 [CHANGE] El build deberá separar React (react, react-dom, scheduler) y
  Supabase (`@supabase/*`) en archivos propios, distintos del archivo de entrada.
- FR-004 [AS-IS] Las pantallas cargadas bajo demanda siguen en sus archivos
  propios.

## Exclusiones

- Trabajo sin conexión o instalación como app (service worker): cambiaría lo que
  se ve y se decide aparte.
- Reducir el tamaño del código (PERF-001).

## Pruebas

- `test/load-cache.test.js`: FR-001, FR-002 (lectura de `vercel.json`) y FR-003
  (función `manualChunks` de `vite.config.js`).
- Build de CI: comprueba FR-003/FR-004 en los archivos generados.
- Evidencia de rojo previo: CI del PR sobre el commit de pruebas, resumida en
  `evidence/red-before.txt`.

## Trazabilidad

| ID | Prueba | Estado |
| --- | --- | --- |
| FR-001 | test/load-cache.test.js | rojo previo registrado |
| FR-002 | test/load-cache.test.js, test/security-headers.test.js | verde antes y después |
| FR-003 | test/load-cache.test.js, build de CI | rojo previo registrado |
| FR-004 | build de CI | pendiente |
