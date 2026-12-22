import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Spec 017 FR-003: React y Supabase cambian poco; en archivos propios, una
// actualización de la app no obliga a volver a descargarlos.
const VENDOR_CHUNKS = [
  ["react", /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/],
  ["supabase", /[\\/]node_modules[\\/]@supabase[\\/]/],
];

export function manualChunks(id) {
  for (const [name, pattern] of VENDOR_CHUNKS) {
    if (pattern.test(id)) return name;
  }
  return undefined;
}

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: { manualChunks },
    },
  },
});
