-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 07_catalogo.sql
-- Uma só fonte de verdade para o catálogo: época, loja (preços, caixas,
-- boosters, Premium), recompensas do Season Pass, XP por fonte e conquistas.
-- As funções do servidor e o site passam a ler daqui; mudar um preço ou uma
-- recompensa é mudar uma linha (ver LEIA-ME.md, «Catálogo»).
--
-- Aplicar à mão no SQL Editor do Supabase, DEPOIS do 04 e ANTES de publicar
-- o JS que lê o catálogo (sem o 07, a loja, o Season Pass e as conquistas
-- do site novo não têm dados).
-- Idempotente: as tabelas só são criadas se não existirem e as linhas só são
-- inseridas se faltarem (on conflict do nothing), por isso correr outra vez
-- NÃO apaga alterações feitas às linhas. As funções são recriadas.
-- Se voltares a correr o 01 ou o 04, corre o 07 a seguir (eles repõem as
-- versões antigas das funções, com os valores escritos no código).
-- É uma transação.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] Tabelas (leitura pública; o site não escreve)
-- ────────────────────────────────────────────────────────────────────

-- Época do Season Pass. Só uma linha com ativa = true.
-- A época termina no fim do dia «fim» (UTC).
create table if not exists public.catalogo_epocas (
  id     text primary key,
  numero integer not null check (numero > 0),
  nome   text not null,
  fim    date not null,
  ativa  boolean not null default false
);
create unique index if not exists catalogo_epocas_uma_ativa on public.catalogo_epocas (ativa) where ativa;

-- Itens da loja. tipo e dados:
--   tema         dados = {"tema": "<id do tema no Tema.js>"}
--   caixa_avatar / caixa_nome   prémios em catalogo_caixas
--   booster      dados = {"mult": 2, "horas": 1}
--   sp_premium   dados = {"preco_eur": 1.99}  (o preço em € é só para mostrar)
create table if not exists public.catalogo_loja (
  item      text primary key,
  tipo      text not null check (tipo in ('tema', 'caixa_avatar', 'caixa_nome', 'booster', 'sp_premium')),
  preco     integer not null check (preco >= 0),
  titulo    text,
  descricao text,
  dados     jsonb not null default '{}'::jsonb,
  ordem     integer not null default 0,
  ativo     boolean not null default true
);

-- Prémios das caixas, por raridade. «ate» = limite acumulado de 0 a 100:
-- sai a primeira raridade (por «ate») com sorteio < ate. Ex.: 60, 90, 99, 100
-- = 60 %, 30 %, 9 %, 1 %. reembolso = diamantes devolvidos se o prémio já for teu.
create table if not exists public.catalogo_caixas (
  caixa     text not null references public.catalogo_loja (item) on update cascade on delete cascade,
  raridade  text not null,
  ordem     integer not null default 0,
  ate       numeric not null check (ate > 0 and ate <= 100),
  reembolso integer not null default 0 check (reembolso >= 0),
  premios   jsonb not null default '[]'::jsonb check (jsonb_typeof(premios) = 'array'),
  primary key (caixa, raridade)
);

-- Recompensas do Season Pass por nível (grátis e premium) de cada época.
-- cosmeticos = lista de {"type": title|style|frame|avatar|banner, "val": ..., "name": ...}
-- (name só nos banners).
create table if not exists public.catalogo_sp_recompensas (
  epoca      text not null references public.catalogo_epocas (id) on update cascade on delete cascade,
  nivel      integer not null check (nivel between 1 and 75),
  premium    boolean not null,
  diamantes  integer not null default 0 check (diamantes >= 0),
  cosmeticos jsonb not null default '[]'::jsonb check (jsonb_typeof(cosmeticos) = 'array'),
  primary key (epoca, nivel, premium)
);

-- XP base do Season Pass por fonte (× booster × 1,15 se Premium; teto 600/dia).
create table if not exists public.catalogo_sp_xp (
  fonte text primary key,
  xp    integer not null check (xp >= 0)
);

-- Conquistas. condicao + alvo = o que o servidor confirma antes de pagar:
--   nivel, pontos, diamantes, avatares, estilos, sp_nivel  → colunas protegidas
--   dias_seguidos, jogos_db, jogos_jjk, jogos_ds, pontos_db_total,
--   acertos_1a, max_erros, dias_maratona                   → game_claims (anigma_conquistas_dados)
--   ranking, semanal                                        → ainda sem dados (disponivel = false)
-- Tudo «>= alvo», menos ranking/semanal («<= alvo», posição).
create table if not exists public.catalogo_conquistas (
  id         text primary key,
  nome       text not null,
  descricao  text not null,
  icone      text,
  raridade   text not null check (raridade in ('bronze', 'prata', 'ouro', 'diamante', 'lendario')),
  diamantes  integer not null default 0 check (diamantes >= 0),
  titulo     text,
  condicao   text not null check (condicao in ('nivel', 'pontos', 'diamantes', 'avatares', 'estilos', 'sp_nivel',
               'dias_seguidos', 'jogos_db', 'jogos_jjk', 'jogos_ds', 'pontos_db_total', 'acertos_1a', 'max_erros',
               'dias_maratona', 'ranking', 'semanal')),
  alvo       integer not null,
  disponivel boolean not null default true,
  oculta     boolean not null default false,
  ordem      integer not null default 0
);

-- RLS: toda a gente lê; ninguém escreve pelo site (só o SQL Editor / service role)
do $$
declare t text;
begin
  foreach t in array array['catalogo_epocas', 'catalogo_loja', 'catalogo_caixas',
                           'catalogo_sp_recompensas', 'catalogo_sp_xp', 'catalogo_conquistas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_publico', t);
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_select_publico', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to anon, authenticated', t);
  end loop;
end $$;

-- ────────────────────────────────────────────────────────────────────
-- [2] Valores de hoje (iguais aos que estavam escritos no código).
--     on conflict do nothing: correr outra vez não desfaz alterações.
--     O teste tests/catalogo.test.js confirma que estes blocos batem
--     certo com os valores antigos (tests/auxiliares/catalogo_antigo.json).
-- ────────────────────────────────────────────────────────────────────
insert into public.catalogo_epocas
select * from jsonb_populate_recordset(null::public.catalogo_epocas, $epocas$[
{"id": "S2_frieren", "numero": 2, "nome": "Frieren", "fim": "2027-03-31", "ativa": true}
]$epocas$::jsonb)
on conflict (id) do nothing;

insert into public.catalogo_loja
select * from jsonb_populate_recordset(null::public.catalogo_loja, $loja$[
{"item": "tema_bleach", "tipo": "tema", "preco": 5000, "titulo": "Tema Bleach", "descricao": null, "dados": {"tema": "bleach"}, "ordem": 10, "ativo": true},
{"item": "tema_aot", "tipo": "tema", "preco": 8000, "titulo": "Tema Attack on Titan", "descricao": null, "dados": {"tema": "aot"}, "ordem": 20, "ativo": true},
{"item": "tema_jjk", "tipo": "tema", "preco": 12000, "titulo": "Tema JJK", "descricao": null, "dados": {"tema": "jjk"}, "ordem": 30, "ativo": true},
{"item": "tema_dragonball", "tipo": "tema", "preco": 15000, "titulo": "Tema Dragon Ball", "descricao": null, "dados": {"tema": "dragonball"}, "ordem": 40, "ativo": true},
{"item": "tema_demonslayer", "tipo": "tema", "preco": 18000, "titulo": "Tema Demon Slayer", "descricao": null, "dados": {"tema": "demonslayer"}, "ordem": 50, "ativo": true},
{"item": "tema_sailormoon", "tipo": "tema", "preco": 22000, "titulo": "Tema Sailor Moon", "descricao": null, "dados": {"tema": "sailormoon"}, "ordem": 60, "ativo": true},
{"item": "tema_chainsawman", "tipo": "tema", "preco": 25000, "titulo": "Tema Chainsaw Man", "descricao": null, "dados": {"tema": "chainsawman"}, "ordem": 70, "ativo": true},
{"item": "caixa_avatar_1", "tipo": "caixa_avatar", "preco": 1000, "titulo": "Caixa de Avatar", "descricao": "Avatar aleatório para o teu perfil.", "dados": {}, "ordem": 80, "ativo": true},
{"item": "caixa_nome_1", "tipo": "caixa_nome", "preco": 650, "titulo": "Caixa de Estilo", "descricao": "Estilo de nome aleatório para o teu perfil.", "dados": {}, "ordem": 90, "ativo": true},
{"item": "booster_xp_2x_1h", "tipo": "booster", "preco": 300, "titulo": "Booster 2× XP", "descricao": "Dobra o XP do Season Pass durante 1 hora.", "dados": {"mult": 2, "horas": 1}, "ordem": 100, "ativo": true},
{"item": "booster_xp_15x_24h", "tipo": "booster", "preco": 1500, "titulo": "Booster 1,5× XP", "descricao": "+50% de XP do Season Pass durante 24 horas.", "dados": {"mult": 1.5, "horas": 24}, "ordem": 110, "ativo": true},
{"item": "sp_premium", "tipo": "sp_premium", "preco": 30000, "titulo": "Season Pass Premium", "descricao": "Recompensas premium da época e +15% de XP.", "dados": {"preco_eur": 1.99}, "ordem": 120, "ativo": true}
]$loja$::jsonb)
on conflict (item) do nothing;

insert into public.catalogo_caixas
select * from jsonb_populate_recordset(null::public.catalogo_caixas, $caixas$[
{"caixa": "caixa_avatar_1", "raridade": "easy", "ordem": 1, "ate": 60, "reembolso": 15, "premios": ["https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/bulma.webp"]},
{"caixa": "caixa_avatar_1", "raridade": "medium", "ordem": 2, "ate": 90, "reembolso": 25, "premios": ["https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/naruto.webp"]},
{"caixa": "caixa_avatar_1", "raridade": "hard", "ordem": 3, "ate": 99, "reembolso": 40, "premios": ["https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/benimaru.webp"]},
{"caixa": "caixa_avatar_1", "raridade": "impossible", "ordem": 4, "ate": 100, "reembolso": 75, "premios": ["https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/rengoku.webp"]},
{"caixa": "caixa_nome_1", "raridade": "comum", "ordem": 1, "ate": 60, "reembolso": 10, "premios": ["branco", "vermelho", "azul", "verde", "roxo", "laranja", "amarelo", "crimson"]},
{"caixa": "caixa_nome_1", "raridade": "raro", "ordem": 2, "ate": 85, "reembolso": 25, "premios": ["kira", "ice", "sand", "sage", "ocean_blue", "sunset", "titan", "cosmos", "forest"]},
{"caixa": "caixa_nome_1", "raridade": "epico", "ordem": 3, "ate": 98, "reembolso": 40, "premios": ["thunder", "sharingan", "void_eye", "demon_moon", "pink_devil", "glitch", "galaxy"]},
{"caixa": "caixa_nome_1", "raridade": "lendario", "ordem": 4, "ate": 100, "reembolso": 75, "premios": ["gold_king", "rainbow", "ryomen"]}
]$caixas$::jsonb)
on conflict (caixa, raridade) do nothing;

insert into public.catalogo_sp_recompensas
select * from jsonb_populate_recordset(null::public.catalogo_sp_recompensas, $sp_recompensas$[
{"nivel": 1, "premium": false, "diamantes": 20, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 1, "premium": true, "diamantes": 60, "cosmeticos": [{"type": "title", "val": "✨ Aprendiz de Magia"}], "epoca": "S2_frieren"},
{"nivel": 2, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 2, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 3, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 3, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 4, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 4, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 5, "premium": false, "diamantes": 25, "cosmeticos": [{"type": "banner", "val": "sp_frieren_banner", "name": "Banner Época 2"}], "epoca": "S2_frieren"},
{"nivel": 5, "premium": true, "diamantes": 80, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 6, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 6, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 7, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 7, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 8, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 8, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 9, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 9, "premium": true, "diamantes": 28, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 10, "premium": false, "diamantes": 40, "cosmeticos": [{"type": "title", "val": "🌿 Viajante"}], "epoca": "S2_frieren"},
{"nivel": 10, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_runico"}], "epoca": "S2_frieren"},
{"nivel": 11, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 11, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 12, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 12, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 13, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 13, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 14, "premium": false, "diamantes": 10, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 14, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 15, "premium": false, "diamantes": 30, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 15, "premium": true, "diamantes": 80, "cosmeticos": [{"type": "title", "val": "❄️ Mago Glacial"}], "epoca": "S2_frieren"},
{"nivel": 16, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 16, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 17, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 17, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 18, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 18, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 19, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 19, "premium": true, "diamantes": 32, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 20, "premium": false, "diamantes": 50, "cosmeticos": [{"type": "title", "val": "⚔️ Caçador de Demónios"}], "epoca": "S2_frieren"},
{"nivel": 20, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_runico"}], "epoca": "S2_frieren"},
{"nivel": 21, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 21, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 22, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 22, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 23, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 23, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 24, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 24, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 25, "premium": false, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 25, "premium": true, "diamantes": 60, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_young"}], "epoca": "S2_frieren"},
{"nivel": 26, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 26, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 27, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 27, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 28, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 28, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 29, "premium": false, "diamantes": 13, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 29, "premium": true, "diamantes": 36, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 30, "premium": false, "diamantes": 60, "cosmeticos": [{"type": "title", "val": "🌙 Sábio da Magia"}], "epoca": "S2_frieren"},
{"nivel": 30, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_glacial"}], "epoca": "S2_frieren"},
{"nivel": 31, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 31, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 32, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 32, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 33, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 33, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 34, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 34, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 35, "premium": false, "diamantes": 50, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 35, "premium": true, "diamantes": 100, "cosmeticos": [{"type": "title", "val": "🌟 Élfico Imortal"}], "epoca": "S2_frieren"},
{"nivel": 36, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 36, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 37, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 37, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 38, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 38, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 39, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 39, "premium": true, "diamantes": 40, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 40, "premium": false, "diamantes": 80, "cosmeticos": [{"type": "title", "val": "💜 Discípulo de Frieren"}], "epoca": "S2_frieren"},
{"nivel": 40, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_glacial"}], "epoca": "S2_frieren"},
{"nivel": 41, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 41, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 42, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 42, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 43, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 43, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 44, "premium": false, "diamantes": 16, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 44, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 45, "premium": false, "diamantes": 60, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 45, "premium": true, "diamantes": 80, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_adult"}], "epoca": "S2_frieren"},
{"nivel": 46, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 46, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 47, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 47, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 48, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 48, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 49, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 49, "premium": true, "diamantes": 44, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 50, "premium": false, "diamantes": 100, "cosmeticos": [{"type": "title", "val": "⚡ Mago de Classe S"}], "epoca": "S2_frieren"},
{"nivel": 50, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_frieren_aurora"}], "epoca": "S2_frieren"},
{"nivel": 51, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 51, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 52, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 52, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 53, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 53, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 54, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 54, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 55, "premium": false, "diamantes": 70, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 55, "premium": true, "diamantes": 140, "cosmeticos": [{"type": "title", "val": "🔮 Arquimago Élfico"}], "epoca": "S2_frieren"},
{"nivel": 56, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 56, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 57, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 57, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 58, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 58, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 59, "premium": false, "diamantes": 19, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 59, "premium": true, "diamantes": 48, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 60, "premium": false, "diamantes": 100, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 60, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_eterno"}], "epoca": "S2_frieren"},
{"nivel": 61, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 61, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 62, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 62, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 63, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 63, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 64, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 64, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 65, "premium": false, "diamantes": 80, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 65, "premium": true, "diamantes": 100, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_staff"}], "epoca": "S2_frieren"},
{"nivel": 66, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 66, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 67, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 67, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 68, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 68, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 69, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 69, "premium": true, "diamantes": 52, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 70, "premium": false, "diamantes": 120, "cosmeticos": [{"type": "title", "val": "🌌 Além do Tempo"}], "epoca": "S2_frieren"},
{"nivel": 70, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_transcendente"}], "epoca": "S2_frieren"},
{"nivel": 71, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 71, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 72, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 72, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 73, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 73, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 74, "premium": false, "diamantes": 22, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 74, "premium": true, "diamantes": 56, "cosmeticos": [], "epoca": "S2_frieren"},
{"nivel": 75, "premium": false, "diamantes": 300, "cosmeticos": [{"type": "title", "val": "🏁 Sobrevivente da Época 2"}], "epoca": "S2_frieren"},
{"nivel": 75, "premium": true, "diamantes": 800, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_final"}, {"type": "title", "val": "💫 Lenda da Época 2"}, {"type": "frame", "val": "frame_divino_frieren"}], "epoca": "S2_frieren"}
]$sp_recompensas$::jsonb)
on conflict (epoca, nivel, premium) do nothing;

insert into public.catalogo_sp_xp
select * from jsonb_populate_recordset(null::public.catalogo_sp_xp, $sp_xp$[
{"fonte": "jogar", "xp": 2},
{"fonte": "acertar", "xp": 15},
{"fonte": "acertar_top3", "xp": 35},
{"fonte": "primeira_tent", "xp": 80},
{"fonte": "streak", "xp": 8},
{"fonte": "conquista", "xp": 20}
]$sp_xp$::jsonb)
on conflict (fonte) do nothing;

insert into public.catalogo_conquistas
select * from jsonb_populate_recordset(null::public.catalogo_conquistas, $conquistas$[
{"id": "nivel_5", "nome": "Pupilo", "descricao": "Alcança o nível 5. O treino começa.", "icone": "📘", "raridade": "bronze", "diamantes": 30, "titulo": null, "condicao": "nivel", "alvo": 5, "disponivel": true, "oculta": false, "ordem": 10},
{"id": "nivel_15", "nome": "Ninja Genin", "descricao": "Alcança o nível 15. Passaste no exame Chūnin.", "icone": "🥷", "raridade": "bronze", "diamantes": 75, "titulo": null, "condicao": "nivel", "alvo": 15, "disponivel": true, "oculta": false, "ordem": 20},
{"id": "nivel_30", "nome": "Capitão da Soul Society", "descricao": "Alcança o nível 30. A Soul Society aceita-te.", "icone": "⚔️", "raridade": "prata", "diamantes": 150, "titulo": "Capitão", "condicao": "nivel", "alvo": 30, "disponivel": true, "oculta": false, "ordem": 30},
{"id": "nivel_50", "nome": "Guerreiro Z", "descricao": "Alcança o nível 50. O teu ki transborda.", "icone": "💥", "raridade": "ouro", "diamantes": 400, "titulo": "Guerreiro Z", "condicao": "nivel", "alvo": 50, "disponivel": true, "oculta": false, "ordem": 40},
{"id": "nivel_75", "nome": "Hashira", "descricao": "Alcança o nível 75. Apenas 9 em todo o Japão.", "icone": "🗡️", "raridade": "diamante", "diamantes": 800, "titulo": "Hashira", "condicao": "nivel", "alvo": 75, "disponivel": true, "oculta": false, "ordem": 50},
{"id": "nivel_100", "nome": "Rei dos Piratas", "descricao": "Alcança o nível 100. Conquistaste o mundo.", "icone": "👑", "raridade": "lendario", "diamantes": 2000, "titulo": "Rei dos Piratas", "condicao": "nivel", "alvo": 100, "disponivel": true, "oculta": false, "ordem": 60},
{"id": "pontos_5k", "nome": "Iniciante Determinado", "descricao": "Acumula 5.000 pontos totais.", "icone": "⭐", "raridade": "bronze", "diamantes": 50, "titulo": null, "condicao": "pontos", "alvo": 5000, "disponivel": true, "oculta": false, "ordem": 70},
{"id": "pontos_25k", "nome": "Veterano do Campo de Batalha", "descricao": "Acumula 25.000 pontos. Sobreviveste a muitos combates.", "icone": "🌟", "raridade": "prata", "diamantes": 150, "titulo": "Veterano", "condicao": "pontos", "alvo": 25000, "disponivel": true, "oculta": false, "ordem": 80},
{"id": "pontos_100k", "nome": "Lendário", "descricao": "Acumula 100.000 pontos. O teu nome ficará na história.", "icone": "🏅", "raridade": "ouro", "diamantes": 600, "titulo": "Lendário", "condicao": "pontos", "alvo": 100000, "disponivel": true, "oculta": false, "ordem": 90},
{"id": "pontos_500k", "nome": "Ultra Instinto", "descricao": "Acumula 500.000 pontos. Transcendeste os teus limites.", "icone": "✨", "raridade": "lendario", "diamantes": 3000, "titulo": "Ultra Instinto", "condicao": "pontos", "alvo": 500000, "disponivel": true, "oculta": false, "ordem": 100},
{"id": "streak_7", "nome": "Semana de Treino", "descricao": "Joga 7 dias seguidos. A disciplina começa aqui.", "icone": "🔥", "raridade": "bronze", "diamantes": 100, "titulo": null, "condicao": "dias_seguidos", "alvo": 7, "disponivel": true, "oculta": false, "ordem": 110},
{"id": "streak_30", "nome": "Modo de Treinamento Duro", "descricao": "Joga 30 dias seguidos. Rock Lee treinaria orgulhoso.", "icone": "💪", "raridade": "prata", "diamantes": 350, "titulo": "Discípulo", "condicao": "dias_seguidos", "alvo": 30, "disponivel": true, "oculta": false, "ordem": 120},
{"id": "streak_100", "nome": "Asceta", "descricao": "Joga 100 dias seguidos. Dedicação sobre-humana.", "icone": "🧘", "raridade": "ouro", "diamantes": 1200, "titulo": "Asceta", "condicao": "dias_seguidos", "alvo": 100, "disponivel": true, "oculta": false, "ordem": 130},
{"id": "streak_365", "nome": "Imortal", "descricao": "Joga 365 dias seguidos. Um ano inteiro. Impossível?", "icone": "♾️", "raridade": "lendario", "diamantes": 10000, "titulo": "Imortal", "condicao": "dias_seguidos", "alvo": 365, "disponivel": true, "oculta": false, "ordem": 140},
{"id": "db_50", "nome": "Estudante de Kame House", "descricao": "Joga Dragon Ball 50 vezes.", "icone": "🐢", "raridade": "bronze", "diamantes": 75, "titulo": null, "condicao": "jogos_db", "alvo": 50, "disponivel": true, "oculta": false, "ordem": 150},
{"id": "db_200", "nome": "Saiyajin de Elite", "descricao": "Joga Dragon Ball 200 vezes. O teu poder de combate é real.", "icone": "🔵", "raridade": "prata", "diamantes": 250, "titulo": "Saiyajin de Elite", "condicao": "jogos_db", "alvo": 200, "disponivel": true, "oculta": false, "ordem": 160},
{"id": "db_500", "nome": "Filho do Kakaroto", "descricao": "Joga Dragon Ball 500 vezes. Tornaste-te a lenda.", "icone": "💫", "raridade": "ouro", "diamantes": 700, "titulo": "Super Saiyajin", "condicao": "jogos_db", "alvo": 500, "disponivel": true, "oculta": false, "ordem": 170},
{"id": "db_pontos_50k", "nome": "Torneio das Artes Marciais", "descricao": "Acumula 50.000 pontos no modo Dragon Ball.", "icone": "🏆", "raridade": "ouro", "diamantes": 500, "titulo": null, "condicao": "pontos_db_total", "alvo": 50000, "disponivel": true, "oculta": false, "ordem": 180},
{"id": "jjk_50", "nome": "Estudante de Jujutsu", "descricao": "Joga JJK 50 vezes. A Escola Superior aceita-te.", "icone": "🟣", "raridade": "bronze", "diamantes": 75, "titulo": null, "condicao": "jogos_jjk", "alvo": 50, "disponivel": true, "oculta": false, "ordem": 190},
{"id": "jjk_200", "nome": "Feiticeiro de Grau 2", "descricao": "Joga JJK 200 vezes. As maldições temem-te.", "icone": "🗡️", "raridade": "prata", "diamantes": 250, "titulo": "Feiticeiro", "condicao": "jogos_jjk", "alvo": 200, "disponivel": true, "oculta": false, "ordem": 200},
{"id": "jjk_500", "nome": "Grau Especial", "descricao": "Joga JJK 500 vezes. Apenas 4 no mundo inteiro.", "icone": "☄️", "raridade": "ouro", "diamantes": 700, "titulo": "Grau Especial", "condicao": "jogos_jjk", "alvo": 500, "disponivel": true, "oculta": false, "ordem": 210},
{"id": "avatar_10", "nome": "Colecionador Casual", "descricao": "Desbloqueia 10 avatares diferentes.", "icone": "🖼️", "raridade": "bronze", "diamantes": 100, "titulo": null, "condicao": "avatares", "alvo": 10, "disponivel": true, "oculta": false, "ordem": 220},
{"id": "avatar_25", "nome": "Colecionador Dedicado", "descricao": "Desbloqueia 25 avatares.", "icone": "🎨", "raridade": "prata", "diamantes": 300, "titulo": "Colecionador", "condicao": "avatares", "alvo": 25, "disponivel": true, "oculta": false, "ordem": 230},
{"id": "avatar_50", "nome": "Museu de Anime", "descricao": "Desbloqueia 50 avatares. Uma obra de arte.", "icone": "🏛️", "raridade": "ouro", "diamantes": 800, "titulo": "Curador", "condicao": "avatares", "alvo": 50, "disponivel": true, "oculta": false, "ordem": 240},
{"id": "estilos_5", "nome": "Estilista Ninja", "descricao": "Desbloqueia 5 estilos de nome.", "icone": "✍️", "raridade": "bronze", "diamantes": 60, "titulo": null, "condicao": "estilos", "alvo": 5, "disponivel": true, "oculta": false, "ordem": 250},
{"id": "estilos_15", "nome": "Mestre da Caligrafia", "descricao": "Desbloqueia 15 estilos de nome.", "icone": "🖌️", "raridade": "prata", "diamantes": 200, "titulo": "Calígrafo", "condicao": "estilos", "alvo": 15, "disponivel": true, "oculta": false, "ordem": 260},
{"id": "diamantes_500", "nome": "Caçador de Recompensas", "descricao": "Acumula 500 💎 em simultâneo.", "icone": "💎", "raridade": "bronze", "diamantes": 0, "titulo": null, "condicao": "diamantes", "alvo": 500, "disponivel": true, "oculta": false, "ordem": 270},
{"id": "diamantes_5000", "nome": "Mercador do Mar", "descricao": "Acumula 5.000 💎 em simultâneo. O Barão de Berry aprovaria.", "icone": "💰", "raridade": "prata", "diamantes": 0, "titulo": "Mercador", "condicao": "diamantes", "alvo": 5000, "disponivel": true, "oculta": false, "ordem": 280},
{"id": "diamantes_25000", "nome": "Shinigami Abastado", "descricao": "Acumula 25.000 💎 em simultâneo.", "icone": "🌕", "raridade": "ouro", "diamantes": 0, "titulo": "Abastado", "condicao": "diamantes", "alvo": 25000, "disponivel": true, "oculta": false, "ordem": 290},
{"id": "top_100", "nome": "No Radar", "descricao": "Entra no Top 100 do ranking geral.", "icone": "📡", "raridade": "prata", "diamantes": 200, "titulo": null, "condicao": "ranking", "alvo": 100, "disponivel": false, "oculta": false, "ordem": 300},
{"id": "top_10", "nome": "Predador do Ranking", "descricao": "Entra no Top 10 do ranking geral.", "icone": "🎯", "raridade": "ouro", "diamantes": 600, "titulo": "Predador", "condicao": "ranking", "alvo": 10, "disponivel": false, "oculta": false, "ordem": 310},
{"id": "top_1", "nome": "O Mais Forte", "descricao": "Chega ao 1.º lugar do ranking. Um e único.", "icone": "🥇", "raridade": "lendario", "diamantes": 2500, "titulo": "O Mais Forte", "condicao": "ranking", "alvo": 1, "disponivel": false, "oculta": false, "ordem": 320},
{"id": "sp_nivel_10", "nome": "Explorador da Época", "descricao": "Alcança o nível 10 no Season Pass.", "icone": "🎫", "raridade": "bronze", "diamantes": 100, "titulo": null, "condicao": "sp_nivel", "alvo": 10, "disponivel": true, "oculta": false, "ordem": 330},
{"id": "sp_completo", "nome": "Mestre da Época", "descricao": "Completa o Season Pass inteiro.", "icone": "🏁", "raridade": "ouro", "diamantes": 1000, "titulo": "Mestre da Época", "condicao": "sp_nivel", "alvo": 50, "disponivel": true, "oculta": false, "ordem": 340},
{"id": "sniper", "nome": "🎯 Sniper", "descricao": "Acerta o personagem na primeira tentativa.", "icone": "🎯", "raridade": "diamante", "diamantes": 500, "titulo": "Sniper", "condicao": "acertos_1a", "alvo": 1, "disponivel": true, "oculta": true, "ordem": 350},
{"id": "noob", "nome": "🤡 Noob Perfeito", "descricao": "Dá 10 palpites errados no mesmo jogo.", "icone": "🤡", "raridade": "bronze", "diamantes": 20, "titulo": null, "condicao": "max_erros", "alvo": 10, "disponivel": true, "oculta": true, "ordem": 360},
{"id": "maratonista", "nome": "🏃 Maratonista", "descricao": "Acerta em dois jogos diferentes no mesmo dia, 7 dias seguidos.", "icone": "🏃", "raridade": "diamante", "diamantes": 400, "titulo": "Maratonista", "condicao": "dias_maratona", "alvo": 7, "disponivel": true, "oculta": true, "ordem": 370},
{"id": "semanal_top3", "nome": "🥉 Pódio Semanal", "descricao": "Termina no Top 3 do ranking semanal.", "icone": "🥉", "raridade": "diamante", "diamantes": 600, "titulo": "Pódio", "condicao": "semanal", "alvo": 3, "disponivel": false, "oculta": true, "ordem": 380},
{"id": "semanal_1", "nome": "🥇 Campeão Semanal", "descricao": "Termina em 1.º lugar no ranking semanal.", "icone": "🥇", "raridade": "lendario", "diamantes": 1500, "titulo": "Campeão Semanal", "condicao": "semanal", "alvo": 1, "disponivel": false, "oculta": true, "ordem": 390}
]$conquistas$::jsonb)
on conflict (id) do nothing;

-- ────────────────────────────────────────────────────────────────────
-- [3] anigma_catalogo(): o catálogo inteiro num só pedido (o site guarda-o
--     na sessão do browser). Só a época ativa e os itens ativos.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_catalogo()
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'epoca', (select jsonb_build_object('id', e.id, 'numero', e.numero, 'nome', e.nome, 'fim', e.fim)
                from public.catalogo_epocas e where e.ativa limit 1),
    'loja', coalesce((select jsonb_agg(jsonb_build_object(
                'item', l.item, 'tipo', l.tipo, 'preco', l.preco, 'titulo', l.titulo,
                'descricao', l.descricao, 'dados', l.dados) order by l.ordem, l.item)
              from public.catalogo_loja l where l.ativo), '[]'::jsonb),
    'caixas', coalesce((select jsonb_agg(jsonb_build_object(
                'caixa', c.caixa, 'raridade', c.raridade, 'ate', c.ate, 'reembolso', c.reembolso,
                'premios', c.premios) order by c.caixa, c.ate)
              from public.catalogo_caixas c), '[]'::jsonb),
    'sp_recompensas', coalesce((select jsonb_agg(jsonb_build_object(
                'nivel', r.nivel, 'premium', r.premium, 'diamantes', r.diamantes,
                'cosmeticos', r.cosmeticos) order by r.nivel, r.premium)
              from public.catalogo_sp_recompensas r
              join public.catalogo_epocas e on e.id = r.epoca and e.ativa), '[]'::jsonb),
    'sp_xp', coalesce((select jsonb_object_agg(x.fonte, x.xp) from public.catalogo_sp_xp x), '{}'::jsonb),
    'conquistas', coalesce((select jsonb_agg(jsonb_build_object(
                'id', c.id, 'nome', c.nome, 'descricao', c.descricao, 'icone', c.icone,
                'raridade', c.raridade, 'diamantes', c.diamantes, 'titulo', c.titulo,
                'condicao', c.condicao, 'alvo', c.alvo, 'disponivel', c.disponivel,
                'oculta', c.oculta) order by c.ordem, c.id)
              from public.catalogo_conquistas c), '[]'::jsonb)
  );
$$;

-- ────────────────────────────────────────────────────────────────────
-- [4] Fim da época: lido da época ativa (antes: data escrita no 01).
--     Sem época ativa, conta como terminada.
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_sp_terminou()
returns boolean
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce((
    select now() > (e.fim::timestamp + interval '23:59:59') at time zone 'utc'
      from public.catalogo_epocas e where e.ativa limit 1), true);
$$;

-- ────────────────────────────────────────────────────────────────────
-- [5] Recompensas do Season Pass (usadas por anigma_sp_receber, que não muda)
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_sp_diamantes(p_nivel integer, p_premium boolean)
returns integer
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce((
    select r.diamantes
      from public.catalogo_sp_recompensas r
      join public.catalogo_epocas e on e.id = r.epoca and e.ativa
     where r.nivel = p_nivel and r.premium = p_premium), 0);
$$;

-- Lista de {coluna, valor} (banners: valor = {url, name}), como antes.
create or replace function public.anigma_sp_cosmeticos(p_nivel integer, p_premium boolean)
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'coluna', case x.c ->> 'type'
                       when 'title'  then 'unlocked_titles'
                       when 'style'  then 'unlocked_name_styles'
                       when 'frame'  then 'unlocked_frames'
                       when 'avatar' then 'unlocked_avatars'
                       when 'banner' then 'unlocked_banners' end,
           'valor', case when x.c ->> 'type' = 'banner'
                         then jsonb_build_object('url', x.c ->> 'val', 'name', x.c ->> 'name')
                         else x.c -> 'val' end) order by x.o), '[]'::jsonb)
    from public.catalogo_sp_recompensas r
    join public.catalogo_epocas e on e.id = r.epoca and e.ativa
    cross join lateral jsonb_array_elements(r.cosmeticos) with ordinality as x(c, o)
   where r.nivel = p_nivel and r.premium = p_premium
     and x.c ->> 'type' in ('title', 'style', 'frame', 'avatar', 'banner');
$$;

-- ────────────────────────────────────────────────────────────────────
-- [6] XP do Season Pass: igual ao 04, com o XP base lido de catalogo_sp_xp
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_sp_xp_dar(p_uid uuid, p_fonte text)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_hoje     date := public.anigma_hoje_utc();
  v_base     integer;
  v_boost    numeric := 1;
  v_prem     boolean;
  v_xp       integer;
  v_qtd      integer;
  v_hoje_xp  integer;
  v_teto_dia constant integer := 600;
  v_novo     integer;
begin
  if public.anigma_sp_terminou() then
    return null;
  end if;

  select x.xp into v_base from public.catalogo_sp_xp x where x.fonte = lower(coalesce(p_fonte, ''));
  if v_base is null then
    raise exception 'Fonte de XP desconhecida: %', p_fonte using errcode = '22023';
  end if;

  insert into public.season_pass   (user_id) values (p_uid) on conflict (user_id) do nothing;
  insert into public.profile_stats (user_id) values (p_uid) on conflict (user_id) do nothing;
  insert into public.game_claims (user_id, jogo, dia) values (p_uid, 'sp_xp', v_hoje)
  on conflict (user_id, jogo, dia) do nothing;

  select case when xp_boost_active and xp_boost_expires_at > now()
              then greatest(1, coalesce(xp_boost_multiplier, 1)) else 1 end
    into v_boost from public.profile_stats where user_id = p_uid;

  select coalesce(season_pass_xp, 0), coalesce(season_pass_premium, false)
    into v_xp, v_prem
  from public.season_pass where user_id = p_uid for update;

  select coalesce(pontos, 0) into v_hoje_xp
  from public.game_claims where user_id = p_uid and jogo = 'sp_xp' and dia = v_hoje for update;

  v_qtd := greatest(0, least(
    greatest(1, round(v_base * coalesce(v_boost, 1) * case when v_prem then 1.15 else 1 end)::integer),
    v_teto_dia - v_hoje_xp));

  v_novo := v_xp + v_qtd;
  if v_qtd > 0 then
    update public.game_claims set pontos = pontos + v_qtd
     where user_id = p_uid and jogo = 'sp_xp' and dia = v_hoje;
    update public.season_pass
       set season_pass_xp = v_novo, season_pass_level = least(75, v_novo / 200 + 1)
     where user_id = p_uid;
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
-- [7] anigma_comprar: preços, caixas e boosters lidos do catálogo.
--     Comportamento igual ao do 01 (mesmos erros, mesma resposta).
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_comprar(p_item text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid       uuid := auth.uid();
  v_item      text := lower(coalesce(p_item, ''));
  v_cat       public.catalogo_loja;
  v_preco     integer;
  v_diam      integer;
  v_rand      double precision;
  v_raridade  text;
  v_pool      jsonb;
  v_premio    text;
  v_reemb     integer := 0;
  v_reemb_cx  integer;
  v_repetido  boolean := false;
  v_lista     jsonb;
  v_coluna    text;
  v_mult      numeric;
  v_horas     integer;
  v_base      timestamptz;
  v_expira    timestamptz;
  v_tema      text;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;

  select * into v_cat from public.catalogo_loja l where l.item = v_item and l.ativo;
  if not found then
    raise exception 'Item desconhecido: %', p_item using errcode = '22023';
  end if;
  v_preco := v_cat.preco;

  insert into public.profile_stats     (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.season_pass       (user_id) values (v_uid) on conflict (user_id) do nothing;

  select coalesce(diamantes, 0) into v_diam from public.profile_stats where user_id = v_uid for update;
  if v_diam < v_preco then
    raise exception 'Diamantes insuficientes (tens %, custa %).', v_diam, v_preco using errcode = 'AN002';
  end if;

  -- ── Temas ──
  if v_cat.tipo = 'tema' then
    v_tema := v_cat.dados ->> 'tema';
    if coalesce(v_tema, '') = '' then
      raise exception 'Item sem tema no catálogo: %', p_item using errcode = '22023';
    end if;
    select coalesce(unlocked_themes, '[]'::jsonb) into v_lista
      from public.profile_cosmetics where user_id = v_uid for update;
    if v_lista ? v_tema then
      raise exception 'Já tens este tema.' using errcode = 'AN003';
    end if;
    update public.profile_cosmetics
       set unlocked_themes = v_lista || to_jsonb(v_tema)
     where user_id = v_uid;
    v_premio := v_tema;

  -- ── Caixas (avatar ou estilo de nome) ──
  elsif v_cat.tipo in ('caixa_avatar', 'caixa_nome') then
    v_coluna := case v_cat.tipo when 'caixa_avatar' then 'unlocked_avatars' else 'unlocked_name_styles' end;
    v_rand := random() * 100;
    select c.raridade, c.premios, c.reembolso into v_raridade, v_pool, v_reemb_cx
      from public.catalogo_caixas c
     where c.caixa = v_item and v_rand < c.ate
     order by c.ate
     limit 1;
    if v_raridade is null or coalesce(jsonb_array_length(v_pool), 0) = 0 then
      raise exception 'Caixa sem prémios no catálogo: %', p_item using errcode = '22023';
    end if;
    v_premio := v_pool ->> floor(random() * jsonb_array_length(v_pool))::integer;
    execute format('select coalesce(%I, ''[]''::jsonb) from public.profile_cosmetics where user_id = $1 for update', v_coluna)
      into v_lista using v_uid;
    if v_lista ? v_premio then
      v_repetido := true;
      v_reemb := v_reemb_cx;
    else
      execute format('update public.profile_cosmetics set %I = $1 where user_id = $2', v_coluna)
        using v_lista || to_jsonb(v_premio), v_uid;
    end if;

  -- ── Booster de XP do Season Pass (o tempo acumula; fica o maior multiplicador) ──
  elsif v_cat.tipo = 'booster' then
    v_mult  := (v_cat.dados ->> 'mult')::numeric;
    v_horas := (v_cat.dados ->> 'horas')::integer;
    if v_mult is null or v_horas is null then
      raise exception 'Booster sem mult/horas no catálogo: %', p_item using errcode = '22023';
    end if;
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
  elsif v_cat.tipo = 'sp_premium' then
    if public.anigma_sp_terminou() then
      raise exception 'A época do Season Pass já terminou.' using errcode = 'AN005';
    end if;
    if (select season_pass_premium from public.season_pass where user_id = v_uid) then
      raise exception 'Já tens o Premium.' using errcode = 'AN003';
    end if;
    update public.season_pass set season_pass_premium = true where user_id = v_uid;
    v_premio := v_item;

  else
    raise exception 'Item desconhecido: %', p_item using errcode = '22023';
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
-- [8] anigma_reclamar_conquista: recompensa e condição lidas do catálogo.
--     Provas iguais às do 04. Indisponível ou desconhecida → AN006.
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

-- ────────────────────────────────────────────────────────────────────
-- [9] Permissões
-- ────────────────────────────────────────────────────────────────────
revoke execute on function public.anigma_catalogo() from public;
grant  execute on function public.anigma_catalogo() to anon, authenticated;
-- Helper interno sem execute para o site (como no 04); as outras mantêm as permissões do 01/04
revoke execute on function public.anigma_sp_xp_dar(uuid, text)          from public, anon, authenticated;

commit;

-- Faz o PostgREST ver a função nova sem esperar
notify pgrst, 'reload schema';
