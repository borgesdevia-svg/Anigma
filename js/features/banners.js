// banners.js — banners vendidos na loja (11_loja_direta.sql, tipo 'banner') e desenho de qualquer banner
// equipado, incluindo os ganhos no passe (passe-cosmeticos.js).
// Na conta fica só o id (ex.: "loja_naruto"); a imagem vem do próprio site.
// foco = object-position: num banner só se vê uma faixa da imagem, e é ele que lá põe as caras.
// Para juntar um: imagem em public/imagens/, linha aqui e linha em catalogo_loja.

import { anigmaUrlSegura } from '../core/util.js';
import { BANNERS_PASSE, doPasse } from './passe-cosmeticos.js';

export const BANNERS_LOJA = {
  loja_dragonball: { img: '/imagens/animes/dragon-ball.webp', foco: '50% 74%' },
  loja_jjk: { img: '/imagens/animes/jujutsu-kaisen.webp', foco: '50% 32%' },
  loja_demonslayer: { img: '/imagens/animes/demon-slayer.webp', foco: '50% 22%' },
  loja_naruto: { img: '/imagens/animes/naruto.webp', foco: '50% 54%' },
  loja_aot: { img: '/imagens/animes/attack-on-titan.webp', foco: '50% 10%' },
  loja_onepiece: { img: '/imagens/animes/one-piece.webp', foco: '50% 36%' },
  loja_jojo: { img: '/imagens/animes/jojo.webp', foco: '50% 20%' },
};

const bannerDoSite = (id) => doPasse(BANNERS_LOJA, id) || doPasse(BANNERS_PASSE, id);

// Cria a <img> de um banner equipado (id da loja ou do passe, ou URL); null se não for seguro mostrá-lo
export function anigmaCriarBanner(valor) {
  const id = typeof valor === 'string' ? valor.trim() : '';
  const doSite = bannerDoSite(id);
  const src = doSite ? doSite.img : anigmaUrlSegura(id);
  if (!src) return null;
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  if (doSite) img.style.objectPosition = doSite.foco;
  return img;
}
