-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 17_banner_final_nivel75.sql
-- Season Pass, Época 3: o banner «O Último Andar» (sp_sao_final) passa do nível 72
-- Premium para o nível 75 Premium, o final.
--
-- O que faz:
--   [1] Tira o banner do nível 72 Premium (ficam só os 56 diamantes).
--   [2] Junta-o ao nível 75 Premium, com o avatar, o título, a moldura e os 800 diamantes.
--   [3] Quem já recebeu o nível 75 Premium e não tem o banner recebe-o agora.
-- Quem já tem o banner fica com ele. Não muda diamantes, XP, preços, funções,
-- permissões nem as outras épocas.
--
-- Quando aplicar: à mão, no SQL Editor do Supabase (ver LEIA-ME.md), depois do 14 e
-- com a Época 3 ativa. Não depende do 16 nem de publicar o site.
-- É uma transação: ou muda tudo ou nada. Pode ser corrido mais de uma vez.
-- Se os níveis 72 e 75 não estiverem como se espera, pára com erro e não muda nada.
--
-- Como desfazer: o banner volta ao nível 72. Quem o recebeu entretanto fica com ele.
--   Copia as linhas abaixo, sem os «--», e corre-as:
--
--   begin;
--   update public.catalogo_sp_recompensas
--      set cosmeticos = cosmeticos || '[{"type": "banner", "val": "sp_sao_final", "name": "O Último Andar"}]'::jsonb
--    where epoca = 'S3_sao' and premium and nivel = 72
--      and not cosmeticos @> '[{"type": "banner", "val": "sp_sao_final"}]';
--   update public.catalogo_sp_recompensas
--      set cosmeticos = coalesce((select jsonb_agg(x.c order by x.o)
--            from jsonb_array_elements(cosmeticos) with ordinality as x(c, o)
--           where not x.c @> '{"type": "banner", "val": "sp_sao_final"}'), '[]'::jsonb)
--    where epoca = 'S3_sao' and premium and nivel = 75;
--   commit;
-- ════════════════════════════════════════════════════════════════════

begin;

do $sql$
declare
  v_marca    constant jsonb := '{"type": "banner", "val": "sp_sao_final"}';
  v_72       jsonb;
  v_75       jsonb;
  v_vezes_72 integer;
  v_vezes_75 integer;
  v_banner   jsonb;
  v_procura  jsonb;
  v_dados    integer := 0;
  j          record;
begin
  -- Os pedidos de recompensas esperam pelo fim: assim ninguém recebe o 75 a meio sem o banner
  lock table public.season_pass in share row exclusive mode;

  -- As recompensas já recebidas (p75) são sempre as da época ativa
  perform 1 from public.catalogo_epocas where id = 'S3_sao' and ativa for share;
  if not found then
    raise exception '17: a Época 3 (S3_sao) não está ativa. Nada foi alterado.';
  end if;

  select cosmeticos into v_72 from public.catalogo_sp_recompensas
   where epoca = 'S3_sao' and premium and nivel = 72 for update;
  select cosmeticos into v_75 from public.catalogo_sp_recompensas
   where epoca = 'S3_sao' and premium and nivel = 75 for update;
  if v_72 is null or v_75 is null then
    raise exception '17: falta a recompensa Premium do nível 72 ou do 75 da S3_sao. Nada foi alterado.';
  end if;

  select count(*) into v_vezes_72 from jsonb_array_elements(v_72) as x(c) where x.c @> v_marca;
  select count(*) into v_vezes_75 from jsonb_array_elements(v_75) as x(c) where x.c @> v_marca;
  if v_vezes_72 + v_vezes_75 <> 1 then
    raise exception '17: o banner sp_sao_final devia estar uma só vez, no nível 72 ou no 75 (no 72: %, no 75: %). Nada foi alterado.',
      v_vezes_72, v_vezes_75;
  end if;

  select x.c into v_banner from jsonb_array_elements(v_72 || v_75) as x(c) where x.c @> v_marca;

  -- [1] e [2] Na segunda corrida já está no 75 e o catálogo não se mexe
  if v_vezes_72 = 1 then
    update public.catalogo_sp_recompensas
       set cosmeticos = coalesce((select jsonb_agg(x.c order by x.o)
             from jsonb_array_elements(v_72) with ordinality as x(c, o) where not x.c @> v_marca), '[]'::jsonb)
     where epoca = 'S3_sao' and premium and nivel = 72;
    update public.catalogo_sp_recompensas
       set cosmeticos = v_75 || jsonb_build_array(v_banner)
     where epoca = 'S3_sao' and premium and nivel = 75;
  end if;

  -- [3] Quem já recebeu o p75 e não tem o banner, com a mesma função que o jogo usa
  v_procura := jsonb_build_object('url', v_banner ->> 'val');
  for j in
    select s.user_id
      from public.season_pass s
     where coalesce(s.season_claimed_rewards, '[]'::jsonb) ? 'p75'
       and not exists (
             select 1 from public.profile_cosmetics c
              where c.user_id = s.user_id
                and coalesce(c.unlocked_banners, '[]'::jsonb) @> jsonb_build_array(v_procura))
  loop
    insert into public.profile_cosmetics (user_id) values (j.user_id) on conflict (user_id) do nothing;
    perform public.anigma_cosmetico_juntar(
      j.user_id, 'unlocked_banners',
      jsonb_build_object('url', v_banner ->> 'val', 'name', v_banner ->> 'name'), v_procura);
    v_dados := v_dados + 1;
  end loop;

  raise notice '17: banner no nível 75. Jogadores que o receberam agora: %.', v_dados;
end $sql$;

commit;

-- Confirmação (só lê): o banner tem de aparecer só no 75
select nivel, diamantes, cosmeticos
  from public.catalogo_sp_recompensas
 where epoca = 'S3_sao' and premium and nivel in (72, 75)
 order by nivel;
