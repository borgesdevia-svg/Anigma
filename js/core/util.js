// util.js — utilitários partilhados: escape de HTML, URLs seguros e media de avatar.

import { ANIGMA_STORAGE_URL, ANIGMA_AVATAR_PADRAO } from './config.js';
import { AVATARES_PASSE, doPasse } from '../features/passe-cosmeticos.js';

// Escapa texto para interpolar em HTML (preferir textContent sempre que possível)
export function anigmaEscape(valor) {
  return String(valor ?? '').replace(/[&<>"'`]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;',
  }[c]));
}

// Devolve o URL se for seguro para usar em src (https: ou caminho do storage do projeto); senão null
export function anigmaUrlSegura(valor) {
  if (typeof valor !== 'string') return null;
  const v = valor.trim();
  if (!v) return null;
  // caminho relativo a um bucket do próprio projeto (ex.: "avatares/x.webp")
  if (/^[A-Za-z0-9_-]+\/[A-Za-z0-9_./-]+$/.test(v) && !v.includes('..')) {
    return ANIGMA_STORAGE_URL + v;
  }
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u.href : null;
  } catch (e) { return null; }
}

// Avatar seguro: id de um avatar do passe ou URL (cai no avatar padrão se não for nenhum dos dois)
export function anigmaAvatarUrl(valor) {
  return doPasse(AVATARES_PASSE, valor)?.img || anigmaUrlSegura(valor) || ANIGMA_AVATAR_PADRAO;
}

// Cria <img> ou <video> para um avatar, sem innerHTML
export function anigmaCriarMedia(url, className, alt) {
  const seguro = anigmaAvatarUrl(url);
  const isVideo = /\.(webm|mp4)(\?|$)/i.test(seguro);
  const el = document.createElement(isVideo ? 'video' : 'img');
  if (isVideo) { el.autoplay = true; el.loop = true; el.muted = true; el.playsInline = true; }
  else el.alt = alt || 'Avatar';
  if (className) el.className = className;
  el.src = seguro;
  return el;
}

// Injeta CSS num <style> no fim do <head> (uma vez por id). Usado pelos componentes cujo CSS
// tem de vir depois do CSS das páginas (estilos de nome, conquistas), como sempre veio.
export function anigmaInjetarCss(id, texto) {
  if (document.getElementById(id)) return;
  const s = document.createElement('style');
  s.id = id;
  s.textContent = texto;
  (document.head || document.documentElement).appendChild(s);
}
