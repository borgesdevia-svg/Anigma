-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 18_textos_e_streak.sql
-- Dois textos do catálogo de conquistas e o streak de quem deixou de jogar.
--
-- O que faz:
--   [1] «Modo de Treinamento Duro» (streak_30) passa a «Modo de Treino Duro».
--       «Mestre da Época» (sp_completo) deixa de dizer «Completa o Season Pass
--       inteiro»: ganha-se no nível 50, e o passe tem 75.
--   [2] anigma_ranking e anigma_perfil_publico passam a devolver current_streak = 0
--       quando last_streak_date é anterior a ontem (UTC) ou está vazia, também na
--       ordenação do separador «Streak». São as do 12_molduras.sql, só com essa linha
--       diferente.
-- Não muda linhas de jogadores (o streak guardado fica como está), nem alvos,
-- recompensas, ids, preços ou permissões.
--
-- Quando aplicar: à mão, no SQL Editor do Supabase (ver LEIA-ME.md), depois do 12.
-- Não depende do 16, do 17 nem de publicar o site.
-- É uma transação: ou muda tudo ou nada. Pode ser corrido mais de uma vez.
-- Se voltares a correr o 05 ou o 12, corre o 18 a seguir (eles repõem as funções).
--
-- Como desfazer: corre o 12_molduras.sql (repõe as duas funções). Para os textos,
-- copia as linhas abaixo, sem os «--», e corre-as:
--
--   update public.catalogo_conquistas set nome = 'Modo de Treinamento Duro'
--    where id = 'streak_30';
--   update public.catalogo_conquistas set descricao = 'Completa o Season Pass inteiro.'
--    where id = 'sp_completo';
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] Textos (só onde ainda está o texto antigo: um texto mudado à mão fica)
-- ────────────────────────────────────────────────────────────────────
update public.catalogo_conquistas
   set nome = 'Modo de Treino Duro'
 where id = 'streak_30' and nome = 'Modo de Treinamento Duro';

update public.catalogo_conquistas
   set descricao = 'Alcança o nível 50 no Season Pass.'
 where id = 'sp_completo' and descricao = 'Completa o Season Pass inteiro.';

-- ────────────────────────────────────────────────────────────────────
-- [2] RPC públicas: streak parado mostra 0
--     O streak segue vivo se o último dia contado for hoje ou ontem (UTC): é a
--     regra com que o anigma_reclamar_jogo e o anigma_streak_diario o continuam.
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
           case when s.last_streak_date >= public.anigma_hoje_utc() - 1 then coalesce(s.current_streak, 0) else 0 end as current_streak,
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
           'current_streak',      case when s.last_streak_date >= public.anigma_hoje_utc() - 1 then coalesce(s.current_streak, 0) else 0 end,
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
