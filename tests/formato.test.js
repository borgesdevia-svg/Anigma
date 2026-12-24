// Regras pequenas do que se mostra: dia de hoje, singular de «dia» e nível do passe; e os ícones.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { jogoDeHoje, passeProgresso, streakAtivo, unidadeDias } from '../js/core/formato.js';

const AGORA = new Date('2026-12-24T23:30:00Z');
const linha = (dia) => ({ pontos_db: 280, tentativas_db: 0, ultimo_jogo_db: dia });

test('jogos de hoje: só mostra a linha do dia UTC de hoje', () => {
  assert.deepEqual(jogoDeHoje(linha('2026-12-24'), 'db', AGORA), { sufixo: 'db', pontos: 280, tentativas: 0 });
  for (const dia of ['2026-12-23', '2026-12-25', null, undefined, '']) {
    assert.deepEqual(jogoDeHoje(linha(dia), 'db', AGORA), { sufixo: 'db', pontos: '—', tentativas: '—' }, String(dia));
  }
  assert.deepEqual(jogoDeHoje(null, 'db', AGORA), { sufixo: 'db', pontos: '—', tentativas: '—' });
});

test('jogos de hoje: o dia muda à meia-noite UTC', () => {
  assert.equal(jogoDeHoje(linha('2026-12-24'), 'db', new Date('2026-12-24T23:59:59Z')).pontos, 280);
  assert.equal(jogoDeHoje(linha('2026-12-24'), 'db', new Date('2026-12-25T00:00:00Z')).pontos, '—');
});

test('streak do próprio perfil: hoje e ontem contam, anteontem e nunca valem 0', () => {
  assert.equal(streakAtivo(7, '2026-12-24', AGORA), 7, 'hoje');
  assert.equal(streakAtivo(7, '2026-12-23', AGORA), 7, 'ontem');
  assert.equal(streakAtivo(7, '2026-12-22', AGORA), 0, 'anteontem');
  for (const dia of [null, undefined, '']) assert.equal(streakAtivo(7, dia, AGORA), 0, String(dia));
  assert.equal(streakAtivo(null, '2026-12-24', AGORA), 0);
  // o dia é o UTC: logo depois da meia-noite, anteontem deixa de contar
  assert.equal(streakAtivo(7, '2026-12-23', new Date('2026-12-25T00:00:00Z')), 0);
});

test('1 dia, e os outros números «dias»', () => {
  assert.equal(unidadeDias(1), 'dia');
  for (const n of [0, 2, 11, 101, undefined]) assert.equal(unidadeDias(n), 'dias', String(n));
});

test('passe: nível, barra e texto saem do mesmo número, dentro de 1..75', () => {
  assert.deepEqual(passeProgresso(75, 75), { nivel: 75, pct: 100, texto: '75 / 75 níveis' });
  assert.deepEqual(passeProgresso(30, 75), { nivel: 30, pct: 40, texto: '30 / 75 níveis' });
  for (const v of [undefined, null, 0, -3, 'x']) assert.equal(passeProgresso(v, 75).nivel, 1, String(v));
  assert.equal(passeProgresso(200, 75).nivel, 75);
});

test('ícones: as páginas e o manifest apontam para versões pequenas com o tamanho certo', () => {
  const lados = (url) => {
    const b = fs.readFileSync(path.join(RAIZ, 'public', url));
    return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; // cabeçalho IHDR do PNG
  };
  const { icons } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'public/manifest.webmanifest'), 'utf8'));
  assert.deepEqual(icons.map((i) => i.sizes), ['192x192', '512x512']);
  for (const i of icons) assert.equal(lados(i.src), i.sizes, i.src);
  assert.equal(lados('/imagens/icones/icone-32.png'), '32x32');
  const paginas = fs.readdirSync(RAIZ, { recursive: true })
    .filter((f) => f.endsWith('.html') && !/^(node_modules|dist|docs|ferramentas)[\\/]/.test(f));
  assert.ok(paginas.length >= 14);
  for (const p of paginas) {
    const html = fs.readFileSync(path.join(RAIZ, p), 'utf8');
    assert.doesNotMatch(html, /logo-site\.png/, p);
  }
});
