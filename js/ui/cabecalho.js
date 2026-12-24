// cabecalho.js — HTML do cabeçalho (sidebar): a única fonte do markup.
// O Vite (vite.config.js) põe-no já no HTML de cada página, em dev e no build, para a sidebar
// existir na primeira pintura; o layout.js só lhe liga os eventos.
// Tem de poder correr em Node: nada de window nem localStorage aqui, e o document só atrás de um
// «typeof» (o fim do ficheiro formata o saldo, no browser).

// ── Ícones (traço 2px, herdam currentColor) ─────────────────
const ICONES = {
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  // Diamantes e pontos: a moeda do Anigma (olhos do logótipo recortados), cheia para se ler a 16 px.
  // A versão grande, a cores, está em public/imagens/loja/ (diamante.svg e estrela.svg).
  gem: '<path d="M6 2.500h12l5.700 6.700-2.800.9L12 22.500 3.100 10.100.3 9.200zM6 9.300c.2 2.900 1.800 4.500 4.900 4.400l.5-1.500zM18 9.300c-.2 2.900-1.800 4.500-4.900 4.400l-.5-1.500z" fill="currentColor" fill-rule="evenodd" stroke="none"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4v2a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-2a2 2 0 0 1 0-4v0a2 2 0 0 0 0-4V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v2z"/><path d="M14 5v14" stroke-dasharray="2 3"/>',
  star: '<path d="M12 0.9L15.8 7.6L23.4 9.2L18.2 14.9L19.1 22.6L12 19.4L4.9 22.6L5.8 14.9L0.6 9.2L8.2 7.6zM6.300 10.800c.2 2.900 1.700 4.500 4.600 4.400l.5-1.500zM17.700 10.800c-.2 2.900-1.700 4.500-4.600 4.400l-.5-1.500z" fill="currentColor" fill-rule="evenodd" stroke="none"/>',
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
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><line x1="6" y1="10" x2="6" y2="10.01"/><line x1="10" y1="10" x2="10" y2="10.01"/><line x1="14" y1="10" x2="14" y2="10.01"/><line x1="18" y1="10" x2="18" y2="10.01"/><line x1="7" y1="14" x2="17" y2="14"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
};

// ── Logótipo: a logo do projeto (versões pequenas de logo-site.png e logo-preta.png) ──
// Branca sobre o fundo preto, preta sobre o branco; o tema.js troca-a com o fundo.
export const anigmaLogoSrc = (tema) => (tema === 'claro' ? '/imagens/logo-preta-mini.webp' : '/imagens/logo-branca-mini.webp');

export function anigmaIcone(nome, tam) {
  const d = ICONES[nome] || '';
  const t = tam ? ` width="${tam}" height="${tam}"` : '';
  return `<svg class="ico" viewBox="0 0 24 24"${t} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
}
const ico = anigmaIcone;

// ── Caminhos (absolutos: o site é servido na raiz do domínio) ──
// pagina: caminho do ficheiro sem a barra inicial («index.html», «ranking/ranking.html»)
export const paginaDoCaminho = (caminho) => caminho.toLowerCase().replace(/^\/+/, '').replace(/(^|\/)$/, '$1index.html');

function link(pagina, href, icone, texto, extra) {
  // «Início» só na página inicial: nas páginas de jogo e de autenticação nenhuma entrada fica ativa
  const ativo = pagina === href;
  return `<a class="btn-nav${ativo ? ' active' : ''}" href="/${href}"${ativo ? ' aria-current="page"' : ''}${extra || ''}>${ico(icone)}<span>${texto}</span></a>`;
}

// ── Sidebar (cabeçalho do site) ─────────────────────────────
// Desktop: barra lateral fixa. Até 960px: barra de topo + gaveta (#navPanel) com o mesmo conteúdo.
// Os ids (headerStats, headerPontos, headerDiamantes, btnLogin, btnLoja, btnSeasonPass,
// themeBtn, themeLabel) são usados por auth.js, tema.js e pelos jogos: não mudar.
export function htmlCabecalho(pagina) {
  const admin = pagina === 'admin/admin.html' ? link(pagina, 'admin/admin.html', 'shield', 'Admin') : '';
  return `
  <a class="logo-wrap" href="/index.html" aria-label="Anigma, página inicial">
    <img class="logo-mark" id="logoImg" src="${anigmaLogoSrc()}" alt="" width="320" height="274" decoding="sync" fetchpriority="high"><span class="logo-word" aria-hidden="true">ANIGMA</span>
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
      ${link(pagina, 'index.html', 'home', 'Início')}
      ${link(pagina, 'ranking/ranking.html', 'trophy', 'Ranking')}
      ${link(pagina, 'loja/loja.html', 'gem', 'Loja', ' id="btnLoja"')}
      ${link(pagina, 'season-pass.html', 'ticket', 'Passe', ' id="btnSeasonPass"')}
      ${admin}
    </nav>
    <a class="sb-promo" href="/season-pass.html">
      <span class="sb-promo-ico">${ico('crown')}</span>
      <span class="sb-promo-title">Passe Anigma</span>
      <span class="sb-promo-text">Desbloqueia recompensas exclusivas.</span>
      <span class="sb-promo-cta">Saber mais ${ico('arrowRight', 14)}</span>
    </a>
    <div class="header-tools">
      <button type="button" class="btn-theme" id="themeBtn">
        ${ico('contrast', 16)}<span>Fundo: <span id="themeLabel">Preto</span></span>
      </button>
      <a class="btn-login" href="/register.html" id="btnLogin">${ico('user', 16)}<span>Login</span></a>
    </div>
  </div>`;
}

// ── Saldo: milhares separados como no perfil («40 000») ─────
// Só um número corrido é formatado; o que já vem formatado, ou não é um número, fica como está.
export function formatarSaldo(texto) {
  const t = String(texto);
  return /^-?\d+$/.test(t) ? Number(t).toLocaleString('pt-PT') : t;
}

// Os valores são escritos por vários sítios (pre-pintura.js, auth.js, o passe): em vez de cada um
// formatar, formata-se aqui o que aparecer nos dois campos do cabeçalho.
if (typeof document !== 'undefined') {
  for (const id of ['headerPontos', 'headerDiamantes']) {
    const campo = document.getElementById(id);
    if (!campo) continue;
    const formatar = () => {
      const texto = formatarSaldo(campo.textContent);
      if (texto !== campo.textContent) campo.textContent = texto;
    };
    formatar(); // o que a cache já lá pôs antes de este módulo correr
    new MutationObserver(formatar).observe(campo, { childList: true, characterData: true, subtree: true });
  }
}
