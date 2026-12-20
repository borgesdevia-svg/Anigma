// O 09_epoca1.sql tem de: registar a Época 1 como época INATIVA (para a limpeza do 08 aceitar os
// títulos e frames dela, sem os pôr na loja nem no passe atual); repor o que o 08 tirou, a partir
// da cópia; fixar o search_path de duas funções; e trocar auth.uid() por (select auth.uid()) nas
// 16 policies do advisor sem mudar a lógica. Lido sem base de dados, como o catalogo.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const lerSql = (nome) => fs.readFileSync(path.join(RAIZ, 'supabase/sql', nome), 'utf8');
const sql = lerSql('09_epoca1.sql');
const sql07 = lerSql('07_catalogo.sql');
const sql08 = lerSql('08_reparos.sql');

// Sem comentários (-- ...) e com espaços normalizados, para as regras não passarem só por estarem num comentário
const codigo = sql
  .split('\n')
  .map((l) => l.replace(/--.*$/, ''))
  .join('\n')
  .replace(/\s+/g, ' ');

function bloco(texto, tag) {
  const m = texto.match(new RegExp('\\$' + tag + '\\$(\\[[\\s\\S]*?\\])\\$' + tag + '\\$'));
  assert.ok(m, `bloco $${tag}$ em falta`);
  return JSON.parse(m[1]);
}

const epocas09 = bloco(sql, 'epocas');
const rec09 = bloco(sql, 'sp_recompensas_e1');
const rec07 = bloco(sql07, 'sp_recompensas');
const conquistas07 = bloco(sql07, 'conquistas');

const cosmeticos = (linhas, tipo) => linhas.flatMap((r) => r.cosmeticos).filter((c) => c.type === tipo).map((c) => c.val);

test('09: uma só transação', () => {
  assert.match(codigo, /^\s*begin;/);
  assert.match(codigo, /commit; notify pgrst, 'reload schema';\s*$/);
  assert.equal(codigo.match(/\bbegin;/g).length, 1);
});

test('época 1: registada, inativa e diferente da época ativa do 07', () => {
  assert.equal(epocas09.length, 1);
  const [e] = epocas09;
  assert.equal(e.id, 'S1_frieren');
  assert.equal(e.numero, 1);
  assert.equal(e.ativa, false, 'a Época 1 não pode ficar ativa');
  const ativa07 = bloco(sql07, 'epocas').find((x) => x.ativa);
  assert.notEqual(e.id, ativa07.id);
  assert.ok(e.numero < ativa07.numero);
  // Nada neste ficheiro ativa uma época nem mexe na loja ou nas caixas
  assert.doesNotMatch(codigo, /update public\.catalogo_epocas/);
  assert.doesNotMatch(codigo, /insert into public\.catalogo_(loja|caixas|sp_xp|conquistas)/);
  assert.doesNotMatch(codigo, /insert into public\.catalogo_epocas.*"ativa": true/);
});

test('época 1: as recompensas são as da Época 2 com os nomes «Época 1» (só as linhas com cosméticos)', () => {
  const esperado = rec07
    .filter((r) => r.cosmeticos.length > 0)
    .map((r) => ({ ...r, epoca: 'S1_frieren', cosmeticos: JSON.parse(JSON.stringify(r.cosmeticos).replaceAll('Época 2', 'Época 1')) }));
  const chave = (r) => `${r.nivel}-${r.premium}`;
  const ordenar = (l) => [...l].sort((a, b) => chave(a).localeCompare(chave(b), 'pt', { numeric: true }));
  assert.deepEqual(ordenar(rec09), ordenar(esperado));
  // Chaves únicas (a PK é epoca + nivel + premium) e dentro dos limites da tabela
  assert.equal(new Set(rec09.map(chave)).size, rec09.length);
  for (const r of rec09) {
    assert.equal(r.epoca, 'S1_frieren');
    assert.ok(r.nivel >= 1 && r.nivel <= 75, chave(r));
  }
});

test('época 1: tem os títulos e o frame que o 08 tirava', () => {
  const titulos = cosmeticos(rec09, 'title');
  const frames = cosmeticos(rec09, 'frame');
  for (const t of ['🏁 Sobrevivente da Época 1', '💫 Lenda da Época 1']) assert.ok(titulos.includes(t), t);
  for (const f of ['frame_runico', 'frame_glacial', 'frame_eterno', 'frame_divino_frieren']) assert.ok(frames.includes(f), f);
  // Os títulos da Época 2 não passam para a Época 1
  assert.ok(!titulos.some((t) => t.includes('Época 2')));
});

test('08 + 09: a origem legítima passa a incluir os títulos da Época 1 (e antes do 09 não incluía)', () => {
  const origem = (...listas) =>
    new Set([...conquistas07.map((c) => c.titulo).filter(Boolean), ...listas.flatMap((l) => cosmeticos(l, 'title'))]);
  const sem09 = origem(rec07);
  const com09 = origem(rec07, rec09);
  for (const t of ['🏁 Sobrevivente da Época 1', '💫 Lenda da Época 1']) {
    assert.ok(!sem09.has(t), `${t} já era aceite antes do 09 (o teste deixou de provar o reparo)`);
    assert.ok(com09.has(t), `${t} tem de ser aceite com o 09`);
  }
  // O 08 usa catalogo_sp_recompensas de todas as épocas (sem filtrar pela ativa): é isso que faz o 09 chegar
  assert.match(sql08, /from public\.catalogo_sp_recompensas r\s+cross join lateral jsonb_array_elements\(r\.cosmeticos\)/);
  assert.doesNotMatch(sql08.slice(sql08.indexOf('anigma_08_validos (tipo, valor)'), sql08.indexOf('do $$', sql08.indexOf('anigma_08_validos (tipo, valor)'))), /ativa/);
});

test('09: a época 1 fica fora do passe atual (as funções do catálogo só leem a época ativa)', () => {
  for (const f of ['anigma_sp_diamantes', 'anigma_sp_cosmeticos']) {
    const i = sql07.indexOf(`function public.${f}(`);
    const corpo = sql07.slice(i, sql07.indexOf('$$;', sql07.indexOf('as $$', i) + 5));
    assert.match(corpo, /join public\.catalogo_epocas e on e\.id = r\.epoca and e\.ativa/, f);
  }
  const i = sql07.indexOf('function public.anigma_catalogo()');
  const corpo = sql07.slice(i, sql07.indexOf('$$;', sql07.indexOf('as $$', i) + 5));
  assert.match(corpo, /join public\.catalogo_epocas e on e\.id = r\.epoca and e\.ativa/);
});

test('repor: só a partir da cópia, só o que falta e tem origem legítima, sem duplicar', () => {
  assert.match(codigo, /to_regclass\('backup\.profile_cosmetics_20261220'\) is null then raise notice '[^']+'; return;/);
  assert.match(codigo, /join backup\.profile_cosmetics_20261220 bk on bk\.user_id = pc\.user_id/);
  assert.match(codigo, /foreach v_col in array array\['unlocked_titles', 'unlocked_frames'\]/);
  // Só escreve onde falta alguma coisa
  assert.match(codigo, /and n\.faltam > 0/);
  // Sem duplicados e com origem legítima
  assert.match(codigo, /select distinct on \(z\.e\)/);
  assert.match(codigo, /exists \(select 1 from anigma_09_validos v where v\.tipo = \$1 and v\.valor = b\.e #>> '\{\}'\)/);
  // A origem legítima vem do catálogo (conquistas e recompensas do passe), não de listas escritas aqui
  assert.match(codigo, /insert into anigma_09_validos \(tipo, valor\) select 'title', titulo from public\.catalogo_conquistas where titulo is not null/);
  assert.match(codigo, /from public\.catalogo_sp_recompensas r cross join lateral jsonb_array_elements\(r\.cosmeticos\) as x where x ->> 'type' in \('title', 'frame'\)/);
  // A cópia só é lida; nunca é alterada
  assert.doesNotMatch(codigo, /(update|insert into|delete from|drop table|alter table) backup\./);
  // A época e as recompensas entram antes de a origem legítima ser calculada
  assert.ok(codigo.indexOf('insert into public.catalogo_sp_recompensas') < codigo.indexOf('insert into anigma_09_validos'));
});

test('search_path fixo em set_updated_at e create_profile_stats, e só isso', () => {
  assert.match(codigo, /alter function public\.set_updated_at\(\) set search_path = public, pg_temp;/);
  assert.match(codigo, /alter function public\.create_profile_stats\(uuid\) set search_path = public, pg_temp;/);
  assert.doesNotMatch(codigo, /create or replace function/);
});

// As 16 policies do advisor auth_rls_initplan, como estavam em produção antes do 09
// (tabela, policy, using, with check). Para o mesmo comando e papéis, só muda a forma da condição.
const ANTES = [
  ['achievement_claims', 'achievement_claims_select_proprio', 'user_id = auth.uid()', null],
  ['game_claims', 'game_claims_select_proprio', 'user_id = auth.uid()', null],
  ['game_state_db', 'game_state_db_proprio', 'user_id = auth.uid()', 'user_id = auth.uid()'],
  ['game_state_ds', 'game_state_ds: alterar a própria linha', 'auth.uid() = user_id', 'auth.uid() = user_id'],
  ['game_state_ds', 'game_state_ds: criar a própria linha', null, 'auth.uid() = user_id'],
  ['game_state_ds', 'game_state_ds: ler a própria linha', 'auth.uid() = user_id', null],
  ['game_state_jjk', 'game_state_jjk_proprio', 'user_id = auth.uid()', 'user_id = auth.uid()'],
  ['profile_cosmetics', 'profile_cosmetics_insert_proprio', null, 'user_id = auth.uid()'],
  ['profile_cosmetics', 'profile_cosmetics_update_proprio', 'user_id = auth.uid()', 'user_id = auth.uid()'],
  ['profile_stats', 'profile_stats_insert_proprio', null, 'user_id = auth.uid()'],
  ['profile_stats', 'profile_stats_update_proprio', 'user_id = auth.uid()', 'user_id = auth.uid()'],
  ['profiles', 'profiles_insert_proprio', null, 'id = auth.uid()'],
  ['profiles', 'profiles_update_proprio', 'id = auth.uid()', 'id = auth.uid()'],
  ['ranking_data', 'ranking_data_proprio', 'user_id = auth.uid()', 'user_id = auth.uid()'],
  ['season_pass', 'season_pass_insert_proprio', null, 'user_id = auth.uid()'],
  ['season_pass', 'season_pass_update_proprio', 'user_id = auth.uid()', 'user_id = auth.uid()'],
];

function politicas09() {
  const i = codigo.indexOf('select * from (values');
  const f = codigo.indexOf(') as t(tabela, politica, usando, verificar)');
  assert.ok(i >= 0 && f > i, 'lista de policies em falta');
  const col = "(null|'[^']*')";
  const re = new RegExp(`\\('([^']+)', '([^']+)', ${col}, ${col}\\)`, 'g');
  const lista = [];
  for (const m of codigo.slice(i, f).matchAll(re)) {
    const v = (x) => (x === 'null' ? null : x.slice(1, -1));
    lista.push([m[1], m[2], v(m[3]), v(m[4])]);
  }
  return lista;
}

test('policies: as mesmas 16, com a mesma lógica e (select auth.uid())', () => {
  const novas = politicas09();
  assert.equal(novas.length, 16);
  const chave = (p) => `${p[0]}/${p[1]}`;
  assert.deepEqual(novas.map(chave).sort(), ANTES.map(chave).sort());

  const porChave = Object.fromEntries(novas.map((p) => [chave(p), p]));
  for (const [tabela, politica, usando, verificar] of ANTES) {
    const [, , u, v] = porChave[`${tabela}/${politica}`];
    // Mesmo comando: a mesma cláusula using / with check presente ou ausente
    assert.equal(u === null, usando === null, `${politica}: using`);
    assert.equal(v === null, verificar === null, `${politica}: with check`);
    // Mesma condição, só com (select auth.uid()) no lugar de auth.uid()
    for (const [novo, antigo] of [[u, usando], [v, verificar]]) {
      if (novo === null) continue;
      assert.match(novo, /\(select auth\.uid\(\)\)/, politica);
      assert.equal(novo.replaceAll('(select auth.uid())', 'auth.uid()'), antigo, politica);
      assert.doesNotMatch(novo.replaceAll('(select auth.uid())', ''), /auth\.uid\(\)/, `${politica}: auth.uid() sem select`);
    }
  }
});

test('06: as 3 policies *_select_proprio já nascem com (select auth.uid())', () => {
  const sql06 = lerSql('06_leitura_privada.sql')
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
    .replace(/\s+/g, ' ');
  const criadas = [...sql06.matchAll(/create policy (\w+_select_proprio) on public\.(\w+) for select to authenticated using \(([^;]+)\);/g)];
  assert.deepEqual(criadas.map((m) => m[2]).sort(), ['profile_cosmetics', 'profile_stats', 'season_pass']);
  for (const m of criadas) assert.equal(m[3], 'user_id = (select auth.uid())', m[1]);
  assert.doesNotMatch(sql06.replaceAll('(select auth.uid())', ''), /auth\.uid\(\)/);
});

test('policies: alter policy (mantém comando e papéis), nunca drop nem create', () => {
  assert.match(codigo, /execute format\('alter policy %I on public\.%I%s%s'/);
  assert.doesNotMatch(codigo, /drop policy|create policy/);
  // Policy em falta: salta com aviso, não falha
  assert.match(codigo, /else raise notice '09: policy % em public\.% não existe; saltada\.'/);
});
