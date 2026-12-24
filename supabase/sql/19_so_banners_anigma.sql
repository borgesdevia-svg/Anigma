-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 19_so_banners_anigma.sql
-- O banner do perfil passa a ser só dos do Anigma.
--
-- O que faz:
--   [1] anigma_equipar('banner', ...) só aceita null (o padrão) ou um banner que
--       esteja em unlocked_banners. Deixa de aceitar um upload próprio em
--       profiles_assets/banners/ e um link https externo. É a do 04_batota.sql,
--       só com o ramo do banner diferente.
--   [2] As permissões de execução ficam como no 04.
-- Não muda o banner_url de ninguém (quem já tem uma imagem própria continua a
-- vê-la até trocar), nem ficheiros guardados, nem políticas de armazenamento.
--
-- Quando aplicar: à mão, no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS de
-- publicar o site sem os botões «Alterar banner» e «Link externo» (o site antigo
-- ainda os mostra e passariam a dar erro). Precisa do 04.
-- É uma transação: ou muda tudo ou nada. Pode ser corrido mais de uma vez.
-- Se voltares a correr o 01 ou o 04, corre o 19 a seguir (o 04 repõe a função).
--
-- Como desfazer: copia do 04_batota.sql a função anigma_equipar (secção [9]) e
-- corre-a.
-- ════════════════════════════════════════════════════════════════════

begin;

-- ────────────────────────────────────────────────────────────────────
-- [1] anigma_equipar(p_tipo, p_valor): equipa um cosmético que o utilizador tem.
--     p_tipo: avatar | titulo | estilo | frame | banner.  p_valor null = tirar (padrão).
--       avatar : em unlocked_avatars, ou o avatar padrão (bulma)
--       titulo : em unlocked_titles
--       estilo : em unlocked_name_styles
--       frame  : em unlocked_frames (só se existir a coluna equipped_frame)
--       banner : em unlocked_banners (pelo url)
--     GIF (avatar ou banner): só com plano_pago.
--     Erro AN007: não tens este item (ou GIF sem plano pago).
-- ────────────────────────────────────────────────────────────────────
create or replace function public.anigma_equipar(p_tipo text, p_valor text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid      uuid := auth.uid();
  v_tipo     text := lower(coalesce(p_tipo, ''));
  v_valor    text := nullif(trim(coalesce(p_valor, '')), '');
  v_storage  constant text := 'https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/';
  v_cosm     jsonb;
  v_pago     boolean;
  v_tem      boolean;
  v_tabela   text;
begin
  if v_uid is null then
    raise exception 'Precisas de sessão iniciada.' using errcode = '28000';
  end if;
  if v_tipo not in ('avatar', 'titulo', 'estilo', 'frame', 'banner') then
    raise exception 'Tipo desconhecido: %', p_tipo using errcode = '22023';
  end if;
  if length(coalesce(v_valor, '')) > 1000 then
    raise exception 'Valor demasiado longo.' using errcode = '22023';
  end if;

  insert into public.profile_stats     (user_id) values (v_uid) on conflict (user_id) do nothing;
  insert into public.profile_cosmetics (user_id) values (v_uid) on conflict (user_id) do nothing;

  select to_jsonb(c) into v_cosm from public.profile_cosmetics c where c.user_id = v_uid;
  select coalesce(plano_pago, false) into v_pago from public.profile_stats where user_id = v_uid;

  if v_valor is not null and v_tipo in ('avatar', 'banner')
     and v_valor ~* '\.gif([?#].*)?$' and not v_pago then
    raise exception 'Só o plano pago pode usar GIFs.' using errcode = 'AN007';
  end if;

  if v_tipo = 'avatar' then
    v_tem := v_valor is null
          or v_valor = v_storage || 'avatares/bulma.webp'
          or coalesce(v_cosm -> 'unlocked_avatars', '[]'::jsonb) ? v_valor;
    if not v_tem then
      raise exception 'Ainda não tens este avatar.' using errcode = 'AN007';
    end if;
    update public.profiles set avatar_url = v_valor where id = v_uid;

  elsif v_tipo = 'titulo' then
    if v_valor is not null and not (coalesce(v_cosm -> 'unlocked_titles', '[]'::jsonb) ? v_valor) then
      raise exception 'Ainda não tens este título.' using errcode = 'AN007';
    end if;
    update public.profiles set equipped_title = v_valor where id = v_uid;

  elsif v_tipo = 'estilo' then
    if v_valor is not null and not (coalesce(v_cosm -> 'unlocked_name_styles', '[]'::jsonb) ? v_valor) then
      raise exception 'Ainda não tens este estilo de nome.' using errcode = 'AN007';
    end if;
    update public.profiles set equipped_name_style = v_valor where id = v_uid;

  elsif v_tipo = 'frame' then
    select table_name into v_tabela
    from information_schema.columns
    where table_schema = 'public' and column_name = 'equipped_frame'
      and table_name in ('profile_cosmetics', 'profiles')
    order by table_name = 'profile_cosmetics' desc
    limit 1;
    if v_tabela is null then
      raise exception 'Os frames ainda não se podem equipar.' using errcode = '0A000';
    end if;
    if v_valor is not null and not (coalesce(v_cosm -> 'unlocked_frames', '[]'::jsonb) ? v_valor) then
      raise exception 'Ainda não tens este frame.' using errcode = 'AN007';
    end if;
    execute format('update public.%I set equipped_frame = $1 where %I = $2',
                   v_tabela, case when v_tabela = 'profiles' then 'id' else 'user_id' end)
    using v_valor, v_uid;

  else -- banner
    v_tem := v_valor is null
          -- banners desbloqueados ({url, name} ou só o url)
          or coalesce(v_cosm -> 'unlocked_banners', '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('url', v_valor))
          or coalesce(v_cosm -> 'unlocked_banners', '[]'::jsonb) ? v_valor;
    if not v_tem then
      raise exception 'Este banner não está disponível.' using errcode = 'AN007';
    end if;
    update public.profile_cosmetics set banner_url = v_valor where user_id = v_uid;
  end if;

  return jsonb_build_object('tipo', v_tipo, 'valor', v_valor);
end;
$$;

-- ────────────────────────────────────────────────────────────────────
-- [2] Permissões de execução (as do 04)
-- ────────────────────────────────────────────────────────────────────
revoke execute on function public.anigma_equipar(text, text) from public, anon;
grant execute on function public.anigma_equipar(text, text) to authenticated;

commit;

-- Faz o PostgREST ver a função nova sem esperar
notify pgrst, 'reload schema';

-- ────────────────────────────────────────────────────────────────────
-- Só leitura, se quiseres saber: quantas contas têm posto um banner que não é
-- do site nem está nos desbloqueados (só a contagem). Copia sem os «--».
-- Os ids do site são os de js/features/banners.js e passe-cosmeticos.js, mais
-- o sp_frieren_banner das épocas antigas.
-- ────────────────────────────────────────────────────────────────────
-- select count(*) as contas
--   from public.profile_cosmetics c
--  where nullif(trim(c.banner_url), '') is not null
--    and c.banner_url not in (
--          'loja_dragonball', 'loja_jjk', 'loja_demonslayer', 'loja_naruto', 'loja_aot',
--          'loja_onepiece', 'loja_jojo', 'sp_sao_campo', 'sp_sao_ilhas', 'sp_sao_bosque',
--          'sp_sao_deserto', 'sp_sao_lago', 'sp_sao_final', 'sp_frieren_banner')
--    and not coalesce(to_jsonb(c.unlocked_banners), '[]'::jsonb)
--            @> jsonb_build_array(jsonb_build_object('url', c.banner_url))
--    and not coalesce(to_jsonb(c.unlocked_banners), '[]'::jsonb) ? c.banner_url;
