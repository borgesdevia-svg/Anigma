// conquistas-icones.test.js — nenhuma conquista do catálogo fica com um quadrado vazio no Windows 10.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { conquistaDoCatalogo, iconeHtml } from '../js/features/conquistas-regras.js';

const sql07 = fs.readFileSync(path.join(RAIZ, 'supabase/sql/07_catalogo.sql'), 'utf8');
const catalogo = JSON.parse(sql07.match(/\$conquistas\$(\[[\s\S]*?\])\$conquistas\$/)[1]);
const icone = (c) => iconeHtml(conquistaDoCatalogo(c));

test('o 🥷 (Ninja Genin) é mostrado com um desenho', () => {
  const html = icone(catalogo.find((c) => c.id === 'nivel_15'));
  assert.match(html, /^<svg class="ach-desenho"[\s\S]*aria-label="Ninja"[\s\S]*<\/svg>$/);
  assert.doesNotMatch(html, /🥷/u);
});

test('nenhum ícone do catálogo sai como emoji que o Windows 10 não tem', () => {
  // Emoji 13 e posteriores, pelos blocos onde apareceram (os do catálogo são bem mais antigos)
  const novos = /[\u{1F6D6}\u{1F6D7}\u{1F6FB}\u{1F6FC}\u{1F90C}\u{1F972}\u{1F977}\u{1F978}\u{1F9A3}\u{1F9A4}\u{1F9AB}-\u{1F9AD}\u{1FA74}-\u{1FAFF}]/u;
  for (const c of catalogo) assert.doesNotMatch(icone(c), novos, c.id);
});

test('um id que seja nome de Object não é confundido com um desenho', () => {
  assert.equal(iconeHtml({ icon: 'constructor' }), 'constructor');
});
