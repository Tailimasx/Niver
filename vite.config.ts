import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // o banco de teste (PGlite) demora alguns segundos para subir na primeira vez
  test: { testTimeout: 30_000, hookTimeout: 90_000 },
});
