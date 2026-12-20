// auth.js — header (botão de perfil, pontos e diamantes), guarda das páginas privadas,
// recompensas pendentes de convidado e streak diário. A fórmula de nível está em nivel.js.

import { supabaseClient, anigmaSessao, anigmaRpc } from './supabase.js';
import { anigmaCriarMedia } from './util.js';
import { anigmaIcone, anigmaToast } from '../ui/layout.js';
import { anigmaAplicarEstiloNome } from '../features/estilos-nome.js';

// Caminhos absolutos: o site é servido na raiz do domínio
const anigmaPrefixo = () => '/';

export function atualizarHeaderStats(diamantes, pontos) {
  const hPontos = document.getElementById('headerPontos');
  const hDiamantes = document.getElementById('headerDiamantes');
  const hStats = document.getElementById('headerStats');
  if (hStats) hStats.style.display = 'flex';
  if (hPontos && pontos !== null && pontos !== undefined) hPontos.textContent = Math.max(0, Number(pontos) || 0);
  if (hDiamantes && diamantes !== null && diamantes !== undefined) hDiamantes.textContent = Number(diamantes) || 0;
}

// A subida de nível e o bónus (10 💎 por nível) são do servidor (anigma_reclamar_jogo);
// o cliente só mostra o modal com o que o servidor devolveu.
export function showLevelUpModal(newLevel, diamondsWon) {
  document.querySelector('.levelup-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.className = 'levelup-overlay';
  overlay.innerHTML = `
    <div class="levelup-modal">
      <div class="levelup-icon" aria-hidden="true">🎉</div>
      <h2 class="levelup-title">Subiste de Nível!</h2>
      <div class="levelup-level"></div>
      <p class="levelup-reward"></p>
      <button class="btn-levelup-close">Continuar</button>
    </div>`;
  overlay.querySelector('.levelup-level').textContent = Number(newLevel) || 1;
  overlay.querySelector('.levelup-reward').textContent = `💎 +${Number(diamondsWon) || 0} Diamantes Ganhos!`;
  document.body.appendChild(overlay);
  const close = () => { overlay.style.animation = 'fadeOut 0.3s ease forwards'; setTimeout(() => overlay.remove(), 300); };
  overlay.querySelector('.btn-levelup-close').addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
}

let _dropdownCloseLigado = false;

function criarBotaoPerfil(profile, prefix) {
  const btnLogin = document.getElementById('btnLogin');
  if (!btnLogin) return;

  const username = profile.username || 'Perfil';

  document.getElementById('userDropdownWrap')?.remove();
  btnLogin.style.display = 'none';

  const wrap = document.createElement('div');
  wrap.id = 'userDropdownWrap';
  wrap.className = 'udrop';

  const ic = (n) => anigmaIcone(n);
  const btn = document.createElement('button');
  btn.id = 'userDropdownBtn';
  btn.type = 'button';
  btn.className = 'udrop-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');

  const avatarEl = anigmaCriarMedia(profile.avatar_url, '', 'avatar');
  avatarEl.id = 'headerUserAvatar';
  btn.appendChild(avatarEl);

  const usernameSpan = document.createElement('span');
  usernameSpan.id = 'headerUsername';
  usernameSpan.textContent = username;
  anigmaAplicarEstiloNome(usernameSpan, profile.equipped_name_style, username);
  btn.appendChild(usernameSpan);
  btn.insertAdjacentHTML('beforeend', ic('chevron'));

  const menu = document.createElement('div');
  menu.id = 'userDropdownMenu';
  menu.className = 'udrop-menu';

  const linkPerfil = document.createElement('a');
  linkPerfil.href = prefix + 'perfil.html';
  linkPerfil.className = 'udrop-item';
  linkPerfil.innerHTML = ic('user') + '<span>O meu perfil</span>';
  const sep = document.createElement('div');
  sep.className = 'udrop-sep';
  const btnLogout = document.createElement('button');
  btnLogout.id = 'btnLogout';
  btnLogout.type = 'button';
  btnLogout.className = 'udrop-item danger';
  btnLogout.innerHTML = ic('logout') + '<span>Sair</span>';
  menu.append(linkPerfil, sep, btnLogout);

  const definirAberto = (aberto) => { menu.classList.toggle('open', aberto); btn.setAttribute('aria-expanded', String(aberto)); };
  btn.addEventListener('click', e => { e.stopPropagation(); definirAberto(!menu.classList.contains('open')); });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { definirAberto(false); btn.focus(); } });
  if (!_dropdownCloseLigado) {
    _dropdownCloseLigado = true;
    document.addEventListener('click', () => {
      const m = document.getElementById('userDropdownMenu');
      if (m) { m.classList.remove('open'); document.getElementById('userDropdownBtn')?.setAttribute('aria-expanded', 'false'); }
    });
  }
  btnLogout.addEventListener('click', async () => {
    await supabaseClient.auth.signOut();
    window.location.href = prefix + 'login.html';
  });

  wrap.appendChild(btn); wrap.appendChild(menu);
  btnLogin.parentNode.insertBefore(wrap, btnLogin.nextSibling);
}

// Páginas que convidados podem ver sem conta
function isPublicPage() {
  const path = window.location.pathname.toLowerCase();
  if (path.endsWith('/') || path.endsWith('/index.html')) return true;
  if (path.includes('/jogos/')) return true;               // todos os jogos
  if (path.includes('ranking.html')) return true;
  if (path.includes('/loja/')) return true;                // ver loja; comprar pede login
  if (path.includes('season-pass.html')) return true;      // tem o seu próprio aviso de convidado
  if (path.includes('perfil.html') && new URLSearchParams(window.location.search).get('username')) return true;
  return false;
}

// ── Recompensas pendentes de convidado (guardadas pelos jogos) ──
async function aplicarRecompensasPendentes(userId, stats) {
  const pendingJSON = localStorage.getItem('anigma_pending_rewards');
  if (!pendingJSON || !stats) return;
  const largar = () => localStorage.removeItem('anigma_pending_rewards');
  let pending;
  try { pending = JSON.parse(pendingJSON); } catch (e) { largar(); return; }
  const pd = Math.max(0, Math.floor(Number(pending?.diamantes) || 0));
  const pp = Math.max(0, Math.floor(Number(pending?.pontos) || 0));
  if (!pd && !pp) { largar(); return; }

  try {
    const rpc = await anigmaRpc('anigma_reclamar_jogo', { p_jogo: 'convidado', p_pontos: pp, p_diamantes: pd });
    // Só sai do localStorage quando o servidor responde de vez: recebido, ou recusado
    // para sempre (AN001 = já recebidas; AN008 = fora das primeiras 24 h da conta, 08_reparos.sql).
    // Numa falha de rede ou do servidor, fica para a próxima carga.
    if (rpc.ok || rpc.error?.code === 'AN001' || rpc.error?.code === 'AN008') largar();
    if (rpc.ok) {
      const r = rpc.data || {};
      stats.diamantes = r.diamantes ?? stats.diamantes;
      stats.pontos_totais = r.pontos_totais ?? stats.pontos_totais;
      if (r.niveis_subidos > 0) setTimeout(() => showLevelUpModal(r.level, r.bonus_nivel), 1500);
      setTimeout(() => anigmaToast(`Recompensas adicionadas!\n\n💎 +${r.diamantes_ganhos ?? pd}\n⭐ +${r.pontos_ganhos ?? pp}`), 500);
      return;
    }
    console.warn('Recompensas pendentes recusadas:', rpc.error?.message);
  } catch (e) { console.error('Erro ao atribuir recompensas pendentes:', e); }
}

// ── Streak diário (com trinco: nunca corre duas vezes) ──
let _streakEmCurso = null;
function aplicarStreakDiario(userId, stats) {
  if (!stats) return Promise.resolve();
  const hoje = new Date().toISOString().split('T')[0];
  // Nota: não sair cedo por last_streak_date === hoje — o anigma_reclamar_jogo também
  // avança o streak; é o RPC (via game_claims) que garante 1 bónus por dia.
  const chave = `anigma_streak_${userId}`;
  if (localStorage.getItem(chave) === hoje) return Promise.resolve(); // já tratado noutra aba/carga
  if (_streakEmCurso) return _streakEmCurso;

  _streakEmCurso = (async () => {
    localStorage.setItem(chave, hoje);
    try {
      const rpc = await anigmaRpc('anigma_streak_diario', {});
      if (rpc.ok) {
        const r = rpc.data || {};
        if (r.ja_recebido) return;
        stats.diamantes = r.diamantes ?? stats.diamantes;
        stats.current_streak = r.streak; stats.last_streak_date = hoje;
        const msg = r.streak % 7 === 0
          ? `🎉 Bónus Semanal! (Dia ${r.streak})\n💎 Total: ${r.recompensa} Diamantes!`
          : `🔥 Daily Streak: Dia ${r.streak}!\n💎 Recebeste ${r.recompensa} Diamantes!`;
        setTimeout(() => anigmaToast(msg), 1500);
        return;
      }
      localStorage.removeItem(chave);
      console.warn('Streak recusado:', rpc.error?.message);
    } catch (e) {
      console.error('Erro no streak diário:', e);
    } finally {
      _streakEmCurso = null;
    }
  })();
  return _streakEmCurso;
}

// ── Header (serializado: nunca corre duas vezes ao mesmo tempo) ──
let _headerEmCurso = null;
let _headerUltimoUser;
function atualizarHeader(session) {
  const uid = session?.user?.id || null;
  if (_headerEmCurso && _headerUltimoUser === uid) return _headerEmCurso;
  const anterior = _headerEmCurso || Promise.resolve();
  _headerUltimoUser = uid;
  const atual = anterior.catch(() => {}).then(() => _atualizarHeader(session));
  _headerEmCurso = atual;
  atual.finally(() => { if (_headerEmCurso === atual) _headerEmCurso = null; });
  return atual;
}

async function _atualizarHeader(session) {
  const btnLogin = document.getElementById('btnLogin');
  const btnLoja = document.getElementById('btnLoja');
  const btnSeasonPass = document.getElementById('btnSeasonPass');
  const hStats = document.getElementById('headerStats');
  const prefix = anigmaPrefixo();
  const path = window.location.pathname.toLowerCase();

  if (!session) {
    const isAuthPage = path.includes('login.html') || path.includes('register.html') || path.includes('reset.html');
    if (path.includes('/admin/')) { window.location.href = prefix + 'index.html'; return; }
    if (!isAuthPage && !isPublicPage()) {
      window.location.href = prefix + 'register.html';
      return;
    }

    document.getElementById('userDropdownWrap')?.remove();
    if (btnLogin) {
      btnLogin.style.display = 'inline-flex';
      btnLogin.href = prefix + 'register.html';
      btnLogin.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>Login`;
    }
    if (hStats) hStats.style.display = 'none';
    return;
  }

  try {
    // Sessão partilhada (supabase.js): os mesmos dados servem o tema.js, o Season Pass e os jogos
    const { profile, stats, cosmetics } = await anigmaSessao();

    if (!profile) {
      const tempProfile = {
        username: session.user.user_metadata?.username || session.user.email?.split('@')[0] || 'Utilizador',
        avatar_url: session.user.user_metadata?.avatar_url || null,
        equipped_name_style: null,
      };
      criarBotaoPerfil(tempProfile, prefix);
      atualizarHeaderStats(0, 0);
      return;
    }

    // Admin: a guarda no cliente é só cosmética; o SQL protege no servidor.
    // O isAdmin não é legível pelo site: pergunta-se ao servidor (anigma_is_admin).
    if (path.includes('/admin/')) {
      const adm = await anigmaRpc('anigma_is_admin', {});
      if (!adm.ok || adm.data !== true) {
        window.location.href = prefix + 'index.html';
        return;
      }
    }

    await aplicarRecompensasPendentes(session.user.id, stats);
    await aplicarStreakDiario(session.user.id, stats);

    if (cosmetics?.unlocked_themes) localStorage.setItem('anigma_unlocked_themes', JSON.stringify(cosmetics.unlocked_themes));

    atualizarHeaderStats(stats?.diamantes || 0, stats?.pontos_totais || 0);
    if (btnLoja) btnLoja.style.display = 'inline-flex';
    if (btnSeasonPass) btnSeasonPass.style.display = 'inline-flex';
    if (hStats) hStats.style.display = 'flex';

    criarBotaoPerfil(profile, prefix);

  } catch (e) { console.error('Erro ao atualizar header:', e); }
}

// Chamado pela entrada de cada página (js/paginas/comum.js), depois de montarLayout()
export async function iniciarAuth() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  await atualizarHeader(session);
  supabaseClient.auth.onAuthStateChange((event, novaSessao) => {
    // INITIAL_SESSION e TOKEN_REFRESHED não mudam o utilizador: evita refazer o header
    if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
    atualizarHeader(novaSessao);
  });
}
