// O 07_catalogo.sql tem de inserir exatamente os valores que existiam antes dele
// (copiados para tests/auxiliares/catalogo_antigo.json a partir de achievements.js,
// Seasonpass.js, loja.html/loja.js e das funções do 01/04).
// Os dados do 07 estão em blocos JSON ($tabela$[ ... ]$tabela$), lidos aqui sem base de dados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const sql = fs.readFileSync(path.join(RAIZ, 'supabase/sql/07_catalogo.sql'), 'utf8');
const antigo = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'auxiliares/catalogo_antigo.json'), 'utf8'));

function bloco(tag) {
  const m = sql.match(new RegExp('\\$' + tag + '\\$(\\[[\\s\\S]*?\\])\\$' + tag + '\\$'));
  assert.ok(m, `bloco $${tag}$ em falta no 07`);
  return JSON.parse(m[1]);
}
const porChave = (lista, chave) => Object.fromEntries(lista.map((l) => [l[chave], l]));

test('época: a mesma, e é a única ativa', () => {
  const epocas = bloco('epocas');
  assert.equal(epocas.filter((e) => e.ativa).length, 1);
  const { id, numero, nome, fim } = epocas.find((e) => e.ativa);
  assert.deepEqual({ id, numero, nome, fim }, antigo.epoca);
});

test('loja: os mesmos itens com os mesmos preços', () => {
  const loja = bloco('loja');
  const precos = Object.fromEntries(loja.map((l) => [l.item, l.preco]));
  assert.deepEqual(precos, antigo.precos);
  for (const l of loja) assert.equal(l.ativo, true, l.item);
});

test('loja: temas apontam para o tema certo', () => {
  for (const l of bloco('loja').filter((x) => x.tipo === 'tema')) {
    assert.equal('tema_' + l.dados.tema, l.item);
  }
});

test('loja: boosters com o mesmo multiplicador e duração; Premium em €', () => {
  const loja = porChave(bloco('loja'), 'item');
  for (const [item, b] of Object.entries(antigo.boosters)) {
    assert.equal(loja[item].tipo, 'booster');
    assert.deepEqual(loja[item].dados, b, item);
  }
  assert.equal(loja.sp_premium.tipo, 'sp_premium');
  assert.equal(loja.sp_premium.dados.preco_eur, antigo.sp_premium_eur);
});

test('caixas: mesmas raridades, probabilidades, reembolsos e prémios', () => {
  const caixas = bloco('caixas');
  for (const [cx, linhas] of Object.entries(antigo.caixas)) {
    const novas = caixas.filter((c) => c.caixa === cx).sort((a, b) => a.ate - b.ate)
      .map(({ raridade, ate, reembolso, premios }) => ({ raridade, ate, reembolso, premios }));
    assert.deepEqual(novas, linhas, cx);
    assert.equal(novas[novas.length - 1].ate, 100, `${cx}: a última raridade tem de chegar aos 100`);
  }
});

test('Season Pass: as 150 recompensas (75 níveis × grátis/premium) iguais', () => {
  const sp = bloco('sp_recompensas');
  assert.equal(sp.length, 150);
  for (const r of sp) assert.equal(r.epoca, antigo.epoca.id);
  const chave = (r) => `${r.nivel}${r.premium ? 'p' : 'f'}`;
  const novas = Object.fromEntries(sp.map((r) => [chave(r), { nivel: r.nivel, premium: r.premium, diamantes: r.diamantes, cosmeticos: r.cosmeticos }]));
  const velhas = Object.fromEntries(antigo.sp_recompensas.map((r) => [chave(r), r]));
  assert.deepEqual(novas, velhas);
});

test('Season Pass: XP por fonte igual', () => {
  const xp = Object.fromEntries(bloco('sp_xp').map((x) => [x.fonte, x.xp]));
  assert.deepEqual(xp, antigo.sp_xp);
});

test('conquistas: mesmas recompensas, títulos, condições e textos', () => {
  const novas = bloco('conquistas').map(({ ordem, ...resto }) => resto);
  assert.deepEqual(novas, antigo.conquistas);
});

test('conquistas: só as de ranking/semanal estão indisponíveis', () => {
  for (const c of bloco('conquistas')) {
    assert.equal(c.disponivel, !['ranking', 'semanal'].includes(c.condicao), c.id);
  }
});

test('as funções do 07 já não têm preços nem recompensas escritos à mão', () => {
  const corpo = sql.slice(sql.indexOf('-- [3] anigma_catalogo'));
  for (const valor of ["'tema_bleach'", 'then 5000', "'Capitão'", "'✨ Aprendiz de Magia'", "when 'primeira_tent'"]) {
    assert.ok(!corpo.includes(valor), `ainda aparece ${valor} nas funções`);
  }
});
