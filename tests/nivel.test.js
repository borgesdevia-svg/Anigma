// Testes da fórmula de nível. O nível L começa em 250·L·(L-1) pontos.
// A fórmula existe em dois sítios que têm de concordar: js/core/nivel.js (fonte única no browser;
// os outros módulos importam anigmaNivel) e o SQL (public.anigma_nivel, em supabase/sql/01_seguranca.sql).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import * as nivel from '../js/core/nivel.js';

// Início esperado de cada nível, pela definição.
const inicioDoNivel = (l) => 250 * l * (l - 1);

test('anigmaNivel: valores-limite', () => {
  assert.equal(nivel.anigmaNivel(0), 1);
  assert.equal(nivel.anigmaNivel(499), 1);
  assert.equal(nivel.anigmaNivel(500), 2);
  assert.equal(nivel.anigmaNivel(1499), 2);
  assert.equal(nivel.anigmaNivel(1500), 3);
});

test('anigmaNivel: entradas inválidas dão nível 1', () => {
  for (const v of [undefined, null, NaN, 'abc', -1, -9999, '']) {
    assert.equal(nivel.anigmaNivel(v), 1, `entrada ${String(v)}`);
  }
});

test('anigmaNivel: aceita números em texto', () => {
  assert.equal(nivel.anigmaNivel('500'), 2);
});

test('anigmaNivel: o nível L começa exatamente em 250·L·(L-1) pontos', () => {
  for (let l = 1; l <= 200; l++) {
    const inicio = inicioDoNivel(l);
    assert.equal(nivel.anigmaNivel(inicio), l, `início do nível ${l} (${inicio} pts)`);
    if (inicio > 0) assert.equal(nivel.anigmaNivel(inicio - 1), l - 1, `um ponto antes do nível ${l}`);
  }
});

test('anigmaNivel: nunca desce quando os pontos sobem', () => {
  let anterior = 1;
  for (let p = 0; p <= 200000; p += 37) {
    const n = nivel.anigmaNivel(p);
    assert.ok(n >= anterior, `nível desceu em ${p} pontos`);
    anterior = n;
  }
});

test('anigmaNivelInfo: base, próximo nível, XP e percentagem coerentes', () => {
  const i = nivel.anigmaNivelInfo(600);
  assert.equal(i.nivel, 2);
  assert.equal(i.base, 500);
  assert.equal(i.prox, 1500);
  assert.equal(i.xpAtual, 100);
  assert.equal(i.xpNecessario, 1000);
  assert.equal(i.pct, 10);
});

test('anigmaNivelInfo: pontos negativos ou inválidos não dão valores negativos', () => {
  for (const v of [-50, undefined, NaN, null]) {
    const i = nivel.anigmaNivelInfo(v);
    assert.equal(i.nivel, 1);
    assert.equal(i.base, 0);
    assert.equal(i.xpAtual, 0);
    assert.ok(i.xpNecessario >= 1);
    assert.ok(i.pct >= 0 && i.pct <= 100);
  }
});

test('anigmaNivelInfo: pct fica sempre entre 0 e 100', () => {
  for (let p = 0; p <= 50000; p += 113) {
    const { pct } = nivel.anigmaNivelInfo(p);
    assert.ok(pct >= 0 && pct <= 100, `pct=${pct} em ${p} pts`);
  }
});

test('só o js/core/nivel.js define a fórmula de nível no cliente', () => {
  // As outras cópias (achievements.js tinha _calcLevel) passaram a importar anigmaNivel
  const ficheiros = fs.readdirSync(path.join(RAIZ, 'js'), { recursive: true })
    .filter((f) => f.endsWith('.js') && path.basename(f) !== 'nivel.js')
    .map((f) => path.join('js', f));
  assert.ok(ficheiros.length > 20, 'não encontrou os módulos em js/');
  for (const f of ficheiros) {
    const codigo = fs.readFileSync(path.join(RAIZ, f), 'utf8');
    assert.doesNotMatch(codigo, /Math\.sqrt\(1 \+ \(?4 \* .+\/ ?250/, `${f} tem uma cópia da fórmula de nível`);
  }
});

test('o SQL (anigma_nivel) usa a mesma fórmula do JS', () => {
  const sql = fs.readFileSync(path.join(RAIZ, 'supabase', 'sql', '01_seguranca.sql'), 'utf8');
  const corpo = sql.slice(sql.indexOf('function public.anigma_nivel'));
  const definicao = corpo.slice(0, corpo.indexOf('$$;', corpo.indexOf('as $$') + 5));
  // greatest(1, floor((1 + sqrt(1 + 4.0 * pontos / 250)) / 2))
  assert.match(definicao, /sqrt\(1 \+ 4\.0 \* .+ \/ 250\)/, 'a fórmula do SQL mudou: rever js/core/nivel.js');
  assert.match(definicao, /floor\(\(1 \+ sqrt/, 'a fórmula do SQL mudou: rever js/core/nivel.js');
});
