-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 09_epoca1.sql
-- Reparo da limpeza do 08 e arrumação dos avisos do advisor:
--   [1] Regista a Época 1 (S1_frieren) no catálogo como época INATIVA, com as
--       recompensas que tinham cosméticos (títulos, frames, ...). O 08 só deixa
--       ficar títulos e frames com origem em catalogo_conquistas e em
--       catalogo_sp_recompensas (todas as épocas): sem isto, «🏁 Sobrevivente da
--       Época 1» e «💫 Lenda da Época 1» eram tirados a quem os ganhou. Não vai
--       para a loja nem para o passe atual: anigma_catalogo(), anigma_sp_diamantes()
--       e anigma_sp_cosmeticos() só leem a época com ativa = true.
--   [2] Repõe em profile_cosmetics.unlocked_titles / unlocked_frames o que o 08
--       tirou, a partir de backup.profile_cosmetics_20261220: só o que está na
--       cópia, falta agora e tem origem legítima no catálogo (o que continuar
--       sem origem não volta). Não duplica nem muda a ordem se nada faltar.
--       Sem a cópia (outra base de dados), salta este passo.
--   [3] search_path = public, pg_temp em set_updated_at e create_profile_stats
--       (advisor function_search_path_mutable), sem mudar mais nada nas funções.
--   [4] auth.uid() → (select auth.uid()) nas policies indicadas pelo advisor
--       auth_rls_initplan (a função passa a ser avaliada uma vez por pedido e não
--       uma vez por linha). Mesma condição, mesmos papéis e mesmo comando: só muda
--       a forma de escrever.
--
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS do 08.
-- Idempotente: pode ser corrido mais de uma vez. É uma transação.
-- Se voltares a correr o 01 (repõe as policies com auth.uid()), corre o 09 a seguir.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] Época 1 no catálogo (inativa)
--     Os valores vêm do Seasonpass.js da Época 1 (id S1_frieren, fim 2025-08-31):
--     os mesmos níveis e diamantes da Época 2, com os títulos e o banner «Época 1».
--     Só as linhas com cosméticos: as outras não dão nada que o 08 verifique.
--     on conflict do nothing: correr outra vez não desfaz alterações.
-- ────────────────────────────────────────────────────────────────────
insert into public.catalogo_epocas
select * from jsonb_populate_recordset(null::public.catalogo_epocas, $epocas$[
{"id": "S1_frieren", "numero": 1, "nome": "Frieren", "fim": "2025-08-31", "ativa": false}
]$epocas$::jsonb)
on conflict (id) do nothing;

insert into public.catalogo_sp_recompensas
select * from jsonb_populate_recordset(null::public.catalogo_sp_recompensas, $sp_recompensas_e1$[
{"nivel": 1, "premium": true, "diamantes": 60, "cosmeticos": [{"type": "title", "val": "✨ Aprendiz de Magia"}], "epoca": "S1_frieren"},
{"nivel": 5, "premium": false, "diamantes": 25, "cosmeticos": [{"type": "banner", "val": "sp_frieren_banner", "name": "Banner Época 1"}], "epoca": "S1_frieren"},
{"nivel": 10, "premium": false, "diamantes": 40, "cosmeticos": [{"type": "title", "val": "🌿 Viajante"}], "epoca": "S1_frieren"},
{"nivel": 10, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_runico"}], "epoca": "S1_frieren"},
{"nivel": 15, "premium": true, "diamantes": 80, "cosmeticos": [{"type": "title", "val": "❄️ Mago Glacial"}], "epoca": "S1_frieren"},
{"nivel": 20, "premium": false, "diamantes": 50, "cosmeticos": [{"type": "title", "val": "⚔️ Caçador de Demónios"}], "epoca": "S1_frieren"},
{"nivel": 20, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_runico"}], "epoca": "S1_frieren"},
{"nivel": 25, "premium": true, "diamantes": 60, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_young"}], "epoca": "S1_frieren"},
{"nivel": 30, "premium": false, "diamantes": 60, "cosmeticos": [{"type": "title", "val": "🌙 Sábio da Magia"}], "epoca": "S1_frieren"},
{"nivel": 30, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_glacial"}], "epoca": "S1_frieren"},
{"nivel": 35, "premium": true, "diamantes": 100, "cosmeticos": [{"type": "title", "val": "🌟 Élfico Imortal"}], "epoca": "S1_frieren"},
{"nivel": 40, "premium": false, "diamantes": 80, "cosmeticos": [{"type": "title", "val": "💜 Discípulo de Frieren"}], "epoca": "S1_frieren"},
{"nivel": 40, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_glacial"}], "epoca": "S1_frieren"},
{"nivel": 45, "premium": true, "diamantes": 80, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_adult"}], "epoca": "S1_frieren"},
{"nivel": 50, "premium": false, "diamantes": 100, "cosmeticos": [{"type": "title", "val": "⚡ Mago de Classe S"}], "epoca": "S1_frieren"},
{"nivel": 50, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_frieren_aurora"}], "epoca": "S1_frieren"},
{"nivel": 55, "premium": true, "diamantes": 140, "cosmeticos": [{"type": "title", "val": "🔮 Arquimago Élfico"}], "epoca": "S1_frieren"},
{"nivel": 60, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "frame", "val": "frame_eterno"}], "epoca": "S1_frieren"},
{"nivel": 65, "premium": true, "diamantes": 100, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_staff"}], "epoca": "S1_frieren"},
{"nivel": 70, "premium": false, "diamantes": 120, "cosmeticos": [{"type": "title", "val": "🌌 Além do Tempo"}], "epoca": "S1_frieren"},
{"nivel": 70, "premium": true, "diamantes": 0, "cosmeticos": [{"type": "style", "val": "sp_transcendente"}], "epoca": "S1_frieren"},
{"nivel": 75, "premium": false, "diamantes": 300, "cosmeticos": [{"type": "title", "val": "🏁 Sobrevivente da Época 1"}], "epoca": "S1_frieren"},
{"nivel": 75, "premium": true, "diamantes": 800, "cosmeticos": [{"type": "avatar", "val": "sp_frieren_final"}, {"type": "title", "val": "💫 Lenda da Época 1"}, {"type": "frame", "val": "frame_divino_frieren"}], "epoca": "S1_frieren"}
]$sp_recompensas_e1$::jsonb)
on conflict (epoca, nivel, premium) do nothing;

-- ────────────────────────────────────────────────────────────────────
-- [2] Repor o que o 08 tirou (a partir de backup.profile_cosmetics_20261220)
--     Origem legítima = o mesmo critério do 08, lido do catálogo (já com a Época 1):
--       títulos: catalogo_conquistas.titulo e os cosméticos «title» de catalogo_sp_recompensas;
--       frames : os cosméticos «frame» de catalogo_sp_recompensas.
--     Lista nova = o que está na cópia (pela ordem da cópia) e é teu agora ou tem
--     origem legítima, seguido do que ganhaste depois da cópia. Só se escreve se
--     faltar alguma coisa. Corre como dono (os triggers deixam).
-- ────────────────────────────────────────────────────────────────────
create temp table if not exists anigma_09_validos (tipo text, valor text) on commit drop;

insert into anigma_09_validos (tipo, valor)
select 'title', titulo from public.catalogo_conquistas where titulo is not null
union
select x ->> 'type', x ->> 'val'
  from public.catalogo_sp_recompensas r
  cross join lateral jsonb_array_elements(r.cosmeticos) as x
 where x ->> 'type' in ('title', 'frame') and x ->> 'val' is not null;

do $$
declare
  v_col  text;
  v_tipo text;
  v_n    integer;
begin
  if to_regclass('backup.profile_cosmetics_20261220') is null then
    raise notice '09: backup.profile_cosmetics_20261220 não existe; nada a repor.';
    return;
  end if;

  foreach v_col in array array['unlocked_titles', 'unlocked_frames'] loop
    v_tipo := case v_col when 'unlocked_titles' then 'title' else 'frame' end;
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 'profile_cosmetics' and column_name = v_col)
       and exists (select 1 from information_schema.columns
                   where table_schema = 'backup' and table_name = 'profile_cosmetics_20261220' and column_name = v_col) then
      execute format($f$
        update public.profile_cosmetics c
           set %1$I = n.lista
          from (
            select u.user_id,
                   (select coalesce(jsonb_agg(d.e order by d.g, d.o), '[]'::jsonb)
                      from (select distinct on (z.e) z.e, z.g, z.o
                              from (select b.e, 0 as g, b.o
                                      from jsonb_array_elements(u.copia) with ordinality as b(e, o)
                                     where jsonb_typeof(b.e) = 'string'
                                       and (u.atual ? (b.e #>> '{}')
                                            or exists (select 1 from anigma_09_validos v
                                                        where v.tipo = $1 and v.valor = b.e #>> '{}'))
                                    union all
                                    select a.e, 1 as g, a.o
                                      from jsonb_array_elements(u.atual) with ordinality as a(e, o)
                                     where not (u.copia ? (a.e #>> '{}'))) z
                             order by z.e, z.g, z.o) d) as lista,
                   (select count(*)
                      from jsonb_array_elements(u.copia) as b(e)
                     where jsonb_typeof(b.e) = 'string'
                       and not (u.atual ? (b.e #>> '{}'))
                       and exists (select 1 from anigma_09_validos v
                                    where v.tipo = $1 and v.valor = b.e #>> '{}')) as faltam
              from (select pc.user_id,
                           case when jsonb_typeof(pc.%1$I) = 'array' then pc.%1$I else '[]'::jsonb end as atual,
                           case when jsonb_typeof(bk.%1$I) = 'array' then bk.%1$I else '[]'::jsonb end as copia
                      from public.profile_cosmetics pc
                      join backup.profile_cosmetics_20261220 bk on bk.user_id = pc.user_id) u
          ) n
         where c.user_id = n.user_id
           and n.faltam > 0$f$, v_col)
      using v_tipo;
      get diagnostics v_n = row_count;
      raise notice '09: % contas com % repostos', v_n, v_col;
    end if;
  end loop;
end $$;

-- ────────────────────────────────────────────────────────────────────
-- [3] search_path fixo (só isto muda nestas duas funções)
-- ────────────────────────────────────────────────────────────────────
alter function public.set_updated_at()              set search_path = public, pg_temp;
alter function public.create_profile_stats(uuid)    set search_path = public, pg_temp;

-- ────────────────────────────────────────────────────────────────────
-- [4] Policies: auth.uid() → (select auth.uid())
--     alter policy mantém o comando, os papéis e o nome; só reescreve as condições.
--     «usando» = using (SELECT, UPDATE, DELETE, ALL); «verificar» = with check
--     (INSERT, UPDATE, ALL). Uma policy que não exista é saltada com um aviso.
-- ────────────────────────────────────────────────────────────────────
do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('achievement_claims', 'achievement_claims_select_proprio',    'user_id = (select auth.uid())', null),
      ('game_claims',        'game_claims_select_proprio',           'user_id = (select auth.uid())', null),
      ('game_state_db',      'game_state_db_proprio',                'user_id = (select auth.uid())', 'user_id = (select auth.uid())'),
      ('game_state_ds',      'game_state_ds: alterar a própria linha', '(select auth.uid()) = user_id', '(select auth.uid()) = user_id'),
      ('game_state_ds',      'game_state_ds: criar a própria linha',   null,                            '(select auth.uid()) = user_id'),
      ('game_state_ds',      'game_state_ds: ler a própria linha',     '(select auth.uid()) = user_id', null),
      ('game_state_jjk',     'game_state_jjk_proprio',               'user_id = (select auth.uid())', 'user_id = (select auth.uid())'),
      ('profile_cosmetics',  'profile_cosmetics_insert_proprio',     null,                            'user_id = (select auth.uid())'),
      ('profile_cosmetics',  'profile_cosmetics_update_proprio',     'user_id = (select auth.uid())', 'user_id = (select auth.uid())'),
      ('profile_stats',      'profile_stats_insert_proprio',         null,                            'user_id = (select auth.uid())'),
      ('profile_stats',      'profile_stats_update_proprio',         'user_id = (select auth.uid())', 'user_id = (select auth.uid())'),
      ('profiles',           'profiles_insert_proprio',              null,                            'id = (select auth.uid())'),
      ('profiles',           'profiles_update_proprio',              'id = (select auth.uid())',      'id = (select auth.uid())'),
      ('ranking_data',       'ranking_data_proprio',                 'user_id = (select auth.uid())', 'user_id = (select auth.uid())'),
      ('season_pass',        'season_pass_insert_proprio',           null,                            'user_id = (select auth.uid())'),
      ('season_pass',        'season_pass_update_proprio',           'user_id = (select auth.uid())', 'user_id = (select auth.uid())')
    ) as t(tabela, politica, usando, verificar)
  loop
    if exists (select 1 from pg_policies
                where schemaname = 'public' and tablename = r.tabela and policyname = r.politica) then
      execute format('alter policy %I on public.%I%s%s',
                     r.politica, r.tabela,
                     case when r.usando    is not null then ' using (' || r.usando || ')' else '' end,
                     case when r.verificar is not null then ' with check (' || r.verificar || ')' else '' end);
    else
      raise notice '09: policy % em public.% não existe; saltada.', r.politica, r.tabela;
    end if;
  end loop;
end $$;

commit;

-- Faz o PostgREST ver a alteração sem esperar
notify pgrst, 'reload schema';
