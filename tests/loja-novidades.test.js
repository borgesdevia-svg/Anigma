// 10_loja_novidades.sql: as caixas novas têm de estar completas e só dar estilos que o site sabe desenhar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const bloco = (sql, tag) => JSON.parse(sql.split(`$${tag}$`)[1]);
const sql10 = ler('supabase/sql/10_loja_novidades.sql');
const sql07 = ler('supabase/sql/07_catalogo.sql');
const loja = bloco(sql10, 'loja');
const caixas = bloco(sql10, 'caixas');
const antigas = bloco(sql07, 'caixas').filter((c) => c.caixa === 'caixa_nome_1');

test('novidades: itens novos, sem repetir os do 07', () => {
  const velhos = new Set(bloco(sql07, 'loja').map((l) => l.item));
  for (const l of loja) {
    assert.ok(!velhos.has(l.item), l.item);
    assert.ok(Number.isInteger(l.preco) && l.preco > 0, l.item);
    if (l.tipo === 'booster') assert.ok(l.dados.mult > 1 && Number.isInteger(l.dados.horas), l.item);
  }
});

test('novidades: cada caixa chega aos 100 % e o reembolso nunca paga a caixa', () => {
  for (const l of loja.filter((x) => x.tipo.startsWith('caixa_'))) {
    const linhas = caixas.filter((c) => c.caixa === l.item).sort((a, b) => a.ate - b.ate);
    assert.ok(linhas.length, l.item);
    assert.equal(linhas.at(-1).ate, 100, l.item);
    for (const c of linhas) assert.ok(c.reembolso < l.preco, `${l.item}:${c.raridade}`);
  }
});

test('novidades: os prémios de cada raridade são os da Caixa de Estilo', () => {
  for (const c of caixas) {
    assert.deepEqual(c.premios, antigas.find((a) => a.raridade === c.raridade)?.premios, `${c.caixa}:${c.raridade}`);
  }
});
