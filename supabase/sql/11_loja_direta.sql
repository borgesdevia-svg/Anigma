-- 11_loja_direta.sql — compra direta (sem sorte): títulos, banners e «loja do dia» (estilos de nome).
-- Aplica-o depois do 07 (e do 08/09), com o site novo já publicado.
--
--   [1] catalogo_loja aceita três tipos novos, todos com dados = {"valor": "<o que se ganha>"}:
--         titulo  valor = o texto do título
--         banner  valor = id do banner em js/features/banners.js (a imagem vem do site)
--         estilo  valor = id do estilo em js/features/estilos-nome.js; só se vende no dia em
--                 que está na loja do dia
--   [2] anigma_loja_dia(): os 4 estilos de hoje. Rodam pela coluna «ordem», 4 por dia (UTC):
--       passam todos antes de repetir. Ligar ou desligar um estilo muda a rotação logo.
--   [3] anigma_comprar: igual à do 07, mais o ramo «Compra direta».
--   [4] As linhas do catálogo (preços incluídos).
--
-- Se voltares a correr o 01, o 04 ou o 07, corre o 11 a seguir (repõem o anigma_comprar antigo).
-- Pode ser corrido mais de uma vez; não desfaz alterações de preço (on conflict do nothing).
-- Erro novo: AN009 = o estilo já não está na loja do dia.

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] Tipos novos
-- ────────────────────────────────────────────────────────────────────
alter table public.catalogo_loja drop constraint if exists catalogo_loja_tipo_check;
alter table public.catalogo_loja add constraint catalogo_loja_tipo_check
  check (tipo in ('tema', 'caixa_avatar', 'caixa_nome', 'booster', 'sp_premium', 'titulo', 'banner', 'estilo'));

-- ────────────────────────────────────────────────────────────────────
-- [2] Loja do dia. «segundos» = quanto falta para mudar (o relógio do jogador não conta).
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_loja_dia()
returns jsonb
language sql
stable
set search_path = public, pg_temp
as $$
  with estilos as (
    select l.item,
           row_number() over (order by l.ordem, l.item) - 1 as pos,
           count(*) over () as total
      from public.catalogo_loja l
     where l.tipo = 'estilo' and l.ativo
  ), hoje as (
    -- distância de cada estilo ao primeiro de hoje, a dar a volta à lista
    select e.item,
           mod(e.pos - mod((public.anigma_hoje_utc() - date '2026-01-01') * 4, e.total) + e.total, e.total) as lugar
      from estilos e
  )
  select jsonb_build_object(
    'dia', public.anigma_hoje_utc(),
    'segundos', ceil(extract(epoch from (public.anigma_hoje_utc() + 1)::timestamp - (now() at time zone 'utc')))::integer,
    'itens', coalesce((select jsonb_agg(h.item order by h.lugar) from hoje h where h.lugar < 4), '[]'::jsonb)
  );
$$;

-- ────────────────────────────────────────────────────────────────────
-- [3] anigma_comprar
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

  -- [11] ── Compra direta: título, banner ou estilo da loja do dia ──
  elsif v_cat.tipo in ('titulo', 'banner', 'estilo') then
    v_premio := v_cat.dados ->> 'valor';
    if coalesce(v_premio, '') = '' then
      raise exception 'Item sem valor no catálogo: %', p_item using errcode = '22023';
    end if;
    if v_cat.tipo = 'estilo' and not ((public.anigma_loja_dia() -> 'itens') ? v_item) then
      raise exception 'Este estilo já não está na loja do dia.' using errcode = 'AN009';
    end if;
    v_raridade := v_cat.dados ->> 'raridade';
    v_coluna := case v_cat.tipo when 'titulo' then 'unlocked_titles'
                                when 'banner' then 'unlocked_banners' else 'unlocked_name_styles' end;
    execute format('select coalesce(%I, ''[]''::jsonb) from public.profile_cosmetics where user_id = $1 for update', v_coluna)
      into v_lista using v_uid;
    if v_lista ? v_premio or v_lista @> jsonb_build_array(jsonb_build_object('url', v_premio)) then
      raise exception 'Já tens este item.' using errcode = 'AN003';
    end if;
    execute format('update public.profile_cosmetics set %I = $1 where user_id = $2', v_coluna)
      using v_lista || jsonb_build_array(case v_cat.tipo
              when 'banner' then jsonb_build_object('url', v_premio, 'name', v_cat.titulo)
              else to_jsonb(v_premio) end), v_uid;
  -- [/11]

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

revoke execute on function public.anigma_comprar(text) from public, anon;
grant  execute on function public.anigma_comprar(text) to authenticated;
revoke execute on function public.anigma_loja_dia() from public;
grant  execute on function public.anigma_loja_dia() to anon, authenticated;

-- ────────────────────────────────────────────────────────────────────
-- [4] Produtos. Nos estilos, a «ordem» mistura as raridades: é a ordem da rotação.
-- ────────────────────────────────────────────────────────────────────
insert into public.catalogo_loja
select * from jsonb_populate_recordset(null::public.catalogo_loja, $loja$[
{"item": "titulo_otaku", "tipo": "titulo", "preco": 1000, "titulo": "Otaku de Serviço", "descricao": "Anime", "dados": {"valor": "Otaku de Serviço"}, "ordem": 200, "ativo": true},
{"item": "titulo_maratona", "tipo": "titulo", "preco": 1000, "titulo": "Só Mais Um Episódio", "descricao": "Anime", "dados": {"valor": "Só Mais Um Episódio"}, "ordem": 201, "ativo": true},
{"item": "titulo_esferas", "tipo": "titulo", "preco": 1500, "titulo": "Guardião das Esferas", "descricao": "Dragon Ball", "dados": {"valor": "Guardião das Esferas"}, "ordem": 202, "ativo": true},
{"item": "titulo_konoha", "tipo": "titulo", "preco": 1500, "titulo": "Ninja de Konoha", "descricao": "Naruto", "dados": {"valor": "Ninja de Konoha"}, "ordem": 203, "ativo": true},
{"item": "titulo_exploracao", "tipo": "titulo", "preco": 2000, "titulo": "Tropa de Exploração", "descricao": "Attack on Titan", "dados": {"valor": "Tropa de Exploração"}, "ordem": 204, "ativo": true},
{"item": "titulo_palha", "tipo": "titulo", "preco": 2000, "titulo": "Chapéu de Palha", "descricao": "One Piece", "dados": {"valor": "Chapéu de Palha"}, "ordem": 205, "ativo": true},
{"item": "titulo_stand", "tipo": "titulo", "preco": 2500, "titulo": "Utilizador de Stand", "descricao": "JoJo's Bizarre Adventure", "dados": {"valor": "Utilizador de Stand"}, "ordem": 206, "ativo": true},
{"item": "titulo_respiracao", "tipo": "titulo", "preco": 2500, "titulo": "Respiração do Sol", "descricao": "Demon Slayer", "dados": {"valor": "Respiração do Sol"}, "ordem": 207, "ativo": true},
{"item": "titulo_dominio", "tipo": "titulo", "preco": 4000, "titulo": "Expansão de Domínio", "descricao": "Jujutsu Kaisen", "dados": {"valor": "Expansão de Domínio"}, "ordem": 208, "ativo": true},
{"item": "titulo_lua", "tipo": "titulo", "preco": 4000, "titulo": "Lua Superior", "descricao": "Demon Slayer", "dados": {"valor": "Lua Superior"}, "ordem": 209, "ativo": true},
{"item": "titulo_principe", "tipo": "titulo", "preco": 6000, "titulo": "Príncipe dos Saiyajins", "descricao": "Dragon Ball", "dados": {"valor": "Príncipe dos Saiyajins"}, "ordem": 210, "ativo": true},
{"item": "titulo_maldicoes", "tipo": "titulo", "preco": 6000, "titulo": "Rei das Maldições", "descricao": "Jujutsu Kaisen", "dados": {"valor": "Rei das Maldições"}, "ordem": 211, "ativo": true},
{"item": "banner_dragonball", "tipo": "banner", "preco": 5000, "titulo": "Dragon Ball", "descricao": null, "dados": {"valor": "loja_dragonball"}, "ordem": 250, "ativo": true},
{"item": "banner_jjk", "tipo": "banner", "preco": 5000, "titulo": "Jujutsu Kaisen", "descricao": null, "dados": {"valor": "loja_jjk"}, "ordem": 251, "ativo": true},
{"item": "banner_demonslayer", "tipo": "banner", "preco": 5000, "titulo": "Demon Slayer", "descricao": null, "dados": {"valor": "loja_demonslayer"}, "ordem": 252, "ativo": true},
{"item": "banner_naruto", "tipo": "banner", "preco": 5000, "titulo": "Naruto", "descricao": null, "dados": {"valor": "loja_naruto"}, "ordem": 253, "ativo": true},
{"item": "banner_aot", "tipo": "banner", "preco": 5000, "titulo": "Attack on Titan", "descricao": null, "dados": {"valor": "loja_aot"}, "ordem": 254, "ativo": true},
{"item": "banner_onepiece", "tipo": "banner", "preco": 5000, "titulo": "One Piece", "descricao": null, "dados": {"valor": "loja_onepiece"}, "ordem": 255, "ativo": true},
{"item": "banner_jojo", "tipo": "banner", "preco": 5000, "titulo": "JoJo's Bizarre Adventure", "descricao": null, "dados": {"valor": "loja_jojo"}, "ordem": 256, "ativo": true},
{"item": "estilo_ryomen", "tipo": "estilo", "preco": 25000, "titulo": "Ryomen Sukuna", "descricao": null, "dados": {"valor": "ryomen", "raridade": "lendario"}, "ordem": 301, "ativo": true},
{"item": "estilo_azul", "tipo": "estilo", "preco": 1500, "titulo": "Chakra Azul", "descricao": null, "dados": {"valor": "azul", "raridade": "comum"}, "ordem": 302, "ativo": true},
{"item": "estilo_ice", "tipo": "estilo", "preco": 3500, "titulo": "Respiração da Água", "descricao": null, "dados": {"valor": "ice", "raridade": "raro"}, "ordem": 303, "ativo": true},
{"item": "estilo_glitch", "tipo": "estilo", "preco": 9000, "titulo": "Jogador Sombra", "descricao": null, "dados": {"valor": "glitch", "raridade": "epico"}, "ordem": 304, "ativo": true},
{"item": "estilo_vermelho", "tipo": "estilo", "preco": 1500, "titulo": "Sangue Ninja", "descricao": null, "dados": {"valor": "vermelho", "raridade": "comum"}, "ordem": 305, "ativo": true},
{"item": "estilo_sand", "tipo": "estilo", "preco": 3500, "titulo": "Areia do Kazekage", "descricao": null, "dados": {"valor": "sand", "raridade": "raro"}, "ordem": 306, "ativo": true},
{"item": "estilo_thunder", "tipo": "estilo", "preco": 9000, "titulo": "Primeira Forma: Trovão", "descricao": null, "dados": {"valor": "thunder", "raridade": "epico"}, "ordem": 307, "ativo": true},
{"item": "estilo_verde", "tipo": "estilo", "preco": 1500, "titulo": "Força de Rock Lee", "descricao": null, "dados": {"valor": "verde", "raridade": "comum"}, "ordem": 308, "ativo": true},
{"item": "estilo_titan", "tipo": "estilo", "preco": 3500, "titulo": "Rugido do Titã", "descricao": null, "dados": {"valor": "titan", "raridade": "raro"}, "ordem": 309, "ativo": true},
{"item": "estilo_gold_king", "tipo": "estilo", "preco": 25000, "titulo": "Rei dos Piratas", "descricao": null, "dados": {"valor": "gold_king", "raridade": "lendario"}, "ordem": 310, "ativo": true},
{"item": "estilo_roxo", "tipo": "estilo", "preco": 1500, "titulo": "Reiatsu Capitão", "descricao": null, "dados": {"valor": "roxo", "raridade": "comum"}, "ordem": 311, "ativo": true},
{"item": "estilo_kira", "tipo": "estilo", "preco": 3500, "titulo": "Chamas de Rengoku", "descricao": null, "dados": {"valor": "kira", "raridade": "raro"}, "ordem": 312, "ativo": true},
{"item": "estilo_sharingan", "tipo": "estilo", "preco": 9000, "titulo": "Mangekyō Sharingan", "descricao": null, "dados": {"valor": "sharingan", "raridade": "epico"}, "ordem": 313, "ativo": true},
{"item": "estilo_branco", "tipo": "estilo", "preco": 1500, "titulo": "Alma Branca", "descricao": null, "dados": {"valor": "branco", "raridade": "comum"}, "ordem": 314, "ativo": true},
{"item": "estilo_cosmos", "tipo": "estilo", "preco": 3500, "titulo": "Pequeno Cosmos", "descricao": null, "dados": {"valor": "cosmos", "raridade": "raro"}, "ordem": 315, "ativo": true},
{"item": "estilo_galaxy", "tipo": "estilo", "preco": 9000, "titulo": "Ultra Instinto", "descricao": null, "dados": {"valor": "galaxy", "raridade": "epico"}, "ordem": 316, "ativo": true},
{"item": "estilo_laranja", "tipo": "estilo", "preco": 1500, "titulo": "Espírito de Naruto", "descricao": null, "dados": {"valor": "laranja", "raridade": "comum"}, "ordem": 317, "ativo": true},
{"item": "estilo_sage", "tipo": "estilo", "preco": 3500, "titulo": "Modo Sábio", "descricao": null, "dados": {"valor": "sage", "raridade": "raro"}, "ordem": 318, "ativo": true},
{"item": "estilo_rainbow", "tipo": "estilo", "preco": 25000, "titulo": "Plus Ultra!", "descricao": null, "dados": {"valor": "rainbow", "raridade": "lendario"}, "ordem": 319, "ativo": true},
{"item": "estilo_amarelo", "tipo": "estilo", "preco": 1500, "titulo": "Relâmpago Dourado", "descricao": null, "dados": {"valor": "amarelo", "raridade": "comum"}, "ordem": 320, "ativo": true},
{"item": "estilo_ocean_blue", "tipo": "estilo", "preco": 3500, "titulo": "Grande Linha", "descricao": null, "dados": {"valor": "ocean_blue", "raridade": "raro"}, "ordem": 321, "ativo": true},
{"item": "estilo_void_eye", "tipo": "estilo", "preco": 9000, "titulo": "Infinito de Gojo", "descricao": null, "dados": {"valor": "void_eye", "raridade": "epico"}, "ordem": 322, "ativo": true},
{"item": "estilo_crimson", "tipo": "estilo", "preco": 1500, "titulo": "Clã Carmesim", "descricao": null, "dados": {"valor": "crimson", "raridade": "comum"}, "ordem": 323, "ativo": true},
{"item": "estilo_forest", "tipo": "estilo", "preco": 3500, "titulo": "Espírito da Floresta", "descricao": null, "dados": {"valor": "forest", "raridade": "raro"}, "ordem": 324, "ativo": true},
{"item": "estilo_demon_moon", "tipo": "estilo", "preco": 9000, "titulo": "Lua de Muzan", "descricao": null, "dados": {"valor": "demon_moon", "raridade": "epico"}, "ordem": 325, "ativo": true},
{"item": "estilo_sunset", "tipo": "estilo", "preco": 3500, "titulo": "Aurora Final", "descricao": null, "dados": {"valor": "sunset", "raridade": "raro"}, "ordem": 326, "ativo": true},
{"item": "estilo_pink_devil", "tipo": "estilo", "preco": 9000, "titulo": "Diabo Cor-de-Rosa", "descricao": null, "dados": {"valor": "pink_devil", "raridade": "epico"}, "ordem": 327, "ativo": true}
]$loja$::jsonb)
on conflict (item) do nothing;

commit;

-- Faz o PostgREST ver a função nova sem esperar
notify pgrst, 'reload schema';
