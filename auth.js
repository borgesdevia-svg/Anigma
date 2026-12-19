// auth.js — header, sessão, streak diário e fórmula de nível (fonte única)

// ════════════════════════════════════════════════════════════
// NÍVEL — fórmula única. Nível L começa em 250·L·(L-1) pontos.
// (achievements.js mantém uma cópia própria com a mesma fórmula)
// ════════════════════════════════════════════════════════════
function anigmaNivel(pontos) {
  const p = Number(pontos) || 0;
  if (p <= 0) return 1;
  return Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * p) / 250)) / 2));
}

function anigmaNivelInfo(pontos) {
  const p = Math.max(0, Number(pontos) || 0);
  const nivel = anigmaNivel(p);
  const base = 250 * nivel * (nivel - 1);
  const prox = 250 * (nivel + 1) * nivel;
  const xpNecessario = Math.max(1, prox - base);
  const xpAtual = Math.max(0, p - base);
  return { nivel, base, prox, xpAtual, xpNecessario, pct: Math.min(100, (xpAtual / xpNecessario) * 100) };
}

window.anigmaNivel = anigmaNivel;
window.anigmaNivelInfo = anigmaNivelInfo;
// nome antigo, usado pelos jogos
function calculateLevel(points) { return anigmaNivel(points); }

function anigmaPrefixo() {
  const path = window.location.pathname;
  const isSubFolder = /\/(Jogos|loja|ranking|admin)\//i.test(path);
  return isSubFolder ? '../' : '';
}

function atualizarHeaderStats(diamantes, pontos) {
  const hPontos = document.getElementById('headerPontos');
  const hDiamantes = document.getElementById('headerDiamantes');
  const hStats = document.getElementById('headerStats');
  if (hStats) hStats.style.display = 'flex';
  if (hPontos && pontos !== null && pontos !== undefined) hPontos.textContent = Math.max(0, Number(pontos) || 0);
  if (hDiamantes && diamantes !== null && diamantes !== undefined) hDiamantes.textContent = Number(diamantes) || 0;
}

async function handleLevelUp(userId, pontosAntigos, pontosNovos) {
  const nivelAntigo = anigmaNivel(pontosAntigos);
  const nivelNovo = anigmaNivel(pontosNovos);
  if (nivelNovo <= nivelAntigo) return;

  const niveisSubidos = nivelNovo - nivelAntigo;
  const diamantesGanhos = niveisSubidos * 10;

  try {
    // Com o SQL de segurança aplicado, estas colunas só mudam via RPC
    // (anigma_reclamar_jogo já dá o bónus de nível) e o trigger ignora esta escrita.
    const { data: stats } = await window.supabaseClient
      .from('profile_stats').select('diamantes').eq('user_id', userId).single();

    await window.supabaseClient.from('profile_stats').update({
      level: nivelNovo,
      pontos_totais: pontosNovos,
      diamantes: (stats?.diamantes || 0) + diamantesGanhos,
    }).eq('user_id', userId);

    setTimeout(() => showLevelUpModal(nivelNovo, diamantesGanhos), 1500);
  } catch (e) { console.error('Erro ao processar subida de nível:', e); }
}

function showLevelUpModal(newLevel, diamondsWon) {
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
window.showLevelUpModal = showLevelUpModal;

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

  const ic = (n) => (window.anigmaIcone ? window.anigmaIcone(n) : '');
  const btn = document.createElement('button');
  btn.id = 'userDropdownBtn';
  btn.type = 'button';
  btn.className = 'udrop-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');

  const avatarEl = window.anigmaCriarMedia(profile.avatar_url, '', 'avatar');
  avatarEl.id = 'headerUserAvatar';
  btn.appendChild(avatarEl);

  const usernameSpan = document.createElement('span');
  usernameSpan.id = 'headerUsername';
  usernameSpan.textContent = username;
  if (profile.equipped_name_style && typeof NAME_STYLES !== 'undefined' && NAME_STYLES[profile.equipped_name_style]) {
    const s = NAME_STYLES[profile.equipped_name_style];
    if (s.style) usernameSpan.style.cssText = s.style;
    if (s.className) usernameSpan.className = s.className;
  }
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
    await window.supabaseClient.auth.signOut();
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
  if (path.includes('seasonpass.html')) return true;       // tem o seu próprio aviso de convidado
  if (path.includes('perfil.html') && new URLSearchParams(window.location.search).get('username')) return true;
  return false;
}
window.isPublicPage = isPublicPage;

// ── Recompensas pendentes de convidado (guardadas pelos jogos) ──
async function aplicarRecompensasPendentes(userId, stats) {
  const pendingJSON = localStorage.getItem('anigma_pending_rewards');
  if (!pendingJSON || !stats) return;
  localStorage.removeItem('anigma_pending_rewards');
  let pending;
  try { pending = JSON.parse(pendingJSON); } catch (e) { return; }
  const pd = Math.max(0, Math.floor(Number(pending?.diamantes) || 0));
  const pp = Math.max(0, Math.floor(Number(pending?.pontos) || 0));
  if (!pd && !pp) return;

  try {
    const rpc = await window.anigmaRpc('anigma_reclamar_jogo', { p_jogo: 'convidado', p_pontos: pp, p_diamantes: pd });
    if (rpc.ok) {
      const r = rpc.data || {};
      stats.diamantes = r.diamantes ?? stats.diamantes;
      stats.pontos_totais = r.pontos_totais ?? stats.pontos_totais;
      if (r.niveis_subidos > 0) setTimeout(() => showLevelUpModal(r.level, r.bonus_nivel), 1500);
      setTimeout(() => window.anigmaToast(`Recompensas adicionadas!\n\n💎 +${r.diamantes_ganhos ?? pd}\n⭐ +${r.pontos_ganhos ?? pp}`), 500);
      return;
    }
    if (!rpc.semFuncao) { console.warn('Recompensas pendentes recusadas:', rpc.error?.message); return; }

    // Fallback (SQL ainda não aplicado)
    const nd = (stats.diamantes || 0) + pd;
    const np = (stats.pontos_totais || 0) + pp;
    await window.supabaseClient.from('profile_stats').update({ diamantes: nd, pontos_totais: np }).eq('user_id', userId);
    await handleLevelUp(userId, stats.pontos_totais, np);
    stats.diamantes = nd; stats.pontos_totais = np;
    setTimeout(() => window.anigmaToast(`Recompensas adicionadas!\n\n💎 +${pd}\n⭐ +${pp}`), 500);
  } catch (e) { console.error('Erro ao atribuir recompensas pendentes:', e); }
}

// ── Streak diário (com trinco: nunca corre duas vezes) ──
let _streakEmCurso = null;
function aplicarStreakDiario(userId, stats) {
  if (!stats) return Promise.resolve();
  const hoje = new Date().toISOString().split('T')[0];
  // Nota: não sair cedo por last_streak_date === hoje — os jogos também escrevem essa
  // coluna; com o SQL aplicado é o RPC (via game_claims) que garante 1 bónus por dia.
  const chave = `anigma_streak_${userId}`;
  if (localStorage.getItem(chave) === hoje) return Promise.resolve(); // já tratado noutra aba/carga
  if (_streakEmCurso) return _streakEmCurso;

  _streakEmCurso = (async () => {
    localStorage.setItem(chave, hoje);
    try {
      const rpc = await window.anigmaRpc('anigma_streak_diario', {});
      if (rpc.ok) {
        const r = rpc.data || {};
        if (r.ja_recebido) return;
        stats.diamantes = r.diamantes ?? stats.diamantes;
        stats.current_streak = r.streak; stats.last_streak_date = hoje;
        const msg = r.streak % 7 === 0
          ? `🎉 Bónus Semanal! (Dia ${r.streak})\n💎 Total: ${r.recompensa} Diamantes!`
          : `🔥 Daily Streak: Dia ${r.streak}!\n💎 Recebeste ${r.recompensa} Diamantes!`;
        setTimeout(() => window.anigmaToast(msg), 1500);
        return;
      }
      if (!rpc.semFuncao) { localStorage.removeItem(chave); console.warn('Streak recusado:', rpc.error?.message); return; }

      // Fallback (SQL ainda não aplicado)
      if (stats.last_streak_date === hoje) return;
      const ontem = new Date(Date.now() - 86400000).toISOString().split('T')[0];
      const newStreak = stats.last_streak_date === ontem ? (stats.current_streak || 0) + 1 : 1;
      let reward = Math.min(200, 50 + (newStreak - 1) * 10);
      let msg = `🔥 Daily Streak: Dia ${newStreak}!\n💎 Recebeste ${reward} Diamantes!`;
      if (newStreak % 7 === 0) { reward += 250; msg = `🎉 Bónus Semanal! (Dia ${newStreak})\n💎 Total: ${reward} Diamantes!`; }
      const nd = (stats.diamantes || 0) + reward;
      const { error } = await window.supabaseClient.from('profile_stats').update({
        diamantes: nd, current_streak: newStreak, last_streak_date: hoje,
      }).eq('user_id', userId).or(`last_streak_date.is.null,last_streak_date.neq.${hoje}`);
      if (error) { localStorage.removeItem(chave); throw error; }
      stats.diamantes = nd; stats.current_streak = newStreak; stats.last_streak_date = hoje;
      setTimeout(() => window.anigmaToast(msg), 1500);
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
    const isAuthPage = path.includes('login.html') || path.includes('register.html');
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
    const [profileRes, statsRes, cosmeticsRes] = await Promise.all([
      window.supabaseClient.from('profiles').select('id,username,avatar_url,equipped_name_style,equipped_title,isAdmin').eq('id', session.user.id).maybeSingle(),
      window.supabaseClient.from('profile_stats').select('diamantes,pontos_totais,current_streak,last_streak_date').eq('user_id', session.user.id).maybeSingle(),
      window.supabaseClient.from('profile_cosmetics').select('unlocked_themes').eq('user_id', session.user.id).maybeSingle(),
    ]);

    const profile = profileRes.data;
    const stats = statsRes.data;
    const cosmetics = cosmeticsRes.data;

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

    // Admin: a guarda no cliente é só cosmética; o SQL protege no servidor
    if (path.includes('/admin/') && !profile.isAdmin) {
      window.location.href = prefix + 'index.html';
      return;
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

window.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  await atualizarHeader(session);
  window.supabaseClient.auth.onAuthStateChange((event, novaSessao) => {
    // INITIAL_SESSION e TOKEN_REFRESHED não mudam o utilizador: evita refazer o header
    if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
    atualizarHeader(novaSessao);
  });
});
