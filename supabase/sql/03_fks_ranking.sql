-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 03_fks_ranking.sql
-- Cria as FKs de profile_stats, season_pass e profile_cosmetics (user_id)
-- para profiles(id), para o ranking poder usar profiles!inner(...) num só
-- pedido. Sem elas o Supabase responde PGRST200 e o ranking.js faz 4
-- pedidos separados. Ver «Ranking e chaves estrangeiras» no LEIA-ME.
--
-- Idempotente: só cria cada FK se ainda não existir. Pode ser corrido
-- mais de uma vez.
--
-- ANTES DE CORRER: confirma que não há linhas órfãs (tem de dar 0 em cada).
-- Se alguma der mais que 0, este script pára com erro e não cria nada.
--
--   select count(*) from public.profile_stats     s where not exists (select 1 from public.profiles p where p.id = s.user_id);
--   select count(*) from public.season_pass       s where not exists (select 1 from public.profiles p where p.id = s.user_id);
--   select count(*) from public.profile_cosmetics s where not exists (select 1 from public.profiles p where p.id = s.user_id);
--
-- Para ver que FKs já existem:
--
--   select conrelid::regclass as tabela, conname, pg_get_constraintdef(oid) as definicao
--   from pg_constraint
--   where contype = 'f'
--     and conrelid in ('public.profile_stats'::regclass, 'public.season_pass'::regclass, 'public.profile_cosmetics'::regclass);
-- ════════════════════════════════════════════════════════════════════

do $$
declare
  t        text;
  nome     text;
  orfas    bigint;
begin
  foreach t in array array['profile_stats', 'season_pass', 'profile_cosmetics'] loop
    nome := t || '_user_id_profiles_fkey';

    -- Já existe com este nome: nada a fazer.
    if exists (
      select 1 from pg_constraint
      where conname = nome
        and conrelid = format('public.%I', t)::regclass
    ) then
      raise notice '%: FK % já existe, ignorada.', t, nome;
      continue;
    end if;

    -- Já existe outra FK desta tabela para profiles (com outro nome):
    -- criar uma segunda deixava o PostgREST com duas relações para a mesma
    -- tabela (erro PGRST201) e o ranking deixava de conseguir o embed.
    if exists (
      select 1 from pg_constraint
      where contype = 'f'
        and conrelid  = format('public.%I', t)::regclass
        and confrelid = 'public.profiles'::regclass
    ) then
      raise notice '%: já tem uma FK para profiles com outro nome, ignorada.', t;
      continue;
    end if;

    execute format(
      'select count(*) from public.%I s where not exists (select 1 from public.profiles p where p.id = s.user_id)', t
    ) into orfas;

    if orfas > 0 then
      raise exception '%: % linha(s) órfã(s) (user_id sem profiles). Resolve-as antes de criar a FK.', t, orfas;
    end if;

    execute format(
      'alter table public.%I add constraint %I foreign key (user_id) references public.profiles(id) on delete cascade',
      t, nome
    );
    raise notice '%: FK % criada.', t, nome;
  end loop;
end
$$;

notify pgrst, 'reload schema';
