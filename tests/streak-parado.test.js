// streak-parado.test.js — o 18_textos_e_streak.sql, lido como texto (sem base de dados): parte das
// funções do 12 e só muda o streak que se mostra, e dos textos das conquistas não toca em mais nada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, 'supabase/sql', f), 'utf8').replace(/\r\n/g, '\n');
const sql12 = ler('12_molduras.sql');
const sql18 = ler('18_textos_e_streak.sql');
const codigo = sql18.replace(/^\s*--.*$/gm, '');

const fn = (sql, nome) => sql.match(new RegExp(`create or replace function public\\.${nome}\\([\\s\\S]*?\\n\\$\\$;`))[0];
const PARADO = 'case when s.last_streak_date >= public.anigma_hoje_utc() - 1 then coalesce(s.current_streak, 0) else 0 end';

test('18: as duas funções são as do 12, só com o streak parado a 0', () => {
  for (const nome of ['anigma_ranking', 'anigma_perfil_publico']) {
    const nova = fn(sql18, nome);
    assert.equal(nova.split(PARADO).length - 1, 1, nome);
    // os espaços que alinham o «as» não contam: a linha nova é mais comprida do que a do 12
    const semAlinhar = (s) => s.replace(/ +as /g, ' as ');
    assert.equal(semAlinhar(nova.replace(PARADO, 'coalesce(s.current_streak, 0)')), semAlinhar(fn(sql12, nome)), nome);
  }
  for (const linha of sql12.match(/^(revoke|grant) .*$/gm)) assert.ok(sql18.includes(linha), linha);
});

test('18: nenhum SQL entre o 12 e o 17 voltou a mexer nestas funções', () => {
  const outros = fs.readdirSync(path.join(RAIZ, 'supabase/sql')).filter((f) => /^1[3-7]_.*\.sql$/.test(f));
  assert.equal(outros.length, 5);
  for (const f of outros) assert.doesNotMatch(ler(f), /function public\.anigma_(ranking|perfil_publico)\(/, f);
});

test('18: só muda os dois textos, numa transação, e não toca em linhas de jogadores', () => {
  assert.match(codigo, /^\s*begin;[\s\S]*commit;\s*$/);
  const updates = codigo.match(/\bupdate\s+[^;]+;/g);
  assert.equal(updates.length, 2);
  for (const u of updates) assert.match(u, /^update public\.catalogo_conquistas\s+set (nome|descricao) = '[^']+'\s+where id = '(streak_30|sp_completo)' and \1 = '[^']+';$/);
  assert.doesNotMatch(codigo, /\b(insert into|delete from|truncate|drop|alter)\b/i);
  // O texto antigo que o 18 procura é o que o 07 lá pôs
  const sql07 = ler('07_catalogo.sql');
  assert.match(sql07, /"id": "streak_30", "nome": "Modo de Treinamento Duro"/);
  assert.match(sql07, /"id": "sp_completo", "nome": "Mestre da Época", "descricao": "Completa o Season Pass inteiro\."/);
});
