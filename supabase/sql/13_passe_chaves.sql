-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 13_passe_chaves.sql
-- Season Pass: cada recompensa paga-se uma só vez.
--   Até aqui, anigma_sp_receber aceitava «f1» e «f01» como recompensas diferentes:
--   um pedido feito à mão recebia duas vezes os diamantes dos níveis 1 a 9.
--   A função é a do 04, só com três diferenças:
--   [1] chaves com zero à esquerda (f01, p09) deixam de ser aceites;
--   [2] quem já tem «f01» registado conta como tendo recebido «f1» (idem p, níveis 1 a 9);
--   [3] uma chave NULL no pedido é ignorada.
--
-- Não tira diamantes a ninguém nem mexe no que já foi recebido.
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), depois do 04 e ANTES do 14.
-- Pode ser corrido mais de uma vez. O site não muda: já só pede chaves sem zero.
-- Se voltares a correr o 01 ou o 04, corre o 13 a seguir (repõem a função antiga).
-- ════════════════════════════════════════════════════════════════════

begin;

create or replace function public.anigma_sp_receber(p_chaves text[])
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := auth.uid();
  v_xp       integer;
  v_prem     boolean;
  v_claimed  jsonb;
  v_nivel    integer;
  v_chave    text;
  v_n        integer;
  v_is_prem  boolean;
  v_total    integer := 0;
  v_aceites  text[] := '{}';
  v_diam     integer;
  v_cosm     jsonb;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;
  if coalesce(array_length(p_chaves, 1), 0) > 200 then
    raise exception 'Demasiadas recompensas num só pedido.' using errcode = '22023';
  end if;
  if public.anigma_sp_terminou() then
    raise exception 'A época do Season Pass já terminou.' using errcode = 'AN005';
  end if;

  insert into public.season_pass       (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_stats     (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) values (v_uid) on conflict (user_id) do nothing;

  select coalesce(season_pass_xp, 0), coalesce(season_pass_premium, false), coalesce(season_claimed_rewards, '[]'::jsonb)
    into v_xp, v_prem, v_claimed
  from public.season_pass where user_id = v_uid for update;

  v_nivel := least(75, v_xp / 200 + 1);

  foreach v_chave in array coalesce(p_chaves, '{}') loop
    continue when v_chave is null or v_chave !~ '^[fp][1-9][0-9]?$';
    v_is_prem := left(v_chave, 1) = 'p';
    v_n := substring(v_chave from 2)::integer;
    continue when v_n < 1 or v_n > v_nivel;
    continue when v_is_prem and not v_prem;
    continue when v_claimed ? v_chave or v_chave = any(v_aceites);
    -- Quem recebeu com a chave antiga «f01» já recebeu o f1 (níveis 1 a 9)
    continue when v_claimed ? (left(v_chave, 1) || lpad(v_n::text, 2, '0'));
    v_total   := v_total + public.anigma_sp_diamantes(v_n, v_is_prem);
    v_aceites := v_aceites || v_chave;
    for v_cosm in select * from jsonb_array_elements(public.anigma_sp_cosmeticos(v_n, v_is_prem)) loop
      perform public.anigma_cosmetico_juntar(
        v_uid, v_cosm ->> 'coluna', v_cosm -> 'valor',
        case when v_cosm ->> 'coluna' = 'unlocked_banners'
             then jsonb_build_object('url', v_cosm -> 'valor' ->> 'url') end);
    end loop;
  end loop;

  if array_length(v_aceites, 1) is not null then
    update public.season_pass
       set season_claimed_rewards = v_claimed || to_jsonb(v_aceites)
     where user_id = v_uid;
  end if;

  update public.profile_stats
     set diamantes = coalesce(diamantes, 0) + v_total
   where user_id = v_uid
  returning diamantes into v_diam;

  return jsonb_build_object('aceites', to_jsonb(v_aceites), 'diamantes_ganhos', v_total, 'diamantes', v_diam);
end;
$$;

revoke execute on function public.anigma_sp_receber(text[]) from public, anon;
grant  execute on function public.anigma_sp_receber(text[]) to authenticated;

commit;
