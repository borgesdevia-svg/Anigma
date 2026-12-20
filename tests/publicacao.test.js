// Testes da configuração de publicação: vercel.json (redirects dos URLs antigos e 404),
// entradas do Vite, sitemap e SEO das páginas. Sem rede: só lê os ficheiros.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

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
  assert.deepEqual(r[0], { handle: 'filesystem' });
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
