// Testes da configuração de publicação: vercel.json (redirects dos URLs antigos e 404),
// entradas do Vite, sitemap e SEO das páginas. Sem rede: só lê os ficheiros.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { desenharHtml } from '../vite.config.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const vercel = JSON.parse(ler('vercel.json'));
const SITE = 'https://anigma-xi.vercel.app';

// Páginas que o Vite constrói (lidas do vite.config.js)
const PAGINAS = [...ler('vite.config.js').matchAll(/^\s*'([\w/-]+\.html)',$/gm)].map((m) => m[1]);
const existeNoSite = (url) => {
  const p = url.split('#')[0].replace(/^\//, '') || 'index.html';
  return PAGINAS.includes(p) || fs.existsSync(path.join(RAIZ, 'public', p));
};

test('vercel.json: build do Vite para dist', () => {
  assert.equal(vercel.buildCommand, 'npm run build');
  assert.equal(vercel.outputDirectory, 'dist');
});

test('vercel.json: os redirects só correm depois do filesystem e acabam na 404', () => {
  const r = vercel.routes;
  // Antes do filesystem só cabeçalhos de cache, que deixam o pedido seguir (continue)
  const fs0 = r.findIndex((x) => x.handle === 'filesystem');
  assert.ok(fs0 >= 0);
  for (const x of r.slice(0, fs0)) {
    assert.deepEqual(Object.keys(x).sort(), ['continue', 'headers', 'src']);
    assert.equal(x.continue, true);
    assert.deepEqual(Object.keys(x.headers), ['Cache-Control']);
  }
  // Só o que tem hash no nome pode ficar em cache para sempre
  assert.deepEqual(r.filter((x) => /immutable/.test(x.headers?.['Cache-Control'] || '')).map((x) => x.src), ['/assets/(.*)']);
  assert.deepEqual(r.at(-1), { src: '/(.*)', status: 404, dest: '/404.html' });
  assert.ok(PAGINAS.includes('404.html'));
});

test('vercel.json: redirects 301 para páginas que existem, sem ciclos', () => {
  const redirects = vercel.routes.filter((x) => x.status === 301);
  assert.ok(redirects.length >= 4);
  // A Vercel compara as rotas sem distinguir maiúsculas: o destino não pode casar com a origem
  const exemplos = {
    '/Seasonpass.html': '/season-pass.html',
    '/Jogos/dragonball.html': '/jogos/dragonball.html',
    '/Jogos/jujutsukaisen.html': '/jogos/jujutsukaisen.html',
    '/Jogos/demonslayer.html': '/jogos/demonslayer.html',
    '/Imagens/LogoSite/LogoSite.png': '/imagens/logo-site.png',
  };
  for (const [antigo, novo] of Object.entries(exemplos)) {
    const rota = redirects.find((x) => new RegExp('^' + x.src + '$', 'i').test(antigo));
    assert.ok(rota, `sem redirect para ${antigo}`);
    const destino = rota.headers.Location.replace('$1', antigo.match(new RegExp('^' + rota.src + '$', 'i'))[1] ?? '');
    assert.equal(destino, novo);
    assert.ok(existeNoSite(destino), `${destino} não existe no build`);
  }
  for (const x of redirects) {
    const destino = x.headers.Location.split('#')[0];
    // Só seguro porque vem depois de { handle: 'filesystem' }: o destino existe e é servido antes
    if (new RegExp('^' + x.src + '$', 'i').test(destino)) assert.ok(existeNoSite(destino), `ciclo em ${x.src}`);
  }
});

test('sitemap e robots: só páginas públicas que existem, com o domínio do site', () => {
  const urls = [...ler('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(urls.length >= 7);
  for (const u of urls) {
    assert.ok(u.startsWith(SITE + '/'), u);
    assert.ok(existeNoSite(u.slice(SITE.length)), `${u} não existe`);
  }
  assert.match(ler('public/robots.txt'), new RegExp(`Sitemap: ${SITE}/sitemap.xml`));
});

test('páginas: um só módulo por página, sem <script> clássicos nem CDN', () => {
  for (const p of PAGINAS) {
    const html = ler(p);
    const scripts = [...html.matchAll(/<script\b[^>]*>/g)].map((m) => m[0]);
    if (p === '404.html') { assert.equal(scripts.length, 0); continue; }
    assert.equal(scripts.length, 1, p);
    assert.match(scripts[0], /type="module" src="\/js\/paginas\/[\w-]+\.js"/, p);
    assert.ok(fs.existsSync(path.join(RAIZ, scripts[0].match(/src="\/([^"]+)"/)[1])), p);
    assert.doesNotMatch(html, /unpkg|onclick=|Imagens\/|Seasonpass/, p);
  }
});

test('páginas indexáveis: canonical e og:url do próprio URL, og:image absoluta', () => {
  for (const p of PAGINAS) {
    const html = ler(p);
    if (/name="robots" content="noindex"/.test(html)) continue;
    const url = p === 'index.html' ? SITE + '/' : `${SITE}/${p}`;
    assert.match(html, new RegExp(`<link rel="canonical" href="${url}">`), p);
    assert.match(html, new RegExp(`<meta property="og:url" content="${url}">`), p);
    assert.match(html, /<meta property="og:image" content="https:\/\/[^"]+">/, p);
  }
});

test('HTML servido: a sidebar já vem em cada página, antes do JS, com a entrada certa ativa', () => {
  const ativa = { 'index.html': 'Início', 'ranking/ranking.html': 'Ranking', 'loja/loja.html': 'Loja', 'season-pass.html': 'Passe', 'admin/admin.html': 'Admin' };
  const ids = ['headerStats', 'headerPontos', 'headerDiamantes', 'btnLogin', 'btnLoja', 'btnSeasonPass', 'themeBtn', 'themeLabel', 'navToggle', 'navPanel', 'navBackdrop', 'navClose', 'logoImg'];
  for (const p of PAGINAS) {
    const html = desenharHtml(ler(p), p);
    if (p === '404.html') { assert.equal(html, ler(p)); continue; }
    assert.equal(html.split('<header class="site-header">').length - 1, 1, p);
    assert.match(html, /<body class="[^"]*\bhas-sidebar\b/, p);
    for (const id of ids) assert.equal(html.split(`id="${id}"`).length - 1, 1, `${p}: #${id}`);
    const menu = html.match(/<nav class="header-nav"[\s\S]*?<\/nav>/)[0];
    const ativos = [...menu.matchAll(/<a class="btn-nav active"[^>]*aria-current="page"[^>]*>.*?<span>([^<]+)<\/span>/g)].map((m) => m[1]);
    assert.deepEqual(ativos, ativa[p] ? [ativa[p]] : [], p);
    assert.doesNotMatch(menu, /target=/, `${p}: os links do menu abrem no mesmo separador`);
    const alvo = html.match(/class="skip-link" href="#([^"]+)"/)[1];
    assert.match(html, new RegExp(`<main\\b[^>]*\\bid="${alvo}"`), `${p}: destino do skip link`);
    // Pré-carregar nunca pode executar a página (streak e recompensas no auth.js)
    assert.doesNotMatch(html, /prerender/, p);
    assert.doesNotMatch(html, /fonts\.googleapis/, p);
    if (p.startsWith('jogos/')) assert.match(html, /<main class="game-main"[\s\S]*id="searchInput"/, p);
  }
});

test('scripts antes da pintura: sintaxe válida em todas as páginas', () => {
  const html = desenharHtml(ler('index.html'), 'index.html');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 3);
  for (const s of scripts) assert.doesNotThrow(() => new Function(s));
});
