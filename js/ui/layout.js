// layout.js — sidebar comum (logótipo, navegação, gaveta em mobile), ícones SVG, modal e toasts acessíveis.
// Só apresentação: não toca em pontos, diamantes, Supabase nem estado dos jogos.
// montarLayout() é chamado pela entrada de cada página (js/paginas/comum.js), depois de
// a página ter o seu <main> (os jogos desenham-no primeiro).

// ── Ícones (traço 2px, herdam currentColor) ─────────────────
const ICONES = {
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  gem: '<path d="M6 3h12l4 6-10 12L2 9l4-6z"/><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v2z"/><path d="M14 5v14" stroke-dasharray="2 3"/>',
  star: '<polygon points="12 2 15 9 22 9.5 16.5 14.5 18 22 12 18 6 22 7.5 14.5 2 9.5 9 9 12 2"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  menu: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
  close: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  chevron: '<polyline points="6 9 12 15 18 9"/>',
  check: '<polyline points="4 12 10 18 20 6"/>',
  alert: '<path d="M12 3 2 20h20L12 3z"/><line x1="12" y1="10" x2="12" y2="14"/><line x1="12" y1="17" x2="12" y2="17.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><line x1="12" y1="8" x2="12" y2="8.5"/>',
  x: '<circle cx="12" cy="12" r="9"/><line x1="9" y1="9" x2="15" y2="15"/><line x1="15" y1="9" x2="9" y2="15"/>',
  flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="10.5" x2="15.4" y2="6.5"/><line x1="8.6" y1="13.5" x2="15.4" y2="17.5"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
  refresh: '<polyline points="21 4 21 10 15 10"/><path d="M20 14a8 8 0 1 1-2-8l3 4"/>',
  home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/>',
  search: '<circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/>',
  arrowRight: '<line x1="4" y1="12" x2="20" y2="12"/><polyline points="14 6 20 12 14 18"/>',
  chevronLeft: '<polyline points="15 6 9 12 15 18"/>',
  chevronRight: '<polyline points="9 6 15 12 9 18"/>',
  pause: '<line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.5-1.5-2-1.5-3.5S14 13 15.5 13H18a3 3 0 0 0 3-3c0-3.9-4-7-9-7z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><line x1="6" y1="10" x2="6" y2="10.01"/><line x1="10" y1="10" x2="10" y2="10.01"/><line x1="14" y1="10" x2="14" y2="10.01"/><line x1="18" y1="10" x2="18" y2="10.01"/><line x1="7" y1="14" x2="17" y2="14"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
};

// ── Logótipo: símbolo próprio (Λ com um diamante — o "?" do enigma) ──
// Usado na sidebar e disponível para as outras páginas (anigmaLogo()).
let _logoN = 0;
export function anigmaLogo(tam) {
  const id = 'anigmaLogoG' + (++_logoN);
  const t = tam ? ` width="${tam}" height="${tam}"` : '';
  return `<svg class="logo-mark" viewBox="0 0 32 32"${t} aria-hidden="true" focusable="false"><defs><linearGradient id="${id}" x1="6" y1="3" x2="27" y2="29" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#c4a8ff"/><stop offset="1" stop-color="#6d28d9"/></linearGradient></defs><path d="M16 2.5 30 29h-7.2L16 15.6 9.2 29H2z" fill="url(#${id})"/><path d="M16 20.3l3.1 4.3-3.1 4.1-3.1-4.1z" fill="currentColor"/></svg>`;
}
export function anigmaIcone(nome, tam) {
  const d = ICONES[nome] || '';
  const t = tam ? ` width="${tam}" height="${tam}"` : '';
  return `<svg class="ico" viewBox="0 0 24 24"${t} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
}
const ico = anigmaIcone;

// ── Caminhos (absolutos: o site é servido na raiz do domínio) ──
const prefixo = '/';
const ficheiro = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
const pasta = (location.pathname.match(/\/(jogos|loja|ranking|admin)\//i) || [])[1];
const pastaMin = pasta ? pasta.toLowerCase() : '';

function ativo(chave) {
  // «Início» só na página inicial: nas páginas de jogo e de autenticação nenhuma entrada fica ativa
  if (chave === 'jogar') return !pastaMin && (ficheiro === 'index.html' || ficheiro === '');
  if (chave === 'ranking') return pastaMin === 'ranking';
  if (chave === 'loja') return pastaMin === 'loja';
  if (chave === 'passe') return ficheiro === 'season-pass.html';
  if (chave === 'admin') return pastaMin === 'admin';
  return false;
}
function link(chave, href, icone, texto, extra) {
  return `<a class="btn-nav${ativo(chave) ? ' active' : ''}" href="${prefixo}${href}"${ativo(chave) ? ' aria-current="page"' : ''}${extra || ''}>${ico(icone)}<span>${texto}</span></a>`;
}

// ── Sidebar (cabeçalho do site) ─────────────────────────────
// Desktop: barra lateral fixa. Até 960px: barra de topo + gaveta (#navPanel) com o mesmo conteúdo.
// Os ids (headerStats, headerPontos, headerDiamantes, btnLogin, btnLoja, btnSeasonPass, themeWrap,
// themeBtn, themeLabel, themeMenu) são usados por auth.js, tema.js e pelos jogos: não mudar.
function htmlCabecalho() {
  const admin = pastaMin === 'admin' ? link('admin', 'admin/admin.html', 'shield', 'Admin') : '';
  return `
  <a class="logo-wrap" href="${prefixo}index.html" aria-label="Anigma, página inicial">
    ${anigmaLogo()}<span class="logo-word" aria-hidden="true">ANIGMA</span>
  </a>
  <div class="header-stats" id="headerStats" style="display:none;" aria-label="Os teus pontos e diamantes">
    <div class="header-stat" title="Pontos"><span class="header-stat-icon">${ico('star')}</span><span class="header-stat-val" id="headerPontos">0</span><span class="sr-only"> pontos</span></div>
    <div class="header-stat" title="Diamantes"><span class="header-stat-icon">${ico('gem')}</span><span class="header-stat-val" id="headerDiamantes">0</span><span class="sr-only"> diamantes</span></div>
  </div>
  <button type="button" class="nav-toggle" id="navToggle" aria-expanded="false" aria-controls="navPanel" aria-label="Abrir menu">${ico('menu', 22)}</button>
  <div class="sb-backdrop" id="navBackdrop" hidden></div>
  <div class="header-right" id="navPanel">
    <div class="sb-drawer-head">
      <span class="sb-drawer-title">Menu</span>
      <button type="button" class="btn btn-icon btn-ghost sb-close" id="navClose" aria-label="Fechar menu">${ico('close', 20)}</button>
    </div>
    <nav class="header-nav" aria-label="Principal">
      ${link('jogar', 'index.html', 'home', 'Início')}
      ${link('ranking', 'ranking/ranking.html', 'trophy', 'Ranking')}
      ${link('loja', 'loja/loja.html', 'gem', 'Loja', ' id="btnLoja"')}
      ${link('passe', 'season-pass.html', 'ticket', 'Passe', ' id="btnSeasonPass"')}
      ${admin}
    </nav>
    <a class="sb-promo" href="${prefixo}season-pass.html">
      <span class="sb-promo-ico">${ico('crown')}</span>
      <span class="sb-promo-title">Passe Anigma</span>
      <span class="sb-promo-text">Desbloqueia recompensas exclusivas.</span>
      <span class="sb-promo-cta">Saber mais ${ico('arrowRight', 14)}</span>
    </a>
    <div class="header-tools">
      <div class="theme-wrap" id="themeWrap">
        <button type="button" class="btn-theme" id="themeBtn" aria-haspopup="true" aria-expanded="false">
          ${ico('palette', 16)}<span class="btn-theme-txt">Tema: <span id="themeLabel">Dark</span></span><span class="theme-indicator" aria-hidden="true"></span>${ico('chevron', 14)}
        </button>
        <div class="theme-menu" id="themeMenu" role="menu"></div>
      </div>
      <a class="btn-login" href="${prefixo}login.html" id="btnLogin">${ico('user', 16)}<span>Login</span></a>
    </div>
  </div>`;
}

const MQ_GAVETA = '(max-width: 960px)';

function montarCabecalho() {
  const antigo = document.querySelector('body > header');
  const h = document.createElement('header');
  h.className = 'site-header';
  h.innerHTML = htmlCabecalho();
  if (antigo) antigo.replaceWith(h);
  else {
    const ov = document.querySelector('body > .bg-overlay');
    const main = document.querySelector('main');
    if (ov) ov.insertAdjacentElement('afterend', h);
    else if (main) main.parentNode.insertBefore(h, main);
    else document.body.insertBefore(h, document.body.firstChild);
    if (!document.querySelector('link[rel~="icon"]')) {
      const l = document.createElement('link'); l.rel = 'icon'; l.href = prefixo + 'imagens/logo-site.png'; document.head.appendChild(l);
    }
  }
  // O body reserva o espaço da sidebar (css/base.css: body.has-sidebar)
  document.body.classList.add('has-sidebar');
  // "Skip link" para teclado
  if (!document.querySelector('.skip-link')) {
    const main = document.querySelector('main');
    if (main) {
      if (!main.id) main.id = 'conteudo';
      const a = document.createElement('a');
      a.className = 'skip-link'; a.href = '#' + main.id; a.textContent = 'Saltar para o conteúdo';
      document.body.insertBefore(a, document.body.firstChild);
    }
  }

  // ── Gaveta (só em ecrãs estreitos) ──
  const btn = h.querySelector('#navToggle');
  const painel = h.querySelector('#navPanel');
  const fundo = h.querySelector('#navBackdrop');
  const btnFechar = h.querySelector('#navClose');
  const mq = window.matchMedia(MQ_GAVETA);
  const aberta = () => painel.classList.contains('open');
  // Em modo gaveta e fechada, o painel sai da ordem de tabulação (inert)
  const sincronizarInert = () => { painel.inert = mq.matches && !aberta(); };
  const fechar = (devolverFoco) => {
    if (!aberta()) return;
    painel.classList.remove('open');
    fundo.hidden = true;
    document.body.classList.remove('nav-aberta');
    btn.setAttribute('aria-expanded', 'false');
    sincronizarInert();
    if (devolverFoco) btn.focus();
  };
  const abrir = () => {
    painel.classList.add('open');
    fundo.hidden = false;
    document.body.classList.add('nav-aberta');
    btn.setAttribute('aria-expanded', 'true');
    sincronizarInert();
    (painel.querySelector('.btn-nav.active') || painel.querySelector('.btn-nav'))?.focus();
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (aberta()) fechar(true); else abrir(); });
  btnFechar.addEventListener('click', () => fechar(true));
  fundo.addEventListener('click', () => fechar(true));
  document.addEventListener('keydown', (e) => {
    if (!aberta()) return;
    if (e.key === 'Escape') { fechar(true); return; }
    if (e.key === 'Tab') {
      // Foco preso na gaveta enquanto está aberta
      const f = [...painel.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  mq.addEventListener('change', () => { fechar(false); sincronizarInert(); });
  sincronizarInert();
}

// ── Rodapé com ano atual ────────────────────────────────────
function ajustarRodape() {
  document.querySelectorAll('footer').forEach((f) => {
    const ano = f.querySelector('[data-ano]');
    if (ano) ano.textContent = String(new Date().getFullYear());
    else if (/©|&copy;|\b20\d\d\b/.test(f.textContent)) {
      f.innerHTML = `&copy; <span data-ano>${new Date().getFullYear()}</span> ANIGMA`;
    }
  });
}

// ── Toasts ──────────────────────────────────────────────────
function regiaoToasts() {
  let r = document.getElementById('toastRegion');
  if (!r) {
    r = document.createElement('div');
    r.id = 'toastRegion'; r.className = 'toast-region';
    r.setAttribute('role', 'status'); r.setAttribute('aria-live', 'polite');
    document.body.appendChild(r);
  }
  return r;
}
// tipo: 'ok' | 'erro' | 'aviso' | 'info'
export function anigmaToast(mensagem, tipo, ms) {
  const t = tipo || 'info';
  const el = document.createElement('div');
  el.className = 'toast toast-' + t;
  const icone = { ok: 'check', erro: 'x', aviso: 'alert', info: 'info' }[t] || 'info';
  el.innerHTML = `<span class="toast-ico">${ico(icone, 18)}</span><span class="toast-txt"></span><button type="button" class="toast-x" aria-label="Fechar">${ico('close', 14)}</button>`;
  el.querySelector('.toast-txt').textContent = String(mensagem ?? '');
  const fechar = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 220); };
  el.querySelector('.toast-x').addEventListener('click', fechar);
  regiaoToasts().appendChild(el);
  setTimeout(fechar, ms || 5000);
  return el;
}

// ── Modal (alert / confirm / prompt) ─────────────────────────────────
// Mensagens antigas começam por ✅ ❌ ⚠️: passam a ícone + cor.
function classificar(msg) {
  let m = String(msg ?? '');
  let tipo = 'info';
  const mt = m.match(/^\s*(✅|❌|⚠️?|🎉)\s*/u);
  if (mt) { tipo = { '✅': 'ok', '🎉': 'ok', '❌': 'erro' }[mt[1]] || 'aviso'; m = m.slice(mt[0].length); }
  else if (/^\s*Erro\b/i.test(m)) tipo = 'erro';
  return { texto: m, tipo };
}

const fila = [];
let aAbrir = false;
function abrirModal(opcoes) {
  return new Promise((resolve) => { fila.push({ opcoes, resolve }); if (!aAbrir) proximo(); });
}
function proximo() {
  const item = fila.shift();
  if (!item) { aAbrir = false; return; }
  aAbrir = true;
  const { opcoes, resolve } = item;
  const anterior = document.activeElement;
  const { texto, tipo } = classificar(opcoes.mensagem);
  const id = 'dlg' + Date.now();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `
    <div class="modal-box modal-${tipo}" role="${opcoes.confirmar ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="${id}t" aria-describedby="${id}d" tabindex="-1">
      <div class="modal-ico">${ico({ ok: 'check', erro: 'x', aviso: 'alert', info: 'info' }[tipo], 26)}</div>
      <h2 class="modal-titulo" id="${id}t"></h2>
      <p class="modal-texto" id="${id}d"></p>
      <div class="modal-acoes"></div>
    </div>`;
  const caixa = ov.querySelector('.modal-box');
  ov.querySelector('.modal-titulo').textContent = opcoes.titulo || (opcoes.entrada ? 'Introduzir' : opcoes.confirmar ? 'Confirmar' : { ok: 'Feito', erro: 'Algo correu mal', aviso: 'Atenção', info: 'Aviso' }[tipo]);
  ov.querySelector('.modal-texto').textContent = texto;
  const acoes = ov.querySelector('.modal-acoes');
  let campo = null;
  if (opcoes.entrada) {
    campo = document.createElement('input');
    campo.type = 'text'; campo.className = 'modal-input'; campo.autocomplete = 'off';
    campo.setAttribute('aria-labelledby', id + 'd');
    if (opcoes.placeholder) campo.placeholder = opcoes.placeholder;
    campo.value = opcoes.valor || '';
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fechar(campo.value); } });
    acoes.parentNode.insertBefore(campo, acoes);
  }
  // Valor ao cancelar: prompt → null; confirm → false; alert → undefined
  const cancelado = opcoes.entrada ? null : opcoes.confirmar ? false : undefined;
  const fechar = (valor) => {
    document.removeEventListener('keydown', teclas, true);
    ov.classList.add('saindo');
    setTimeout(() => { ov.remove(); if (anterior && anterior.focus) anterior.focus(); resolve(valor); proximo(); }, 160);
  };
  let btnCancelar = null;
  if (opcoes.confirmar) {
    btnCancelar = document.createElement('button');
    btnCancelar.type = 'button'; btnCancelar.className = 'modal-btn modal-btn-sec'; btnCancelar.textContent = 'Cancelar';
    btnCancelar.addEventListener('click', () => fechar(cancelado));
    acoes.appendChild(btnCancelar);
  }
  const btnOk = document.createElement('button');
  btnOk.type = 'button'; btnOk.className = 'modal-btn modal-btn-pri'; btnOk.textContent = opcoes.confirmar ? (opcoes.entrada ? 'OK' : 'Confirmar') : 'OK';
  btnOk.addEventListener('click', () => fechar(opcoes.entrada ? campo.value : opcoes.confirmar ? true : undefined));
  acoes.appendChild(btnOk);
  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(cancelado); }
    else if (e.key === 'Tab') {
      const f = [...caixa.querySelectorAll('input, button')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      else if (i === -1) { e.preventDefault(); f[0].focus(); }
    }
  }
  document.addEventListener('keydown', teclas, true);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) fechar(cancelado); });
  document.body.appendChild(ov);
  (campo || btnCancelar || btnOk).focus();
}

export const anigmaAlert = (mensagem) => abrirModal({ mensagem, confirmar: false });
export const anigmaConfirm = (mensagem) => abrirModal({ mensagem, confirmar: true });
// Promise<string|null>: o texto introduzido, ou null se cancelar (como window.prompt)
export const anigmaPrompt = (mensagem, valor, placeholder) =>
  abrirModal({ mensagem, confirmar: true, entrada: true, valor, placeholder });

// ── Arranque ────────────────────────────────────────────────
let _montado = false;
export function montarLayout() {
  if (_montado) return;
  _montado = true;
  montarCabecalho();
  ajustarRodape();
  // O botão do tema mantém aria-expanded em sincronia com o menu
  document.addEventListener('click', () => {
    const m = document.getElementById('themeMenu'), b = document.getElementById('themeBtn');
    if (m && b) b.setAttribute('aria-expanded', String(m.classList.contains('open')));
  });
}
