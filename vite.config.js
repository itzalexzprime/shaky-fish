import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Phones from about 2021 on. The styles are written out the long way for them: max-height instead of height <=.
  build: { target: ['es2022', 'safari15.4', 'chrome94', 'firefox93'], chunkSizeWarningLimit: 2000 },
});
