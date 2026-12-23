-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 14_epoca3_sao.sql
-- Época 3 do Season Pass: Sword Art Online (S3_sao).
--   [1] A época. Data de fim: a mesma da Época 2 (muda-se no campo «fim» da secção [1]).
--   [2] As recompensas: 75 níveis × grátis e Premium, com os diamantes da Época 2
--       e 45 cosméticos (9 molduras, 9 avatares, 6 banners, 9 estilos, 12 títulos).
--       Cada val tem o desenho em js/features/passe-cosmeticos.js.
--   [3] A transição, uma única vez e por esta ordem: cópia no schema backup,
--       entrega do que faltava receber da Época 2, todos no nível 1 (o Premium
--       mantém-se) e troca de época. A S2_frieren fica no catálogo, inativa.
--
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS do 12 e do 13 e
-- ANTES de publicar o site novo. É uma transação: ou muda tudo ou nada.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] Época (entra inativa; é o [3] que a ativa)
--     on conflict do nothing: correr outra vez não desfaz alterações.
-- ────────────────────────────────────────────────────────────────────
insert into public.catalogo_epocas
select * from jsonb_populate_recordset(null::public.catalogo_epocas, $epocas$[
{"id": "S3_sao", "numero": 3, "nome": "Sword Art Online", "fim": "2027-03-31", "ativa": false}
]$epocas$::jsonb)
on conflict (id) do nothing;

-- ────────────────────────────────────────────────────────────────────
-- [2] Recompensas
-- ────────────────────────────────────────────────────────────────────
insert into public.catalogo_sp_recompensas
select * from jsonb_populate_recordset(null::public.catalogo_sp_recompensas, $sp_recompensas$[
{"nivel": 1, "premium": false, "diamantes": 20, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 1, "premium": true, "diamantes": 60, "cosmeticos": [{"type": "title", "val": "🌅 Linha da Frente"}], "epoca": "S3_sao"},
{"nivel": 2, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 2, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 3, "premium": false, "diamantes": 10, "cosmeticos": [{"type": "title", "val": "🗡️ Espada de Principiante"}], "epoca": "S3_sao"},
{"nivel": 3, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 4, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 4, "premium": true, "diamantes": 28, "cosmeticos": [{"type": "style", "val": "sp_sao_luz"}], "epoca": "S3_sao"},
{"nivel": 5, "premium": false, "diamantes": 25, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 5, "premium": true, "diamantes": 80, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 6, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 6, "premium": true, "diamantes": 28, "cosmeticos": [{"type": "avatar", "val": "sp_sao_luz"}], "epoca": "S3_sao"},
{"nivel": 7, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 7, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 8, "premium": false, "diamantes": 10, "cosmeticos": [{"type": "avatar", "val": "sp_sao_cristal"}], "epoca": "S3_sao"},
{"nivel": 8, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 9, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 9, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 10, "premium": false, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 10, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_sao_luz"}], "epoca": "S3_sao"},
{"nivel": 11, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 11, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 12, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 12, "premium": true, "diamantes": 32, "cosmeticos": [{"type": "title", "val": "🕯️ Luz na Masmorra"}], "epoca": "S3_sao"},
{"nivel": 13, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 13, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 14, "premium": false, "diamantes": 10, "cosmeticos": [{"type": "banner", "val": "sp_sao_campo", "name": "Campo de Partida"}], "epoca": "S3_sao"},
{"nivel": 14, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 15, "premium": false, "diamantes": 30, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 15, "premium": true, "diamantes": 80, "cosmeticos": [{"type": "avatar", "val": "sp_sao_folhas"}], "epoca": "S3_sao"},
{"nivel": 16, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 16, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 17, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 17, "premium": true, "diamantes": 32, "cosmeticos": [{"type": "style", "val": "sp_sao_folha"}], "epoca": "S3_sao"},
{"nivel": 18, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 18, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 19, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 19, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 20, "premium": false, "diamantes": 50, "cosmeticos": [{"type": "style", "val": "sp_sao_ligacao"}], "epoca": "S3_sao"},
{"nivel": 20, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_sao_folhas"}], "epoca": "S3_sao"},
{"nivel": 21, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 21, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 22, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 22, "premium": true, "diamantes": 36, "cosmeticos": [{"type": "banner", "val": "sp_sao_bosque", "name": "Bosque das Lanternas"}], "epoca": "S3_sao"},
{"nivel": 23, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 23, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 24, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 24, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 25, "premium": false, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 25, "premium": true, "diamantes": 60, "cosmeticos": [{"type": "title", "val": "🍃 Voo sem Limite"}], "epoca": "S3_sao"},
{"nivel": 26, "premium": false, "diamantes": 13, "cosmeticos": [{"type": "frame", "val": "frame_sao_mira"}], "epoca": "S3_sao"},
{"nivel": 26, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 27, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 27, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 28, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 28, "premium": true, "diamantes": 36, "cosmeticos": [{"type": "avatar", "val": "sp_sao_alvo"}], "epoca": "S3_sao"},
{"nivel": 29, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 29, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 30, "premium": false, "diamantes": 60, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 30, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_sao_alvo"}], "epoca": "S3_sao"},
{"nivel": 31, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 31, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 32, "premium": false, "diamantes": 16, "cosmeticos": [{"type": "title", "val": "🍞 Caçador de Merendas"}], "epoca": "S3_sao"},
{"nivel": 32, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 33, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 33, "premium": true, "diamantes": 40, "cosmeticos": [{"type": "title", "val": "🎯 Tiro Certeiro"}], "epoca": "S3_sao"},
{"nivel": 34, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 34, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 35, "premium": false, "diamantes": 50, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 35, "premium": true, "diamantes": 100, "cosmeticos": [{"type": "frame", "val": "frame_sao_alvo"}], "epoca": "S3_sao"},
{"nivel": 36, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 36, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 37, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 37, "premium": true, "diamantes": 40, "cosmeticos": [{"type": "banner", "val": "sp_sao_deserto", "name": "Deserto do Crepúsculo"}], "epoca": "S3_sao"},
{"nivel": 38, "premium": false, "diamantes": 16, "cosmeticos": [{"type": "avatar", "val": "sp_sao_escudo"}], "epoca": "S3_sao"},
{"nivel": 38, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 39, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 39, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 40, "premium": false, "diamantes": 80, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 40, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_sao_laminas"}], "epoca": "S3_sao"},
{"nivel": 41, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 41, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 42, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 42, "premium": true, "diamantes": 44, "cosmeticos": [{"type": "title", "val": "⚔️ Duas Lâminas"}], "epoca": "S3_sao"},
{"nivel": 43, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 43, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 44, "premium": false, "diamantes": 16, "cosmeticos": [{"type": "title", "val": "🧭 Explorador de Andares"}], "epoca": "S3_sao"},
{"nivel": 44, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 45, "premium": false, "diamantes": 60, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 45, "premium": true, "diamantes": 80, "cosmeticos": [{"type": "avatar", "val": "sp_sao_laminas"}], "epoca": "S3_sao"},
{"nivel": 46, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 46, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 47, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 47, "premium": true, "diamantes": 44, "cosmeticos": [{"type": "style", "val": "sp_sao_laminas"}], "epoca": "S3_sao"},
{"nivel": 48, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 48, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 49, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 49, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 50, "premium": false, "diamantes": 100, "cosmeticos": [{"type": "style", "val": "sp_sao_vida"}], "epoca": "S3_sao"},
{"nivel": 50, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "avatar", "val": "sp_sao_estocada"}], "epoca": "S3_sao"},
{"nivel": 51, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 51, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 52, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 52, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 53, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 53, "premium": true, "diamantes": 48, "cosmeticos": [{"type": "style", "val": "sp_sao_estocada"}], "epoca": "S3_sao"},
{"nivel": 54, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 54, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 55, "premium": false, "diamantes": 70, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 55, "premium": true, "diamantes": 140, "cosmeticos": [{"type": "frame", "val": "frame_sao_ilhas"}], "epoca": "S3_sao"},
{"nivel": 56, "premium": false, "diamantes": 19, "cosmeticos": [{"type": "banner", "val": "sp_sao_ilhas", "name": "Ilhas Suspensas"}], "epoca": "S3_sao"},
{"nivel": 56, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 57, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 57, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 58, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 58, "premium": true, "diamantes": 48, "cosmeticos": [{"type": "banner", "val": "sp_sao_lago", "name": "Lago Gelado"}], "epoca": "S3_sao"},
{"nivel": 59, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 59, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 60, "premium": false, "diamantes": 100, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 60, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_sao_gelo"}], "epoca": "S3_sao"},
{"nivel": 61, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 61, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 62, "premium": false, "diamantes": 22, "cosmeticos": [{"type": "frame", "val": "frame_sao_vida"}], "epoca": "S3_sao"},
{"nivel": 62, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 63, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 63, "premium": true, "diamantes": 52, "cosmeticos": [{"type": "avatar", "val": "sp_sao_gelo"}], "epoca": "S3_sao"},
{"nivel": 64, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 64, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 65, "premium": false, "diamantes": 80, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 65, "premium": true, "diamantes": 100, "cosmeticos": [{"type": "style", "val": "sp_sao_gelo"}], "epoca": "S3_sao"},
{"nivel": 66, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 66, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 67, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 67, "premium": true, "diamantes": 52, "cosmeticos": [{"type": "title", "val": "👑 Conquistador do Último Andar"}], "epoca": "S3_sao"},
{"nivel": 68, "premium": false, "diamantes": 22, "cosmeticos": [{"type": "title", "val": "🛡️ Escudo da Guilda"}], "epoca": "S3_sao"},
{"nivel": 68, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 69, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 69, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 70, "premium": false, "diamantes": 120, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 70, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_sao_final"}], "epoca": "S3_sao"},
{"nivel": 71, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 71, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 72, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 72, "premium": true, "diamantes": 56, "cosmeticos": [{"type": "banner", "val": "sp_sao_final", "name": "O Último Andar"}], "epoca": "S3_sao"},
{"nivel": 73, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 73, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 74, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 74, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S3_sao"},
{"nivel": 75, "premium": false, "diamantes": 300, "cosmeticos": [{"type": "title", "val": "🏁 Sobrevivente da Época 3"}], "epoca": "S3_sao"},
{"nivel": 75, "premium": true, "diamantes": 800, "cosmeticos": [{"type": "avatar", "val": "sp_sao_guardiao"}, {"type": "title", "val": "💫 Lenda da Época 3"}, {"type": "frame", "val": "frame_sao_final"}], "epoca": "S3_sao"}
]$sp_recompensas$::jsonb)
on conflict (epoca, nivel, premium) do nothing;

-- ────────────────────────────────────────────────────────────────────
-- [3] TRANSIÇÃO S2 → S3 (decisão de BogaWoga: recomeçam todos no nível 1; quem tem
--     Premium mantém-no; quem tinha recompensas da Época 2 por receber recebe-as)
--     Acontece UMA vez: só corre com a S2_frieren ativa. Depois disso, correr o
--     ficheiro outra vez não copia, não paga e não apaga nada.
--     Se a S2 for reativada à mão, a cópia que já existe faz o ficheiro parar com
--     erro, sem mudar nada (ver «Desfazer» no LEIA-ME.md).
-- ────────────────────────────────────────────────────────────────────
do $$
declare
  j         record;
  r         record;
  c         jsonb;
  v_chaves  text[];
  v_conq    text[];
  v_diam    integer;
begin
  -- O «for update» faz esperar uma segunda corrida ao mesmo tempo; quando chega a vez dela, já não encontra a S2 ativa
  perform 1 from public.catalogo_epocas where id = 'S2_frieren' and ativa for update;
  if not found then
    if exists (select 1 from public.catalogo_epocas where id = 'S3_sao' and ativa) then
      raise notice '14: a S3_sao já está ativa; a transição não se repete.';
      return;
    end if;
    raise exception 'Nem a S2_frieren nem a S3_sao estão ativas: confirma catalogo_epocas antes de continuar.';
  end if;
  if to_regclass('backup.season_pass_antes_s3') is not null then
    raise exception 'A transição já foi feita uma vez (existe backup.season_pass_antes_s3). Nada foi alterado.';
  end if;

  -- Ninguém recebe nem ganha XP a meio (os pedidos do site esperam pelo commit)
  lock table public.season_pass, public.profile_stats, public.profile_cosmetics in share row exclusive mode;

  -- (1) Cópia, sem acesso para o site
  create schema if not exists backup;
  revoke all on schema backup from public, anon, authenticated;
  create table backup.season_pass_antes_s3       as select * from public.season_pass;
  create table backup.profile_stats_antes_s3     as select * from public.profile_stats;
  create table backup.profile_cosmetics_antes_s3 as select * from public.profile_cosmetics;
  -- O que o passo (2) entregou a cada jogador: serve para confirmar e para desfazer
  create table backup.entregas_s3 (user_id uuid primary key, chaves text[] not null, conquistas text[] not null, diamantes integer not null);
  alter table backup.season_pass_antes_s3       enable row level security;
  alter table backup.profile_stats_antes_s3     enable row level security;
  alter table backup.profile_cosmetics_antes_s3 enable row level security;
  alter table backup.entregas_s3                enable row level security;
  revoke all on backup.season_pass_antes_s3, backup.profile_stats_antes_s3, backup.profile_cosmetics_antes_s3, backup.entregas_s3
    from public, anon, authenticated;

  -- (2) Entregar o que faltava receber da S2, com as regras de anigma_sp_receber
  --     (as funções anigma_sp_* leem a época ativa, que aqui ainda é a S2)
  insert into public.season_pass       (user_id) select id from public.profiles on conflict (user_id) do nothing;
  insert into public.profile_stats     (user_id) select id from public.profiles on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) select id from public.profiles on conflict (user_id) do nothing;

  for j in
    select user_id, least(75, coalesce(season_pass_xp, 0) / 200 + 1) as nivel,
           coalesce(season_pass_premium, false) as premium, coalesce(season_claimed_rewards, '[]'::jsonb) as recebidas
      from public.season_pass
  loop
    v_chaves := '{}';
    v_conq   := '{}';
    v_diam   := 0;

    for r in
      select n, p, case when p then 'p' else 'f' end || n as chave
        from generate_series(1, j.nivel) as n cross join (values (false), (true)) as v(p)
       where j.premium or not p
       order by n, p
    loop
      continue when j.recebidas ? r.chave;
      -- «f01» registado vale como f1, como no 13 (níveis 1 a 9)
      continue when j.recebidas ? (left(r.chave, 1) || lpad(r.n::text, 2, '0'));
      v_chaves := v_chaves || r.chave;
      v_diam   := v_diam + public.anigma_sp_diamantes(r.n, r.p);
      for c in select * from jsonb_array_elements(public.anigma_sp_cosmeticos(r.n, r.p)) loop
        perform public.anigma_cosmetico_juntar(
          j.user_id, c ->> 'coluna', c -> 'valor',
          case when c ->> 'coluna' = 'unlocked_banners' then jsonb_build_object('url', c -> 'valor' ->> 'url') end);
      end loop;
    end loop;

    -- Conquistas do nível do passe (sp_nivel_10, sp_completo): leem o XP, que vai a 0.
    -- Quem já as cumpre e não as reclamou recebe-as aqui, como em anigma_reclamar_conquista.
    for r in
      select a.id, a.diamantes, a.titulo
        from public.catalogo_conquistas a
        join public.profile_cosmetics pc on pc.user_id = j.user_id
       where a.condicao = 'sp_nivel' and a.disponivel and j.nivel >= a.alvo
         and not coalesce(pc.unlocked_achievements ? a.id, false)
       order by a.ordem
    loop
      insert into public.achievement_claims (user_id, conquista, diamantes) values (j.user_id, r.id, r.diamantes)
      on conflict (user_id, conquista) do nothing;
      continue when not found;
      v_conq := v_conq || r.id;
      v_diam := v_diam + r.diamantes;
      perform public.anigma_cosmetico_juntar(j.user_id, 'unlocked_achievements', to_jsonb(r.id));
      if r.titulo is not null then
        perform public.anigma_cosmetico_juntar(j.user_id, 'unlocked_titles', to_jsonb(r.titulo));
      end if;
    end loop;

    update public.profile_stats set diamantes = coalesce(diamantes, 0) + v_diam where user_id = j.user_id;
    insert into backup.entregas_s3 (user_id, chaves, conquistas, diamantes) values (j.user_id, v_chaves, v_conq, v_diam);
  end loop;

  -- (3) Todos no nível 1, sem recompensas recebidas. O season_pass_premium não muda.
  update public.season_pass set season_pass_xp = 0, season_pass_level = 1, season_claimed_rewards = '[]'::jsonb;

  -- (4) Troca de época (primeiro desativa: só pode haver uma ativa)
  update public.catalogo_epocas set ativa = false where id = 'S2_frieren';
  update public.catalogo_epocas set ativa = true  where id = 'S3_sao';
end $$;

commit;
