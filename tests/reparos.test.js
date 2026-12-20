// O 08_reparos.sql tem de ter as regras M1/M2 da revisão final (lido sem base de dados,
// como o catalogo.test.js): convidado só 1× na vida e nas primeiras 24 h, com ≤ 58 💎;
// conquistas já em unlocked_achievements recusadas e copiadas para achievement_claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const sql = fs.readFileSync(path.join(RAIZ, 'supabase/sql/08_reparos.sql'), 'utf8');

// Sem comentários (-- ...) e com espaços normalizados, para as regras não passarem só por estarem num comentário
const codigo = sql
  .split('\n')
  .map((l) => l.replace(/--.*$/, ''))
  .join('\n')
  .replace(/\s+/g, ' ');

// Corpo de uma função: de «create or replace function public.<nome>(» até ao «$$;» seguinte
function corpo(nome) {
  const i = codigo.indexOf(`create or replace function public.${nome}(`);
  assert.ok(i >= 0, `função ${nome} em falta no 08`);
  const fim = codigo.indexOf('$$;', codigo.indexOf('as $$', i) + 5);
  return codigo.slice(i, fim);
}

test('08: uma só transação', () => {
  assert.match(codigo, /^\s*begin;/);
  assert.match(codigo, /commit;\s*notify pgrst, 'reload schema';\s*$/);
  assert.equal(codigo.match(/\bbegin;/g).length, 1);
});

test('M1: convidado só uma vez na vida da conta', () => {
  const f = corpo('anigma_reclamar_jogo');
  assert.match(
    f,
    /if exists \(select 1 from public\.game_claims where user_id = v_uid and jogo = 'convidado'\) then raise exception '[^']+' using errcode = 'AN001'/,
  );
  // Trinco contra dois pedidos ao mesmo tempo (a PK só trava dois no mesmo dia)
  assert.match(f, /pg_advisory_xact_lock\(hashtext\('anigma_convidado:' \|\| v_uid::text\)\)/);
});

test('M1: convidado só nas primeiras 24 h depois de created_at', () => {
  const f = corpo('anigma_reclamar_jogo');
  assert.match(f, /to_jsonb\(p\) ->> 'created_at'/);
  assert.match(f, /if v_criada is null or now\(\) > v_criada \+ interval '24 hours' then raise exception '[^']+' using errcode = 'AN008'/);
});

test('M1: convidado com teto de 58 diamantes e 300 pontos', () => {
  const f = corpo('anigma_reclamar_jogo');
  const ramo = f.slice(f.indexOf("elsif v_jogo = 'convidado' then"), f.indexOf('else v_teto_pts := v_teto; v_teto_diam := 58;'));
  assert.match(ramo, /v_teto_pts := v_teto; v_teto_diam := 58;/);
  assert.doesNotMatch(ramo, /v_teto_diam := 80/);
  assert.match(f, /when 'convidado' then 300/);
  // As verificações vêm antes de gravar o claim
  assert.ok(f.indexOf("errcode = 'AN008'") < f.indexOf('insert into public.game_claims'));
});

test('M2: conquista já em unlocked_achievements dá AN001, antes de pagar', () => {
  const f = corpo('anigma_reclamar_conquista');
  const i = f.search(/\(v_cosm -> 'unlocked_achievements'\) \? v_id then raise exception '[^']+' using errcode = 'AN001'/);
  assert.ok(i >= 0, 'falta a recusa por unlocked_achievements');
  assert.ok(i < f.indexOf('insert into public.achievement_claims'), 'a recusa tem de vir antes do pagamento');
  assert.ok(i < f.indexOf('update public.profile_stats'), 'a recusa tem de vir antes dos diamantes');
});

test('M2: cópia única de unlocked_achievements para achievement_claims, com 0 diamantes', () => {
  assert.match(
    codigo,
    /insert into public\.achievement_claims \(user_id, conquista, diamantes\) select distinct c\.user_id, lower\(e #>> '\{\}'\), 0 from public\.profile_cosmetics c cross join lateral jsonb_array_elements\(c\.unlocked_achievements\) as e .*?on conflict \(user_id, conquista\) do nothing;/,
  );
});

test('08: mantém as permissões do 04 (sem execute para anon)', () => {
  for (const assinatura of [
    'anigma_reclamar_jogo(text, integer, integer, integer, boolean)',
    'anigma_reclamar_conquista(text)',
  ]) {
    const a = assinatura.replace(/[()]/g, '\\$&');
    assert.match(codigo, new RegExp(`revoke execute on function public\\.${a} from public, anon;`));
    assert.match(codigo, new RegExp(`grant execute on function public\\.${a} to authenticated;`));
  }
});
