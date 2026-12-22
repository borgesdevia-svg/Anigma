// fontes.js — as APIs públicas onde se procuram imagens (nenhuma precisa de chave).
// Cada fonte recebe { serie, nomes, outros, pedir } e devolve opções { url, largura, altura, pagina,
// titulo }, só da personagem certa e da série certa. Lança um erro se a API falhar.
import { melhoresPorNome } from './nomes.js';
import { eDaSerie } from './series.js';
import { ErroFonte } from './pedidos.js';

const MAX_NOMES = 4; // pesquisas por personagem em cada API, para não gastar o limite
// O que se escreve na pesquisa: os nomes e, se nenhum der nada, cada palavra do nome principal. O
// AniList não encontra «Tanjiro Kamado» (lá é «Tanjirou»), mas encontra «Kamado»; quem decide se é
// a personagem certa continua a ser melhoresPorNome.
function termos(nomes) {
  const partes = nomes[0].split(/\s+/).filter((p) => p.length >= 4);
  return [...new Set([...nomes.slice(0, MAX_NOMES), ...(partes.length > 1 ? partes.slice(0, 2).reverse() : [])])];
}

// ── Fandom: só o link para a página da personagem ──────────
// As imagens do Fandom estão atrás de uma verificação anti-robôs, que não se contorna: quem quiser
// uma abre a página, copia-a e cola-a na ferramenta. A wiki é só daquele anime.
export async function procurarNaWiki({ serie, nomes, outros, pedir }) {
  async function api(parametros) {
    const r = await pedir('fandom', `https://${serie.wiki}.fandom.com/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', ...parametros })}`);
    if (r === null) throw new ErroFonte(`não encontrei a wiki ${serie.wiki}.fandom.com`);
    if (r.error) throw new ErroFonte(r.error.info ?? 'a wiki recusou o pedido');
    return r.query ?? {};
  }

  async function abrir(titulos) {
    const query = await api({ action: 'query', titles: titulos.join('|'), redirects: '1', prop: 'pageprops|info', inprop: 'url' });
    const seguir = new Map([...(query.normalized ?? []), ...(query.redirects ?? [])].map((x) => [x.from, x.to]));
    const paginas = new Map((query.pages ?? []).map((p) => [p.title, p]));
    // Pela ordem dos nomes: o primeiro é o mais provável
    for (let titulo of titulos) {
      for (let i = 0; i < 4 && seguir.has(titulo); i++) titulo = seguir.get(titulo);
      const p = paginas.get(titulo);
      if (!p || p.missing || p.invalid || p.pageprops?.disambiguation !== undefined) continue;
      if (outros.some((lista) => lista[0] === p.title)) continue; // foi dar a outra personagem do jogo
      return p.fullurl;
    }
    return null;
  }

  const direta = await abrir(nomes.slice(0, 10));
  if (direta) return direta;
  const { search = [] } = await api({ action: 'query', list: 'search', srsearch: nomes[0], srlimit: '10' });
  const achados = search.map((s) => s.title).filter((t) => !t.includes('/'));
  const certos = melhoresPorNome(achados, (t) => [t], nomes, outros);
  return certos.length ? abrir(certos.slice(0, 3)) : null;
}

// ── API própria do anime ────────────────────────────────────
// Listas pequenas, só com personagens daquela série (a série está garantida). Pede-se a lista uma
// vez; fica em memória. Um anime sem API própria não tem resultados aqui.
const APIS_ANIME = {
  dragonball: async (pedir) => {
    const raiz = 'https://dragonball-api.com/api/characters';
    const r = await pedir('anime', `${raiz}?limit=100`);
    return (r?.items ?? []).map((c) => ({
      nome: c.name,
      imagens: async () => {
        const ficha = await pedir('anime', `${raiz}/${c.id}`);
        return [{ url: c.image, titulo: c.name }, ...(ficha?.transformations ?? []).map((t) => ({ url: t.image, titulo: t.name }))].map((o) => ({
          ...o,
          pagina: `${raiz}/${c.id}`,
        }));
      },
    }));
  },
  demonslayer: async (pedir) => {
    const raiz = 'https://www.demonslayer-api.com/api/v1/characters';
    const r = await pedir('anime', `${raiz}?limit=100`);
    return (r?.content ?? []).map((c) => ({ nome: c.name, imagens: async () => [{ url: c.img, titulo: c.name, pagina: `${raiz}?id=${c.id}` }] }));
  },
};

async function anime({ serie, nomes, outros, pedir }) {
  if (!serie.api) return [];
  const lista = await APIS_ANIME[serie.api](pedir);
  const certos = melhoresPorNome(lista, (c) => [c.nome], nomes, outros);
  return (await Promise.all(certos.map((c) => c.imagens()))).flat().filter((o) => o.url);
}

// ── AniList: uma imagem por personagem ──────────────────────
const CONSULTA_ANILIST = `query ($nome: String) {
  Page(perPage: 10) {
    characters(search: $nome) {
      siteUrl
      name { full alternative }
      image { large }
      media(perPage: 25) { nodes { title { romaji english } } }
    }
  }
}`;

async function anilist({ serie, nomes, outros, pedir }) {
  for (const nome of termos(nomes)) {
    const r = await pedir('anilist', 'https://graphql.anilist.co', { corpo: { query: CONSULTA_ANILIST, variables: { nome } } });
    if (r?.errors?.length) throw new ErroFonte(r.errors[0].message);
    const daSerie = (r?.data?.Page?.characters ?? []).filter((c) => {
      const titulos = (c.media?.nodes ?? []).flatMap((m) => [m.title.romaji, m.title.english]);
      return c.image?.large && !/\/default\.\w+$/.test(c.image.large) && eDaSerie(titulos, serie);
    });
    const certos = melhoresPorNome(daSerie, (c) => [c.name.full, ...(c.name.alternative ?? [])], nomes, outros);
    if (certos.length) return certos.map((c) => ({ url: c.image.large, pagina: c.siteUrl, titulo: c.name.full }));
  }
  return [];
}

// ── MyAnimeList, pela API Tenrai: a imagem principal e a galeria ──
// O Tenrai (https://api.tenrai.org/docs) usa o formato do Jikan v4, que fechou em outubro de 2026.
async function myanimelist({ serie, nomes, outros, pedir }) {
  const tenrai = (caminho) => pedir('tenrai', `https://api.tenrai.org/v1/${caminho}`);
  const imagem = (x) => x?.jpg?.image_url;
  for (const nome of termos(nomes)) {
    const r = await tenrai(`characters?${new URLSearchParams({ q: nome, limit: '25' })}`);
    const parecidos = melhoresPorNome(r?.data ?? [], (c) => [c.name, ...(c.nicknames ?? [])], nomes, outros);
    parecidos.sort((a, b) => (b.favorites ?? 0) - (a.favorites ?? 0));
    // A pesquisa não diz a série: confirma-se na ficha de cada um, do mais conhecido para o menos
    for (const c of parecidos.slice(0, 4)) {
      const ficha = (await tenrai(`characters/${c.mal_id}/full`))?.data;
      const titulos = [...(ficha?.anime ?? []).map((a) => a.anime?.title), ...(ficha?.manga ?? []).map((m) => m.manga?.title)];
      if (!eDaSerie(titulos, serie)) continue;
      const galeria = await tenrai(`characters/${c.mal_id}/pictures`);
      return [imagem(c.images), ...(galeria?.data ?? []).map(imagem)]
        .filter((url) => url && !/questionmark/.test(url))
        .map((url) => ({ url, pagina: c.url, titulo: c.name }));
    }
  }
  return [];
}

// ── Kitsu: uma imagem por personagem ────────────────────────
async function kitsu({ serie, nomes, outros, pedir }) {
  for (const nome of termos(nomes)) {
    const q = new URLSearchParams({ 'filter[name]': nome, 'page[limit]': '10', include: 'mediaCharacters.media' });
    const r = await pedir('kitsu', `https://kitsu.app/api/edge/characters?${q}`, { aceitar: 'application/vnd.api+json' }); // sem isto responde 406
    const incluidos = new Map((r?.included ?? []).map((x) => [`${x.type}/${x.id}`, x]));
    const buscar = (ref) => ref && incluidos.get(`${ref.type}/${ref.id}`);
    const titulosDe = (c) =>
      (c.relationships?.mediaCharacters?.data ?? []).flatMap((ref) => {
        const obra = buscar(buscar(ref)?.relationships?.media?.data)?.attributes;
        return obra ? [obra.canonicalTitle, ...Object.values(obra.titles ?? {})] : [];
      });
    const nomesDe = ({ attributes: a }) => [a.canonicalName ?? a.name, ...Object.values(a.names ?? {}), ...(a.otherNames ?? [])].filter(Boolean);
    const daSerie = (r?.data ?? []).filter((c) => c.attributes?.image?.original && eDaSerie(titulosDe(c), serie));
    const certos = melhoresPorNome(daSerie, nomesDe, nomes, outros);
    if (certos.length) {
      return certos.map((c) => {
        const { image } = c.attributes;
        const medida = image.meta?.dimensions?.original;
        return {
          url: image.original,
          largura: medida?.width ?? undefined,
          altura: medida?.height ?? undefined,
          pagina: `https://kitsu.app/api/edge/characters/${c.id}`, // o Kitsu só mostra a personagem na API
          titulo: nomesDe(c)[0],
        };
      });
    }
  }
  return [];
}

export const FONTES = {
  anilist: { nome: 'AniList', procurar: anilist },
  myanimelist: { nome: 'MyAnimeList', procurar: myanimelist },
  kitsu: { nome: 'Kitsu', procurar: kitsu },
  anime: { nome: 'API do anime', procurar: anime },
};
