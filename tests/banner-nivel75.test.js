// 17_banner_final_nivel75.sql: o banner «O Último Andar» passa do nível 72 para o 75 do passe Premium.
// Lido sem base de dados.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, 'supabase/sql', f), 'utf8').replace(/\r\n/g, '\n');
const sql17 = ler('17_banner_final_nivel75.sql');
const codigo = sql17.replace(/--.*$/gm, '');
const s3 = JSON.parse(ler('14_epoca3_sao.sql').split('$sp_recompensas$')[1]);
const banner = { type: 'banner', val: 'sp_sao_final', name: 'O Último Andar' };
const premium = (nivel) => s3.find((r) => r.premium && r.nivel === nivel);

test('17: parte do que o 14 gravou (banner no 72, não no 75)', () => {
  assert.deepEqual(premium(72).cosmeticos, [banner]);
  assert.ok(!premium(75).cosmeticos.some((c) => c.type === 'banner'));
  // O «desfazer» escrito no topo repõe o mesmo objeto
  assert.ok(sql17.includes(`'[${JSON.stringify(banner).replace(/([:,])/g, '$1 ')}]'::jsonb`));
});

test('17: uma transação, que só muda os cosméticos do 72 e do 75 Premium da Época 3', () => {
  assert.equal(codigo.match(/^begin;$/gm).length, 1);
  assert.equal(codigo.match(/^commit;$/gm).length, 1);
  assert.doesNotMatch(codigo, /\b(create|alter|drop|grant|revoke|truncate|delete)\b/);
  const updates = [...codigo.matchAll(/update public\.(\w+)\s+set (\w+) =[\s\S]*?where (epoca[^;]*);/g)].map((m) => m.slice(1));
  assert.equal(codigo.match(/\bupdate public\./g).length, 2);
  assert.deepEqual(updates, [72, 75].map((n) => ['catalogo_sp_recompensas', 'cosmeticos', `epoca = 'S3_sao' and premium and nivel = ${n}`]));
  assert.deepEqual([...codigo.matchAll(/insert into public\.(\w+)/g)].map((m) => m[1]), ['profile_cosmetics']);
});

test('17: pára sem mudar nada se o estado for inesperado, e não dá o banner duas vezes', () => {
  const primeiraEscrita = codigo.indexOf('update public.');
  for (const guarda of ["where id = 'S3_sao' and ativa", 'v_72 is null or v_75 is null', 'v_vezes_72 + v_vezes_75 <> 1']) {
    const pos = codigo.indexOf(guarda);
    assert.ok(pos > 0 && pos < primeiraEscrita, guarda);
  }
  assert.match(codigo, /if v_vezes_72 = 1 then/);
  assert.match(codigo, /\? 'p75'\s+and not exists \([^;]*unlocked_banners[^;]*@> jsonb_build_array\(v_procura\)\)/);
  assert.match(codigo, /perform public\.anigma_cosmetico_juntar\(\s*j\.user_id, 'unlocked_banners',[^;]*v_procura\);/);
});
