-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 06_leitura_privada.sql
-- Fecha a leitura pública de profile_stats, profile_cosmetics e season_pass:
-- cada utilizador passa a ler só a sua linha. Os dados de outros jogadores
-- (ranking e perfil público) chegam só pelas RPC do 05, com os campos precisos.
-- Deixam de estar à vista de todos: diamantes, boosters, datas do streak,
-- cosméticos desbloqueados e recompensas do passe. (O plano_pago continua
-- público pelo anigma_perfil_publico do 05: é a coroa no perfil.)
--
-- ORDEM: aplicar só DEPOIS de o JS novo (o que usa anigma_ranking e
-- anigma_perfil_publico) estar publicado. Com o site antigo, o ranking e o
-- perfil público deixariam de mostrar os outros jogadores.
-- Idempotente: pode ser corrido mais de uma vez. É uma transação.
-- ════════════════════════════════════════════════════════════════════

begin;

drop policy if exists profile_stats_select_publico     on public.profile_stats;
drop policy if exists profile_cosmetics_select_publico on public.profile_cosmetics;
drop policy if exists season_pass_select_publico       on public.season_pass;

drop policy if exists profile_stats_select_proprio     on public.profile_stats;
drop policy if exists profile_cosmetics_select_proprio on public.profile_cosmetics;
drop policy if exists season_pass_select_proprio       on public.season_pass;

-- (select auth.uid()): a função é avaliada uma vez por pedido e não por linha (advisor auth_rls_initplan)
create policy profile_stats_select_proprio on public.profile_stats
  for select to authenticated using (user_id = (select auth.uid()));
create policy profile_cosmetics_select_proprio on public.profile_cosmetics
  for select to authenticated using (user_id = (select auth.uid()));
create policy season_pass_select_proprio on public.season_pass
  for select to authenticated using (user_id = (select auth.uid()));

-- O ranking deixou de usar Realtime (agora é polling de 60 s): tira profile_stats da
-- publicação, para cada atualização de pontos não ser enviada a todos os clientes ligados.
-- Uma publicação FOR ALL TABLES não deixa tirar tabelas (dava erro e desfazia tudo):
-- nesse caso fica como está.
do $$
begin
  if exists (select 1 from pg_publication
             where pubname = 'supabase_realtime' and not puballtables)
     and exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profile_stats') then
    execute 'alter publication supabase_realtime drop table public.profile_stats';
  end if;
end $$;

commit;
