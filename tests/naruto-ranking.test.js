// 15_naruto_ranking.sql e as regras das conquistas de ranking no site.
// O SQL é lido sem Postgres, como no reparos.test.js. A consulta das posições (os dados
// inventados mais abaixo) corre no SQLite do Node, com a sintaxe do Postgres traduzida:
// confirma as contas (empates, mínimos, semana em curso), não que o Postgres aceite o ficheiro.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { conquistaDoCatalogo, temLinhaPosicao } from '../js/features/conquistas-regras.js';

// Sem comentários e com os espaços normalizados
const ler = (f) => fs.readFileSync(path.join(RAIZ, 'supabase/sql', f), 'utf8')
  .split('\n').map((l) => l.replace(/--.*$/, '')).join('\n').replace(/\s+/g, ' ');
const sql = ler('15_naruto_ranking.sql');
const sql04 = ler('04_batota.sql');
const sql08 = ler('08_reparos.sql');

function funcao(texto, nome) {
  const i = texto.indexOf(`create or replace function public.${nome}(`);
  assert.ok(i >= 0, `função ${nome} em falta`);
  return texto.slice(i, texto.indexOf('$$;', texto.indexOf('as $$', i) + 5));
}
// Tira do texto o que o 15 acrescentou (cada pedaço tem de aparecer n vezes)
function sem(texto, pedacos) {
  for (const [novo, antigo, n = 1] of pedacos) {
    assert.equal(texto.split(novo).length - 1, n, `«${novo}»`);
    texto = texto.replaceAll(novo, () => antigo);
  }
  return texto;
}

const IDS = ['top_100', 'top_10', 'top_1', 'semanal_top3', 'semanal_1'];
const catalogo07 = JSON.parse(
  fs.readFileSync(path.join(RAIZ, 'supabase/sql/07_catalogo.sql'), 'utf8').match(/\$conquistas\$(\[[\s\S]*?\])\$conquistas\$/)[1],
);

test('15: uma só transação', () => {
  assert.match(sql, /^\s*begin;/);
  assert.match(sql, /commit;\s*notify pgrst, 'reload schema';\s*$/);
  assert.equal(sql.match(/\bbegin;/g).length, 1);
});

test('game_state_nar: igual a game_state_ds, com (select auth.uid())', () => {
  const tabela = (texto, s) => {
    const i = texto.indexOf(`create table if not exists public.game_state_${s} (`);
    assert.ok(i >= 0, s);
    return texto.slice(i, texto.indexOf(');', i)).replace(/\s+/g, ' ').replaceAll(`_${s}`, '_X');
  };
  assert.equal(tabela(sql, 'nar'), tabela(ler('02_jogo_demonslayer.sql'), 'ds'));
  assert.match(sql, /alter table public\.game_state_nar enable row level security;/);
  const policies = sql.match(/create policy "game_state_nar:[^;]+;/g);
  assert.equal(policies.length, 3);
  for (const p of policies) {
    assert.match(p, /to authenticated/);
    assert.match(p, /\(\(select auth\.uid\(\)\) = user_id\)/);
  }
});

test('anigma_reclamar_jogo: a do 08, só com o Naruto a mais', () => {
  const f = sem(funcao(sql, 'anigma_reclamar_jogo'), [
    ["when 'nar' then 'nar' when 'naruto' then 'nar' ", ''],
    [" when 'nar' then 250", ''],
    ["jogo in ('db', 'jjk', 'ds', 'nar')", "jogo in ('db', 'jjk', 'ds')", 2],
  ]);
  assert.equal(f, funcao(sql08, 'anigma_reclamar_jogo'));
});

test('anigma_conquistas_dados: a do 04, só com o Naruto a mais', () => {
  const f = sem(funcao(sql, 'anigma_conquistas_dados'), [["'ds', 'nar')", "'ds')", 4]]);
  assert.equal(f, funcao(sql04, 'anigma_conquistas_dados'));
});

test('anigma_reclamar_conquista: a do 08, mais «ranking» e «semanal»', () => {
  const f = sem(funcao(sql, 'anigma_reclamar_conquista'), [
    [' v_pos jsonb;', ''],
    [" if v_cond in ('ranking', 'semanal') then v_pos := public.anigma_conquistas_posicoes(v_uid); end if;", ''],
    [" when v_cond = 'ranking' then (v_pos ->> 'ranking_position')::integer <= v_alvo and (v_pos -> 'ranking_faltam' ->> v_id)::integer = 0", ''],
    [" when v_cond = 'semanal' then (v_pos ->> 'best_weekly_position')::integer <= v_alvo", ''],
  ]);
  assert.equal(f, funcao(sql08, 'anigma_reclamar_conquista'));
});

test('anigma_conquistas_progresso: a do 04, mais as posições do próprio', () => {
  const f = sem(funcao(sql, 'anigma_conquistas_progresso'), [[' || public.anigma_conquistas_posicoes(auth.uid())', '']]);
  assert.equal(f, funcao(sql04, 'anigma_conquistas_progresso'));
});

test('15: permissões', () => {
  for (const [assinatura, site] of [
    ['anigma_reclamar_jogo(text, integer, integer, integer, boolean)', true],
    ['anigma_reclamar_conquista(text)', true],
    ['anigma_conquistas_progresso()', true],
    ['anigma_conquistas_dados(uuid)', false],
    ['anigma_conquistas_posicoes(uuid)', false],
  ]) {
    assert.ok(sql.includes(`revoke execute on function public.${assinatura} from public, anon${site ? '' : ', authenticated'};`), assinatura);
    assert.equal(sql.includes(`grant execute on function public.${assinatura} to authenticated;`), site, assinatura);
  }
});

test('catálogo: só a descrição das cinco', () => {
  const update = sql.match(/update public\.catalogo_conquistas c set .*?;/)[0];
  assert.deepEqual([...update.matchAll(/\('(\w+)', '/g)].map((m) => m[1]), IDS);
  assert.match(update, /^update public\.catalogo_conquistas c set descricao = n\.descricao from /);
  assert.deepEqual(catalogo07.filter((c) => ['ranking', 'semanal'].includes(c.condicao)).map((c) => c.id), IDS);
});

test('15: não abre as conquistas de ranking, que o 07 cria fechadas', () => {
  // o 15 não escreve em «disponivel»: nem abre as fechadas, nem fecha as abertas à mão
  assert.doesNotMatch(sql, /\bdisponivel\s*=/);
  assert.doesNotMatch(sql, /insert into public\.catalogo_conquistas/);
  for (const id of IDS) assert.equal(catalogo07.find((c) => c.id === id).disponivel, false, id);
});

test('site: fechadas, mostram «Em breve» sem linha de posição', () => {
  for (const id of IDS) {
    const fechada = conquistaDoCatalogo(catalogo07.find((c) => c.id === id));
    assert.equal(fechada.emBreve, true, id);
    assert.equal(temLinhaPosicao(fechada, false), false, id);
  }
});

// ── Posições com dados inventados ────────────────────────────────────
const { DatabaseSync } = await import('node:sqlite').catch(() => ({}));
const HOJE = Date.UTC(2027, 0, 13) / 86400000; // quarta-feira; a semana em curso começou a 11
const SEMANA_PASSADA = HOJE - 5; // sexta-feira, dia 8

function consultaSqlite() {
  const f = funcao(sql, 'anigma_conquistas_posicoes');
  const corpo = f.slice(f.indexOf('as $$') + 5)
    .replace(/extract\(isodow from ([\w.]+)\)::integer - 1/g, '($1 + 3) % 7') // dias desde 1970 (quinta-feira)
    .replaceAll('public.anigma_hoje_utc()', ':hoje')
    .replaceAll('public.', '')
    .replaceAll('::jsonb', '')
    .replaceAll('jsonb_build_object', 'json_object')
    .replaceAll('jsonb_object_agg', 'json_group_object')
    .replaceAll('greatest(', 'max(')
    .replaceAll('p_uid', ':uid');
  return corpo.replace(/;\s*$/, '');
}

// jogadores: [{ id, pontos, username }]; claims: [[id, jogo, dia, pontos]]
function posicoes(uid, jogadores, claims = []) {
  const db = new DatabaseSync(':memory:');
  db.exec(`create table profiles (id text, username text);
    create table profile_stats (user_id text, pontos_totais integer);
    create table game_claims (user_id text, jogo text, dia integer, pontos integer);
    create table catalogo_conquistas (id text, condicao text, alvo integer);`);
  for (const j of jogadores) {
    db.prepare('insert into profiles values (?, ?)').run(j.id, j.username === undefined ? j.id : j.username);
    db.prepare('insert into profile_stats values (?, ?)').run(j.id, j.pontos);
  }
  for (const c of claims) db.prepare('insert into game_claims values (?, ?, ?, ?)').run(...c);
  for (const c of catalogo07) db.prepare('insert into catalogo_conquistas values (?, ?, ?)').run(c.id, c.condicao, c.alvo);
  const linha = db.prepare(consultaSqlite()).get({ uid, hoje: HOJE });
  db.close();
  const r = JSON.parse(Object.values(linha)[0]);
  if (typeof r.ranking_faltam === 'string') r.ranking_faltam = JSON.parse(r.ranking_faltam);
  return r;
}
const nome = (i) => 'j' + String(i).padStart(3, '0');
// n jogadores: o j001 tem mais pontos, o último tem 10
const lista = (n) => Array.from({ length: n }, (_, i) => ({ id: nome(i + 1), pontos: (n - i) * 10 }));
const semana = (n, dia, jogo = 'db') => lista(n).map((j) => [j.id, jogo, dia, j.pontos]);
const comSqlite = { skip: !DatabaseSync && 'node:sqlite indisponível nesta versão do Node' };

test('geral: top_100 só com mais de 100 jogadores; top_10 e top_1 com 20', comSqlite, () => {
  assert.deepEqual(posicoes('j001', lista(100)).ranking_faltam, { top_100: 1, top_10: 0, top_1: 0 });
  assert.equal(posicoes('j001', lista(101)).ranking_faltam.top_100, 0);
  assert.equal(posicoes('j101', lista(101)).ranking_position, 101);
  assert.deepEqual(posicoes('j001', lista(19)).ranking_faltam, { top_100: 82, top_10: 1, top_1: 1 });
  assert.equal(posicoes('j001', lista(20)).ranking_faltam.top_1, 0);
});

test('geral: 0 pontos e sem username não contam; empate desfeito pelo username', comSqlite, () => {
  const j = [{ id: 'b', pontos: 50 }, { id: 'a', pontos: 50 }, { id: 'zero', pontos: 0 }, { id: 'x', pontos: 90, username: null }];
  assert.equal(posicoes('a', j).ranking_position, 1);
  assert.equal(posicoes('b', j).ranking_position, 2);
  assert.equal(posicoes('zero', j).ranking_position, null);
  assert.equal(posicoes('x', j).ranking_position, null);
  assert.equal(posicoes('a', j).ranking_faltam.top_10, 18);
});

test('semanal: 9 jogadores não chegam, 10 chegam', comSqlite, () => {
  assert.equal(posicoes('j001', lista(10), semana(9, SEMANA_PASSADA)).best_weekly_position, null);
  assert.equal(posicoes('j001', lista(10), semana(10, SEMANA_PASSADA)).best_weekly_position, 1);
  // o mínimo é por semana: 9 numa e 1 noutra não somam
  const partidas = [...semana(9, SEMANA_PASSADA), ['j010', 'db', SEMANA_PASSADA - 7, 10]];
  assert.equal(posicoes('j001', lista(10), partidas).best_weekly_position, null);
  // e quem só tem 0 pontos não faz número
  assert.equal(posicoes('j001', lista(10), [...semana(9, SEMANA_PASSADA), ['j010', 'db', SEMANA_PASSADA, 0]]).best_weekly_position, null);
});

test('semanal: empatados ficam no mesmo lugar e o seguinte salta', comSqlite, () => {
  const c = semana(10, SEMANA_PASSADA);
  c[1][3] = c[0][3]; // j002 empata com j001
  assert.equal(posicoes('j001', lista(10), c).best_weekly_position, 1);
  assert.equal(posicoes('j002', lista(10), c).best_weekly_position, 1);
  assert.equal(posicoes('j003', lista(10), c).best_weekly_position, 3);
});

test('semanal: a semana em curso nunca conta; vai de segunda a domingo', comSqlite, () => {
  const segunda = HOJE - 2;
  const emCurso = posicoes('j001', lista(10), semana(7, segunda));
  assert.equal(emCurso.best_weekly_position, null);
  assert.equal(emCurso.semanal_faltam, 3);
  assert.equal(posicoes('j001', lista(10), semana(10, segunda)).best_weekly_position, null);
  const domingo = posicoes('j001', lista(10), semana(10, segunda - 1));
  assert.equal(domingo.best_weekly_position, 1);
  assert.equal(domingo.semanal_faltam, 10);
});

test('semanal: só pontos dos quatro jogos; fica a melhor semana', comSqlite, () => {
  const c = semana(10, SEMANA_PASSADA, 'nar');
  for (const jogo of ['convidado', 'streak', 'sp_xp']) c.push(['j010', jogo, SEMANA_PASSADA, 5000]);
  assert.equal(posicoes('j010', lista(10), c).best_weekly_position, 10);
  // na semana anterior o j010 somou pontos de dois jogos e foi 1.º
  c.push(...semana(10, SEMANA_PASSADA - 7), ['j010', 'jjk', SEMANA_PASSADA - 6, 250]);
  assert.equal(posicoes('j010', lista(10), c).best_weekly_position, 1);
});

// ── Site ─────────────────────────────────────────────────────────────
const conquista = (id) => conquistaDoCatalogo({ ...catalogo07.find((c) => c.id === id), disponivel: true });
const progresso = (extra) => ({
  ranking_position: 1, ranking_faltam: { top_100: 0, top_10: 0, top_1: 0 }, best_weekly_position: null, semanal_faltam: 0, ...extra,
});

test('site: sem o 15 aplicado, não pede nem mostra nada', () => {
  for (const id of IDS) {
    assert.equal(conquista(id).check({}), false, id);
    assert.equal(conquista(id).posicao({}), '', id);
  }
});

test('site: só pede o ranking com posição e mínimo cumpridos', () => {
  assert.equal(conquista('top_1').check(progresso()), true);
  assert.equal(conquista('top_1').check(progresso({ ranking_position: 2 })), false);
  assert.equal(conquista('top_10').check(progresso({ ranking_position: 10 })), true);
  assert.equal(conquista('top_10').check(progresso({ ranking_position: 11 })), false);
  assert.equal(conquista('top_100').check(progresso({ ranking_faltam: { top_100: 1 } })), false);
  assert.equal(conquista('top_100').check(progresso({ ranking_position: null })), false);
});

test('site: só pede as semanais com uma semana fechada válida', () => {
  assert.equal(conquista('semanal_top3').check(progresso()), false);
  assert.equal(conquista('semanal_top3').check(progresso({ best_weekly_position: 3 })), true);
  assert.equal(conquista('semanal_1').check(progresso({ best_weekly_position: 3 })), false);
});

test('site: as outras conquistas continuam com «maior ou igual»', () => {
  assert.equal(conquista('avatar_25').check({ unlocked_avatars: Array(25) }), true);
  assert.equal(conquista('avatar_25').check({ unlocked_avatars: Array(24) }), false);
  assert.equal(conquista('avatar_25').posicao(progresso()), '');
});

test('site: a linha da posição só aparece nas visíveis por ganhar', () => {
  for (const id of ['top_100', 'top_10', 'top_1']) assert.equal(temLinhaPosicao(conquista(id), false), true, id);
  for (const id of ['semanal_top3', 'semanal_1']) assert.equal(temLinhaPosicao(conquista(id), false), false, id);
  assert.equal(temLinhaPosicao(conquista('top_1'), true), false);
  assert.equal(temLinhaPosicao({ ...conquista('top_1'), emBreve: true }, false), false);
});

test('site: textos da posição e do que falta', () => {
  assert.equal(conquista('top_10').posicao(progresso({ ranking_position: 12 })), 'Estás em 12.º lugar.');
  assert.equal(
    conquista('top_10').posicao(progresso({ ranking_faltam: { top_10: 14 } })),
    'Estás em 1.º lugar. Para abrir, faltam 14 jogadores com pontos.',
  );
  assert.equal(
    conquista('top_100').posicao(progresso({ ranking_position: null, ranking_faltam: { top_100: 1 } })),
    'Ainda não estás no ranking. Para abrir, falta 1 jogador com pontos.',
  );
  assert.equal(conquista('semanal_1').posicao(progresso({ best_weekly_position: 4 })), 'Melhor semana fechada: 4.º lugar.');
  assert.equal(
    conquista('semanal_1').posicao(progresso({ semanal_faltam: 6 })),
    'Ainda não tens uma semana fechada que conte. Para esta semana contar, faltam 6 jogadores com pontos.',
  );
});
