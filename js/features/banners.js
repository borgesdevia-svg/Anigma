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

// O nome que o site dá a um banner do passe; «guardado» é o que está na conta (o de quando foi ganho)
export const nomeBanner = (id, guardado) => doPasse(BANNERS_PASSE, id)?.nome || guardado || 'Banner';

// ── Banner animado do passe ─────────────────────────────────
// Começa parado. A animação só é pedida quando o banner aparece no ecrã, e nunca com «reduzir
// movimento» ligado; se não carregar, fica a imagem parada.
const menosMovimento = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
const vistos = new WeakSet();

function escolherImagem(img) {
  const { parada, animada } = img.dataset;
  if (menosMovimento.matches) img.src = parada;
  else if (vistos.has(img)) {
    const pedido = new Image();
    pedido.onload = () => {
      if (!menosMovimento.matches) img.src = animada;
    };
    pedido.src = animada;
  }
}
menosMovimento?.addEventListener('change', () => document.querySelectorAll('img[data-animada]').forEach(escolherImagem));

const vigia =
  globalThis.IntersectionObserver &&
  new IntersectionObserver((entradas) => {
    for (const { isIntersecting, target } of entradas) {
      if (!isIntersecting) continue;
      vigia.unobserve(target);
      vistos.add(target);
      escolherImagem(target);
    }
  });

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
  if (doSite?.animado) {
    img.dataset.parada = src;
    img.dataset.animada = doSite.animado;
    vigia?.observe(img);
  }
  return img;
}
