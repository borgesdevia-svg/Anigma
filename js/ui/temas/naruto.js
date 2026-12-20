// temas/naruto.js — efeito visual do tema (carregado a pedido pelo tema.js com import(), só quando o tema fica ativo)
import { STORAGE_URL, obterContainerAssets } from '../tema-fx.js';

// ── NARUTO — Folhas de Konoha (laranja/verde) ────────────────
function iniciarNaruto() {
  const c = document.getElementById('sakuraContainer') || (() => {
    const d = document.createElement('div'); d.id='sakuraContainer'; d.className='sakura-container'; document.body.prepend(d); return d;
  })();
  c.innerHTML = '';
  const emojis = ['🍃','🍂','🍁','✦'];
  for (let i = 0; i < 30; i++) {
    const p = document.createElement('div');
    p.style.cssText = `position:fixed;top:-20px;left:${Math.random()*100}vw;font-size:${Math.random()*12+8}px;animation:folhaKonoha ${Math.random()*6+4}s linear ${Math.random()*5}s infinite;opacity:${Math.random()*0.5+0.3};pointer-events:none;z-index:0;`;
    p.textContent = emojis[Math.floor(Math.random()*emojis.length)];
    c.appendChild(p);
  }
  const assets = obterContainerAssets();
  assets.innerHTML = `<img src="${STORAGE_URL}kunai.webp" class="theme-float-asset asset-right-top" alt="">`;
}
function pararNaruto() {
  const c = document.getElementById('sakuraContainer'); if(c) c.innerHTML='';
}

export { iniciarNaruto as iniciar, pararNaruto as parar };
