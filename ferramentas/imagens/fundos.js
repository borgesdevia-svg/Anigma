// fundos.js — imagens grandes de um anime, para cabeçalhos, banners e recortes: Wallhaven e as capas
// oficiais do Kitsu. Nenhuma precisa de chave. O Wallhaven é feito de envios de utilizadores: quem
// escolhe vê sempre a imagem antes.
import { eDaSerie } from './series.js';
import { ErroFonte } from './pedidos.js';

// O nome sozinho traz outras séries («Asuna»): junta-se sempre o título do anime
const comSerie = (nome, serie) => (eDaSerie([nome], serie) ? nome : `${serie.titulos[0]} ${nome}`);

async function wallhaven({ serie, nomes, pedir, minimo = '1600x500', folha = 1 }) {
  for (const nome of nomes.slice(0, 3)) {
    // categories=010: só anime; purity=100: só imagens próprias para todos
    const q = new URLSearchParams({ q: comSerie(nome, serie), categories: '010', purity: '100', atleast: minimo, sorting: 'relevance', page: String(folha) });
    const r = await pedir('wallhaven', `https://wallhaven.cc/api/v1/search?${q}`);
    if (r?.error) throw new ErroFonte(r.error);
    const boas = (r?.data ?? []).filter((x) => x.purity === 'sfw' && x.path);
    if (boas.length) {
      return boas.map((x) => ({ url: x.path, miniatura: x.thumbs?.large, largura: x.dimension_x, altura: x.dimension_y, pagina: x.url, titulo: nome }));
    }
  }
  return [];
}

async function capasKitsu({ serie, folha = 1, pedir }) {
  if (folha > 1) return []; // são poucas: vêm todas na primeira
  const q = new URLSearchParams({ 'filter[text]': serie.titulos[0], 'page[limit]': '20', 'fields[anime]': 'canonicalTitle,titles,coverImage,nsfw,slug' });
  const r = await pedir('kitsu', `https://kitsu.app/api/edge/anime?${q}`, { aceitar: 'application/vnd.api+json' });
  return (r?.data ?? [])
    .map((x) => x.attributes)
    .filter((a) => a?.coverImage?.large && !a.nsfw && eDaSerie([a.canonicalTitle, ...Object.values(a.titles ?? {})], serie))
    .map((a) => ({
      url: a.coverImage.large,
      miniatura: a.coverImage.tiny,
      largura: a.coverImage.meta?.dimensions?.large?.width ?? undefined,
      altura: a.coverImage.meta?.dimensions?.large?.height ?? undefined,
      pagina: a.slug ? `https://kitsu.app/anime/${a.slug}` : null,
      titulo: a.canonicalTitle,
    }));
}

export const FUNDOS = {
  wallhaven: { nome: 'Wallhaven', procurar: wallhaven },
  capas: { nome: 'Capas do Kitsu', procurar: capasKitsu },
};
