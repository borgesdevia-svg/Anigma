-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 05_ranking.sql
-- Leituras públicas por RPC: o ranking e o perfil público passam a vir já
-- montados do servidor, só com os campos que o site mostra.
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS do 04 e
-- ANTES de publicar o JS que os usa. Só cria funções: não tira nada a ninguém,
-- por isso o site antigo continua a funcionar com o 05 aplicado.
-- Idempotente: pode ser corrido mais de uma vez. É uma transação.
--
-- O passo seguinte (fechar a leitura pública de profile_stats, profile_cosmetics
-- e season_pass) está no 06_leitura_privada.sql e só se aplica DEPOIS de o JS
-- novo estar publicado.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] anigma_ranking(p_tab): top 100
--     p_tab: 'pontos' (por omissão), 'nivel' ou 'streak'.
--       pontos : pontos totais
--       nivel  : nível (da fórmula anigma_nivel) e, dentro do mesmo nível, pontos
--       streak : streak atual e, em empate, pontos
--     Devolve uma lista jsonb com: id, username, avatar_url, equipped_name_style,
--     pontos_totais, current_streak, level, season_pass_premium, banner_url.
--     Só contas com username. Não devolve diamantes, plano_pago, boosters nem datas.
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
           c.banner_url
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

-- ────────────────────────────────────────────────────────────────────
-- [2] anigma_perfil_publico(p_username): o que o perfil público mostra
--     Procura o username sem distinguir maiúsculas (o exato primeiro).
--     Devolve null se não existir.
-- ────────────────────────────────────────────────────────────────────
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

-- ────────────────────────────────────────────────────────────────────
-- [3] Permissões: páginas públicas, por isso anon também executa
-- ────────────────────────────────────────────────────────────────────
revoke execute on function public.anigma_ranking(text)        from public;
revoke execute on function public.anigma_perfil_publico(text) from public;
grant  execute on function public.anigma_ranking(text)        to anon, authenticated;
grant  execute on function public.anigma_perfil_publico(text) to anon, authenticated;

commit;

-- Faz o PostgREST ver as funções novas sem esperar
notify pgrst, 'reload schema';
