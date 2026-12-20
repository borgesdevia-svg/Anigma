// tema-fx.js — utilitários partilhados pelos efeitos dos temas (js/ui/temas/<tema>.js):
// contentor de imagens flutuantes e o canvas de fundo.

import { ANIGMA_STORAGE_URL } from '../core/config.js';

export const STORAGE_URL = ANIGMA_STORAGE_URL + 'temas/';

// ── Utilitários assets flutuantes ─────────────────────────────
export function obterContainerAssets() {
  let container = document.getElementById('themeAssetsContainer');
  if (!container) {
    container = document.createElement('div');
    container.id = 'themeAssetsContainer';
    container.className = 'theme-assets-container';
    document.body.prepend(container);
  }
  return container;
}

export function limparAssets() {
  const container = document.getElementById('themeAssetsContainer');
  if (container) {
    container.innerHTML = '';
  }
}

// ── Utilitários canvas ────────────────────────────────────────
export function obterCanvas() {
  let c = document.getElementById('oceanCanvas');
  if (!c) { c=document.createElement('canvas'); c.id='oceanCanvas'; c.className='ocean-canvas'; document.body.prepend(c); }
  c.style.display='block'; return c;
}
// Um único listener de resize para o canvas partilhado (antes acumulava um por troca de tema)
let _resizeCanvasLigado = false;
export function redimCanvas(c) {
  c.width=window.innerWidth; c.height=window.innerHeight;
  if (_resizeCanvasLigado) return;
  _resizeCanvasLigado = true;
  window.addEventListener('resize',()=>{
    const cv=document.getElementById('oceanCanvas');
    if(cv){cv.width=window.innerWidth;cv.height=window.innerHeight;}
  });
}
export function limparCanvas() {
  const c=document.getElementById('oceanCanvas');
  if(c){c.style.display='none';c.getContext('2d').clearRect(0,0,c.width,c.height);}
}
