// vite.config.js — build multi-página do Anigma.
// Cada página HTML é uma entrada; o código de cada uma começa em js/paginas/<pagina>.js.
// Os ficheiros em public/ (imagens, manifest, robots, sitemap) são copiados tal como estão.
import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { CHAVE_CONTA, CHAVE_SESSAO } from './js/core/config.js';
import { CABECALHO_PASSE } from './js/features/passe-cosmeticos.js';
import { JOGOS } from './js/jogos/jogos.js';
import { htmlPaginaJogo } from './js/jogos/pagina.js';
import { anigmaIcone, anigmaLogoSrc, htmlCabecalho } from './js/ui/cabecalho.js';
import { criarBotaoConta, marcarFundo, prepararCabecalho, prepararFundo } from './js/ui/pre-pintura.js';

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
  'jogos/naruto.html',
  'loja/loja.html',
  'ranking/ranking.html',
  'admin/admin.html',
];

// ── Página já desenhada no HTML (dev e build) ───────────────
// Põe em cada página (menos a 404, que é autónoma) a sidebar, a estrutura dos jogos e três scripts
// pequenos que correm antes da primeira pintura (fundo e conta). Assim, ao mudar de página, a
// sidebar nunca desaparece à espera do JS. O markup vem dos mesmos módulos que o JS usa.
const PREFETCH = {
  // prefetch e não prerender: a página não pode correr sem ser aberta (o auth.js atribui o streak)
  prefetch: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/admin/*' } }] }, eagerness: 'moderate' }],
};

function substituir(html, padrao, texto, pagina) {
  if (!padrao.test(html)) throw new Error(`[anigma-html] ${pagina}: não encontrei ${padrao}`);
  return html.replace(padrao, texto);
}

export function desenharHtml(html, pagina) {
  if (pagina === '404.html') return html;
  const arg = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

  const cabeca = [
    '<link rel="preload" href="/css/fontes/dm-sans-latin.woff2" as="font" type="font/woff2" crossorigin>',
    '<link rel="preload" href="/css/fontes/sora-latin.woff2" as="font" type="font/woff2" crossorigin>',
    '<link rel="stylesheet" href="/css/componentes/estilos-nome.css">',
    '<link rel="stylesheet" href="/css/componentes/molduras.css">',
    `<script type="speculationrules">${JSON.stringify(PREFETCH)}</script>`,
  ].join('\n  ');
  html = substituir(html, /<\/head>/, () => `  ${cabeca}\n</head>`, pagina);
  // «expect»: não pintar antes de a estrutura estar toda lida (senão há um quadro vazio entre o CSS
  // chegar e o HTML acabar); até lá fica no ecrã a página anterior. Quem não o conhece ignora-o.
  const inicio = `\n  <script>(${marcarFundo})();</script>\n  <link rel="expect" href="#fimPagina" blocking="render">`;
  html = substituir(html, /<meta charset="UTF-8">/, (m) => m + inicio, pagina);
  html = substituir(html, /<\/body>/, () => '<span id="fimPagina" hidden></span>\n</body>', pagina);

  const idMain = html.match(/<main\b[^>]*\bid="([^"]+)"/)?.[1] || 'conteudo';
  const chamada = [CHAVE_SESSAO, CHAVE_CONTA, anigmaLogoSrc('claro'), anigmaIcone('chevron')].map(arg).join(', ');
  const topo = `
  <script>(${prepararFundo})();</script>
  <a class="skip-link" href="#${idMain}">Saltar para o conteúdo</a>
  <header class="site-header">${htmlCabecalho(pagina)}
  </header>
  <script>(() => { ${criarBotaoConta}\n(${prepararCabecalho})(${chamada}); })();</script>`;
  html = substituir(html, /<body(?: class="([^"]*)")?>/, (_, c) => `<body class="${c ? c + ' ' : ''}has-sidebar">${topo}`, pagina);

  // Arte do passe: a escolhida em «npm run imagens», já no HTML para não se ver uma troca ao abrir
  html = html.replace(/ data-arte-passe src="[^"]*"/g, () => ` src="${CABECALHO_PASSE.img}" style="object-position: ${CABECALHO_PASSE.foco}"`);

  // Jogos: a página do motor em vez do texto estático
  const jogo = Object.values(JOGOS).find((j) => pagina === `jogos/${j.pagina}`);
  if (jogo) {
    const semJs = '\n  <noscript><p class="jogo-estatico">Este jogo precisa de JavaScript ligado.</p></noscript>';
    html = substituir(html, /[ \t]*<header class="jogo-estatico"[\s\S]*?<\/header>/, () => htmlPaginaJogo(jogo) + semJs, pagina);
  }
  return html.replace(/(<span data-ano>)\d+/g, `$1${new Date().getFullYear()}`);
}

const paginaDesenhada = {
  name: 'anigma-html',
  transformIndexHtml: { order: 'pre', handler: (html, ctx) => desenharHtml(html, ctx.path.replace(/^\/+/, '') || 'index.html') },
};

export default defineConfig({
  appType: 'mpa',
  plugins: [paginaDesenhada],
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
