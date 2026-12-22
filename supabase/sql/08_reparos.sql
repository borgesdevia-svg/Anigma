-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 08_reparos.sql
-- Reparos da revisão final:
--   [1] anigma_reclamar_jogo: as recompensas de convidado ('convidado') só são
--       aceites UMA vez na vida da conta, nas primeiras 24 h depois de a conta
--       ser criada, com no máximo 300 pontos e 58 💎.
--   [2] anigma_reclamar_conquista: recusa (AN001) o que já está em
--       unlocked_achievements; e copia uma vez para achievement_claims as
--       conquistas que já lá estavam (pagas antes do 01, diamantes 0).
--   [3] Limpeza única de unlocked_titles e unlocked_frames: fica só o que tem
--       origem legítima (conquistas e recompensas do Season Pass). Um título ou
--       frame equipado que deixe de ser teu é desequipado.
--
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS do 07 e
-- ANTES de publicar o site. Substitui as versões das funções do 04/07: se
-- voltares a correr o 01, o 04 ou o 07, corre o 08 a seguir.
-- Idempotente: pode ser corrido mais de uma vez. É uma transação.
-- Erro novo: AN008 = recompensas de convidado fora do prazo (24 h).
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] anigma_reclamar_jogo: igual ao 04, com o convidado limitado.
--     'convidado' = recompensas ganhas a jogar sem sessão, recebidas ao criar
--     conta ou entrar (auth.js). Só faz sentido logo a seguir a criar a conta:
--       - uma só vez na vida da conta (qualquer linha 'convidado' em game_claims → AN001);
--       - só nas primeiras 24 h depois de profiles.created_at (ou, se a coluna
--         não existir, de auth.users.created_at) → senão AN008;
--       - pontos ≤ 300 (teto do convidado) e diamantes ≤ 58 (o máximo real de um jogo).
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
    when 'convidado' then 'convidado'
    else null end;
  v_teto := case v_jogo when 'db' then 300 when 'jjk' then 250 when 'ds' then 250 when 'convidado' then 300 else null end;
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
      where user_id = v_uid and dia = v_hoje and jogo in ('db', 'jjk', 'ds') and ganhou;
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
                    where user_id = v_uid and dia = v_hoje and jogo in ('db', 'jjk', 'ds') and jogo <> v_jogo) then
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
-- [2] anigma_reclamar_conquista: igual ao 07, mais a recusa do que já está em
--     unlocked_achievements (conquistas pagas antes de existir achievement_claims).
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
    else false end;   -- ranking / semanal: ainda sem dados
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

-- [2b] Cópia única: as conquistas que já estão em unlocked_achievements passam a
--      constar de achievement_claims (diamantes 0: o pagamento foi feito antes do 01).
--      Correr outra vez não duplica nada (on conflict do nothing).
insert into public.achievement_claims (user_id, conquista, diamantes)
select distinct c.user_id, lower(e #>> '{}'), 0
  from public.profile_cosmetics c
  cross join lateral jsonb_array_elements(c.unlocked_achievements) as e
 where jsonb_typeof(c.unlocked_achievements) = 'array'
   and jsonb_typeof(e) = 'string'
   and length(e #>> '{}') between 1 and 100
   and exists (select 1 from public.profiles p where p.id = c.user_id)
on conflict (user_id, conquista) do nothing;

-- ────────────────────────────────────────────────────────────────────
-- [3] Limpeza única de unlocked_titles e unlocked_frames.
--     Até ao 04, o site podia escrever estas listas à vontade. Fica só o que tem
--     origem legítima:
--       títulos: catalogo_conquistas.titulo e os cosméticos «title» de
--                catalogo_sp_recompensas (todas as épocas), mais os escritos no
--                código do 01/04 (para o caso de uma linha do catálogo ter mudado);
--       frames : os cosméticos «frame» de catalogo_sp_recompensas, mais os do 01.
--     Depois, um título ou frame equipado que já não esteja na lista do dono é
--     desequipado (o anigma_equipar já não o deixaria equipar).
--     Só tira; não dá nada. Corre como dono (os triggers deixam).
-- ────────────────────────────────────────────────────────────────────
create temp table if not exists anigma_08_validos (tipo text, valor text) on commit drop;

insert into anigma_08_validos (tipo, valor)
select 'title', titulo from public.catalogo_conquistas where titulo is not null
union
select x ->> 'type', x ->> 'val'
  from public.catalogo_sp_recompensas r
  cross join lateral jsonb_array_elements(r.cosmeticos) as x
 where x ->> 'type' in ('title', 'frame') and x ->> 'val' is not null
union
-- títulos vendidos na loja (11_loja_direta.sql), mesmo os que já saíram de venda
select 'title', dados ->> 'valor' from public.catalogo_loja where tipo = 'titulo' and dados ->> 'valor' is not null
union
-- 01/04: títulos das conquistas e do Season Pass (época 2) escritos no código
select 'title', v from unnest(array[
  'Capitão', 'Guerreiro Z', 'Hashira', 'Rei dos Piratas', 'Veterano', 'Lendário', 'Ultra Instinto',
  'Discípulo', 'Asceta', 'Imortal', 'Saiyajin de Elite', 'Super Saiyajin', 'Feiticeiro', 'Grau Especial',
  'Colecionador', 'Curador', 'Calígrafo', 'Mercador', 'Abastado', 'Mestre da Época', 'Sniper', 'Maratonista',
  '🌿 Viajante', '⚔️ Caçador de Demónios', '🌙 Sábio da Magia', '💜 Discípulo de Frieren',
  '⚡ Mago de Classe S', '🌌 Além do Tempo', '🏁 Sobrevivente da Época 2', '✨ Aprendiz de Magia',
  '❄️ Mago Glacial', '🌟 Élfico Imortal', '🔮 Arquimago Élfico', '💫 Lenda da Época 2']) as v
union
-- 01: frames do Season Pass (época 2)
select 'frame', v from unnest(array['frame_runico', 'frame_glacial', 'frame_eterno', 'frame_divino_frieren']) as v;

do $$
declare
  v_col    text;
  v_tipo   text;
  v_tabela text;
begin
  -- Listas: tira os valores sem origem legítima (mantém a ordem dos que ficam)
  foreach v_col in array array['unlocked_titles', 'unlocked_frames'] loop
    v_tipo := case v_col when 'unlocked_titles' then 'title' else 'frame' end;
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'profile_cosmetics' and column_name = v_col) then
      execute format($f$
        update public.profile_cosmetics c
           set %1$I = (select coalesce(jsonb_agg(a.e order by a.o), '[]'::jsonb)
                         from jsonb_array_elements(c.%1$I) with ordinality as a(e, o)
                        where jsonb_typeof(a.e) = 'string'
                          and exists (select 1 from anigma_08_validos v
                                       where v.tipo = $1 and v.valor = a.e #>> '{}'))
         where jsonb_typeof(c.%1$I) = 'array'
           and exists (select 1 from jsonb_array_elements(c.%1$I) as b(e)
                        where jsonb_typeof(b.e) <> 'string'
                           or not exists (select 1 from anigma_08_validos v
                                           where v.tipo = $1 and v.valor = b.e #>> '{}'))$f$, v_col)
      using v_tipo;
    end if;
  end loop;

  -- Título equipado que já não está na lista do dono
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profile_cosmetics' and column_name = 'unlocked_titles') then
    update public.profiles p
       set equipped_title = null
     where p.equipped_title is not null
       and not exists (select 1 from public.profile_cosmetics c
                        where c.user_id = p.id
                          and jsonb_typeof(c.unlocked_titles) = 'array'
                          and c.unlocked_titles ? p.equipped_title);
  end if;

  -- Frame equipado (em profile_cosmetics ou em profiles, como no anigma_equipar)
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'profile_cosmetics' and column_name = 'unlocked_frames') then
    for v_tabela in
      select table_name from information_schema.columns
       where table_schema = 'public' and column_name = 'equipped_frame'
         and table_name in ('profile_cosmetics', 'profiles')
    loop
      execute format($f$
        update public.%1$I t
           set equipped_frame = null
         where t.equipped_frame is not null
           and not exists (select 1 from public.profile_cosmetics c
                            where c.user_id = t.%2$I
                              and jsonb_typeof(c.unlocked_frames) = 'array'
                              and c.unlocked_frames ? t.equipped_frame::text)$f$,
        v_tabela, case when v_tabela = 'profiles' then 'id' else 'user_id' end);
    end loop;
  end if;
end $$;

-- ────────────────────────────────────────────────────────────────────
-- [4] Permissões (as mesmas do 04)
-- ────────────────────────────────────────────────────────────────────
revoke execute on function public.anigma_reclamar_jogo(text, integer, integer, integer, boolean) from public, anon;
revoke execute on function public.anigma_reclamar_conquista(text)               from public, anon;
grant execute on function public.anigma_reclamar_jogo(text, integer, integer, integer, boolean) to authenticated;
grant execute on function public.anigma_reclamar_conquista(text)                to authenticated;

commit;

-- Faz o PostgREST ver as funções novas sem esperar
notify pgrst, 'reload schema';
