// conquistas-moedas.test.js — desenhos do diamante e da estrela nas conquistas (sem rede)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conquistaDoCatalogo, descricaoHtml, iconeHtml } from '../js/features/conquistas-regras.js';

const ach = (dados) => conquistaDoCatalogo({ raridade: 'bronze', disponivel: true, ...dados });

test('a descrição troca o emoji pelo desenho e continua escapada', () => {
  const html = descricaoHtml(ach({ descricao: '<b>Acumula 500 💎 e ⭐ 10</b>' }));
  assert.match(html, /diamante\.svg/);
  assert.match(html, /estrela\.svg/);
  assert.match(html, /^&lt;b&gt;/);
  assert.doesNotMatch(html, /<b>/);
});

test('o ícone só muda quando é o diamante ou a estrela dos pontos', () => {
  assert.match(iconeHtml(ach({ icone: '💎', condicao: 'diamantes' })), /diamante\.svg/);
  assert.match(iconeHtml(ach({ icone: '⭐', condicao: 'pontos' })), /estrela\.svg/);
  assert.equal(iconeHtml(ach({ icone: '⭐', condicao: 'nivel' })), '⭐');
  assert.equal(iconeHtml(ach({ icone: '💰', condicao: 'diamantes' })), '💰');
  assert.equal(iconeHtml(ach({ icone: '<i>' })), '&lt;i&gt;');
});
