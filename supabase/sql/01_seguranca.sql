-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 01_seguranca.sql
-- RLS, proteção de colunas sensíveis e funções de recompensas/compras.
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md). Idempotente:
-- pode ser corrido mais de uma vez.
--
-- ATENÇÃO: este script APAGA todas as policies existentes nas tabelas
-- listadas em [1] e cria as novas. Guarda as antigas antes (ver LEIA-ME).
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [0] Helpers
-- ────────────────────────────────────────────────────────────────────

-- Fórmula de nível (igual a window.anigmaNivel no auth.js):
-- o nível L começa em 250·L·(L-1) pontos.
create or replace function public.anigma_nivel(p_pontos integer)
returns integer
language sql
immutable
set search_path = public
as $$
  select greatest(1, floor((1 + sqrt(1 + 4.0 * greatest(coalesce(p_pontos, 0), 0) / 250)) / 2))::integer;
$$;

create or replace function public.anigma_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p."isAdmin" from public.profiles p where p.id = auth.uid()), false);
$$;

-- Dia de hoje em UTC (o cliente usa toISOString(), também UTC)
create or replace function public.anigma_hoje_utc()
returns date
language sql
stable
set search_path = public
as $$
  select (now() at time zone 'utc')::date;
$$;

-- Fim da época do Season Pass. TEM de ser igual a window.ANIGMA_EPOCA.fim (supabase.js),
-- até ao fim desse dia em UTC. Mudar as duas quando a época mudar.
create or replace function public.anigma_sp_terminou()
returns boolean
language sql
stable
set search_path = public
as $$
  select now() > timestamptz '2027-03-31 23:59:59+00';
$$;

-- Proteção de colunas sem depender do esquema exato: recebe a linha nova e a antiga
-- em jsonb e repõe as colunas de p_protegidas (só as que existem na linha).
-- INSERT (p_old null): as colunas ficam com o valor de p_protegidas.
-- UPDATE: as colunas ficam com o valor antigo.
create or replace function public.anigma_jsonb_proteger(p_new jsonb, p_old jsonb, p_protegidas jsonb)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select p_new || coalesce((
    select jsonb_object_agg(d.key, case when p_old is null then d.value else p_old -> d.key end)
    from jsonb_each(p_protegidas) d
    where p_new ? d.key
  ), '{}'::jsonb);
$$;

-- ────────────────────────────────────────────────────────────────────
-- [1] Tabela de claims diários por jogo (1 claim por jogo por dia UTC)
-- ────────────────────────────────────────────────────────────────────
create table if not exists public.game_claims (
  user_id    uuid        not null references public.profiles(id) on delete cascade,
  jogo       text        not null,
  dia        date        not null,
  pontos     integer     not null default 0,
  diamantes  integer     not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, jogo, dia)
);
-- Também usada para: jogo = 'streak' (bónus diário) e jogo = 'sp_xp' (XP do Season Pass
-- ganho nesse dia, em pontos, para o teto diário).

-- Conquistas já pagas (1 vez por conquista). Fica à parte de
-- profile_cosmetics.unlocked_achievements, que o cliente continua a poder escrever.
create table if not exists public.achievement_claims (
  user_id    uuid        not null references public.profiles(id) on delete cascade,
  conquista  text        not null,
  diamantes  integer     not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, conquista)
);

-- Junta um valor a uma lista jsonb de profile_cosmetics, se a coluna existir e o valor
-- ainda lá não estiver. p_procura é o que se procura com @> (por omissão, o próprio valor).
-- Só é chamada pelas funções SECURITY DEFINER (execute revogado em [10]).
create or replace function public.anigma_cosmetico_juntar(p_uid uuid, p_coluna text, p_valor jsonb, p_procura jsonb default null)
returns void
language plpgsql
set search_path = public
as $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profile_cosmetics' and column_name = p_coluna
  ) then
    return;
  end if;
  execute format(
    'update public.profile_cosmetics
        set %1$I = case when coalesce(%1$I, ''[]''::jsonb) @> $1 then %1$I
                        else coalesce(%1$I, ''[]''::jsonb) || $2 end
      where user_id = $3', p_coluna)
  using jsonb_build_array(coalesce(p_procura, p_valor)), jsonb_build_array(p_valor), p_uid;
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [2] RLS: apagar policies antigas e criar as novas
-- ────────────────────────────────────────────────────────────────────
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'profile_stats', 'profile_cosmetics', 'season_pass',
                        'ranking_data', 'game_state_db', 'game_state_jjk', 'game_claims',
                        'achievement_claims')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

alter table public.profiles          enable row level security;
alter table public.profile_stats     enable row level security;
alter table public.profile_cosmetics enable row level security;
alter table public.season_pass       enable row level security;
alter table public.ranking_data      enable row level security;
alter table public.game_state_db     enable row level security;
alter table public.game_state_jjk    enable row level security;
alter table public.game_claims       enable row level security;
alter table public.achievement_claims enable row level security;

-- profiles: leitura pública (só colunas públicas, ver [3]); escrita só da própria linha
create policy profiles_select_publico on public.profiles
  for select to anon, authenticated using (true);
create policy profiles_insert_proprio on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy profiles_update_proprio on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- profile_stats / profile_cosmetics / season_pass: leitura pública (ranking e perfis
-- públicos precisam de pontos, streak, banner e premium); escrita só da própria linha.
create policy profile_stats_select_publico on public.profile_stats
  for select to anon, authenticated using (true);
create policy profile_stats_insert_proprio on public.profile_stats
  for insert to authenticated with check (user_id = auth.uid());
create policy profile_stats_update_proprio on public.profile_stats
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy profile_cosmetics_select_publico on public.profile_cosmetics
  for select to anon, authenticated using (true);
create policy profile_cosmetics_insert_proprio on public.profile_cosmetics
  for insert to authenticated with check (user_id = auth.uid());
create policy profile_cosmetics_update_proprio on public.profile_cosmetics
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy season_pass_select_publico on public.season_pass
  for select to anon, authenticated using (true);
create policy season_pass_insert_proprio on public.season_pass
  for insert to authenticated with check (user_id = auth.uid());
create policy season_pass_update_proprio on public.season_pass
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ranking_data, game_state_*: cada um lê e escreve só a sua linha
create policy ranking_data_proprio on public.ranking_data
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy game_state_db_proprio on public.game_state_db
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy game_state_jjk_proprio on public.game_state_jjk
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- game_claims: o utilizador só lê os seus; escrita só pelas funções SECURITY DEFINER
create policy game_claims_select_proprio on public.game_claims
  for select to authenticated using (user_id = auth.uid());
create policy achievement_claims_select_proprio on public.achievement_claims
  for select to authenticated using (user_id = auth.uid());

-- ────────────────────────────────────────────────────────────────────
-- [3] profiles: colunas públicas e colunas que o cliente pode escrever
--     (email deixa de ser legível pelo cliente; isAdmin deixa de ser gravável)
-- ────────────────────────────────────────────────────────────────────
-- As listas só usam as colunas que existirem de facto (bio e updated_at podem não existir).
revoke select, insert, update on public.profiles from anon, authenticated;
do $$
declare
  v_cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
    and column_name in ('id', 'username', 'avatar_url', 'equipped_title', 'equipped_name_style',
                        'isAdmin', 'created_at', 'updated_at', 'bio');
  if v_cols is not null then
    execute format('grant select (%s) on public.profiles to anon, authenticated', v_cols);
  end if;

  select string_agg(quote_ident(column_name), ', ') into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
    and column_name in ('id', 'username', 'avatar_url', 'equipped_title', 'equipped_name_style', 'bio');
  if v_cols is not null then
    execute format('grant insert (%s) on public.profiles to authenticated', v_cols);
  end if;

  select string_agg(quote_ident(column_name), ', ') into v_cols
  from information_schema.columns
  where table_schema = 'public' and table_name = 'profiles'
    and column_name in ('username', 'avatar_url', 'equipped_title', 'equipped_name_style', 'bio', 'updated_at');
  if v_cols is not null then
    execute format('grant update (%s) on public.profiles to authenticated', v_cols);
  end if;
end $$;

revoke insert, update, delete on public.game_claims from anon, authenticated;
grant select on public.game_claims to authenticated;
revoke insert, update, delete on public.achievement_claims from anon, authenticated;
grant select on public.achievement_claims to authenticated;

-- ────────────────────────────────────────────────────────────────────
-- [4] Triggers: o cliente (roles anon/authenticated) não muda colunas sensíveis.
--     A escrita é IGNORADA em silêncio (mantém o valor antigo) para não partir
--     updates que misturam colunas sensíveis e normais. As funções SECURITY
--     DEFINER correm como dono da função (current_user deixa de ser anon/
--     authenticated) e passam. Só tocam nas colunas que existirem.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_proteger_stats()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new := jsonb_populate_record(new, public.anigma_jsonb_proteger(
      to_jsonb(new),
      case when tg_op = 'UPDATE' then to_jsonb(old) end,
      jsonb_build_object(
        'diamantes', 0, 'diamantes_pendentes', 0, 'pontos_totais', 0, 'level', 1,
        'plano_pago', false, 'xp_boost_active', false, 'xp_boost_multiplier', 1,
        'xp_boost_expires_at', null)));
    if tg_op = 'UPDATE' then
      new.user_id := old.user_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists anigma_proteger_stats on public.profile_stats;
create trigger anigma_proteger_stats
  before insert or update on public.profile_stats
  for each row execute function public.anigma_proteger_stats();

create or replace function public.anigma_proteger_season_pass()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- season_pass_xp / season_pass_level: só pelo anigma_sp_add_xp (teto por ação e por dia).
  if current_user in ('anon', 'authenticated') then
    new := jsonb_populate_record(new, public.anigma_jsonb_proteger(
      to_jsonb(new),
      case when tg_op = 'UPDATE' then to_jsonb(old) end,
      jsonb_build_object(
        'season_pass_premium', false, 'season_claimed_rewards', '[]'::jsonb,
        'season_pass_xp', 0, 'season_pass_level', 1)));
    if tg_op = 'UPDATE' then
      new.user_id := old.user_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists anigma_proteger_season_pass on public.season_pass;
create trigger anigma_proteger_season_pass
  before insert or update on public.season_pass
  for each row execute function public.anigma_proteger_season_pass();

-- profile_cosmetics: temas, avatares, estilos de nome e banners desbloqueados só mudam
-- pelas funções (loja, Season Pass). Continuam graváveis pelo cliente: banner_url
-- (banner equipado), unlocked_achievements, unlocked_titles e unlocked_frames
-- (achievements.js e o fallback do Seasonpass.js ainda os escrevem).
create or replace function public.anigma_proteger_cosmetics()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('anon', 'authenticated') then
    new := jsonb_populate_record(new, public.anigma_jsonb_proteger(
      to_jsonb(new),
      case when tg_op = 'UPDATE' then to_jsonb(old) end,
      jsonb_build_object(
        'unlocked_themes', '[]'::jsonb, 'unlocked_avatars', '[]'::jsonb,
        'unlocked_name_styles', '[]'::jsonb, 'unlocked_banners', '[]'::jsonb)));
    if tg_op = 'UPDATE' then
      new.user_id := old.user_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists anigma_proteger_cosmetics on public.profile_cosmetics;
create trigger anigma_proteger_cosmetics
  before insert or update on public.profile_cosmetics
  for each row execute function public.anigma_proteger_cosmetics();

-- ────────────────────────────────────────────────────────────────────
-- [5] anigma_reclamar_jogo: recompensa de fim de jogo
--     teto por jogo: pontos ≤ pontos iniciais (DB 300, JJK 250, DS 250);
--     diamantes ≤ 80; 1 claim por jogo por dia UTC. Dá também o bónus de
--     subida de nível (10 💎 por nível). 'convidado' = recompensas que um
--     convidado guardou antes de criar conta (mesmo teto que DB, 1×/dia).
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_reclamar_jogo(p_jogo text, p_pontos integer, p_diamantes integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_jogo      text;
  v_teto      integer;
  v_pontos    integer;
  v_diam      integer;
  v_old_pts   integer;
  v_novo_pts  integer;
  v_lv_old    integer;
  v_lv_new    integer;
  v_bonus     integer;
  v_diam_tot  integer;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  v_jogo := case lower(coalesce(p_jogo, ''))
    when 'db' then 'db'   when 'dragonball' then 'db'
    when 'jjk' then 'jjk' when 'jujutsukaisen' then 'jjk'
    when 'ds' then 'ds'   when 'demonslayer' then 'ds'
    when 'convidado' then 'convidado'
    else null end;
  v_teto := case v_jogo when 'db' then 300 when 'jjk' then 250 when 'ds' then 250 when 'convidado' then 300 else null end;
  if v_jogo is null then
    raise exception 'Jogo desconhecido: %', p_jogo using errcode = '22023';
  end if;

  v_pontos := greatest(0, least(coalesce(p_pontos, 0), v_teto));
  v_diam   := greatest(0, least(coalesce(p_diamantes, 0), 80));

  insert into public.game_claims (user_id, jogo, dia, pontos, diamantes)
  values (v_uid, v_jogo, public.anigma_hoje_utc(), v_pontos, v_diam)
  on conflict (user_id, jogo, dia) do nothing;
  if not found then
    raise exception 'Já recebeste as recompensas deste jogo hoje.' using errcode = 'AN001';
  end if;

  insert into public.profile_stats (user_id) values (v_uid) on conflict (user_id) do nothing;

  select coalesce(pontos_totais, 0) into v_old_pts
  from public.profile_stats where user_id = v_uid for update;

  v_novo_pts := v_old_pts + v_pontos;
  v_lv_old   := public.anigma_nivel(v_old_pts);
  v_lv_new   := public.anigma_nivel(v_novo_pts);
  v_bonus    := greatest(0, v_lv_new - v_lv_old) * 10;

  update public.profile_stats
     set pontos_totais = v_novo_pts,
         level         = v_lv_new,
         diamantes     = coalesce(diamantes, 0) + v_diam + v_bonus
   where user_id = v_uid
  returning diamantes into v_diam_tot;

  return jsonb_build_object(
    'jogo', v_jogo,
    'pontos_ganhos', v_pontos,
    'diamantes_ganhos', v_diam,
    'pontos_totais', v_novo_pts,
    'diamantes', v_diam_tot,
    'level', v_lv_new,
    'niveis_subidos', greatest(0, v_lv_new - v_lv_old),
    'bonus_nivel', v_bonus
  );
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [6] anigma_streak_diario: bónus diário (50 + 10/dia, máx 200; +250 a cada 7 dias)
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_streak_diario()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_hoje    date := public.anigma_hoje_utc();
  v_last    date;
  v_cur     integer;
  v_streak  integer;
  v_reward  integer;
  v_diam    integer;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  insert into public.profile_stats (user_id) values (v_uid) on conflict (user_id) do nothing;

  select last_streak_date, coalesce(current_streak, 0), coalesce(diamantes, 0)
    into v_last, v_cur, v_diam
  from public.profile_stats where user_id = v_uid for update;

  -- Um bónus por dia UTC, registado em game_claims (jogo = 'streak'). Não usa
  -- last_streak_date para isto, porque os jogos também escrevem essa coluna.
  insert into public.game_claims (user_id, jogo, dia) values (v_uid, 'streak', v_hoje)
  on conflict (user_id, jogo, dia) do nothing;
  if not found then
    return jsonb_build_object('ja_recebido', true, 'streak', v_cur, 'recompensa', 0, 'diamantes', v_diam);
  end if;

  -- Se um jogo já avançou o streak hoje, usa esse valor; senão avança aqui.
  v_streak := case
    when v_last = v_hoje     then greatest(v_cur, 1)
    when v_last = v_hoje - 1 then v_cur + 1
    else 1 end;
  -- current_streak é gravável pelo cliente: o bónus fica limitado a 1×/dia e a 450 💎.
  v_reward := least(200, 50 + (v_streak - 1) * 10);
  if v_streak % 7 = 0 then v_reward := v_reward + 250; end if;

  update public.game_claims set diamantes = v_reward
   where user_id = v_uid and jogo = 'streak' and dia = v_hoje;

  update public.profile_stats
     set current_streak   = v_streak,
         last_streak_date = v_hoje,
         diamantes        = coalesce(diamantes, 0) + v_reward
   where user_id = v_uid
  returning diamantes into v_diam;

  return jsonb_build_object('ja_recebido', false, 'streak', v_streak, 'recompensa', v_reward, 'diamantes', v_diam);
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [7] anigma_comprar: compras da loja com os preços do servidor
--     Itens: tema_<id>, caixa_avatar_1, caixa_nome_1, booster_xp_2x_1h,
--     booster_xp_15x_24h, sp_premium.
--     As listas de prémios das caixas têm de acompanhar avatars.js e nameStyles.js.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_comprar(p_item text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_item      text := lower(coalesce(p_item, ''));
  v_preco     integer;
  v_diam      integer;
  v_rand      double precision;
  v_raridade  text;
  v_pool      text[];
  v_premio    text;
  v_reemb     integer := 0;
  v_repetido  boolean := false;
  v_lista     jsonb;
  v_mult      numeric;
  v_horas     integer;
  v_base      timestamptz;
  v_expira    timestamptz;
  v_tema      text;
  v_storage   constant text := 'https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/';
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  v_preco := case v_item
    when 'tema_bleach'        then 5000
    when 'tema_aot'           then 8000
    when 'tema_jjk'           then 12000
    when 'tema_dragonball'    then 15000
    when 'tema_demonslayer'   then 18000
    when 'tema_sailormoon'    then 22000
    when 'tema_chainsawman'   then 25000
    when 'caixa_avatar_1'     then 1000
    when 'caixa_nome_1'       then 650
    when 'booster_xp_2x_1h'   then 300
    when 'booster_xp_15x_24h' then 1500
    when 'sp_premium'         then 30000
    else null end;
  if v_preco is null then
    raise exception 'Item desconhecido: %', p_item using errcode = '22023';
  end if;

  insert into public.profile_stats     (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.season_pass       (user_id) values (v_uid) on conflict (user_id) do nothing;

  select coalesce(diamantes, 0) into v_diam from public.profile_stats where user_id = v_uid for update;
  if v_diam < v_preco then
    raise exception 'Diamantes insuficientes (tens %, custa %).', v_diam, v_preco using errcode = 'AN002';
  end if;

  -- ── Temas ──
  if v_item like 'tema\_%' then
    v_tema := substring(v_item from 6);
    select coalesce(unlocked_themes, '[]'::jsonb) into v_lista
      from public.profile_cosmetics where user_id = v_uid for update;
    if v_lista ? v_tema then
      raise exception 'Já tens este tema.' using errcode = 'AN003';
    end if;
    update public.profile_cosmetics
       set unlocked_themes = v_lista || to_jsonb(v_tema)
     where user_id = v_uid;
    v_premio := v_tema;

  -- ── Caixa de avatar ──
  elsif v_item = 'caixa_avatar_1' then
    v_rand := random() * 100;
    v_raridade := case when v_rand < 60 then 'easy' when v_rand < 90 then 'medium' when v_rand < 99 then 'hard' else 'impossible' end;
    v_pool := case v_raridade
      when 'easy'       then array[v_storage || 'bulma.webp']
      when 'medium'     then array[v_storage || 'naruto.webp']
      when 'hard'       then array[v_storage || 'benimaru.webp']
      else                   array[v_storage || 'rengoku.webp'] end;
    v_premio := v_pool[1 + floor(random() * array_length(v_pool, 1))::integer];
    select coalesce(unlocked_avatars, '[]'::jsonb) into v_lista
      from public.profile_cosmetics where user_id = v_uid for update;
    if v_lista ? v_premio then
      v_repetido := true;
      v_reemb := case v_raridade when 'easy' then 15 when 'medium' then 25 when 'hard' then 40 else 75 end;
    else
      update public.profile_cosmetics
         set unlocked_avatars = v_lista || to_jsonb(v_premio)
       where user_id = v_uid;
    end if;

  -- ── Caixa de estilo de nome ──
  elsif v_item = 'caixa_nome_1' then
    v_rand := random() * 100;
    v_raridade := case when v_rand < 60 then 'comum' when v_rand < 85 then 'raro' when v_rand < 98 then 'epico' else 'lendario' end;
    v_pool := case v_raridade
      when 'comum'    then array['branco','vermelho','azul','verde','roxo','laranja','amarelo','crimson']
      when 'raro'     then array['kira','ice','sand','sage','ocean_blue','sunset','titan','cosmos','forest']
      when 'epico'    then array['thunder','sharingan','void_eye','demon_moon','pink_devil','glitch','galaxy']
      else                 array['gold_king','rainbow','ryomen'] end;
    v_premio := v_pool[1 + floor(random() * array_length(v_pool, 1))::integer];
    select coalesce(unlocked_name_styles, '[]'::jsonb) into v_lista
      from public.profile_cosmetics where user_id = v_uid for update;
    if v_lista ? v_premio then
      v_repetido := true;
      v_reemb := case v_raridade when 'comum' then 10 when 'raro' then 25 when 'epico' then 40 else 75 end;
    else
      update public.profile_cosmetics
         set unlocked_name_styles = v_lista || to_jsonb(v_premio)
       where user_id = v_uid;
    end if;

  -- ── Booster de XP do Season Pass (o tempo acumula; fica o maior multiplicador) ──
  elsif v_item like 'booster\_xp\_%' then
    v_mult  := case v_item when 'booster_xp_2x_1h' then 2 else 1.5 end;
    v_horas := case v_item when 'booster_xp_2x_1h' then 1 else 24 end;
    select case when xp_boost_active and xp_boost_expires_at > now() then xp_boost_expires_at else now() end,
           case when xp_boost_active and xp_boost_expires_at > now()
                then greatest(v_mult, coalesce(xp_boost_multiplier, 1)) else v_mult end
      into v_base, v_mult from public.profile_stats where user_id = v_uid;
    v_expira := v_base + make_interval(hours => v_horas);
    update public.profile_stats
       set xp_boost_active = true, xp_boost_multiplier = v_mult, xp_boost_expires_at = v_expira
     where user_id = v_uid;
    v_premio := v_item;

  -- ── Season Pass Premium com diamantes ──
  elsif v_item = 'sp_premium' then
    if public.anigma_sp_terminou() then
      raise exception 'A época do Season Pass já terminou.' using errcode = 'AN005';
    end if;
    if (select season_pass_premium from public.season_pass where user_id = v_uid) then
      raise exception 'Já tens o Premium.' using errcode = 'AN003';
    end if;
    update public.season_pass set season_pass_premium = true where user_id = v_uid;
    v_premio := 'sp_premium';
  end if;

  update public.profile_stats
     set diamantes = coalesce(diamantes, 0) - v_preco + v_reemb
   where user_id = v_uid
  returning diamantes into v_diam;

  return jsonb_build_object(
    'item', v_item,
    'preco', v_preco,
    'premio', v_premio,
    'raridade', v_raridade,
    'repetido', v_repetido,
    'reembolso', v_reemb,
    'diamantes', v_diam,
    'multiplicador', v_mult,
    'expira', v_expira
  );
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [8] anigma_sp_receber: diamantes das recompensas do Season Pass,
--     calculados no servidor (cópia de gerarRecompensas() do Seasonpass.js).
--     Os cosméticos (títulos, estilos, frames, avatares, banners) também são
--     gravados aqui (anigma_sp_cosmeticos), porque avatares, estilos e banners
--     deixam de ser graváveis pelo cliente.
--     Número da época nos nomes («Época 2»): igual a window.ANIGMA_EPOCA.numero.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_sp_cosmeticos(p_nivel integer, p_premium boolean)
returns jsonb
language sql
immutable
set search_path = public
as $$
  -- Lista de {coluna, valor}. Banners: {url, name}.
  select case
    when not p_premium then case p_nivel
      when 5  then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_banners',
                     'valor', jsonb_build_object('url', 'sp_frieren_banner', 'name', 'Banner Época 2')))
      when 10 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '🌿 Viajante'))
      when 20 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '⚔️ Caçador de Demónios'))
      when 30 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '🌙 Sábio da Magia'))
      when 40 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '💜 Discípulo de Frieren'))
      when 50 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '⚡ Mago de Classe S'))
      when 70 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '🌌 Além do Tempo'))
      when 75 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '🏁 Sobrevivente da Época 2'))
      else '[]'::jsonb end
    else case p_nivel
      when 1  then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '✨ Aprendiz de Magia'))
      when 10 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_name_styles', 'valor', 'sp_runico'))
      when 15 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '❄️ Mago Glacial'))
      when 20 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_frames', 'valor', 'frame_runico'))
      when 25 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_avatars', 'valor', 'sp_frieren_young'))
      when 30 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_name_styles', 'valor', 'sp_glacial'))
      when 35 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '🌟 Élfico Imortal'))
      when 40 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_frames', 'valor', 'frame_glacial'))
      when 45 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_avatars', 'valor', 'sp_frieren_adult'))
      when 50 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_name_styles', 'valor', 'sp_frieren_aurora'))
      when 55 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_titles', 'valor', '🔮 Arquimago Élfico'))
      when 60 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_frames', 'valor', 'frame_eterno'))
      when 65 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_avatars', 'valor', 'sp_frieren_staff'))
      when 70 then jsonb_build_array(jsonb_build_object('coluna', 'unlocked_name_styles', 'valor', 'sp_transcendente'))
      when 75 then jsonb_build_array(
                     jsonb_build_object('coluna', 'unlocked_avatars', 'valor', 'sp_frieren_final'),
                     jsonb_build_object('coluna', 'unlocked_titles',  'valor', '💫 Lenda da Época 2'),
                     jsonb_build_object('coluna', 'unlocked_frames',  'valor', 'frame_divino_frieren'))
      else '[]'::jsonb end
  end;
$$;

create or replace function public.anigma_sp_diamantes(p_nivel integer, p_premium boolean)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when p_nivel = 1  then case when p_premium then 60  else 20  end
    when p_nivel = 5  then case when p_premium then 80  else 25  end
    when p_nivel = 10 then case when p_premium then 0   else 40  end
    when p_nivel = 15 then case when p_premium then 80  else 30  end
    when p_nivel = 20 then case when p_premium then 0   else 50  end
    when p_nivel = 25 then case when p_premium then 60  else 40  end
    when p_nivel = 30 then case when p_premium then 0   else 60  end
    when p_nivel = 35 then case when p_premium then 100 else 50  end
    when p_nivel = 40 then case when p_premium then 0   else 80  end
    when p_nivel = 45 then case when p_premium then 80  else 60  end
    when p_nivel = 50 then case when p_premium then 0   else 100 end
    when p_nivel = 55 then case when p_premium then 140 else 70  end
    when p_nivel = 60 then case when p_premium then 0   else 100 end
    when p_nivel = 65 then case when p_premium then 100 else 80  end
    when p_nivel = 70 then case when p_premium then 0   else 120 end
    when p_nivel = 75 then case when p_premium then 800 else 300 end
    when p_nivel % 10 = 0 then case when p_premium then 90 + (p_nivel / 10) * 10 else 35 + (p_nivel / 10) * 5 end
    when p_nivel % 5  = 0 then case when p_premium then 55 + (p_nivel / 5)  * 5  else 20 + (p_nivel / 5)  * 3 end
    else                       case when p_premium then 28 + (p_nivel / 10) * 4  else 10 + (p_nivel / 15) * 3 end
  end;
$$;

create or replace function public.anigma_sp_receber(p_chaves text[])
returns jsonb
language plpgsql
security definer
set search_path = public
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
    continue when v_chave !~ '^[fp][0-9]{1,2}$';
    v_is_prem := left(v_chave, 1) = 'p';
    v_n := substring(v_chave from 2)::integer;
    continue when v_n < 1 or v_n > v_nivel;
    continue when v_is_prem and not v_prem;
    continue when v_claimed ? v_chave or v_chave = any(v_aceites);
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

-- ────────────────────────────────────────────────────────────────────
-- [8b] anigma_sp_add_xp: XP do Season Pass, com teto por ação e teto diário.
--     XP base por fonte = SP_XP do Seasonpass.js; teto da ação = base × booster
--     ativo (do servidor) × 1,15 se Premium. Teto diário: 600 XP (dia UTC),
--     contado em game_claims (jogo = 'sp_xp', coluna pontos).
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_sp_add_xp(p_fonte text, p_qtd integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid      uuid := auth.uid();
  v_hoje     date := public.anigma_hoje_utc();
  v_base     integer;
  v_boost    numeric := 1;
  v_prem     boolean;
  v_xp       integer;
  v_max      integer;
  v_qtd      integer;
  v_hoje_xp  integer;
  v_teto_dia constant integer := 600;
  v_novo     integer;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;
  if public.anigma_sp_terminou() then
    raise exception 'A época do Season Pass já terminou.' using errcode = 'AN005';
  end if;

  v_base := case lower(coalesce(p_fonte, ''))
    when 'jogar'         then 2
    when 'acertar'       then 15
    when 'acertar_top3'  then 35
    when 'primeira_tent' then 80
    when 'streak'        then 8
    when 'conquista'     then 20
    else null end;
  if v_base is null then
    raise exception 'Fonte de XP desconhecida: %', p_fonte using errcode = '22023';
  end if;

  insert into public.season_pass   (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_stats (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.game_claims (user_id, jogo, dia) values (v_uid, 'sp_xp', v_hoje)
  on conflict (user_id, jogo, dia) do nothing;

  select case when xp_boost_active and xp_boost_expires_at > now()
              then greatest(1, coalesce(xp_boost_multiplier, 1)) else 1 end
    into v_boost from public.profile_stats where user_id = v_uid;

  select coalesce(season_pass_xp, 0), coalesce(season_pass_premium, false)
    into v_xp, v_prem
  from public.season_pass where user_id = v_uid for update;

  select coalesce(pontos, 0) into v_hoje_xp
  from public.game_claims where user_id = v_uid and jogo = 'sp_xp' and dia = v_hoje for update;

  v_max := greatest(1, round(v_base * coalesce(v_boost, 1) * case when v_prem then 1.15 else 1 end)::integer);
  v_qtd := greatest(0, least(coalesce(p_qtd, v_max), v_max, v_teto_dia - v_hoje_xp));

  v_novo := v_xp + v_qtd;
  if v_qtd > 0 then
    update public.game_claims set pontos = pontos + v_qtd
     where user_id = v_uid and jogo = 'sp_xp' and dia = v_hoje;
    update public.season_pass
       set season_pass_xp = v_novo, season_pass_level = least(75, v_novo / 200 + 1)
     where user_id = v_uid;
  end if;

  return jsonb_build_object(
    'ganho', v_qtd,
    'season_pass_xp', v_novo,
    'season_pass_level', least(75, v_novo / 200 + 1),
    'restante_hoje', greatest(0, v_teto_dia - v_hoje_xp - v_qtd)
  );
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [8c] anigma_reclamar_conquista: paga 1 vez cada conquista (achievement_claims).
--     Recompensas = ACHIEVEMENTS do achievements.js (mudar nos dois sítios).
--     Verifica no servidor as condições que dependem de colunas protegidas
--     (pontos, nível, diamantes, avatares, estilos, XP do Season Pass); as que
--     dependem de dados graváveis pelo cliente (streak, tentativas…) não dá para
--     provar e são aceites. As conquistas de ranking ainda não existem: recusadas.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_reclamar_conquista(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_id      text := lower(coalesce(p_id, ''));
  v_diam    integer;
  v_titulo  text;
  v_stats   jsonb;
  v_cosm    jsonb;
  v_sp_xp   integer;
  v_pts     integer;
  v_ok      boolean := true;
  v_tot     integer;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  select r.d, r.t into v_diam, v_titulo
  from (values
    ('nivel_5', 30, null), ('nivel_15', 75, null), ('nivel_30', 150, 'Capitão'),
    ('nivel_50', 400, 'Guerreiro Z'), ('nivel_75', 800, 'Hashira'), ('nivel_100', 2000, 'Rei dos Piratas'),
    ('pontos_5k', 50, null), ('pontos_25k', 150, 'Veterano'), ('pontos_100k', 600, 'Lendário'),
    ('pontos_500k', 3000, 'Ultra Instinto'),
    ('streak_7', 100, null), ('streak_30', 350, 'Discípulo'), ('streak_100', 1200, 'Asceta'),
    ('streak_365', 10000, 'Imortal'),
    ('db_50', 75, null), ('db_200', 250, 'Saiyajin de Elite'), ('db_500', 700, 'Super Saiyajin'),
    ('db_pontos_50k', 500, null),
    ('jjk_50', 75, null), ('jjk_200', 250, 'Feiticeiro'), ('jjk_500', 700, 'Grau Especial'),
    ('avatar_10', 100, null), ('avatar_25', 300, 'Colecionador'), ('avatar_50', 800, 'Curador'),
    ('estilos_5', 60, null), ('estilos_15', 200, 'Calígrafo'),
    ('diamantes_500', 0, null), ('diamantes_5000', 0, 'Mercador'), ('diamantes_25000', 0, 'Abastado'),
    ('sp_nivel_10', 100, null), ('sp_completo', 1000, 'Mestre da Época'),
    ('sniper', 500, 'Sniper'), ('noob', 20, null), ('maratonista', 400, 'Maratonista')
  ) as r(id, d, t)
  where r.id = v_id;
  if not found then
    raise exception 'Conquista desconhecida ou ainda indisponível: %', p_id using errcode = 'AN006';
  end if;

  insert into public.profile_stats     (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) values (v_uid) on conflict (user_id) do nothing;

  select to_jsonb(s) into v_stats from public.profile_stats s where s.user_id = v_uid for update;
  select to_jsonb(c) into v_cosm  from public.profile_cosmetics c where c.user_id = v_uid;
  select coalesce(season_pass_xp, 0) into v_sp_xp from public.season_pass where user_id = v_uid;
  v_pts := coalesce((v_stats ->> 'pontos_totais')::integer, 0);

  v_ok := case
    when v_id like 'nivel\_%'     then public.anigma_nivel(v_pts) >= substring(v_id from 7)::integer
    when v_id = 'pontos_5k'       then v_pts >= 5000
    when v_id = 'pontos_25k'      then v_pts >= 25000
    when v_id = 'pontos_100k'     then v_pts >= 100000
    when v_id = 'pontos_500k'     then v_pts >= 500000
    when v_id like 'diamantes\_%' then coalesce((v_stats ->> 'diamantes')::integer, 0) >= substring(v_id from 11)::integer
    when v_id like 'avatar\_%'    then coalesce(jsonb_array_length(case when jsonb_typeof(v_cosm -> 'unlocked_avatars') = 'array'
                                         then v_cosm -> 'unlocked_avatars' end), 0) >= substring(v_id from 8)::integer
    when v_id like 'estilos\_%'   then coalesce(jsonb_array_length(case when jsonb_typeof(v_cosm -> 'unlocked_name_styles') = 'array'
                                         then v_cosm -> 'unlocked_name_styles' end), 0) >= substring(v_id from 9)::integer
    when v_id = 'sp_nivel_10'     then least(75, coalesce(v_sp_xp, 0) / 200 + 1) >= 10
    when v_id = 'sp_completo'     then least(75, coalesce(v_sp_xp, 0) / 200 + 1) >= 50
    else true end;
  if not v_ok then
    raise exception 'Ainda não cumpres esta conquista.' using errcode = 'AN006';
  end if;

  insert into public.achievement_claims (user_id, conquista, diamantes) values (v_uid, v_id, v_diam)
  on conflict (user_id, conquista) do nothing;
  if not found then
    raise exception 'Já recebeste esta conquista.' using errcode = 'AN001';
  end if;

  perform public.anigma_cosmetico_juntar(v_uid, 'unlocked_achievements', to_jsonb(v_id));
  if v_titulo is not null then
    perform public.anigma_cosmetico_juntar(v_uid, 'unlocked_titles', to_jsonb(v_titulo));
  end if;

  update public.profile_stats
     set diamantes = coalesce(diamantes, 0) + v_diam
   where user_id = v_uid
  returning diamantes into v_tot;

  return jsonb_build_object('conquista', v_id, 'diamantes_ganhos', v_diam, 'titulo', v_titulo, 'diamantes', v_tot);
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [9] anigma_admin_dar_diamantes: só para profiles."isAdmin" = true
--     Procura por username (ou email) na tabela profiles.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_admin_dar_diamantes(p_username text, p_qtd integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alvo     uuid;
  v_username text;
  v_diam     integer;
begin
  if not public.anigma_is_admin() then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  if p_qtd is null or p_qtd < 1 or p_qtd > 1000000 then
    raise exception 'Quantidade inválida.' using errcode = '22023';
  end if;

  select id, username into v_alvo, v_username
  from public.profiles
  where lower(username) = lower(trim(p_username)) or lower(email) = lower(trim(p_username))
  limit 1;
  if v_alvo is null then
    raise exception 'Utilizador não encontrado.' using errcode = 'AN004';
  end if;

  insert into public.profile_stats (user_id) values (v_alvo) on conflict (user_id) do nothing;
  update public.profile_stats
     set diamantes = coalesce(diamantes, 0) + p_qtd
   where user_id = v_alvo
  returning diamantes into v_diam;

  return jsonb_build_object('username', v_username, 'dados', p_qtd, 'diamantes', v_diam);
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [10] Permissões de execução
-- ────────────────────────────────────────────────────────────────────
revoke execute on function public.anigma_reclamar_jogo(text, integer, integer)     from public, anon;
revoke execute on function public.anigma_streak_diario()                           from public, anon;
revoke execute on function public.anigma_comprar(text)                             from public, anon;
revoke execute on function public.anigma_sp_receber(text[])                        from public, anon;
revoke execute on function public.anigma_admin_dar_diamantes(text, integer)        from public, anon;
revoke execute on function public.anigma_is_admin()                                from public, anon;
revoke execute on function public.anigma_sp_add_xp(text, integer)                  from public, anon;
revoke execute on function public.anigma_reclamar_conquista(text)                  from public, anon;
revoke execute on function public.anigma_cosmetico_juntar(uuid, text, jsonb, jsonb) from public, anon, authenticated;

grant execute on function public.anigma_reclamar_jogo(text, integer, integer)      to authenticated;
grant execute on function public.anigma_streak_diario()                            to authenticated;
grant execute on function public.anigma_comprar(text)                              to authenticated;
grant execute on function public.anigma_sp_receber(text[])                         to authenticated;
grant execute on function public.anigma_admin_dar_diamantes(text, integer)         to authenticated;
grant execute on function public.anigma_is_admin()                                 to authenticated;
grant execute on function public.anigma_sp_add_xp(text, integer)                   to authenticated;
grant execute on function public.anigma_reclamar_conquista(text)                   to authenticated;
grant execute on function public.anigma_nivel(integer)                             to anon, authenticated;
grant execute on function public.anigma_sp_diamantes(integer, boolean)             to anon, authenticated;

commit;

-- Faz o PostgREST ver as funções novas sem esperar
notify pgrst, 'reload schema';
