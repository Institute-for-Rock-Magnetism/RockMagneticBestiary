import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the built site works under any GitHub Pages path
  // (https://<org>.github.io/<repo>/) without hard-coding the repo name.
  base: './',
  build: {
    // The bundled specimen data makes the main chunk large; that's expected.
    chunkSizeWarningLimit: 8000
  }
});
