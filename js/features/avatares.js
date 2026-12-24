// avatares.js — avatares das caixas da loja: nome, raridade e imagem de cada um.
// Os quatro primeiros estão aqui; os outros vêm de avatares-caixas.js, que é escrito por
// «npm run imagens» (separador «Avatares»). O que sai nas caixas é decidido pelo servidor
// (catalogo_caixas; supabase/sql/16_avatares_caixas.sql, gerado pela mesma ferramenta).
// Só dados: corre em Node e no browser.

import { ANIGMA_STORAGE_URL } from '../core/config.js';
import DA_FERRAMENTA from './avatares-caixas.js';

// A chave é o que fica guardado na conta: o URL (os quatro primeiros) ou um id «av_…» (os outros).
export const AVATARES_ORIGINAIS = {
  [ANIGMA_STORAGE_URL + 'avatares/bulma.webp']: { nome: 'Bulma', raridade: 'easy' },
  [ANIGMA_STORAGE_URL + 'avatares/naruto.webp']: { nome: 'Naruto', raridade: 'medium' },
  [ANIGMA_STORAGE_URL + 'avatares/benimaru.webp']: { nome: 'Benimaru', raridade: 'hard' },
  [ANIGMA_STORAGE_URL + 'avatares/rengoku.webp']: { nome: 'Rengoku', raridade: 'impossible' },
};

// Junta os da ferramenta aos originais (que ela também pode mudar de nome, de raridade ou retirar)
export function juntarAvatares(daFerramenta) {
  const originais = Object.entries(AVATARES_ORIGINAIS).map(([url, a]) => [url, { ...a, img: url, ...daFerramenta[url] }]);
  return { ...Object.fromEntries(originais), ...Object.fromEntries(Object.entries(daFerramenta).filter(([id]) => !Object.hasOwn(AVATARES_ORIGINAIS, id))) };
}

// valor → { nome, raridade, img, animado?, retirado? }. Retirado: já não sai nas caixas, mas continua
// a ser de quem o ganhou.
export const AVATARES_CAIXAS = juntarAvatares(DA_FERRAMENTA);

export const RARITY_CONFIG = {
  easy:       { label: 'Comum',      color: '#31f700', chance: 60 },
  medium:     { label: 'Raro',       color: '#ffcc00', chance: 30 },
  hard:       { label: 'Épico',      color: '#ff0000', chance: 9  },
  impossible: { label: 'Lendário',   color: '#4d1283', chance: 1  }
};

// raridade → avatares que saem hoje nas caixas
export const AVATARES = Object.fromEntries(Object.keys(RARITY_CONFIG).map((raridade) => [
  raridade,
  Object.keys(AVATARES_CAIXAS).filter((v) => AVATARES_CAIXAS[v].raridade === raridade && !AVATARES_CAIXAS[v].retirado),
]));

// A linha de um avatar das caixas; null se o valor não for um deles
export const avatarDaCaixa = (valor) => (typeof valor === 'string' && Object.hasOwn(AVATARES_CAIXAS, valor) ? AVATARES_CAIXAS[valor] : null);

// O que a loja mostra de um prémio. Um «av_…» que não está na lista (o servidor já o dá, mas a página
// aberta é de antes dele) não tem nome nem raridade para mostrar. Outro endereço fora da lista (posto à
// mão no catálogo) tem imagem, mas a raridade não se sabe: não se inventa.
export function infoDoPremio(valor) {
  const avatar = avatarDaCaixa(valor);
  if (!avatar && String(valor).startsWith('av_')) {
    return { url: valor, name: 'Recarrega a página para veres o prémio', porConhecer: true, animado: false, rarityLabel: '', rarityColor: '' };
  }
  const name = avatar?.nome || 'Avatar';
  const animado = !!avatar?.animado;
  const rarityKey = avatar?.raridade;
  // «Prémio» e não vazio: a loja desenha o contorno da etiqueta, que sem texto ficava uma bola vazia
  if (!Object.hasOwn(RARITY_CONFIG, rarityKey)) return { url: valor, name, animado, rarityLabel: 'Prémio', rarityColor: '' };
  const { label, color } = RARITY_CONFIG[rarityKey];
  return { url: valor, name, animado, rarityKey, rarityLabel: label, rarityColor: color };
}
