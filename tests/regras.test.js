// Testes das regras puras dos jogos (js/jogos/regras.js): comparação, diamantes,
// personagem do dia e texto de partilha.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  comparar, normalizarEstado, aplicarDiamantes, recalcularDiamantes,
  indicePersonagemDoDia, hojeUTC, textoPartilha, CARACTERISTICAS,
} from '../js/jogos/regras.js';
import { carregarDados, JOGOS } from './auxiliares/carregar.js';

const P = (extra) => ({
  nome: 'X', genero: 'Masculino', raca: 'Humano', afiliacao: 'A', altura: 170, primeiroArco: 3, estado: 'Vivo', ...extra,
});
const estadoNovo = (secretoIdx) => ({
  secretoIdx, pontos: 300, diamantesPendentes: 0, tentativas: 0, jogoTerminado: false,
  claimFeito: false, dicasUsadas: [], primeiroAmarelo: false, primeiroVerde: false, palpitesDados: [],
});

// ── comparar ──────────────────────────────────────────────
test('comparar: o próprio personagem dá tudo certo', () => {
  const s = P({ nome: 'Goku' });
  const r = comparar(s, s);
  for (const k of ['nome', ...CARACTERISTICAS]) assert.equal(r[k], 'correct', k);
  assert.equal(r.dAltura, 0);
  assert.equal(r.dArco, 0);
});

test('comparar: altura «quase» até 10 cm de diferença, nos dois sentidos', () => {
  const s = P({ altura: 170 });
  assert.equal(comparar(P({ altura: 180 }), s).altura, 'close');
  assert.equal(comparar(P({ altura: 160 }), s).altura, 'close');
  assert.equal(comparar(P({ altura: 181 }), s).altura, 'wrong');
  assert.equal(comparar(P({ altura: 159 }), s).altura, 'wrong');
  assert.equal(comparar(P({ altura: 181 }), s).dAltura, 11, 'dAltura > 0: o secreto é mais baixo');
});

test('comparar: arco «quase» só a um arco de distância', () => {
  const s = P({ primeiroArco: 5 });
  assert.equal(comparar(P({ primeiroArco: 4 }), s).arco, 'close');
  assert.equal(comparar(P({ primeiroArco: 6 }), s).arco, 'close');
  assert.equal(comparar(P({ primeiroArco: 7 }), s).arco, 'wrong');
  assert.equal(comparar(P({ primeiroArco: 3 }), s).dArco, -2);
});

test('comparar: estado ignora o género gramatical (Viva = Vivo, Morta = Morto)', () => {
  assert.equal(comparar(P({ estado: 'Viva' }), P({ estado: 'Vivo' })).estado, 'correct');
  assert.equal(comparar(P({ estado: 'Morta' }), P({ estado: 'Morto' })).estado, 'correct');
  assert.equal(comparar(P({ estado: 'Viva' }), P({ estado: 'Morto' })).estado, 'wrong');
  assert.equal(normalizarEstado('  VIVA '), 'vivo');
  assert.equal(normalizarEstado(undefined), '');
});

test('comparar: nome, género, raça e afiliação são exatos', () => {
  const s = P({ nome: 'Goku', genero: 'Masculino', raca: 'Saiyajin', afiliacao: 'Z' });
  const r = comparar(P({ nome: 'goku', genero: 'Feminino', raca: 'Humano', afiliacao: 'z' }), s);
  assert.equal(r.nome, 'wrong');
  assert.equal(r.genero, 'wrong');
  assert.equal(r.raca, 'wrong');
  assert.equal(r.afiliacao, 'wrong');
});

// ── diamantes ─────────────────────────────────────────────
test('diamantes: +10 no primeiro palpite com alguma característica certa (só uma vez)', () => {
  const e = estadoNovo(0);
  const s = P({ nome: 'S' });
  assert.equal(aplicarDiamantes(e, comparar(P({ nome: 'A' }), s), 1), 10);
  assert.equal(aplicarDiamantes(e, comparar(P({ nome: 'B' }), s), 2), 0);
  assert.equal(e.diamantesPendentes, 10);
  assert.equal(e.primeiroAmarelo, true);
});

test('diamantes: acertar dá 25 + max(0, 25 − 2·tentativa)', () => {
  const s = P({ nome: 'S' });
  for (const [n, esperado] of [[1, 10 + 25 + 23], [5, 10 + 25 + 15], [12, 10 + 25 + 1], [13, 10 + 25], [40, 10 + 25]]) {
    const e = estadoNovo(0);
    aplicarDiamantes(e, comparar(s, s), n);
    assert.equal(e.diamantesPendentes, esperado, `acertar à ${n}.ª tentativa`);
  }
});

test('diamantes: nada se nenhuma característica bater', () => {
  const e = estadoNovo(0);
  const s = P({ nome: 'S' });
  const longe = P({ nome: 'L', genero: 'Feminino', raca: 'Outro', afiliacao: 'B', altura: 300, primeiroArco: 20, estado: 'Morto' });
  assert.equal(aplicarDiamantes(e, comparar(longe, s), 1), 0);
  assert.equal(e.primeiroAmarelo, false);
});

test('diamantes: recalcular a partir dos palpites dá o mesmo que jogar palpite a palpite', async () => {
  const { personagens } = await carregarDados('dragonball');
  const e = estadoNovo(3);
  const s = personagens[3];
  const palpites = [personagens[0], personagens[7], personagens[11], s];
  palpites.forEach((p, i) => { e.palpitesDados.push(p.nome); aplicarDiamantes(e, comparar(p, s), i + 1); });
  const copia = { ...e, diamantesPendentes: 999, primeiroAmarelo: true, primeiroVerde: false };
  recalcularDiamantes(copia, personagens);
  assert.equal(copia.diamantesPendentes, e.diamantesPendentes);
  assert.equal(copia.primeiroVerde, true);
});

// ── personagem do dia ─────────────────────────────────────
test('personagem do dia: igual durante todo o dia UTC e dentro da lista', () => {
  for (const total of [17, 40, 71]) {
    const a = indicePersonagemDoDia(total, new Date('2026-12-20T00:00:00Z'));
    const b = indicePersonagemDoDia(total, new Date('2026-12-20T23:59:59Z'));
    assert.equal(a, b);
    assert.ok(Number.isInteger(a) && a >= 0 && a < total);
  }
});

test('personagem do dia: valor fixo para uma data (não muda sem querer)', () => {
  // seed 20261220 → hash de Knuth; se isto mudar, muda o personagem de todos os jogadores
  assert.equal(indicePersonagemDoDia(50, new Date('2026-12-20T12:00:00Z')), (Math.imul(20261220, 2654435761) >>> 0) % 50);
});

// Atenção: o hash avança ~2654435761 por dia; se o n.º de personagens dividir 2654435760
// (ex.: 60, 80, 90, 120), dias seguidos dão personagens seguidos. Este teste usa o tamanho
// real de cada jogo, para avisar quando se acrescentam personagens.
for (const jogo of JOGOS) {
  test(`personagem do dia (${jogo}): dias seguidos não seguem a ordem da lista`, async () => {
    const total = (await carregarDados(jogo)).personagens.length;
    let seguidos = 0;
    for (let d = 0; d < 365; d++) {
      const hoje = indicePersonagemDoDia(total, new Date(Date.UTC(2026, 0, 1 + d)));
      const amanha = indicePersonagemDoDia(total, new Date(Date.UTC(2026, 0, 2 + d)));
      if (amanha === (hoje + 1) % total) seguidos++;
    }
    assert.ok(seguidos < 10, `${seguidos} dias em 365 deram o personagem seguinte da lista (${total} personagens)`);
  });
}

test('hojeUTC: data em UTC (AAAA-MM-DD)', () => {
  assert.equal(hojeUTC(new Date('2026-12-20T23:30:00-05:00')), '2026-12-21');
});

for (const jogo of JOGOS) {
  test(`personagem do dia (${jogo}): todos os personagens podem sair`, async () => {
    const { personagens } = await carregarDados(jogo);
    const vistos = new Set();
    for (let d = 0; d < 3000; d++) vistos.add(indicePersonagemDoDia(personagens.length, new Date(Date.UTC(2026, 0, 1 + d))));
    assert.equal(vistos.size, personagens.length);
  });
}

// ── texto de partilha ─────────────────────────────────────
test('textoPartilha: cabeçalho, resumo, uma linha de quadrados por palpite e link; sem nomes', async () => {
  const { personagens } = await carregarDados('dragonball');
  const e = estadoNovo(2);
  const s = personagens[2];
  e.palpitesDados = [personagens[0].nome, s.nome];
  e.tentativas = 2;
  e.jogoTerminado = true;
  const t = textoPartilha(e, personagens, { jogo: 'Dragon Ball', data: '2026-12-20', link: 'https://exemplo/jogos/dragonball.html' });
  const linhas = t.split('\n');
  assert.equal(linhas[0], 'ANIGMA · Dragon Ball · 2026-12-20');
  assert.equal(linhas[1], 'Acertei em 2 tentativas');
  assert.match(linhas[2], /^[🟩🟨🟥]{6}$/u);
  assert.equal(linhas[3], '🟩🟩🟩🟩🟩🟩 ✅');
  assert.equal(linhas[4], 'https://exemplo/jogos/dragonball.html');
  for (const p of personagens) assert.ok(!t.includes(p.nome), `o texto revela «${p.nome}»`);
});

test('textoPartilha: singular, jogo em curso, derrota e treino', async () => {
  const { personagens } = await carregarDados('jujutsukaisen');
  const e = estadoNovo(0);
  e.palpitesDados = [personagens[1].nome];
  e.tentativas = 1;
  assert.match(textoPartilha(e, personagens, { jogo: 'JJK', data: 'd' }), /\nEm curso · 1 tentativa\n/);
  e.jogoTerminado = true;
  assert.match(textoPartilha(e, personagens, { jogo: 'JJK', data: 'd' }), /\nNão acertei em 1 tentativas\n/);
  assert.match(textoPartilha(e, personagens, { jogo: 'JJK', treino: true }), /^ANIGMA · JJK · treino\n/);
  assert.ok(!textoPartilha(e, personagens, { jogo: 'JJK' }).endsWith('\n'), 'sem link não fica linha vazia');
});
