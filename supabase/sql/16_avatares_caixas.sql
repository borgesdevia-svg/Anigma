-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 16_avatares_caixas.sql
-- GERADO por «npm run imagens» (separador «Avatares»): não editar à mão.
-- Põe na Caixa de Avatar os avatares escolhidos na ferramenta.
--   Avatares que saem, por raridade: Comum 1, Raro 1, Épico 1, Lendário 1.
--
-- Só muda a lista de prémios (premios) da caixa_avatar_1. Não toca nas probabilidades
-- de cada raridade (ate), no preço, no reembolso nem no que os jogadores já têm.
-- Dentro de uma raridade, todos os avatares têm a mesma hipótese de sair.
--
-- Avatares animados (0): quem os ganha pode usá-los, com ou sem plano pago. Não é preciso mudar
-- a anigma_equipar (04): ela só recusa valores que acabem em «.gif», e estes são ids «av_…».
-- Os outros GIFs, em avatares e banners, continuam só para o plano pago.
--
-- Aplicar à mão no SQL Editor do Supabase (ver LEIA-ME.md), DEPOIS de publicar o site
-- com os avatares novos: um site antigo mostrava o avatar padrão em vez deles.
-- Pode ser corrido mais de uma vez. Se a lista mudar na ferramenta, o ficheiro é escrito
-- outra vez: corre-se de novo, inteiro.
-- ════════════════════════════════════════════════════════════════════

begin;

do $sql$
declare
  -- sai = false: retirado das caixas (quem já o tem fica com ele)
  v_avatares constant jsonb := $avatares$[
{"valor":"https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/bulma.webp","raridade":"easy","animado":false,"sai":true},
{"valor":"https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/naruto.webp","raridade":"medium","animado":false,"sai":true},
{"valor":"https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/benimaru.webp","raridade":"hard","animado":false,"sai":true},
{"valor":"https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/avatares/rengoku.webp","raridade":"impossible","animado":false,"sai":true}
]$avatares$::jsonb;
  v_ate jsonb;
begin
  select jsonb_object_agg(c.raridade, c.ate) into v_ate
    from public.catalogo_caixas c where c.caixa = 'caixa_avatar_1';
  if v_ate is null or not v_ate ?& array['easy', 'medium', 'hard', 'impossible'] then
    raise exception 'A caixa_avatar_1 não tem as quatro raridades (falta aplicar o 07?).';
  end if;

  -- O que lá está e a ferramenta não conhece fica; o resto passa a ser a lista de cima
  update public.catalogo_caixas c
     set premios = n.premios
    from (
      select x.raridade,
             coalesce((select jsonb_agg(p.valor order by p.n)
                         from jsonb_array_elements(x.premios) with ordinality p(valor, n)
                        where not exists (select 1 from jsonb_array_elements(v_avatares) a(linha)
                                           where a.linha -> 'valor' = p.valor)), '[]'::jsonb)
          || coalesce((select jsonb_agg(a.linha -> 'valor' order by a.n)
                         from jsonb_array_elements(v_avatares) with ordinality a(linha, n)
                        where a.linha ->> 'raridade' = x.raridade and (a.linha ->> 'sai')::boolean), '[]'::jsonb) as premios
        from public.catalogo_caixas x
       where x.caixa = 'caixa_avatar_1'
    ) n
   where c.caixa = 'caixa_avatar_1' and c.raridade = n.raridade and c.premios is distinct from n.premios;

  if exists (select 1 from public.catalogo_caixas c
              where c.caixa = 'caixa_avatar_1' and jsonb_array_length(c.premios) = 0) then
    raise exception 'Uma raridade ficou sem avatares: nada foi mudado.';
  end if;
  if v_ate is distinct from (select jsonb_object_agg(c.raridade, c.ate)
                               from public.catalogo_caixas c where c.caixa = 'caixa_avatar_1') then
    raise exception 'As probabilidades mudaram: nada foi mudado.';
  end if;
end
$sql$;

commit;

-- Para confirmar (só lê): a probabilidade total de cada raridade e quantos avatares a repartem
select c.raridade,
       c.ate - coalesce(lag(c.ate) over (order by c.ate), 0) as probabilidade_total,
       jsonb_array_length(c.premios) as avatares
  from public.catalogo_caixas c
 where c.caixa = 'caixa_avatar_1'
 order by c.ate;
