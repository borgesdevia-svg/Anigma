// cabecalho-saldo.test.js — os milhares do saldo no cabeçalho (js/ui/cabecalho.js), sem browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarSaldo } from '../js/ui/cabecalho.js';

test('o saldo leva os milhares separados como no perfil', () => {
  for (const n of [0, 999, 4000, 12345, 40000, 999999]) assert.equal(formatarSaldo(n), n.toLocaleString('pt-PT'));
  assert.equal(formatarSaldo('40000').replace(/\s/g, ' '), '40 000');
});

test('formatar outra vez não muda nada, e o que não é um número fica como está', () => {
  const feito = formatarSaldo(123456);
  assert.equal(formatarSaldo(feito), feito);
  for (const outro of ['', '--', '12 pts', '1,5']) assert.equal(formatarSaldo(outro), outro);
});
