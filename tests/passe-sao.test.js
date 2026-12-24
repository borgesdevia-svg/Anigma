// Época 3 (14_epoca3_sao.sql), chaves do passe (13_passe_chaves.sql) e molduras (12_molduras.sql): tudo o que o passe dá tem de ter desenho no
// site, a pista tem de estar completa e as RPC do 05 não podem perder nada. Lido sem base de dados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';
import { AVATARES_PASSE, BANNERS_PASSE, ESTILOS_PASSE, MOLDURAS, molduraValida, nomeCosmetico, ORIGINAIS_PASSE } from '../js/features/passe-cosmeticos.js';
import { anigmaAvatarUrl } from '../js/core/util.js';
import { ANIGMA_AVATAR_PADRAO } from '../js/core/config.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
const bloco = (sql, tag) => JSON.parse(sql.split(`$${tag}$`)[1]);
const sql05 = ler('supabase/sql/05_ranking.sql');
const sql07 = ler('supabase/sql/07_catalogo.sql');
const sql12 = ler('supabase/sql/12_molduras.sql');
const sql13 = ler('supabase/sql/13_passe_chaves.sql');
const sql14 = ler('supabase/sql/14_epoca3_sao.sql');
const cssEstilos = ler('css/componentes/estilos-nome.css');
const cssMolduras = ler('css/componentes/molduras.css');

const s3 = bloco(sql14, 'sp_recompensas');
const s2 = bloco(sql07, 'sp_recompensas');
const s1 = bloco(ler('supabase/sql/09_epoca1.sql'), 'sp_recompensas_e1');
const itens = (linhas) => linhas.flatMap((r) => r.cosmeticos.map((c) => ({ ...c, nivel: r.nivel, premium: r.premium })));
const contar = (lista, tipo) => lista.filter((c) => c.type === tipo).length;
const existe = (url) => fs.existsSync(path.join(RAIZ, 'public', url));

function temDesenho({ type, val }) {
  if (type === 'title') return assert.ok(val.trim(), 'título vazio');
  if (type === 'avatar') return assert.ok(Object.hasOwn(AVATARES_PASSE, val) && existe(AVATARES_PASSE[val].img), `avatar ${val}`);
  if (type === 'style') {
    assert.ok(Object.hasOwn(ESTILOS_PASSE, val) && ESTILOS_PASSE[val].id === val, `estilo ${val}`);
    return assert.match(cssEstilos, new RegExp(`\\.${ESTILOS_PASSE[val].className} \\{ --ns-cores:`), `CSS de ${val}`);
  }
  if (type === 'frame') {
    assert.equal(molduraValida(val), val, `moldura ${val}`);
    const urls = [...cssMolduras.matchAll(new RegExp(`\\[data-moldura="${val}"\\][^}]*url\\(([^)]+)\\)`, 'g'))].map((m) => m[1]);
    assert.ok(urls.length, `CSS de ${val}`);
    return urls.forEach((u) => assert.ok(existe(u), u));
  }
  assert.equal(type, 'banner');
  if (val === 'sp_frieren_banner') return assert.match(ler('js/paginas/perfil.js'), /BANNER_SP_ID = 'sp_frieren_banner'/);
  return assert.ok(Object.hasOwn(BANNERS_PASSE, val) && existe(BANNERS_PASSE[val].img), `banner ${val}`);
}

test('época 3: cada recompensa tem desenho no site', () => itens(s3).forEach(temDesenho));

test('épocas 1 e 2 (Frieren): o que já se ganhou também tem desenho', () => itens([...s1, ...s2]).forEach(temDesenho));

test('época 3: níveis 1 a 75 nas duas pistas, com os diamantes da época 2', () => {
  const chave = (r) => `${r.nivel}:${r.premium}:${r.diamantes}`;
  assert.equal(s3.length, 150);
  assert.deepEqual(s3.map(chave), s2.map(chave));
  for (const premium of [false, true]) {
    assert.deepEqual(s3.filter((r) => r.premium === premium).map((r) => r.nivel), Array.from({ length: 75 }, (_, i) => i + 1));
  }
  for (const r of s3) {
    assert.equal(r.epoca, 'S3_sao');
    assert.ok(r.diamantes > 0 || r.cosmeticos.length, `nível ${r.nivel} vazio`);
  }
});

test('época 3: cosméticos sem repetição, nas quantidades certas e bem espalhados', () => {
  const todos = itens(s3);
  assert.equal(new Set(todos.map((c) => `${c.type}:${c.val}`)).size, todos.length);
  assert.deepEqual(['frame', 'avatar', 'banner', 'style', 'title'].map((t) => contar(todos, t)), [9, 9, 6, 9, 12]);
  const gratis = todos.filter((c) => !c.premium);
  for (const t of ['frame', 'avatar', 'banner', 'style', 'title']) assert.ok(contar(gratis, t) >= 2, `grátis: ${t}`);
  for (const [premium, maximo] of [[false, 8], [true, 5]]) {
    const niveis = [0, ...new Set(todos.filter((c) => c.premium === premium).map((c) => c.nivel))];
    assert.equal(niveis.at(-1), 75);
    niveis.slice(1).forEach((n, i) => assert.ok(n - niveis[i] <= maximo, `sem cosméticos entre ${niveis[i]} e ${n}`));
  }
  // Nada que já se tenha ganho noutro lado, e o nome original do banner é igual no servidor e no site
  const antigos = new Set([...itens([...s1, ...s2]).map((c) => c.val), ...bloco(sql07, 'conquistas').map((c) => c.titulo)]);
  for (const c of todos) {
    assert.ok(!antigos.has(c.val), c.val);
    if (c.type === 'banner') assert.equal(c.name, ORIGINAIS_PASSE.banners[c.val].nome);
    assert.notEqual(nomeCosmetico(c), c.type === 'title' ? '' : c.val);
  }
});

test('14: a época entra inativa, com o fim da época 2, e tudo corre numa só transação', () => {
  const [ep2] = bloco(sql07, 'epocas');
  assert.deepEqual(bloco(sql14, 'epocas'), [{ id: 'S3_sao', numero: 3, nome: 'Sword Art Online', fim: ep2.fim, ativa: false }]);
  assert.equal(codigo14.match(/^begin;$/gm).length, 1);
  assert.equal(codigo14.match(/^commit;$/gm).length, 1);
  assert.match(codigo14, /end \$\$;\s*commit;\s*$/);
});

// Posição de cada passo dentro do bloco da transição (cada texto tem de lá estar exatamente uma vez)
const codigo14 = sql14.replace(/--.*$/gm, '');
const transicao = codigo14.slice(codigo14.indexOf('do $$'));
const pos = (texto) => {
  assert.equal(transicao.split(texto).length, 2, `uma vez: ${texto}`);
  return transicao.indexOf(texto);
};

test('14: a transição copia, entrega a época 2, reinicia e só depois troca de época', () => {
  const passos = [
    'create table backup.season_pass_antes_s3 ', 'create table backup.profile_stats_antes_s3 ', 'create table backup.profile_cosmetics_antes_s3 ',
    'public.anigma_sp_diamantes(', 'public.anigma_sp_cosmeticos(', 'insert into public.achievement_claims',
    'update public.profile_stats set diamantes', 'update public.season_pass set',
    "set ativa = false where id = 'S2_frieren'", "set ativa = true  where id = 'S3_sao'",
  ].map(pos);
  assert.deepEqual(passos, passos.toSorted((x, y) => x - y));
  // Fora do bloco não se mexe em jogadores nem na época ativa
  assert.doesNotMatch(codigo14.slice(0, codigo14.indexOf('do $$')), /season_pass|profile_|\bupdate\b|\bdelete\b/);
});

test('14: a transição só acontece uma vez', () => {
  const guarda = pos("where id = 'S2_frieren' and ativa for update");
  const jaFeita = pos("to_regclass('backup.season_pass_antes_s3') is not null");
  const primeiraEscrita = Math.min(...['create ', 'insert ', 'update public', 'lock table '].map((t) => transicao.indexOf(t)));
  assert.ok(guarda < jaFeita && jaFeita < primeiraEscrita);
  assert.match(transicao, /for update;\s*if not found then\s*if exists \([^;]*'S3_sao' and ativa\) then\s*raise notice '[^']*';\s*return;\s*end if;\s*raise exception/);
  // A cópia nunca se refaz nem se apaga
  assert.doesNotMatch(codigo14, /create table if not exists|drop table|truncate|insert into backup\.(season_pass|profile_)/);
});

test('14: Premium mantém-se, a pista Premium é só para quem o tem e nada se paga duas vezes', () => {
  assert.match(transicao, /update public\.season_pass set season_pass_xp = 0, season_pass_level = 1, season_claimed_rewards = '\[\]'::jsonb;/);
  assert.doesNotMatch(transicao, /season_pass_premium\s*=/);
  pos('where j.premium or not p');
  pos('continue when j.recebidas ? r.chave;');
  pos("continue when j.recebidas ? (left(r.chave, 1) || lpad(r.n::text, 2, '0'));"); // f01 vale como f1
  assert.match(transicao, /insert into public\.achievement_claims[^;]*on conflict \(user_id, conquista\) do nothing;\s*continue when not found;/);
});

test('14: as cópias não ficam acessíveis ao site', () => {
  pos('revoke all on schema backup from public, anon, authenticated');
  const criadas = [...transicao.matchAll(/create table (backup\.\w+)/g)].map((m) => m[1]);
  assert.equal(criadas.length, 4);
  const revoke = transicao.match(/revoke all on (backup\.[^;]*?)\s+from public, anon, authenticated;/)[1];
  for (const t of criadas) {
    assert.ok(revoke.includes(t), t);
    assert.match(transicao, new RegExp(`alter table ${t}\\s+enable row level security;`));
  }
});

test('13: anigma_sp_receber é a do 04, só com as chaves mais apertadas', () => {
  const fn = (sql) => sql.match(/create or replace function public\.anigma_sp_receber[\s\S]*?\n\$\$;/)[0];
  const sql04 = ler('supabase/sql/04_batota.sql');
  const nova = fn(sql13)
    .replace("v_chave is null or v_chave !~ '^[fp][1-9][0-9]?$'", () => "v_chave !~ '^[fp][0-9]{1,2}$'")
    .replace(/ +-- Quem recebeu com a chave antiga[^\n]*\n +continue when v_claimed \? \(left\(v_chave, 1\) \|\| lpad\(v_n::text, 2, '0'\)\);\n/, '');
  assert.notEqual(fn(sql13), fn(sql04));
  assert.equal(nova, fn(sql04));
  assert.match(sql13, /revoke execute on function public\.anigma_sp_receber\(text\[\]\) from public, anon;\ngrant {2}execute on function public\.anigma_sp_receber\(text\[\]\) to authenticated;/);
  // Nenhum SQL aplicado depois do 13 volta a pôr a função antiga
  assert.doesNotMatch(sql14, /function public\.anigma_sp_receber/);
});

test('13: chaves aceites: f1 a f75 e p1 a p75, sem zero à esquerda', () => {
  const regra = new RegExp(sql13.match(/v_chave !~ '([^']+)'/)[1]);
  for (let n = 1; n <= 75; n++) for (const p of ['f', 'p']) assert.match(p + n, regra);
  for (const ma of ['f0', 'f00', 'f01', 'p01', 'p09', 'f001', 'f100', 'x1', 'f', '1', 'f1 ', 'F1']) assert.doesNotMatch(ma, regra);
  // f76 a f99 passam a regra mas nunca o nível, que tem teto
  assert.match(sql13, /v_nivel := least\(75, v_xp \/ 200 \+ 1\);/);
  assert.match(sql13, /continue when v_n < 1 or v_n > v_nivel;/);
});

test('12: as RPC do 05 mantêm tudo e só ganham equipped_frame', () => {
  const fn = (sql, nome) => sql.match(new RegExp(`create or replace function public\\.${nome}[\\s\\S]*?\\n\\$\\$;`))[0];
  const semMoldura = (s) => s.replace("           'equipped_frame',      c.equipped_frame,\n", '').replace('c.banner_url,\n           c.equipped_frame\n', 'c.banner_url\n');
  for (const nome of ['anigma_ranking', 'anigma_perfil_publico']) {
    assert.match(fn(sql12, nome), /c\.equipped_frame/, nome);
    assert.equal(semMoldura(fn(sql12, nome)), fn(sql05, nome), nome);
    for (const linha of sql05.match(new RegExp(`^(revoke|grant).*${nome}.*$`, 'gm'))) assert.ok(sql12.includes(linha), linha);
  }
  assert.match(sql12, /add column if not exists equipped_frame text/);
  assert.match(sql12, /raise exception 'equipped_frame ficava sem proteção/);
  assert.match(ler('supabase/sql/04_batota.sql'), /'banner_url', null, 'equipped_frame', null/);
});

test('ids: avatar do passe vira imagem; ids desconhecidos não partem nada', () => {
  assert.equal(anigmaAvatarUrl('sp_sao_cristal'), AVATARES_PASSE.sp_sao_cristal.img);
  for (const mau of ['sp_nao_existe', 'constructor', '', null, undefined, 'javascript:alert(1)']) {
    assert.equal(anigmaAvatarUrl(mau), ANIGMA_AVATAR_PADRAO);
    assert.equal(molduraValida(mau), null);
  }
  assert.ok(Object.keys(MOLDURAS).every((id) => /^[a-z_]+$/.test(id)));
});

test('sem o 12 aplicado: nenhum pedido do site nomeia equipped_frame', () => {
  for (const f of ['js/core/supabase.js', 'js/paginas/perfil.js', 'js/paginas/ranking.js']) {
    assert.doesNotMatch(ler(f), /\.select\([^)]*equipped_frame/, f);
  }
});

test('página do passe: já não fala de Frieren nem da época 2', () => {
  assert.doesNotMatch(ler('season-pass.html'), /frieren|[ée]poca 2|demon-slayer/i);
  assert.match(ler('season-pass.html'), /<title>[^<]*Época 3: Sword Art Online<\/title>/);
});
