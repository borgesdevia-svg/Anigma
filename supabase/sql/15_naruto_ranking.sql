-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 15_naruto_ranking.sql
-- Jogo do Naruto e conquistas de ranking:
--   [1] game_state_nar: progresso diário do Naruto (como game_state_ds).
--   [2] anigma_reclamar_jogo: a do 08, mais o Naruto ('naruto' ou 'nar' → 'nar', teto 250).
--   [3] anigma_conquistas_dados: a do 04, com o Naruto a contar para os dias seguidos,
--       a primeira tentativa, os palpites errados e o maratonista.
--   [4] anigma_conquistas_posicoes (nova, interna): posição no ranking geral, melhor
--       posição em semanas fechadas e quantos jogadores faltam para cada mínimo.
--   [5] anigma_reclamar_conquista: a do 08, mais as condições «ranking» e «semanal».
--   [6] anigma_conquistas_progresso: a do 04, mais o que vem de [4].
--   [7] Catálogo: a descrição de top_100, top_10, top_1, semanal_top3 e semanal_1 passa
--       a dizer o mínimo. Continuam FECHADAS (disponivel = false, «Em breve» no site)
--       até o servidor validar cada palpite: hoje o resultado é declarado pelo browser.
--
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS do 08 e do 09 e
-- ANTES de publicar o site com o Naruto. Não depende do 10, do 11 nem do 14.
-- Se voltares a correr o 01, o 04, o 07 ou o 08, corre o 15 no fim.
-- Idempotente: pode ser corrido mais de uma vez. É uma transação.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] game_state_nar: igual a game_state_ds (02), já com (select auth.uid()) como no 09.
--     Sem policy de DELETE: a linha só desaparece com o utilizador.
-- ────────────────────────────────────────────────────────────────────
create table if not exists public.game_state_nar (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  pontos_nar          integer not null default 250,
  tentativas_nar      integer not null default 0,
  jogo_terminado_nar  boolean not null default false,
  claim_feito_nar     boolean not null default false,
  ultimo_jogo_nar     date,
  palpites_nar        text    not null default '[]'
);

alter table public.game_state_nar enable row level security;
grant select, insert, update on public.game_state_nar to authenticated;

drop policy if exists "game_state_nar: ler a própria linha" on public.game_state_nar;
create policy "game_state_nar: ler a própria linha"
  on public.game_state_nar for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "game_state_nar: criar a própria linha" on public.game_state_nar;
create policy "game_state_nar: criar a própria linha"
  on public.game_state_nar for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "game_state_nar: alterar a própria linha" on public.game_state_nar;
create policy "game_state_nar: alterar a própria linha"
  on public.game_state_nar for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ────────────────────────────────────────────────────────────────────
-- [2] anigma_reclamar_jogo: igual ao 08, com o Naruto nos ids, no teto e nas duas
--     listas de jogos (vitórias do dia para o maratonista; XP de streak, que só é
--     dado no primeiro jogo do dia).
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_reclamar_jogo(
  p_jogo       text,
  p_pontos     integer,
  p_diamantes  integer,
  p_tentativas integer default null,
  p_ganhou     boolean default null)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid        uuid := auth.uid();
  v_hoje       date := public.anigma_hoje_utc();
  v_jogo       text;
  v_teto       integer;
  v_teto_pts   integer;
  v_teto_diam  integer;
  v_tent       integer;
  v_ganhou     boolean;
  v_erros      integer;
  v_pontos     integer;
  v_diam       integer;
  v_old_pts    integer;
  v_novo_pts   integer;
  v_lv_old     integer;
  v_lv_new     integer;
  v_bonus      integer;
  v_diam_tot   integer;
  v_last       date;
  v_cur        integer;
  v_streak     integer;
  v_acertos    integer;
  v_max_erros  integer;
  v_amb        integer;
  v_last_amb   date;
  v_ganhos_dia integer;
  v_sp         jsonb;
  v_sp_ganho   integer := 0;
  v_r          jsonb;
  v_criada     timestamptz;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  v_jogo := case lower(coalesce(p_jogo, ''))
    when 'db' then 'db'   when 'dragonball' then 'db'
    when 'jjk' then 'jjk' when 'jujutsukaisen' then 'jjk'
    when 'ds' then 'ds'   when 'demonslayer' then 'ds'
    when 'nar' then 'nar' when 'naruto' then 'nar'
    when 'convidado' then 'convidado'
    else null end;
  v_teto := case v_jogo when 'db' then 300 when 'jjk' then 250 when 'ds' then 250 when 'nar' then 250 when 'convidado' then 300 else null end;
  if v_jogo is null then
    raise exception 'Jogo desconhecido: %', p_jogo using errcode = '22023';
  end if;

  -- Tetos a partir do resultado
  if v_jogo <> 'convidado' and p_tentativas is not null then
    v_tent   := greatest(1, least(p_tentativas, 50));
    v_ganhou := coalesce(p_ganhou, v_tent < 50);
    if not v_ganhou and v_tent < 50 then
      raise exception 'O jogo ainda não terminou.' using errcode = '22023';
    end if;
    v_erros     := v_tent - case when v_ganhou then 1 else 0 end;
    v_teto_pts  := greatest(0, v_teto - 2 * v_erros);
    v_teto_diam := 10 + case when v_ganhou then 25 + greatest(0, 25 - 2 * v_tent) else 0 end;
  elsif v_jogo = 'convidado' then
    -- Uma só vez na vida da conta: o trinco evita dois pedidos ao mesmo tempo
    -- (a chave primária de game_claims só trava dois no mesmo dia)
    perform pg_advisory_xact_lock(hashtext('anigma_convidado:' || v_uid::text));
    if exists (select 1 from public.game_claims where user_id = v_uid and jogo = 'convidado') then
      raise exception 'Já recebeste as recompensas de convidado.' using errcode = 'AN001';
    end if;
    -- Só nas primeiras 24 h da conta (to_jsonb: não falha se profiles não tiver created_at)
    select (to_jsonb(p) ->> 'created_at')::timestamptz into v_criada
      from public.profiles p where p.id = v_uid;
    if v_criada is null then
      select u.created_at into v_criada from auth.users u where u.id = v_uid;
    end if;
    if v_criada is null or now() > v_criada + interval '24 hours' then
      raise exception 'As recompensas de convidado só podem ser recebidas nas primeiras 24 horas da conta.'
        using errcode = 'AN008';
    end if;
    v_teto_pts := v_teto; v_teto_diam := 58;
  else
    v_teto_pts := v_teto; v_teto_diam := 58;
  end if;

  v_pontos := greatest(0, least(coalesce(p_pontos, 0), v_teto_pts));
  v_diam   := greatest(0, least(coalesce(p_diamantes, 0), v_teto_diam));

  insert into public.game_claims (user_id, jogo, dia, pontos, diamantes, tentativas, ganhou)
  values (v_uid, v_jogo, v_hoje, v_pontos, v_diam, v_tent, v_ganhou)
  on conflict (user_id, jogo, dia) do nothing;
  if not found then
    raise exception 'Já recebeste as recompensas deste jogo hoje.' using errcode = 'AN001';
  end if;

  insert into public.profile_stats (user_id) values (v_uid) on conflict (user_id) do nothing;

  select coalesce(pontos_totais, 0), last_streak_date, coalesce(current_streak, 0),
         coalesce(acertos_primeira_tentativa, 0), coalesce(maior_sequencia_erros, 0),
         coalesce(streak_ambos_modos, 0), last_ambos_modos_date
    into v_old_pts, v_last, v_cur, v_acertos, v_max_erros, v_amb, v_last_amb
  from public.profile_stats where user_id = v_uid for update;

  v_novo_pts := v_old_pts + v_pontos;
  v_lv_old   := public.anigma_nivel(v_old_pts);
  v_lv_new   := public.anigma_nivel(v_novo_pts);
  v_bonus    := greatest(0, v_lv_new - v_lv_old) * 10;

  -- Streak: avança 1× por dia (a mesma regra do anigma_streak_diario)
  v_streak := v_cur;
  if v_jogo <> 'convidado' then
    v_streak := case
      when v_last = v_hoje     then greatest(v_cur, 1)
      when v_last = v_hoje - 1 then v_cur + 1
      else 1 end;
    v_last := v_hoje;
  end if;

  -- Estatísticas (só com resultado)
  if v_tent is not null then
    if v_ganhou and v_tent = 1 then v_acertos := v_acertos + 1; end if;
    v_max_erros := greatest(v_max_erros, v_erros);
    if v_ganhou and v_last_amb is distinct from v_hoje then
      select count(distinct jogo) into v_ganhos_dia
      from public.game_claims
      where user_id = v_uid and dia = v_hoje and jogo in ('db', 'jjk', 'ds', 'nar') and ganhou;
      if v_ganhos_dia >= 2 then
        v_amb := case when v_last_amb = v_hoje - 1 then v_amb + 1 else 1 end;
        v_last_amb := v_hoje;
      end if;
    end if;
  end if;

  update public.profile_stats
     set pontos_totais              = v_novo_pts,
         level                      = v_lv_new,
         diamantes                  = coalesce(diamantes, 0) + v_diam + v_bonus,
         current_streak             = v_streak,
         last_streak_date           = v_last,
         acertos_primeira_tentativa = v_acertos,
         maior_sequencia_erros      = v_max_erros,
         streak_ambos_modos         = v_amb,
         last_ambos_modos_date      = v_last_amb
   where user_id = v_uid
  returning diamantes into v_diam_tot;

  -- XP do Season Pass (só com resultado; o teto diário de 600 aplica-se na mesma)
  if v_tent is not null and not public.anigma_sp_terminou() then
    v_r := public.anigma_sp_xp_dar(v_uid, 'jogar');
    v_sp_ganho := v_sp_ganho + coalesce((v_r ->> 'ganho')::integer, 0); v_sp := coalesce(v_r, v_sp);
    if v_ganhou then
      v_r := public.anigma_sp_xp_dar(v_uid,
               case when v_tent = 1 then 'primeira_tent' when v_tent <= 3 then 'acertar_top3' else 'acertar' end);
      v_sp_ganho := v_sp_ganho + coalesce((v_r ->> 'ganho')::integer, 0); v_sp := coalesce(v_r, v_sp);
    end if;
    -- XP de streak: no primeiro jogo recebido do dia
    if not exists (select 1 from public.game_claims
                    where user_id = v_uid and dia = v_hoje and jogo in ('db', 'jjk', 'ds', 'nar') and jogo <> v_jogo) then
      v_r := public.anigma_sp_xp_dar(v_uid, 'streak');
      v_sp_ganho := v_sp_ganho + coalesce((v_r ->> 'ganho')::integer, 0); v_sp := coalesce(v_r, v_sp);
    end if;
    if v_sp is not null then
      v_sp := v_sp || jsonb_build_object('ganho', v_sp_ganho);
    end if;
  end if;

  return jsonb_build_object(
    'jogo', v_jogo,
    'pontos_ganhos', v_pontos,
    'diamantes_ganhos', v_diam,
    'pontos_antes', v_old_pts,
    'pontos_totais', v_novo_pts,
    'diamantes', v_diam_tot,
    'level', v_lv_new,
    'niveis_subidos', greatest(0, v_lv_new - v_lv_old),
    'bonus_nivel', v_bonus,
    'tentativas', v_tent,
    'ganhou', v_ganhou,
    'streak', v_streak,
    'acertos_primeira_tentativa', v_acertos,
    'maior_sequencia_erros', v_max_erros,
    'streak_ambos_modos', v_amb,
    'sp', v_sp
  );
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [3] anigma_conquistas_dados: igual ao 04, com 'nar' nas listas de jogos.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_conquistas_dados(p_uid uuid)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'dias_seguidos', public.anigma_seq_dias(array(
        select dia from public.game_claims
         where user_id = p_uid and jogo in ('streak', 'db', 'jjk', 'ds', 'nar'))),
    'jogos_db',  (select count(*) from public.game_claims where user_id = p_uid and jogo = 'db'),
    'jogos_jjk', (select count(*) from public.game_claims where user_id = p_uid and jogo = 'jjk'),
    'jogos_ds',  (select count(*) from public.game_claims where user_id = p_uid and jogo = 'ds'),
    'pontos_db_total', (select coalesce(sum(pontos), 0) from public.game_claims where user_id = p_uid and jogo = 'db'),
    'acertos_1a', (select count(*) from public.game_claims
                    where user_id = p_uid and jogo in ('db', 'jjk', 'ds', 'nar') and ganhou and tentativas = 1),
    'max_erros', (select coalesce(max(tentativas - case when ganhou then 1 else 0 end), 0)
                    from public.game_claims
                   where user_id = p_uid and jogo in ('db', 'jjk', 'ds', 'nar') and tentativas is not null),
    'dias_maratona', public.anigma_seq_dias(array(
        select dia from public.game_claims
         where user_id = p_uid and jogo in ('db', 'jjk', 'ds', 'nar') and ganhou
         group by dia having count(distinct jogo) >= 2))
  );
$$;

-- ────────────────────────────────────────────────────────────────────
-- [4] Posições de um jogador. Interna: só as funções deste ficheiro a chamam.
--   ranking_position     : lugar no ranking geral de pontos. O mesmo filtro, ordem e
--                          desempate de anigma_ranking('pontos') (12): se mudares um,
--                          muda o outro. null = sem pontos ou sem username.
--   ranking_faltam       : { conquista: jogadores com pontos que faltam para ela contar }.
--                          Mínimos: mais de 100 para o Top 100; 20 para o Top 10 e o 1.º.
--   best_weekly_position : melhor lugar numa semana já fechada (segunda a domingo, UTC)
--                          com pelo menos 10 jogadores com pontos; empates ficam no
--                          mesmo lugar. Só contam pontos de jogos. null = nenhuma.
--   semanal_faltam       : jogadores com pontos que faltam à semana em curso para ela
--                          contar quando fechar.
-- De outros jogadores só saem contagens.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_conquistas_posicoes(p_uid uuid)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  with geral as (
    select s.user_id,
           row_number() over (order by s.pontos_totais desc, p.username) as posicao
      from public.profile_stats s
      join public.profiles p on p.id = s.user_id
     where p.username is not null and s.pontos_totais > 0
  ), pontos_semana as (
    select g.user_id,
           g.dia - (extract(isodow from g.dia)::integer - 1) as semana,   -- segunda-feira
           sum(g.pontos) as total
      from public.game_claims g
     where g.jogo in ('db', 'jjk', 'ds', 'nar')
     group by 1, 2
    having sum(g.pontos) > 0
  ), semanal as (
    select user_id, semana,
           rank()   over (partition by semana order by total desc) as posicao,
           count(*) over (partition by semana)                     as jogadores
      from pontos_semana
  ), atual as (
    select h.hoje - (extract(isodow from h.hoje)::integer - 1) as segunda
      from (select public.anigma_hoje_utc() as hoje) h
  )
  select jsonb_build_object(
    'ranking_position', (select posicao from geral where user_id = p_uid),
    'ranking_faltam', coalesce((
        select jsonb_object_agg(c.id, greatest(0,
                 case when c.alvo >= 100 then c.alvo + 1 else 20 end - (select count(*) from geral)))
          from public.catalogo_conquistas c
         where c.condicao = 'ranking'), '{}'::jsonb),
    'best_weekly_position', (select min(posicao) from semanal
                              where user_id = p_uid and jogadores >= 10
                                and semana < (select segunda from atual)),
    'semanal_faltam', greatest(0, 10 - (select count(*) from semanal
                                         where semana = (select segunda from atual)))
  );
$$;

-- ────────────────────────────────────────────────────────────────────
-- [5] anigma_reclamar_conquista: igual ao 08, mais «ranking» e «semanal». A posição é
--     a do momento do pedido. O trinco em profile_stats e a chave de
--     achievement_claims continuam a impedir que uma conquista pague duas vezes.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_reclamar_conquista(p_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid     uuid := auth.uid();
  v_id      text := lower(coalesce(p_id, ''));
  v_diam    integer;
  v_titulo  text;
  v_cond    text;
  v_alvo    integer;
  v_stats   jsonb;
  v_cosm    jsonb;
  v_sp_xp   integer;
  v_pts     integer;
  v_prova   jsonb;
  v_pos     jsonb;
  v_ok      boolean := false;
  v_tot     integer;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  select c.diamantes, c.titulo, c.condicao, c.alvo into v_diam, v_titulo, v_cond, v_alvo
    from public.catalogo_conquistas c
   where c.id = v_id and c.disponivel;
  if not found then
    raise exception 'Conquista desconhecida ou ainda indisponível: %', p_id using errcode = 'AN006';
  end if;

  insert into public.profile_stats     (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) values (v_uid) on conflict (user_id) do nothing;

  select to_jsonb(s) into v_stats from public.profile_stats s where s.user_id = v_uid for update;
  select to_jsonb(c) into v_cosm  from public.profile_cosmetics c where c.user_id = v_uid;
  select coalesce(season_pass_xp, 0) into v_sp_xp from public.season_pass where user_id = v_uid;
  v_pts   := coalesce((v_stats ->> 'pontos_totais')::integer, 0);

  -- Já desbloqueada (paga antes de existir achievement_claims, ou copiada em [2b]): não paga outra vez
  if jsonb_typeof(v_cosm -> 'unlocked_achievements') = 'array'
     and (v_cosm -> 'unlocked_achievements') ? v_id then
    raise exception 'Já recebeste esta conquista.' using errcode = 'AN001';
  end if;

  v_prova := public.anigma_conquistas_dados(v_uid);
  if v_cond in ('ranking', 'semanal') then
    v_pos := public.anigma_conquistas_posicoes(v_uid);
  end if;

  v_ok := case
    when v_cond = 'nivel'     then public.anigma_nivel(v_pts) >= v_alvo
    when v_cond = 'pontos'    then v_pts >= v_alvo
    when v_cond = 'diamantes' then coalesce((v_stats ->> 'diamantes')::integer, 0) >= v_alvo
    when v_cond = 'avatares'  then coalesce(jsonb_array_length(case when jsonb_typeof(v_cosm -> 'unlocked_avatars') = 'array'
                                     then v_cosm -> 'unlocked_avatars' end), 0) >= v_alvo
    when v_cond = 'estilos'   then coalesce(jsonb_array_length(case when jsonb_typeof(v_cosm -> 'unlocked_name_styles') = 'array'
                                     then v_cosm -> 'unlocked_name_styles' end), 0) >= v_alvo
    when v_cond = 'sp_nivel'  then least(75, coalesce(v_sp_xp, 0) / 200 + 1) >= v_alvo
    when v_cond in ('dias_seguidos', 'jogos_db', 'jogos_jjk', 'jogos_ds', 'pontos_db_total',
                    'acertos_1a', 'max_erros', 'dias_maratona')
                              then coalesce((v_prova ->> v_cond)::integer, 0) >= v_alvo
    -- Posição (quanto menor, melhor). Sem posição ou sem o mínimo de jogadores: não cumpre
    when v_cond = 'ranking'   then (v_pos ->> 'ranking_position')::integer <= v_alvo
                                   and (v_pos -> 'ranking_faltam' ->> v_id)::integer = 0
    when v_cond = 'semanal'   then (v_pos ->> 'best_weekly_position')::integer <= v_alvo
    else false end;
  if not coalesce(v_ok, false) then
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
-- [6] anigma_conquistas_progresso: as provas do 04 mais as posições de [4], só do próprio.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_conquistas_progresso()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;
  return public.anigma_conquistas_dados(auth.uid()) || public.anigma_conquistas_posicoes(auth.uid());
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [7] Catálogo: só a descrição das cinco, que passa a dizer o mínimo. Não mexe em
--     «disponivel» (o 07 cria-as fechadas): correr o 15 outra vez não abre as fechadas
--     nem fecha as que abrires à mão. Para as abrir, ver LEIA-ME.md. Só muda o texto
--     das que estão fechadas, para não desfazer o que mudes depois de as abrir.
-- ────────────────────────────────────────────────────────────────────
update public.catalogo_conquistas c
   set descricao = n.descricao
  from (values
    ('top_100',      'Entra no Top 100 do ranking geral. Conta quando houver mais de 100 jogadores com pontos.'),
    ('top_10',       'Entra no Top 10 do ranking geral. Conta a partir de 20 jogadores com pontos.'),
    ('top_1',        'Chega ao 1.º lugar do ranking. Um e único. Conta a partir de 20 jogadores com pontos.'),
    ('semanal_top3', 'Termina uma semana no Top 3 (segunda a domingo, UTC). Conta com 10 ou mais jogadores com pontos nessa semana.'),
    ('semanal_1',    'Termina uma semana em 1.º lugar (segunda a domingo, UTC). Conta com 10 ou mais jogadores com pontos nessa semana.')
  ) as n (id, descricao)
 where c.id = n.id and not c.disponivel;

-- ────────────────────────────────────────────────────────────────────
-- [8] Permissões (as mesmas do 04 e do 08; a função nova não é chamada pelo site)
-- ────────────────────────────────────────────────────────────────────
revoke execute on function public.anigma_reclamar_jogo(text, integer, integer, integer, boolean) from public, anon;
revoke execute on function public.anigma_reclamar_conquista(text)               from public, anon;
revoke execute on function public.anigma_conquistas_progresso()                 from public, anon;
revoke execute on function public.anigma_conquistas_dados(uuid)                 from public, anon, authenticated;
revoke execute on function public.anigma_conquistas_posicoes(uuid)              from public, anon, authenticated;
grant execute on function public.anigma_reclamar_jogo(text, integer, integer, integer, boolean) to authenticated;
grant execute on function public.anigma_reclamar_conquista(text)                to authenticated;
grant execute on function public.anigma_conquistas_progresso()                  to authenticated;

commit;

-- Faz o PostgREST ver a tabela e as funções novas sem esperar
notify pgrst, 'reload schema';
