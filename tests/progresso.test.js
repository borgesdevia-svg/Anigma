// Progresso do dia (js/jogos/progresso.js): mudança de dia, cópia local e conta, gravação que
// falha e recompensas de convidado. Sem rede nem DOM: quem grava e quem espera são falsos.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, JOGOS as IDS, carregarDados } from './auxiliares/carregar.js';
import {
  diaMudou, chaveDaCopia, copiaDoDia, uidGuardado, fundirProgresso, comPrazo, criarGravador, ESPERAS_GRAVACAO,
  CONVIDADO, lerPendentes, somarPendentes, textoGuardadas, desfechoPendentes, saldoDoCabecalho,
  situacaoDaLinha, juntarSeparadores, palpiteGemeo,
} from '../js/jogos/progresso.js';
import { htmlPaginaJogo } from '../js/jogos/pagina.js';
import { comparar } from '../js/jogos/regras.js';
import { JOGOS } from '../js/jogos/jogos.js';

const HOJE = '2026-12-24';
const jogo = (palpites, extra = {}) => ({ palpites, dicas: [], jogoTerminado: false, claimFeito: false, ...extra });
const daConta = (palpites, extra) => jogo(palpites.map((nome) => ({ nome })), extra);
const nomes = (g) => g.palpites.map((x) => x.nome || x);

test('dia: só muda à meia-noite UTC', () => {
  assert.equal(diaMudou(HOJE, new Date('2026-12-24T23:59:59.999Z')), false);
  assert.equal(diaMudou(HOJE, new Date('2026-12-25T00:00:00.000Z')), true);
});

test('dia da conta: hoje, ontem, amanhã, mais longe e vazio', () => {
  const casos = [
    ['2026-12-24', 'hoje'], ['2026-12-23', 'anterior'], ['2025-12-24', 'anterior'],
    ['2026-12-25', 'adiante'], ['2026-12-26', 'futuro'], ['2027-01-24', 'futuro'],
    [null, 'sem-data'], [undefined, 'sem-data'], ['', 'sem-data'],
  ];
  for (const [dia, esperado] of casos) assert.equal(situacaoDaLinha(dia, HOJE), esperado, String(dia));
});

test('dia da conta: «amanhã» no fim do mês, do ano e de fevereiro', () => {
  for (const [hoje, amanha, depois] of [
    ['2026-11-30', '2026-12-01', '2026-12-02'], ['2026-12-31', '2027-01-01', '2027-01-02'],
    ['2027-02-28', '2027-03-01', '2027-03-02'], ['2028-02-28', '2028-02-29', '2028-03-01'],
  ]) {
    assert.equal(situacaoDaLinha(amanha, hoje), 'adiante', hoje);
    assert.equal(situacaoDaLinha(depois, hoje), 'futuro', hoje);
  }
});

test('relógio atrasado: a data certa da conta é «futuro», que não se confunde com vazia', () => {
  // o aparelho julga que é dia 22, 23 ou 24 de novembro; a conta diz 24 de dezembro
  for (const [hoje, esperado] of [['2026-12-23', 'adiante'], ['2026-12-22', 'futuro'], ['2026-11-24', 'futuro']]) {
    assert.equal(situacaoDaLinha(HOJE, hoje), esperado, hoje);
  }
  assert.equal(situacaoDaLinha('', '2026-12-22'), 'sem-data');
});

const REGRAS = { segredo: 'S', pontosIniciais: 250 };

test('separadores: o jogo acabado no outro não é escrito por cima', () => {
  const r = juntarSeparadores(daConta(['S'], { jogoTerminado: true }), jogo(['A']), REGRAS);
  assert.deepEqual(nomes(r.gravado), ['S']);
  assert.deepEqual([r.mudou, r.porGravar], [true, false]);
});

test('separadores: recebido aqui marca o jogo acabado da conta; recebido lá vem para cá', () => {
  const acabado = { jogoTerminado: true };
  const aqui = juntarSeparadores(daConta(['S'], acabado), jogo(['S'], { ...acabado, claimFeito: true }), REGRAS);
  assert.deepEqual([aqui.gravado.claimFeito, aqui.mudou, aqui.porGravar], [true, false, true]);
  const la = juntarSeparadores(daConta(['S'], { ...acabado, claimFeito: true }), jogo(['S'], acabado), REGRAS);
  assert.deepEqual([la.gravado.claimFeito, la.mudou, la.porGravar], [true, true, false]);
});

test('separadores: uma dica usada só aqui não se perde num jogo já fechado', () => {
  const fim = { jogoTerminado: true };
  const r = juntarSeparadores(daConta(['S'], fim), jogo(['S'], { ...fim, dicas: [2] }), REGRAS);
  assert.deepEqual([r.gravado.dicas, r.mudou, r.porGravar], [[2], false, true]);
});

test('separadores: a meio juntam-se os palpites, com os pontos certos', () => {
  const r = juntarSeparadores(daConta(['A', 'B']), jogo(['A', 'C'], { dicas: [1] }), REGRAS);
  assert.deepEqual(r.gravado.palpites, ['A', 'B', 'C']);
  assert.deepEqual([r.gravado.tentativas, r.gravado.pontos, r.gravado.jogoTerminado], [3, 244, false]);
  assert.deepEqual([r.mudou, r.porGravar], [true, true]);
});

test('separadores: a união nunca passa dos 50 palpites, com pontos e fim certos', () => {
  const nomesDe = (letra, n) => Array.from({ length: n }, (_, i) => letra + i);
  const r = juntarSeparadores(daConta(nomesDe('a', 30)), jogo(nomesDe('b', 30)), REGRAS);
  assert.equal(r.gravado.palpites.length, 50);
  assert.deepEqual(r.gravado.palpites.slice(28, 32), ['a28', 'a29', 'b0', 'b1']);
  assert.deepEqual([r.gravado.tentativas, r.gravado.pontos, r.gravado.jogoTerminado], [50, 150, true]);
});

test('separadores: este à frente, ou igual, não muda o que se vê', () => {
  const frente = juntarSeparadores(daConta(['A']), jogo(['A', 'B']), REGRAS);
  assert.deepEqual([frente.mudou, frente.porGravar], [false, true]);
  const igual = juntarSeparadores(daConta(['A']), jogo(['A']), REGRAS);
  assert.deepEqual([igual.mudou, igual.porGravar], [false, false]);
  const acabeiEu = juntarSeparadores(daConta(['A']), jogo(['S'], { jogoTerminado: true }), REGRAS);
  assert.deepEqual([acabeiEu.gravado.palpites, acabeiEu.porGravar], [['S'], true]);
});

test('gémeos: tudo verde e não é a personagem; as listas só têm um par assim', async () => {
  const pares = [];
  for (const id of IDS) {
    const lista = await carregarDados(id);
    lista.personagens.forEach((a, i) => lista.personagens.slice(i + 1).forEach((b) => {
      if (palpiteGemeo(comparar(a, b))) pares.push(`${id}: ${a.nome} = ${b.nome}`);
    }));
    assert.equal(palpiteGemeo(comparar(lista.personagens[0], lista.personagens[0])), false);
  }
  assert.deepEqual(pares, ['demonslayer: Hinatsuru = Makio']);
});

test('cópia local: só a do mesmo dia; lixo não conta', () => {
  const texto = JSON.stringify({ data: HOJE, palpites: ['A'] });
  assert.deepEqual(copiaDoDia(texto, HOJE).palpites, ['A']);
  assert.equal(copiaDoDia(texto, '2026-12-25'), null);
  assert.equal(copiaDoDia('{estragado', HOJE), null);
  assert.equal(copiaDoDia(null, HOJE), null);
});

test('cópia local: cada conta e o convidado têm chaves diferentes', () => {
  const chaves = [chaveDaCopia('jogo_save'), chaveDaCopia('jogo_save', 'conta-1'), chaveDaCopia('jogo_save', 'conta-2')];
  assert.equal(new Set(chaves).size, 3);
  assert.equal(chaves[0], 'jogo_save'); // a chave de convidado é a de sempre
});

test('sessão guardada: dá o uid, ou nada', () => {
  assert.equal(uidGuardado(JSON.stringify({ user: { id: 'u1' } })), 'u1');
  assert.equal(uidGuardado(null), null);
  assert.equal(uidGuardado('x{'), null);
});

test('fusão: a cópia com mais palpites não se perde e volta a ir para a conta', () => {
  const r = fundirProgresso(daConta(['A']), jogo(['A', 'B', 'C']));
  assert.deepEqual(nomes(r.gravado), ['A', 'B', 'C']);
  assert.equal(r.porGravar, true);
});

test('fusão: com menos ou os mesmos palpites manda a conta', () => {
  for (const copia of [jogo(['X']), jogo(['A', 'B']), null]) {
    const r = fundirProgresso(daConta(['A', 'B']), copia);
    assert.deepEqual(nomes(r.gravado), ['A', 'B']);
    assert.equal(r.porGravar, false);
  }
});

test('fusão: jogo acabado ou recebido na conta nunca é substituído', () => {
  for (const extra of [{ jogoTerminado: true }, { claimFeito: true }]) {
    const r = fundirProgresso(daConta(['A'], extra), jogo(['B', 'C', 'D']));
    assert.deepEqual(nomes(r.gravado), ['A']);
    assert.equal(r.porGravar, false);
  }
});

test('fusão: recebido aqui e não gravado não volta a ser oferecido', () => {
  const r = fundirProgresso(daConta(['A'], { jogoTerminado: true }), jogo(['A'], { jogoTerminado: true, claimFeito: true }));
  assert.equal(r.gravado.claimFeito, true);
  assert.equal(r.porGravar, true);
  // outro jogo (outros palpites): o «recebido» daqui não passa
  assert.equal(fundirProgresso(daConta(['A']), jogo(['B'], { claimFeito: true })).gravado.claimFeito, false);
});

test('fusão: as dicas abertas juntam-se', () => {
  const r = fundirProgresso(daConta(['A', 'B'], { dicas: [1] }), jogo(['A'], { dicas: [2] }));
  assert.deepEqual(r.gravado.dicas, [1, 2]);
  assert.equal(r.porGravar, true);
});

test('fusão: linha de um dia anterior começa do zero, ou da cópia de hoje', () => {
  assert.deepEqual(fundirProgresso(null, null), { gravado: null, porGravar: true });
  assert.deepEqual(fundirProgresso(null, jogo(['A'])).gravado.palpites, ['A']);
});

test('prazo: um pedido que não responde é abortado e falha', async () => {
  let sinal;
  await assert.rejects(comPrazo((s) => { sinal = s; return new Promise(() => {}); }, 10), /Prazo/);
  assert.equal(sinal.aborted, true);
  assert.equal(await comPrazo(async () => 'ok', 1000), 'ok');
});

// Gravador com relógio falso: «agendados» guarda as novas tentativas pedidas
function montar(respostas) {
  const agendados = [];
  const registo = { chamadas: 0, falhou: 0, recuperou: 0, emSimultaneo: 0, pico: 0 };
  const g = criarGravador({
    gravar: async () => {
      registo.chamadas++;
      registo.pico = Math.max(registo.pico, ++registo.emSimultaneo);
      await new Promise((r) => setImmediate(r));
      registo.emSimultaneo--;
      const r = respostas.shift() ?? 'ok';
      if (r === 'rebenta') throw new Error('sem rede');
      return r;
    },
    aoFalhar: () => registo.falhou++,
    aoRecuperar: () => registo.recuperou++,
    agendar: (f, ms) => { agendados.push({ f, ms, cancelado: false }); return agendados.length; },
    cancelar: (n) => { agendados[n - 1].cancelado = true; },
  });
  return { g, agendados, registo };
}

test('gravação: falha de rede avisa, espera cada vez mais e recupera', async () => {
  const { g, agendados, registo } = montar(['rebenta', 'falhou', 'falhou', 'falhou', 'falhou', 'ok']);
  await g.guardar();
  for (let i = 0; i < 5; i++) await agendados[i].f();
  assert.deepEqual(agendados.map((a) => a.ms), [...ESPERAS_GRAVACAO, ESPERAS_GRAVACAO.at(-1)]);
  assert.equal(registo.chamadas, 6);
  assert.equal(registo.falhou, 5);
  assert.equal(registo.recuperou, 1);
  assert.equal(g.falhou(), false);
});

test('gravação: pedidos a meio de outro não correm em simultâneo, e o último grava o estado final', async () => {
  const { g, registo } = montar([]);
  await Promise.all([g.guardar(), g.guardar(), g.guardar()]);
  assert.equal(registo.pico, 1);
  assert.equal(registo.chamadas, 2);
});

test('gravação: um palpite novo não espera pela tentativa marcada', async () => {
  const { g, agendados, registo } = montar(['falhou', 'ok']);
  await g.guardar();
  await g.guardar();
  assert.equal(agendados[0].cancelado, true);
  assert.equal(registo.recuperou, 1);
});

test('gravação: «parar» (o dia mudou) não volta a tentar', async () => {
  const { g, agendados, registo } = montar(['falhou', 'parar']);
  await g.guardar();
  await agendados[0].f();
  assert.equal(agendados.length, 1);
  assert.equal(registo.recuperou, 0);
});

test('cabeçalho: uma leitura falhada não vira zero nem se grava', () => {
  const conta = { uid: 'u1', pontos: 500, diamantes: 100 };
  assert.deepEqual(saldoDoCabecalho({ stats: null, falhou: true, conta, uid: 'u1' }), { pontos: 500, diamantes: 100, gravar: false });
  // cache de outra conta, ou sem cache
  for (const c of [conta, null]) {
    assert.deepEqual(saldoDoCabecalho({ stats: null, falhou: true, conta: c, uid: 'u2' }), { pontos: '—', diamantes: '—', gravar: false });
  }
  // zero de verdade: conta guardada com 0, ou leitura boa sem linha
  assert.equal(saldoDoCabecalho({ stats: null, falhou: true, conta: { uid: 'u1', pontos: 0, diamantes: 0 }, uid: 'u1' }).diamantes, 0);
  assert.deepEqual(saldoDoCabecalho({ stats: null, falhou: false, conta, uid: 'u1' }), { pontos: 0, diamantes: 0, gravar: true });
  // veio a linha (mesmo que outra leitura tenha falhado): valem os valores dela
  assert.deepEqual(saldoDoCabecalho({ stats: { pontos_totais: 7, diamantes: 3 }, falhou: true, conta, uid: 'u1' }), { pontos: 7, diamantes: 3, gravar: true });
});

test('convidado: soma o que está por entregar', () => {
  assert.equal(lerPendentes(null), null);
  assert.equal(lerPendentes('{"diamantes":0,"pontos":0}'), null);
  assert.deepEqual(somarPendentes('{"diamantes":40,"pontos":200}', 35, 250), { diamantes: 75, pontos: 450 });
  assert.deepEqual(somarPendentes('lixo', 10, 20), { diamantes: 10, pontos: 20 });
});

test('convidado: o texto diz as condições e o máximo', () => {
  const t = textoGuardadas({ diamantes: 35, pontos: 250 });
  assert.match(t, /conta nova/);
  assert.match(t, /24 horas/);
  assert.match(t, /uma só vez, no máximo 💎 58 e ⭐ 300/);
  assert.doesNotMatch(t, /passar do máximo/);
  assert.match(textoGuardadas({ diamantes: 75, pontos: 450 }), /passar do máximo não é entregue/);
});

test('convidado: os limites explicados são os do SQL em vigor (15)', () => {
  const sql = fs.readFileSync(path.join(RAIZ, 'supabase/sql/15_naruto_ranking.sql'), 'utf8');
  assert.match(sql, new RegExp(`v_teto_pts := v_teto; v_teto_diam := ${CONVIDADO.diamantes};`));
  assert.match(sql, new RegExp(`when 'convidado' then ${CONVIDADO.pontos} `));
  assert.match(sql, new RegExp(`interval '${CONVIDADO.horas} hours'`));
});

test('convidado: entrega recusada é dita; falha passageira não apaga', () => {
  const pedidas = { diamantes: 35, pontos: 250 };
  const resposta = (code) => desfechoPendentes({ ok: false, error: { code } }, pedidas);
  for (const code of ['AN001', 'AN008']) {
    const r = resposta(code);
    assert.equal(r.apagar, true, code);
    assert.match(r.aviso, /não foi/, code);
    assert.match(r.aviso, /35.*250/, code);
  }
  for (const code of ['', undefined, '28000', 'PGRST202', '57014']) assert.equal(resposta(code).apagar, false, String(code));
  assert.equal(desfechoPendentes({ ok: false, error: new TypeError('fetch failed') }, pedidas).apagar, false);
});

test('convidado: entregue, e diz quando o máximo cortou', () => {
  const tudo = desfechoPendentes({ ok: true, data: { diamantes_ganhos: 35, pontos_ganhos: 250 } }, { diamantes: 35, pontos: 250 });
  assert.equal(tudo.apagar, true);
  assert.equal(tudo.tipo, 'ok');
  const cortado = desfechoPendentes({ ok: true, data: { diamantes_ganhos: 58, pontos_ganhos: 300 } }, { diamantes: 75, pontos: 450 });
  assert.match(cortado.aviso, /\+58/);
  assert.match(cortado.aviso, /75.*450/);
});

test('HTML do jogo: entrada e dicas nascem desativadas, com o estado visível', () => {
  const html = htmlPaginaJogo(JOGOS.naruto);
  assert.match(html, /id="searchInput"[^>]*\sdisabled/);
  assert.match(html, /id="btnSubmeter"[^>]*\sdisabled/);
  assert.equal(html.match(/data-dica="\d" disabled/g).length, 3);
  assert.match(html, /id="estadoCarga" role="status">A carregar/);
});
