import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Spec 017: caché de archivos con huella y reparto del build.
const readVercelConfig = async () => JSON.parse(
  await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
);
const headerOf = (rule, key) => rule.headers.find((header) => header.key.toLowerCase() === key.toLowerCase())?.value;

test("017 FR-001: los archivos con huella de /assets se guardan un año sin revalidar", async () => {
  const config = await readVercelConfig();
  const rule = config.headers.find((candidate) => candidate.source === "/assets/(.*)");
  assert.ok(rule, "falta la regla de /assets/(.*)");
  assert.equal(headerOf(rule, "Cache-Control"), "public, max-age=31536000, immutable");
});

test("017 FR-002: ninguna otra ruta recibe caché larga", async () => {
  const config = await readVercelConfig();
  for (const rule of config.headers) {
    if (rule.source === "/assets/(.*)") continue;
    const value = headerOf(rule, "Cache-Control");
    assert.ok(!value || !/max-age=[1-9]|immutable/.test(value), `caché larga en ${rule.source}`);
  }
  const globalRule = config.headers.find((rule) => rule.source === "/(.*)");
  assert.ok(globalRule, "las cabeceras de seguridad de /(.*) siguen presentes");
});

test("017 FR-003: React y Supabase van en archivos propios", async () => {
  const { default: config } = await import("../vite.config.js");
  const manualChunks = config.build?.rollupOptions?.output?.manualChunks;
  assert.equal(typeof manualChunks, "function", "falta build.rollupOptions.output.manualChunks");
  const pnpm = (name, file) => `/repo/node_modules/.pnpm/${name.replace("/", "+")}@1.0.0/node_modules/${name}/${file}`;
  assert.equal(manualChunks(pnpm("react", "index.js")), "react");
  assert.equal(manualChunks(pnpm("react-dom", "cjs/react-dom.production.min.js")), "react");
  assert.equal(manualChunks(pnpm("scheduler", "index.js")), "react");
  assert.equal(manualChunks(pnpm("@supabase/supabase-js", "dist/module/index.js")), "supabase");
  assert.equal(manualChunks(pnpm("@supabase/auth-js", "dist/module/index.js")), "supabase");
  // El resto (recharts, lucide-react, código propio) sigue el reparto de Vite.
  assert.equal(manualChunks(pnpm("recharts", "es6/index.js")), undefined);
  assert.equal(manualChunks(pnpm("react-smooth", "es6/index.js")), undefined);
  assert.equal(manualChunks("/repo/src/FitTrack.jsx"), undefined);
});
