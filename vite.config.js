import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  // Phones from about 2021 on. The styles are written out the long way for them: max-height instead of height <=.
  // cssMinify is off: it turned "transform: none; translate: none" into one rule and lost the second, so boxes slid over each other
  // only in the published game. The file is a little bigger, and what is tested is what players get.
  build: { cssMinify: false, target: ['es2022', 'safari15.4', 'chrome94', 'firefox93'], chunkSizeWarningLimit: 2000 },
});
