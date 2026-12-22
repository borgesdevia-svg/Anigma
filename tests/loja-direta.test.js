// 11_loja_direta.sql: a compra nova não pode mudar a antiga, e o site tem de saber desenhar tudo o que se vende.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { BANNERS_LOJA } from '../js/features/banners.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
// estilos-nome.js importa CSS (só o Vite o resolve): os dados leem-se do texto
const NAME_STYLES = Object.fromEntries([...ler('js/features/estilos-nome.js')
  .matchAll(/id: '(\w+)', name: '([^']+)', rarity: '([^']+)'/g)].map(([, id, name, rarity]) => [id, { name, rarity }]));
const sql11 = ler('supabase/sql/11_loja_direta.sql');
const sql07 = ler('supabase/sql/07_catalogo.sql');
const bloco = (sql, tag) => JSON.parse(sql.split(`$${tag}$`)[1]);
const comprar = (sql) => sql.match(/create or replace function public\.anigma_comprar[\s\S]*?\n\$\$;/)[0];
const loja = bloco(sql11, 'loja');
const doTipo = (t) => loja.filter((l) => l.tipo === t);

test('loja direta: sem o ramo novo, anigma_comprar é igual à do 07', () => {
  const semRamo = comprar(sql11).replace(/ {2}-- \[11\][\s\S]*?-- \[\/11\]\n\n/, '');
  assert.notEqual(semRamo, comprar(sql11));
  assert.equal(semRamo, comprar(sql07));
});

test('loja direta: itens e valores únicos, com preço', () => {
  assert.equal(new Set(loja.map((l) => l.item)).size, loja.length);
  assert.equal(new Set(loja.map((l) => `${l.tipo}:${l.dados.valor}`)).size, loja.length);
  for (const l of loja) assert.ok(Number.isInteger(l.preco) && l.preco > 0 && l.item === l.item.toLowerCase(), l.item);
});

test('loja direta: banners com imagem no site e estilos que existem, com a raridade certa', () => {
  assert.deepEqual(doTipo('banner').map((l) => l.dados.valor).sort(), Object.keys(BANNERS_LOJA).sort());
  for (const b of Object.values(BANNERS_LOJA)) assert.ok(fs.existsSync(path.join(RAIZ, 'public', b.img)), b.img);
  assert.deepEqual(doTipo('estilo').map((l) => l.dados.valor).sort(), Object.keys(NAME_STYLES).sort());
  const semAcento = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  for (const l of doTipo('estilo')) {
    const s = NAME_STYLES[l.dados.valor];
    assert.equal(l.dados.raridade, semAcento(s.rarity), l.item);
    assert.ok(s.name.endsWith(l.titulo), l.item);
  }
});

test('loja direta: os títulos vendidos não são prémios de conquistas nem do passe', () => {
  const ganhos = new Set([
    ...bloco(sql07, 'conquistas').map((c) => c.titulo),
    ...bloco(sql07, 'sp_recompensas').flatMap((r) => r.cosmeticos.map((c) => c.val)),
  ]);
  for (const l of doTipo('titulo')) assert.ok(!ganhos.has(l.dados.valor), l.dados.valor);
});

test('loja direta: o 08 não limpa os títulos comprados', () => {
  assert.match(ler('supabase/sql/08_reparos.sql'), /from public\.catalogo_loja where tipo = 'titulo'/);
});
