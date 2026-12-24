// premium-banner.js — banners animados do passe, usados pelo perfil:
//   'epoca'   → banner Premium da época atual (quem tem Premium e não escolheu outro banner);
//   'frieren' → sp_frieren_banner, ganho nas épocas 1 e 2: fica como era, para quem o tem.

import { anigmaEpoca } from '../core/supabase.js';
import { CABECALHO_PASSE } from '../features/passe-cosmeticos.js';

const RUNAS = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᛁ', 'ᛇ', 'ᛈ', 'ᛊ', 'ᛏ', 'ᛒ', 'ᛖ', 'ᛗ', 'ᛚ', 'ᛞ', 'ᛟ'];
const VARIANTES = {
  epoca: { classe: 'sp-banner-epoca', icone: '👑', sub: 'SEASON PASS PREMIUM', cores: ['#c9fff4', '#ffe0a8'] },
  frieren: { classe: 'sp-banner-frieren', icone: '✨', sub: 'SEASON PASS', cores: ['rgba(200,169,110,0.7)', 'rgba(140,180,230,0.6)'] },
};

// Devolve o elemento do banner, pronto a pôr na página
export function criarBannerPasse(variante, isPremium) {
  const v = VARIANTES[variante];
  const banner = document.createElement('div');
  banner.className = `sp-premium-banner ${v.classe}`;
  banner.innerHTML = `
    <div class="sp-premium-banner-bg"></div>
    <div class="sp-banner-particles"></div>
    <div class="sp-banner-content">
      <div class="sp-banner-left">
        <div class="sp-banner-icon" aria-hidden="true">${v.icone}</div>
        <div class="sp-banner-text">
          <div class="sp-banner-title"></div>
          <div class="sp-banner-sub">${v.sub}</div>
        </div>
      </div>
      ${isPremium ? '<div class="sp-banner-badge">★ PREMIUM ATIVO</div>' : ''}
    </div>`;

  // A mesma arte do cabeçalho do Season Pass
  if (variante === 'epoca') {
    banner.style.setProperty('--arte-passe', `url("${CABECALHO_PASSE.img}")`);
    banner.style.setProperty('--arte-passe-foco', CABECALHO_PASSE.foco);
  }

  const titulo = banner.querySelector('.sp-banner-title');
  if (variante === 'frieren') titulo.textContent = 'FRIEREN';
  else anigmaEpoca().then((ep) => { if (ep) titulo.textContent = `ÉPOCA ${ep.numero} · ${String(ep.nome).toUpperCase()}`; });

  animar(banner, v, variante === 'frieren');
  return banner;
}

function animar(banner, v, comRunas) {
  const particulas = banner.querySelector('.sp-banner-particles');
  const ao = (min, variacao) => min + Math.random() * variacao;
  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    p.className = 'sp-banner-particle';
    const t = comRunas ? ao(1.5, 2.5) : ao(4, 7);
    p.style.cssText = `width:${t}px;height:${t}px;left:${ao(0, 100)}%;top:${ao(0, 100)}%;background:${v.cores[i % 2]};
      --dur:${ao(2, 3)}s;--delay:${ao(0, 3)}s;--lo:${ao(0.2, 0.2)};--hi:${ao(0.6, 0.4)};`;
    particulas.appendChild(p);
  }
  if (!comRunas) return;
  for (let i = 0; i < 8; i++) {
    const r = document.createElement('div');
    r.className = 'sp-banner-rune';
    r.textContent = RUNAS[Math.floor(Math.random() * RUNAS.length)];
    r.style.cssText = `left:${ao(5, 90)}%;top:${ao(10, 70)}%;--sz:${ao(0.8, 0.8)}rem;--dur:${ao(5, 6)}s;--delay:${ao(0, 4)}s;`;
    banner.appendChild(r);
  }
}
