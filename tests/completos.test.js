// Cartões dos jogos já terminados hoje (js/jogos/completos.js) e o botão «Treinar» (?modo=treino).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { abrirPagina, assentar } from './auxiliares/pagina.js';
import { Documento } from './auxiliares/dom-falso.js';
import { estado, repor } from './auxiliares/falsos.js';
import { CHAVE_SESSAO } from '../js/core/config.js';
import { JOGOS, enderecoTreino, pedeTreino } from '../js/jogos/jogos.js';
import { hojeUTC } from '../js/jogos/regras.js';
import { htmlPaginaJogo } from '../js/jogos/pagina.js';

const { desfechoDeHoje } = await import('../js/jogos/completos.js');

const DB = JOGOS.dragonball;
const HOJE = '2026-12-24', ONTEM = '2026-12-23', AMANHA = '2026-12-25';
const NORMAL = { completo: false, premio: false };

const copia = (data, mais = {}) => JSON.stringify({
  data, pontos: 298, tentativas: 2, jogoTerminado: true, claimFeito: true, palpites: ['Goku', 'Vegeta'], dicas: [], diamantesPendentes: 56, ...mais,
});
const linha = (dia, mais = {}, sufixo = 'db') => ({
  [`ultimo_jogo_${sufixo}`]: dia, [`pontos_${sufixo}`]: 298, [`tentativas_${sufixo}`]: 2,
  [`jogo_terminado_${sufixo}`]: mais.terminado ?? true, [`claim_feito_${sufixo}`]: mais.recebido ?? true,
  [`palpites_${sufixo}`]: JSON.stringify({ v: 2, palpites: (mais.palpites || ['Goku', 'Vegeta']).map((nome) => ({ nome })), dicas: [], diamantesPendentes: 56 }),
});

// ── A decisão ──
test('completo: terminado hoje, pela cópia ou pela conta', () => {
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(HOJE) }, HOJE), { completo: true, premio: false });
  assert.deepEqual(desfechoDeHoje(DB, { linha: linha(HOJE) }, HOJE), { completo: true, premio: false });
});

test('completo: o que terminou ontem já não conta', () => {
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(ONTEM), linha: linha(ONTEM) }, HOJE), NORMAL);
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(HOJE), linha: linha(HOJE) }, AMANHA), NORMAL); // passou a meia-noite UTC
});

test('completo: a meio, sem dados ou com dados estragados fica normal', () => {
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(HOJE, { jogoTerminado: false }), linha: linha(HOJE, { terminado: false, recebido: false }) }, HOJE), NORMAL);
  assert.deepEqual(desfechoDeHoje(DB, { linha: null, copia: null }, HOJE), NORMAL);
  assert.deepEqual(desfechoDeHoje(DB, { copia: '{estragado' }, HOJE), NORMAL);
});

test('completo: prémio por receber não se esconde', () => {
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(HOJE, { claimFeito: false }) }, HOJE), { completo: true, premio: true });
  assert.deepEqual(desfechoDeHoje(DB, { linha: linha(HOJE, { recebido: false }) }, HOJE), { completo: true, premio: true });
  // terminou sem ganhar diamantes: não há nada para receber
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(HOJE, { claimFeito: false, diamantesPendentes: 0 }) }, HOJE), { completo: true, premio: false });
});

test('completo: conta e cópia diferentes seguem a fusão do motor', () => {
  // a gravação do fim falhou: a cópia tem mais palpites
  assert.equal(desfechoDeHoje(DB, { copia: copia(HOJE), linha: linha(HOJE, { terminado: false, recebido: false, palpites: ['Goku'] }) }, HOJE).completo, true);
  // acabou noutro aparelho: manda a conta
  assert.equal(desfechoDeHoje(DB, { copia: copia(HOJE, { jogoTerminado: false, palpites: ['Goku'] }), linha: linha(HOJE) }, HOJE).completo, true);
  // a linha é de ontem, a cópia de hoje ainda não chegou à conta
  assert.equal(desfechoDeHoje(DB, { copia: copia(HOJE), linha: linha(ONTEM) }, HOJE).completo, true);
  // a conta já vai no dia seguinte: o motor fecha este desafio
  assert.deepEqual(desfechoDeHoje(DB, { copia: copia(HOJE), linha: linha(AMANHA) }, HOJE), NORMAL);
});

// ── Os cartões ──
const sessao = (uid) => JSON.stringify({ user: { id: uid } });
const cartao = (doc, id) => doc.querySelector(`[data-cartao="${id}"]`);
const completos = (doc) => doc.querySelectorAll('.anime-card.completo').map((c) => c.dataset.cartao);
const abrirNaruto = (t, opcoes) => abrirPagina(t, 'jogos/naruto.html', 'jogo-naruto', opcoes);

test('cartões: completo tem texto, botão e nenhuma ligação dentro de outra', async (t) => {
  repor(); estado.session = null;
  const { document } = await abrirNaruto(t, { guardar: { [DB.chaveLocal]: copia(hojeUTC(), { claimFeito: false }) } });
  assert.deepEqual(completos(document), ['dragonball']);
  const c = cartao(document, 'dragonball');
  assert.equal(c.querySelector('.badge-estado').textContent, 'Completo');
  assert.equal(c.querySelector('.anime-premio').textContent, 'Prémio à espera');
  assert.equal(c.querySelector('.btn-treinar').getAttribute('href'), '/jogos/dragonball.html?modo=treino');
  assert.equal(c.querySelector('.anime-abrir').getAttribute('href'), 'dragonball.html');
  assert.equal(c.querySelectorAll('a a').length, 0);
  const outro = cartao(document, 'demonslayer');
  assert.equal(outro.querySelector('.badge-estado').textContent, 'Disponível');
  assert.equal(outro.querySelector('.btn-treinar'), null);
});

test('cartões: o estado de uma conta não aparece noutra nem depois de sair', async (t) => {
  repor(); estado.session = { user: { id: 'u2' } };
  estado.tabelas[JOGOS.demonslayer.tabela] = { data: linha(hojeUTC(), {}, 'ds'), error: null };
  const { document } = await abrirNaruto(t, { guardar: { [CHAVE_SESSAO]: sessao('u2'), [`${DB.chaveLocal}_u1`]: copia(hojeUTC()) } });
  assert.deepEqual(completos(document), ['demonslayer']); // só o que é da u2, lido da conta

  localStorage.removeItem(CHAVE_SESSAO);
  estado.session = null;
  for (const avisar of estado.avisosSessao) avisar('SIGNED_OUT', null);
  t.mock.timers.tick(10);
  await assentar();
  assert.deepEqual(completos(document), []);
  assert.equal(document.querySelectorAll('.btn-treinar').length, 0);
});

test('cartões: se a conta não se deixar ler, vale a cópia deste browser e o resto fica normal', async (t) => {
  t.mock.method(console, 'warn', () => {});
  repor(); estado.session = { user: { id: 'u1' } };
  for (const j of Object.values(JOGOS)) estado.tabelas[j.tabela] = { data: null, error: { message: 'sem rede' } };
  const { document } = await abrirNaruto(t, { guardar: { [CHAVE_SESSAO]: sessao('u1'), [`${DB.chaveLocal}_u1`]: copia(hojeUTC()) } });
  assert.deepEqual(completos(document), ['dragonball']);
});

test('cartões: página inicial e «Outros jogos» têm a mesma estrutura, com todos os jogos', () => {
  const inicial = new Documento(fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8'));
  const outros = new Documento(`<body>${htmlPaginaJogo(JOGOS.naruto)}</body>`);
  const ids = (doc) => doc.querySelectorAll('.anime-card[data-cartao]').map((c) => c.dataset.cartao).sort();
  assert.deepEqual(ids(inicial), Object.keys(JOGOS).sort());
  assert.deepEqual(ids(outros), Object.keys(JOGOS).filter((j) => j !== 'naruto').sort());
  for (const doc of [inicial, outros]) {
    for (const c of doc.querySelectorAll('.anime-card[data-cartao]')) {
      assert.ok(c.querySelector('.anime-abrir').getAttribute('href').endsWith(JOGOS[c.dataset.cartao].pagina));
      assert.ok(c.querySelector('.anime-abrir .badge-estado'));
    }
  }
});

// ── Abrir em treino ──
test('treino: o endereço só pede treino com modo=treino', () => {
  assert.equal(enderecoTreino(DB), '/jogos/dragonball.html?modo=treino');
  assert.equal(pedeTreino('?modo=treino'), true);
  for (const s of ['', '?modo=diario', '?treino=1']) assert.equal(pedeTreino(s), false);
});

test('treino: «Treinar» abre já em treino e não mexe no desafio do dia', async (t) => {
  repor(); estado.session = null;
  const antes = copia(hojeUTC(), { palpites: ['Naruto Uzumaki', 'Sasuke Uchiha'] });
  const { document, location } = await abrirNaruto(t, { search: '?modo=treino', guardar: { [JOGOS.naruto.chaveLocal]: antes } });
  const el = (id) => document.getElementById(id);
  assert.equal(el('badgeTreino').hidden, false);
  assert.equal(el('searchInput').disabled, false);
  assert.equal(el('guessesRows').children.length, 0);

  el('searchInput').value = 'Naruto Uzumaki';
  el('btnSubmeter').click();
  await assentar();
  assert.equal(el('guessesRows').children.length, 1);
  assert.equal(document.getElementById('btnClaim'), null);
  assert.equal(localStorage.getItem(JOGOS.naruto.chaveLocal), antes);
  assert.deepEqual(estado.pedidos, []);
  assert.deepEqual(estado.escritas, []);

  // Voltar ao desafio mostra o resultado de hoje e tira o parâmetro
  el('btnModo').click();
  assert.equal(el('badgeTreino').hidden, true);
  assert.equal(el('guessesRows').children.length, 2);
  assert.equal(location.search, '');
});

test('treino: sem o parâmetro abre o desafio do dia', async (t) => {
  repor(); estado.session = null;
  const { document } = await abrirNaruto(t);
  assert.equal(document.getElementById('badgeTreino').hidden, true);
});
