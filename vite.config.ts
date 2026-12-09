import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: '.',
    emptyOutDir: false,
    sourcemap: false,
    lib: {
      entry: 'src/main.ts',
      name: 'OrbitalRocketSandbox',
      formats: ['iife'],
      fileName: () => 'app.js'
    }
  }
});
