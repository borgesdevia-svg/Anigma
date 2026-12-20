// tema.js — ANIGMA: temas de anime (menu, desbloqueios e efeito visual do tema ativo)
// Os efeitos de cada tema estão em js/ui/temas/<tema>.js e carregam-se com import() a pedido.

import { supabaseClient, anigmaSessao } from '../core/supabase.js';
import { anigmaIcone, anigmaToast } from './layout.js';
import { limparAssets } from './tema-fx.js';

const TEMAS = {
  // ── Gratuitos ──────────────────────────────────────────
  escuro: { label: 'Dark',         classe: '',                   pago: false },
  claro:  { label: 'Light',        classe: 'light-mode',         pago: false },

  // Naruto — laranja/azul, céu de Konoha, folhas
  naruto: { label: 'Naruto',       classe: 'theme-naruto',       pago: false },

  // One Piece — azul oceano, aventura, ilhas tropicais  
  onepiece: { label: 'One Piece',  classe: 'theme-onepiece',     pago: false },

  // ── Pagos ──────────────────────────────────────────────
  // Bleach — já existia, mantém
  bleach: { label: 'Bleach',       classe: 'theme-bleach',       pago: true  },

  // Attack on Titan — verde militar, titan steam, Survey Corps
  aot:    { label: 'Attack on Titan', classe: 'theme-aot',       pago: true  },

  // Demon Slayer — preto/vermelho/rosa, respiração da água, katana
  demonslayer: { label: 'Demon Slayer', classe: 'theme-demonslayer', pago: true },

  // Jujutsu Kaisen — roxo escuro, energia amaldiçoada, domínio
  jjk:    { label: 'JJK',          classe: 'theme-jjk',          pago: true  },

  // Dragon Ball — laranja ki, Super Saiyan dourado, espaço
  dragonball: { label: 'Dragon Ball', classe: 'theme-dragonball', pago: true },

  // Sailor Moon — rosa mágico, brilhos cósmicos e estrelas
  sailormoon: { label: 'Sailor Moon', classe: 'theme-sailormoon', pago: true },

  // Chainsaw Man — laranja néon / ferrugem, faíscas industriais e sangue
  chainsawman: { label: 'Chainsaw Man', classe: 'theme-chainsawman', pago: true },
};

// ── Gratuitos: Naruto (partículas de folhas) e One Piece (oceano) substituem Sakura e Ocean
// Os pagos anteriores: Cyberpunk → JJK, Floresta → Demon Slayer, RGB → Dragon Ball

const LOGO_BRANCA = '/imagens/logo-site.png';
const LOGO_PRETA  = '/imagens/logo-preta.png';

let _temasDesbloqueados = ['escuro', 'claro', 'naruto', 'onepiece'];

// Depois de uma compra na loja: o tema passa a aparecer desbloqueado no menu
export function desbloquearTema(tema) {
  if (!_temasDesbloqueados.includes(tema)) _temasDesbloqueados.push(tema);
  updateThemeMenu();
}

async function carregarTemasDesbloqueados() {
  try {
    // Sessão partilhada (supabase.js): não faz pedidos novos se o header já os fez
    const { session, cosmetics } = await anigmaSessao();
    if (!session) {
      _temasDesbloqueados = ['escuro', 'claro', 'naruto', 'onepiece'];
      localStorage.removeItem('anigma_unlocked_themes');
      updateThemeMenu();
      const t = localStorage.getItem('anigma_tema') || 'escuro';
      if (TEMAS[t]?.pago) setTheme('escuro');
      return;
    }
    if (!cosmetics) {
      _temasDesbloqueados = ['escuro', 'claro', 'naruto', 'onepiece'];
    } else {
      const db = Array.isArray(cosmetics.unlocked_themes) ? cosmetics.unlocked_themes : [];
      _temasDesbloqueados = [...new Set(['escuro', 'claro', 'naruto', 'onepiece', ...db])];
      localStorage.setItem('anigma_unlocked_themes', JSON.stringify(db));
    }
  } catch(e) {
    _temasDesbloqueados = ['escuro', 'claro', 'naruto', 'onepiece'];
  }
  updateThemeMenu();
  const t = localStorage.getItem('anigma_tema') || 'escuro';
  if (!_temasDesbloqueados.includes(t)) setTheme('escuro');
}

export function setTheme(tema) {
  if (!Object.hasOwn(TEMAS, tema)) tema = 'escuro'; // tema desconhecido (ex.: localStorage antigo ou mexido)
  if (TEMAS[tema]?.pago && !_temasDesbloqueados.includes(tema)) { tema = 'escuro'; }

  document.body.classList.remove(
    'light-mode','theme-naruto','theme-onepiece','theme-bleach',
    'theme-aot','theme-demonslayer','theme-jjk','theme-dragonball',
    'theme-sailormoon','theme-chainsawman'
  );

  // Parar o efeito anterior (só há um ativo de cada vez)
  pararEfeitoAtivo();
  limparAssets();

  if (TEMAS[tema].classe) document.body.classList.add(TEMAS[tema].classe);

  const logo = document.getElementById('logoImg');
  if (logo) logo.src = (tema === 'claro') ? LOGO_PRETA : LOGO_BRANCA;

  const themeLabel = document.getElementById('themeLabel');
  if (themeLabel) themeLabel.textContent = TEMAS[tema].label;

  updateThemeMenu();

  // Quem pede menos movimento fica com as cores do tema, sem partículas nem canvas
  const semMovimento = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (semMovimento) { localStorage.setItem('anigma_tema', tema); closeThemeMenu(); return; }

  iniciarEfeito(tema);

  localStorage.setItem('anigma_tema', tema);
  closeThemeMenu();
}

export function updateThemeMenu() {
  const menu = document.getElementById('themeMenu');
  if (!menu) return;
  const temaAtual = localStorage.getItem('anigma_tema') || 'escuro';
  menu.innerHTML = '';
  Object.keys(TEMAS).forEach(id => {
    const info = TEMAS[id];
    const isUnlocked = !info.pago || _temasDesbloqueados.includes(id);
    const opt = document.createElement('div');
    opt.className = 'theme-option';
    opt.dataset.theme = id;
    if (!isUnlocked) opt.classList.add('locked');
    if (id === temaAtual) opt.classList.add('active');
    opt.onclick = () => isUnlocked ? setTheme(id) : mostrarToastTema(info.label);
    opt.setAttribute('role', 'menuitem'); opt.tabIndex = 0;
    opt.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opt.click(); } });
    opt.innerHTML = isUnlocked ? `<span class="theme-dot"></span> ${info.label}` : `<span>${info.label}</span>${anigmaIcone('lock')}`;
    menu.appendChild(opt);
  });
}

function mostrarToastTema(nome) {
  const msg = `O tema ${nome} desbloqueia-se na loja.`;
  anigmaToast(msg, 'aviso');
}

function toggleThemeMenu() { document.getElementById('themeMenu')?.classList.toggle('open'); }
function closeThemeMenu()  { document.getElementById('themeMenu')?.classList.remove('open'); }

// ════════════════════════════════════════════════════════════
// EFEITOS VISUAIS — cada tema tem o seu motor em js/ui/temas/<tema>.js, carregado
// a pedido com import() (só o do tema ativo). Os temas sem efeito (escuro, claro) não carregam nada.
// ════════════════════════════════════════════════════════════
const TEMAS_COM_EFEITO = ['naruto', 'onepiece', 'bleach', 'aot', 'demonslayer', 'jjk', 'dragonball', 'sailormoon', 'chainsawman'];
const _efeitos = {};        // tema -> { iniciar, parar } (exportados por temas/<tema>.js)
const _efeitosACarregar = {}; // tema -> Promise do import()
let _efeitoAtivo = null;    // tema cujo efeito está a correr
let _efeitoPedido = null;   // último tema pedido (descarta carregamentos atrasados)

function carregarEfeito(tema) {
  if (_efeitos[tema]) return Promise.resolve(_efeitos[tema]);
  if (!_efeitosACarregar[tema]) {
    // O Vite cria um ficheiro por tema a partir deste import() com variável
    _efeitosACarregar[tema] = import(`./temas/${tema}.js`).then((m) => {
      if (typeof m.iniciar !== 'function' || typeof m.parar !== 'function') throw new Error('tema sem iniciar/parar: ' + tema);
      _efeitos[tema] = { iniciar: m.iniciar, parar: m.parar };
      return _efeitos[tema];
    }, (e) => { delete _efeitosACarregar[tema]; throw new Error('falhou temas/' + tema + '.js: ' + e.message); });
  }
  return _efeitosACarregar[tema];
}

function iniciarEfeito(tema) {
  _efeitoPedido = tema;
  if (!TEMAS_COM_EFEITO.includes(tema)) return;
  carregarEfeito(tema).then((fx) => {
    if (_efeitoPedido !== tema || _efeitoAtivo) return; // entretanto mudou de tema
    _efeitoAtivo = tema;
    fx.iniciar();
  }).catch((e) => console.warn('[tema]', e.message));
}

function pararEfeitoAtivo() {
  _efeitoPedido = null;
  if (_efeitoAtivo && _efeitos[_efeitoAtivo]) _efeitos[_efeitoAtivo].parar();
  _efeitoAtivo = null;
}

// ── INICIAR ───────────────────────────────────────────────────
// Chamado pela entrada de cada página (js/paginas/comum.js), depois de montarLayout()
export async function iniciarTema() {
  document.getElementById('themeBtn')?.addEventListener('click', toggleThemeMenu);
  document.addEventListener('click', e => { if (!e.target.closest('#themeWrap')) closeThemeMenu(); });

  const temaGuardado = localStorage.getItem('anigma_tema') || 'escuro';
  // Migrar temas antigos para os novos
  const migrar = {sakura:'naruto', oceano:'onepiece', cyberpunk:'jjk', floresta:'demonslayer', rgb:'dragonball'};
  const temaMigrado = migrar[temaGuardado] || temaGuardado;
  const temaFinal = Object.hasOwn(TEMAS, temaMigrado) ? temaMigrado : 'escuro'; // desconhecido → escuro
  if (temaFinal !== temaGuardado) localStorage.setItem('anigma_tema', temaFinal);

  const temaInicial = TEMAS[temaFinal]?.pago ? 'escuro' : temaFinal;
  setTheme(temaInicial);
  await carregarTemasDesbloqueados();
  if (_temasDesbloqueados.includes(temaFinal)) setTheme(temaFinal);

  supabaseClient.auth.onAuthStateChange(async (event) => {
    if (event === 'SIGNED_OUT') {
      _temasDesbloqueados = ['escuro','claro','naruto','onepiece'];
      localStorage.removeItem('anigma_unlocked_themes');
      const t = localStorage.getItem('anigma_tema') || 'escuro';
      if (TEMAS[t]?.pago) setTheme('escuro');
      updateThemeMenu();
    } else if (event === 'SIGNED_IN') {
      await carregarTemasDesbloqueados();
      const t = localStorage.getItem('anigma_tema') || 'escuro';
      if (_temasDesbloqueados.includes(t)) setTheme(t);
    }
  });
}
