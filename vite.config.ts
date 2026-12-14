import { defineConfig } from 'vite';
// Alvo antigo de proposito: WebViews de Android 8/9/10 (Chrome 70-90)
// precisam abrir o jogo. Sem isso o bundle usa sintaxe moderna
// (?. ?? &&= campos de classe) e o modulo nem interpreta: tela preta.
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1600,
    target: 'es2018',
    cssTarget: 'chrome70',
  },
});
