// sql-avatares.js — escreve o supabase/sql/16_avatares_caixas.sql a partir da lista de avatares.
// Só ficam lá ids e URLs (nunca o que se escreve à mão), por isso nada pode sair das aspas do SQL.

export const CAIXA = 'caixa_avatar_1';
export const RARIDADES = ['easy', 'medium', 'hard', 'impossible'];
const VALOR = /^(av_[a-z0-9_-]+|https:\/\/[A-Za-z0-9./_-]+(?<!\.gif))$/;

// avatares: valor → { raridade, animado?, retirado? } (os originais e os da ferramenta, pela ordem de entrada)
export function gerarSql(avatares) {
  const linhas = RARIDADES.flatMap((raridade) =>
    Object.entries(avatares)
      .filter(([, a]) => a.raridade === raridade)
      .map(([valor, a]) => ({ valor, raridade, animado: Boolean(a.animado), sai: !a.retirado }))
  );
  for (const { valor } of linhas) if (!VALOR.test(valor)) throw new Error(`Avatar com um valor inesperado: ${valor}`);
  if (linhas.length !== Object.keys(avatares).length) throw new Error('Há um avatar com uma raridade desconhecida.');
  const conta = RARIDADES.map((r) => linhas.filter((l) => l.sai && l.raridade === r).length);
  if (conta.includes(0)) throw new Error('Uma raridade ficou sem avatares.');

  return `-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 16_avatares_caixas.sql
-- GERADO por «npm run imagens» (separador «Avatares»): não editar à mão.
-- Põe na Caixa de Avatar os avatares escolhidos na ferramenta.
--   Avatares que saem, por raridade: Comum ${conta[0]}, Raro ${conta[1]}, Épico ${conta[2]}, Lendário ${conta[3]}.
--
-- Só muda a lista de prémios (premios) da ${CAIXA}. Não toca nas probabilidades
-- de cada raridade (ate), no preço, no reembolso nem no que os jogadores já têm.
-- Dentro de uma raridade, todos os avatares têm a mesma hipótese de sair.
--
-- Avatares animados (${linhas.filter((l) => l.animado).length}): quem os ganha pode usá-los, com ou sem plano pago. Não é preciso mudar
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
${linhas.map((l) => JSON.stringify(l)).join(',\n')}
]$avatares$::jsonb;
  v_ate jsonb;
begin
  select jsonb_object_agg(c.raridade, c.ate) into v_ate
    from public.catalogo_caixas c where c.caixa = '${CAIXA}';
  if v_ate is null or not v_ate ?& array[${RARIDADES.map((r) => `'${r}'`).join(', ')}] then
    raise exception 'A ${CAIXA} não tem as quatro raridades (falta aplicar o 07?).';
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
       where x.caixa = '${CAIXA}'
    ) n
   where c.caixa = '${CAIXA}' and c.raridade = n.raridade and c.premios is distinct from n.premios;

  if exists (select 1 from public.catalogo_caixas c
              where c.caixa = '${CAIXA}' and jsonb_array_length(c.premios) = 0) then
    raise exception 'Uma raridade ficou sem avatares: nada foi mudado.';
  end if;
  if v_ate is distinct from (select jsonb_object_agg(c.raridade, c.ate)
                               from public.catalogo_caixas c where c.caixa = '${CAIXA}') then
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
 where c.caixa = '${CAIXA}'
 order by c.ate;
`;
}
