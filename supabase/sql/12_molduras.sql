-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 12_molduras.sql
-- Molduras de avatar: passam a poder equipar-se e a ver-se no perfil público e
-- no ranking.
--   [1] profile_cosmetics.equipped_frame (id da moldura; null = sem moldura).
--       anigma_equipar('frame', ...) do 04 já sabe usar a coluna: só faltava ela.
--   [2] Confirma que o site não a consegue escrever diretamente.
--   [3] anigma_ranking e anigma_perfil_publico: iguais às do 05, mais equipped_frame.
--
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS do 05 e
-- ANTES de publicar o site novo. O site antigo ignora o campo novo.
-- Idempotente: pode ser corrido mais de uma vez. É uma transação.
-- Se voltares a correr o 05, corre o 12 a seguir (o 05 repõe as RPC sem o campo).
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] Coluna
-- ────────────────────────────────────────────────────────────────────
alter table public.profile_cosmetics add column if not exists equipped_frame text;
comment on column public.profile_cosmetics.equipped_frame is 'Moldura equipada (id em js/features/passe-cosmeticos.js). Só muda por anigma_equipar.';

-- ────────────────────────────────────────────────────────────────────
-- [2] Proteção: o trigger do 04 já repõe equipped_frame quando é o site a escrever.
--     Se faltar (04 por aplicar, ou o 01 corrido depois dele), pára aqui.
-- ────────────────────────────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from pg_trigger t join pg_proc p on p.oid = t.tgfoid
    where t.tgrelid = 'public.profile_cosmetics'::regclass and not t.tgisinternal and t.tgenabled <> 'D'
      and p.proname = 'anigma_proteger_cosmetics' and p.prosrc like '%equipped_frame%') then
    raise exception 'equipped_frame ficava sem proteção: corre primeiro o 04_batota.sql.';
  end if;
end $$;

-- ────────────────────────────────────────────────────────────────────
-- [3] RPC públicas
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_ranking(p_tab text default 'pontos')
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with base as (
    select p.id,
           p.username,
           p.avatar_url,
           p.equipped_name_style,
           coalesce(s.pontos_totais, 0)                 as pontos_totais,
           coalesce(s.current_streak, 0)                as current_streak,
           public.anigma_nivel(coalesce(s.pontos_totais, 0)::integer) as level,
           coalesce(sp.season_pass_premium, false)      as season_pass_premium,
           c.banner_url,
           c.equipped_frame
      from public.profile_stats s
      join public.profiles p           on p.id = s.user_id
      left join public.season_pass sp  on sp.user_id = s.user_id
      left join public.profile_cosmetics c on c.user_id = s.user_id
     where p.username is not null
  ), top as (
    select *
      from base
     order by case lower(coalesce(p_tab, 'pontos'))
                when 'streak' then current_streak
                when 'nivel'  then level
                else pontos_totais end desc,
              pontos_totais desc,
              username
     limit 100
  )
  select coalesce(jsonb_agg(to_jsonb(top) order by
           case lower(coalesce(p_tab, 'pontos'))
             when 'streak' then current_streak
             when 'nivel'  then level
             else pontos_totais end desc,
           pontos_totais desc,
           username), '[]'::jsonb)
    from top;
$$;

create or replace function public.anigma_perfil_publico(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'id',                  p.id,
           'username',            p.username,
           'avatar_url',          p.avatar_url,
           'equipped_title',      p.equipped_title,
           'equipped_name_style', p.equipped_name_style,
           'banner_url',          c.banner_url,
           'equipped_frame',      c.equipped_frame,
           'pontos_totais',       coalesce(s.pontos_totais, 0),
           'current_streak',      coalesce(s.current_streak, 0),
           'plano_pago',          coalesce(s.plano_pago, false),
           'season_pass_premium', coalesce(sp.season_pass_premium, false),
           'season_pass_level',   coalesce(sp.season_pass_level, 1))
    from public.profiles p
    left join public.profile_stats s     on s.user_id = p.id
    left join public.profile_cosmetics c on c.user_id = p.id
    left join public.season_pass sp      on sp.user_id = p.id
   where lower(p.username) = lower(trim(coalesce(p_username, '')))
   order by (p.username = trim(p_username)) desc
   limit 1;
$$;

revoke execute on function public.anigma_ranking(text)        from public;
revoke execute on function public.anigma_perfil_publico(text) from public;
grant  execute on function public.anigma_ranking(text)        to anon, authenticated;
grant  execute on function public.anigma_perfil_publico(text) to anon, authenticated;

commit;

-- Faz o PostgREST ver a coluna nova sem esperar
notify pgrst, 'reload schema';
