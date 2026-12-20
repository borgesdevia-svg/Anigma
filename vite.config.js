// vite.config.js — build multi-página do Anigma.
// Cada página HTML é uma entrada; o código de cada uma começa em js/paginas/<pagina>.js.
// Os ficheiros em public/ (imagens, manifest, robots, sitemap) são copiados tal como estão.
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const raiz = import.meta.dirname;

// Quando se cria uma página nova, acrescenta-se aqui (e no sitemap, se for pública)
const PAGINAS = [
  'index.html',
  'login.html',
  'register.html',
  'reset.html',
  'perfil.html',
  'season-pass.html',
  '404.html',
  'jogos/dragonball.html',
  'jogos/jujutsukaisen.html',
  'jogos/demonslayer.html',
  'loja/loja.html',
  'ranking/ranking.html',
  'admin/admin.html',
];

export default defineConfig({
  appType: 'mpa',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: Object.fromEntries(PAGINAS.map((p) => [p.replace(/\.html$/, '').replace(/\//g, '-'), resolve(raiz, p)])),
    },
  },
  // Só neste computador: nunca expor o servidor de desenvolvimento na rede
  server: { host: '127.0.0.1', port: 5173, strictPort: false },
  preview: { host: '127.0.0.1', port: 4173, strictPort: false },
});
