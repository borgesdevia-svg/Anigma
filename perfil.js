// perfil.js — suporta perfil próprio + perfil público (?username=X)

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const targetUsername = params.get('username');
  const { data: { session } } = await window.supabaseClient.auth.getSession();

  // ── MODO PÚBLICO ──────────────────────────────────────────
  if (targetUsername) {
    let ownProfile = null;
    if (session) {
      const { data } = await window.supabaseClient.from('profiles').select('username').eq('id', session.user.id).single();
      ownProfile = data?.username;
    }
    if (!session || ownProfile?.toLowerCase() !== targetUsername.toLowerCase()) {
      await carregarPerfilPublico(targetUsername);
      return;
    }
  }

  // FIX #6: mapeamento correto de todos os IDs de tab
  window.mudarTab = (tabId, btn) => {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

    // Mapa: valor do onclick → id do elemento no HTML
    const panelMap = {
      'avatars': 'panel-avatars',
      'banners': 'panel-banners',
      'nameStyles': 'nameStyles',       // id="nameStyles" no HTML
      'conquistas': 'panel-conquistas',
    };

    const panelId = panelMap[tabId] || tabId;
    const panel = document.getElementById(panelId);
    if (panel) panel.classList.add('active');
    if (btn) btn.classList.add('active');
  };

  // ── MODO PRÓPRIO ──────────────────────────────────────────
  if (!session) { window.location.href = 'register.html'; return; }
  await carregarPerfilProprio(session);
});

// ════════════════════════════════════════════════════════════
// PERFIL PÚBLICO
// ════════════════════════════════════════════════════════════

// Preenche #pUsername sem innerHTML: coroa opcional + texto do username
function preencherUsername(usernameEl, username, planoPago) {
  if (!usernameEl) return;
  usernameEl.textContent = '';
  if (planoPago) {
    const coroa = document.createElement('span');
    coroa.className = 'premium-icon-name';
    coroa.title = 'Anigma Premium';
    coroa.textContent = '👑';
    usernameEl.append(coroa, ' ');
  }
  usernameEl.append(document.createTextNode(username || 'Sem nome'));
}

function aplicarEstiloNome(usernameEl, styleId, username) {
  if (!usernameEl || !styleId || typeof NAME_STYLES === 'undefined' || !NAME_STYLES[styleId]) return;
  const s = NAME_STYLES[styleId];
  if (s.style) usernameEl.style.cssText = s.style;
  if (s.className) usernameEl.classList.add(...s.className.split(' ').filter(Boolean));
  if (s.dataText) { usernameEl.setAttribute('data-text-effect', ''); usernameEl.setAttribute('data-text', username || usernameEl.textContent); }
}

function mostrarAvatarPrincipal(url, extraClass) {
  const wrap = document.querySelector('.profile-avatar-wrap');
  if (!wrap) return;
  wrap.replaceChildren(window.anigmaCriarMedia(url, 'profile-avatar-img' + (extraClass ? ' ' + extraClass : ''), 'Avatar'));
}

function preencherNivel(totalPoints) {
  const info = window.anigmaNivelInfo(totalPoints);
  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const fill = document.getElementById('pLevelFill');
  if (fill) fill.style.width = `${info.pct}%`;
  setEl('pCurrentXP', info.xpAtual.toLocaleString());
  setEl('pNextXP', info.xpNecessario.toLocaleString());
  setEl('pLevel', info.nivel);
  setEl('pNextLevel', info.nivel + 1);
}

async function carregarPerfilPublico(username) {
  // Esconder tabs e controlos de edição
  const tabsNav = document.querySelector('.perfil-tabs-nav');
  if (tabsNav) tabsNav.style.display = 'none';
  document.querySelectorAll('.tab-panel').forEach(el => el.style.display = 'none');
  document.querySelectorAll('.perfil-edit-only').forEach(el => el.style.display = 'none');
  const statsToggle = document.querySelector('.stats-toggle-wrap');
  if (statsToggle) statsToggle.style.display = 'none';

  const main = document.querySelector('.perfil-main');

  try {
    const { data: profileData, error } = await window.supabaseClient
      .from('profiles')
      .select('id, username, avatar_url, equipped_title, equipped_name_style')
      .eq('username', username)
      .maybeSingle();

    if (error || !profileData) throw error || new Error('Perfil não encontrado');

    const uid = profileData.id;

    const [cosmeticsRes, statsRes, jogoDbRes, jogoJjkRes, spRes] = await Promise.all([
      window.supabaseClient.from('profile_cosmetics').select('banner_url').eq('user_id', uid).maybeSingle(),
      window.supabaseClient.from('profile_stats').select('pontos_totais, current_streak, plano_pago').eq('user_id', uid).maybeSingle(),
      window.supabaseClient.from('game_state_db').select('pontos_db, tentativas_db').eq('user_id', uid).maybeSingle(),
      window.supabaseClient.from('game_state_jjk').select('pontos_jjk, tentativas_jjk').eq('user_id', uid).maybeSingle(),
      window.supabaseClient.from('season_pass').select('season_pass_premium, season_pass_level').eq('user_id', uid).maybeSingle(),
    ]);

    const bannerUrl = cosmeticsRes?.data?.banner_url || null;
    const isPrem = spRes.data?.season_pass_premium || false;
    const spLv = spRes.data?.season_pass_level || 1;
    const stats = statsRes.data || {};
    const totalPoints = stats.pontos_totais || 0;

    renderizarBanner(bannerUrl, isPrem);
    mostrarAvatarPrincipal(profileData.avatar_url, 'pub-avatar');

    const usernameEl = document.getElementById('pUsername');
    preencherUsername(usernameEl, profileData.username, stats.plano_pago);

    const titleEl = document.getElementById('pTitle');
    if (titleEl) {
      if (profileData.equipped_title) {
        titleEl.textContent = profileData.equipped_title;
        titleEl.style.display = 'inline-block';
      } else {
        titleEl.style.display = 'none';
      }
    }

    preencherNivel(totalPoints);

    // Stats container público (abrir automaticamente no modo público)
    const statsContainer = document.getElementById('statsContainer');
    if (statsContainer) statsContainer.classList.add('open');

    // Os dados de jogo (game_state_*) são privados com o SQL de segurança: mostram "—"
    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('pPoints', totalPoints.toLocaleString());
    setEl('pStreak', stats.current_streak || 0);
    setEl('pDbPoints', jogoDbRes.data?.pontos_db ?? '—');
    setEl('pDbAttempts', jogoDbRes.data?.tentativas_db ?? '—');
    setEl('pJjkPoints', jogoJjkRes.data?.pontos_jjk ?? '—');
    setEl('pJjkAttempts', jogoJjkRes.data?.tentativas_jjk ?? '—');
    setEl('pSpLevel', spLv);

    aplicarEstiloNome(usernameEl, profileData.equipped_name_style, profileData.username);

    // Botão voltar
    const backRow = document.createElement('div');
    backRow.style.cssText = 'text-align:center;margin-top:24px;';
    backRow.innerHTML = `<a href="ranking/ranking.html" style="color:rgba(255,255,255,.5);font-size:.85rem;text-decoration:none;">← Voltar ao Ranking</a>`;
    main.appendChild(backRow);

  } catch (e) {
    if (e && e.message !== 'Perfil não encontrado') console.error('Erro ao carregar perfil público:', e);
    main.innerHTML = `
      <div style="color:white;text-align:center;padding:80px 20px;">
        <div style="font-size:3rem;margin-bottom:16px;">🔍</div>
        <h3>Utilizador não encontrado</h3>
        <p style="opacity:.6;" id="pNaoEncontrado"></p>
        <a href="index.html" style="color:#a78bfa;text-decoration:none;margin-top:16px;display:inline-block;">← Voltar ao início</a>
      </div>`;
    document.getElementById('pNaoEncontrado').textContent = `O utilizador "${username}" não existe.`;
  }
}

// ════════════════════════════════════════════════════════════
// PERFIL PRÓPRIO
// ════════════════════════════════════════════════════════════
async function carregarPerfilProprio(session) {
  const uid = session.user.id;
  const [profileRes, statsRes, cosmeticsRes, jogoDbRes, jogoJjkRes, spRes] = await Promise.all([
    window.supabaseClient.from('profiles').select('id,username,avatar_url,equipped_title,equipped_name_style,isAdmin,created_at,bio').eq('id', uid).maybeSingle(),
    window.supabaseClient.from('profile_stats').select('*').eq('user_id', uid).maybeSingle(),
    window.supabaseClient.from('profile_cosmetics').select('*').eq('user_id', uid).maybeSingle(),
    window.supabaseClient.from('game_state_db').select('pontos_db,tentativas_db').eq('user_id', uid).maybeSingle(),
    window.supabaseClient.from('game_state_jjk').select('pontos_jjk,tentativas_jjk').eq('user_id', uid).maybeSingle(),
    window.supabaseClient.from('season_pass').select('season_pass_premium, season_pass_level').eq('user_id', uid).maybeSingle(),
  ]);

  if (!profileRes.data) {
    document.querySelector('.perfil-main').innerHTML = '<div style="color:white;text-align:center;padding-top:50px;"><h3>Erro ao Carregar Perfil</h3></div>';
    return;
  }

  const profile = {
    ...profileRes.data,
    ...statsRes.data,
    ...cosmeticsRes.data,
    pontos_db: jogoDbRes.data?.pontos_db ?? '--',
    tentativas_db: jogoDbRes.data?.tentativas_db ?? '--',
    pontos_jjk: jogoJjkRes.data?.pontos_jjk ?? '--',
    tentativas_jjk: jogoJjkRes.data?.tentativas_jjk ?? '--',
    season_pass_premium: spRes.data?.season_pass_premium ?? false,
    season_pass_level: spRes.data?.season_pass_level ?? 1,
    plano_pago: statsRes.data?.plano_pago ?? false,
  };

  // Mostrar controlos de edição (usar classe em vez de inline style)
  document.querySelectorAll('.perfil-edit-only').forEach(el => {
    el.classList.add('edit-visible');
    el.style.removeProperty('display');
  });

  renderizarBanner(profile.banner_url, profile.season_pass_premium);
  renderBannersGrid(profile);

  // Listener upload de ficheiro
  const bannerInput = document.getElementById('bannerInput');
  if (bannerInput) bannerInput.onchange = e => uploadBanner(e.target.files[0], profile.plano_pago);

  // Listener link externo
  const btnExternal = document.getElementById('btnExternalBanner');
  if (btnExternal) {
    btnExternal.onclick = async () => {
      const url = await window.anigmaPrompt('Cola aqui o LINK DIRETO da imagem ou GIF (tem de começar por https://).\nExemplo: https://site.com/imagem.png ou .gif', '', 'https://');
      if (url && url.trim()) equiparBannerPorURL(url.trim(), profile.plano_pago);
    };
  }

  // Username + estilo
  const usernameEl = document.getElementById('pUsername');
  preencherUsername(usernameEl, profile.username, profile.plano_pago);
  aplicarEstiloNome(usernameEl, profile.equipped_name_style, profile.username);

  // Título
  if (profile.equipped_title) {
    const titleEl = document.getElementById('pTitle');
    if (titleEl) { titleEl.textContent = profile.equipped_title; titleEl.style.display = 'inline-block'; }
  }

  // Level / XP
  const totalPoints = profile.pontos_totais || 0;
  preencherNivel(totalPoints);
  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  setEl('pPoints', totalPoints.toLocaleString());
  setEl('pDiamonds', (profile.diamantes || 0).toLocaleString());
  setEl('pStreak', profile.current_streak || 0);
  setEl('pDbPoints', profile.pontos_db);
  setEl('pDbAttempts', profile.tentativas_db);
  setEl('pJjkPoints', profile.pontos_jjk);
  setEl('pJjkAttempts', profile.tentativas_jjk);
  setEl('pSpLevel', profile.season_pass_level);
  // Barra de progresso do passe (só apresentação; 75 níveis por época)
  {
    const nivelSp = Math.max(1, Math.min(75, Number(profile.season_pass_level) || 1));
    const barSp = document.getElementById('pSpBar');
    if (barSp) barSp.style.width = Math.round((nivelSp / 75) * 100) + '%';
    const wrapSp = document.getElementById('pSpBarWrap');
    if (wrapSp) wrapSp.setAttribute('aria-valuenow', String(nivelSp));
    setEl('pSpBarTxt', nivelSp + ' / 75 níveis');
  }

  // Avatar atual
  const currentAvatar = window.anigmaAvatarUrl(profile.avatar_url);
  mostrarAvatarPrincipal(currentAvatar);

  // Grid de avatares
  const avatarContainer = document.getElementById('avatarGrid');
  avatarContainer.innerHTML = '';
  let unlocked = Array.isArray(profile.unlocked_avatars) ? profile.unlocked_avatars : [];
  const defaultAvatar = window.ANIGMA_AVATAR_PADRAO;
  if (!unlocked.includes(defaultAvatar)) unlocked = [defaultAvatar, ...unlocked];

  if (typeof AVATARES !== 'undefined') {
    ['impossible', 'hard', 'medium', 'easy'].forEach(rarity => {
      const section = document.createElement('div');
      section.className = 'rarity-section';
      const config = RARITY_CONFIG[rarity];
      const h3 = document.createElement('h3');
      h3.className = 'rarity-title';
      h3.style.color = config.color;
      h3.textContent = config.label;
      section.appendChild(h3);
      const grid = document.createElement('div');
      grid.className = 'avatars-grid';
      AVATARES[rarity].forEach(url => {
        const isUnlocked = unlocked.includes(url);
        const div = document.createElement('div');
        div.className = `avatar-item ${isUnlocked ? 'unlocked' : 'locked'}`;
        if (url === currentAvatar) div.classList.add('equipped');
        const media = window.anigmaCriarMedia(url, '', 'Avatar');
        if (media.tagName === 'VIDEO') media.style.cssText = 'width:100%;height:100%;object-fit:cover;';
        div.appendChild(media);
        if (!isUnlocked) {
          const lock = document.createElement('div');
          lock.className = 'lock-icon';
          lock.textContent = '🔒';
          div.appendChild(lock);
        }
        if (isUnlocked) {
          div.onclick = e => equiparAvatar(url, e.currentTarget);
          div.tabIndex = 0; div.setAttribute('role', 'button');
          div.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); equiparAvatar(url, div); } });
        }
        grid.appendChild(div);
      });
      section.appendChild(grid);
      avatarContainer.appendChild(section);
    });
  }

  renderNameStyles(profile);
  if (typeof renderAchievements === 'function') renderAchievements(profile);
  if (typeof verificarConquistas === 'function') await verificarConquistas(profile);

  // Toggle stats
  const toggleBtn = document.getElementById('toggleStatsBtn');
  const statsContainer = document.getElementById('statsContainer');
  if (toggleBtn && statsContainer) {
    toggleBtn.addEventListener('click', () => {
      const isOpen = statsContainer.classList.contains('open');
      statsContainer.classList.toggle('open');
      toggleBtn.textContent = isOpen ? '📊 Ver Estatísticas' : '🔼 Ocultar Estatísticas';
    });
  }
}

// ════════════════════════════════════════════════════════════
// BANNER
// ════════════════════════════════════════════════════════════
const BANNER_SP_ID = 'sp_frieren_banner';
const BANNER_MIME_OK = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

// renderizarBanner usa apenas elementos já existentes no HTML; o URL vai como atributo, nunca por innerHTML
function renderizarBanner(url, isPremium) {
  const container = document.getElementById('bannerContent');
  if (!container) return;

  const valor = typeof url === 'string' ? url.trim() : '';

  // Banner animado do Season Pass
  if (valor === BANNER_SP_ID) {
    if (typeof injetarBannerPerfil === 'function') {
      injetarBannerPerfil(isPremium);
      const spBanner = document.getElementById('spPremiumBanner');
      if (spBanner) {
        container.replaceChildren(spBanner);
        spBanner.style.cssText = 'display:block;margin:0;border:none;border-radius:0;width:100%;height:100%;';
      }
    }
    return;
  }

  const seguro = window.anigmaUrlSegura(valor);
  if (!seguro) {
    container.innerHTML = '<div class="banner-placeholder">ANIGMA</div>';
    return;
  }

  const img = document.createElement('img');
  img.src = seguro;
  img.alt = 'Banner';
  img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
  img.onerror = () => { container.innerHTML = '<div class="banner-placeholder">ERRO AO CARREGAR</div>'; };
  container.replaceChildren(img);

  // Ocultar banner do season pass se existir no DOM (fora do content)
  const spBanner = document.getElementById('spPremiumBanner');
  if (spBanner && spBanner.parentElement !== container) spBanner.style.display = 'none';
}

async function uploadBanner(file, isPlanoPago) {
  if (!file) return;

  const ext = BANNER_MIME_OK[file.type];
  if (!ext) {
    await window.anigmaAlert('❌ Formato não suportado. Usa PNG, JPEG, WEBP ou GIF.');
    return;
  }

  if (ext === 'gif' && !isPlanoPago) {
    await window.anigmaAlert('⚠️ Apenas utilizadores com Plano Pago podem usar GIFs no banner!');
    return;
  }

  const maxSizeBytes = 2 * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    await window.anigmaAlert('❌ O ficheiro é demasiado grande! O limite é de 2MB. Tenta usar um link externo se for maior.');
    return;
  }

  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) return;

  const btn = document.querySelector('.btn-edit-banner');
  const originalHtml = btn?.innerHTML;
  if (btn) { btn.textContent = '⏳ A carregar...'; btn.style.pointerEvents = 'none'; }

  try {
    const filePath = `banners/${session.user.id}_banner_${Date.now()}.${ext}`;

    const { error: uploadError } = await window.supabaseClient.storage
      .from('profiles_assets').upload(filePath, file, { contentType: file.type });
    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = window.supabaseClient.storage
      .from('profiles_assets').getPublicUrl(filePath);

    const { error: dbError } = await window.supabaseClient
      .from('profile_cosmetics').update({ banner_url: publicUrl }).eq('user_id', session.user.id);
    if (dbError) throw dbError;

    renderizarBanner(publicUrl, isPlanoPago);
    await window.anigmaAlert('✅ Banner atualizado com sucesso!');

  } catch (e) {
    console.error('Erro no upload do banner:', e);
    await window.anigmaAlert('❌ Erro ao atualizar o banner. Verifica se o bucket "profiles_assets" existe no Supabase.');
  } finally {
    if (btn) { btn.innerHTML = originalHtml; btn.style.pointerEvents = 'auto'; }
  }
}

async function equiparBannerPorURL(url, isPlanoPago) {
  if (!url || !url.trim()) return;

  const trimmedUrl = url.trim();
  let parsed;
  try { parsed = new URL(trimmedUrl); } catch {
    await window.anigmaAlert('❌ O link que introduziste não é válido. Certifica-te que começa por https://');
    return;
  }
  if (parsed.protocol !== 'https:') {
    await window.anigmaAlert('❌ Só são aceites links https://');
    return;
  }

  const cleanUrl = (parsed.origin + parsed.pathname).toLowerCase();
  const isGif = cleanUrl.endsWith('.gif');

  if (isGif && !isPlanoPago) {
    await window.anigmaAlert('⚠️ Apenas utilizadores com Plano Pago podem usar GIFs no banner!');
    return;
  }

  // Se não termina em extensão comum, avisar mas deixar tentar
  const commonExts = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];
  const hasExt = commonExts.some(e => cleanUrl.endsWith(e));

  let hint = '';
  if (cleanUrl.includes('tenor.com/view') || cleanUrl.includes('giphy.com/gifs')) {
    hint = "\n\n💡 Parece que estás a usar um link de página. Tenta clicar com o botão direito no GIF e escolher 'Copiar endereço da imagem'.";
  }

  if (!hasExt) {
    const prosseguir = await window.anigmaConfirm('⚠️ O link não parece terminar numa imagem direta (ex: .png ou .gif).' + hint + '\n\nQueres tentar aplicar mesmo assim?');
    if (!prosseguir) return;
  }

  try {
    const { data: { session } } = await window.supabaseClient.auth.getSession();
    if (!session) { await window.anigmaAlert('❌ Não estás autenticado!'); return; }

    const { error } = await window.supabaseClient
      .from('profile_cosmetics')
      .upsert({ user_id: session.user.id, banner_url: parsed.href }, { onConflict: 'user_id' });
    if (error) throw error;

    renderizarBanner(parsed.href, isPlanoPago);
    await window.anigmaAlert('✅ Banner aplicado com sucesso!');

  } catch (e) {
    console.error('[Banner] Erro geral:', e);
    await window.anigmaAlert('❌ Erro ao atualizar o banner: ' + (e.message || e));
  }
}

// ════════════════════════════════════════════════════════════
// BANNERS GRID
// ════════════════════════════════════════════════════════════
function renderBannersGrid(profile) {
  const container = document.getElementById('bannersGrid');
  if (!container) return;
  container.innerHTML = '';

  const unlocked = Array.isArray(profile.unlocked_banners) ? profile.unlocked_banners : [];
  const current = profile.banner_url;

  const criarInfo = texto => {
    const d = document.createElement('div');
    d.className = 'banner-item-info';
    d.textContent = texto;
    return d;
  };

  // Opção padrão
  const defaultItem = document.createElement('div');
  defaultItem.className = `banner-item ${!current ? 'equipped' : ''}`;
  defaultItem.appendChild(criarInfo('Padrão / Season Pass'));
  defaultItem.onclick = () => equiparBanner(null, defaultItem, profile.season_pass_premium);
  container.appendChild(defaultItem);

  unlocked.forEach(banner => {
    const bannerUrl = (typeof banner === 'object' && banner !== null) ? banner.url : banner;
    const bannerName = (typeof banner === 'object' && banner !== null) ? (banner.name || 'Banner') : 'Banner';
    if (!bannerUrl || typeof bannerUrl !== 'string') return;

    const isSp = bannerUrl === BANNER_SP_ID;
    const seguro = isSp ? null : window.anigmaUrlSegura(bannerUrl);
    if (!isSp && !seguro) return;

    const item = document.createElement('div');
    item.className = `banner-item ${current === bannerUrl ? 'equipped' : ''}`;
    if (seguro) {
      const img = document.createElement('img');
      img.className = 'banner-item-media';
      img.src = seguro;
      img.alt = '';
      item.appendChild(img);
    }
    item.appendChild(criarInfo(String(bannerName)));
    item.onclick = () => equiparBanner(bannerUrl, item, profile.season_pass_premium);
    container.appendChild(item);
  });

  const countEl = document.getElementById('countBanners');
  if (countEl) countEl.textContent = unlocked.length;
}

async function equiparBanner(url, element, isPremium) {
  if (element.classList.contains('equipped')) return;

  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelectorAll('#bannersGrid .banner-item').forEach(el => el.classList.remove('equipped'));
  element.classList.add('equipped');

  try {
    const { error } = await window.supabaseClient
      .from('profile_cosmetics').update({ banner_url: url }).eq('user_id', session.user.id);
    if (error) throw error;
    renderizarBanner(url, isPremium);
  } catch (e) {
    console.error('Erro ao equipar banner:', e);
    await window.anigmaAlert('Erro ao equipar banner.');
  }
}

// ════════════════════════════════════════════════════════════
// AVATAR
// ════════════════════════════════════════════════════════════
async function equiparAvatar(url, clickedElement) {
  if (clickedElement.classList.contains('equipped')) return;
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelector('.avatar-item.equipped')?.classList.remove('equipped');
  clickedElement.classList.add('equipped');

  try {
    const { error } = await window.supabaseClient.from('profiles').update({ avatar_url: url }).eq('id', session.user.id);
    if (error) throw error;

    mostrarAvatarPrincipal(url);

    const oldHeaderAvatar = document.getElementById('headerUserAvatar');
    if (oldHeaderAvatar) {
      const el = window.anigmaCriarMedia(url, '', 'avatar');
      el.id = 'headerUserAvatar';
      el.style.cssText = 'width:28px;height:28px;border-radius:50%;object-fit:cover;';
      oldHeaderAvatar.replaceWith(el);
    }
  } catch (e) {
    console.error('Erro ao equipar avatar:', e);
    await window.anigmaAlert('Não foi possível equipar o avatar.');
  }
}

// ════════════════════════════════════════════════════════════
// TÍTULO
// ════════════════════════════════════════════════════════════
async function equiparTitulo(titulo, clickedElement) {
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelector('.title-item.equipped')?.classList.remove('equipped');
  if (clickedElement) clickedElement.classList.add('equipped');

  try {
    const { error } = await window.supabaseClient.from('profiles').update({ equipped_title: titulo }).eq('id', session.user.id);
    if (error) throw error;

    const titleEl = document.getElementById('pTitle');
    if (titleEl) { titleEl.textContent = titulo; titleEl.style.display = 'inline-block'; }

    document.querySelectorAll('.btn-equip-title').forEach(btn => {
      btn.textContent = 'Equipar Título'; btn.disabled = false; btn.classList.remove('equipped');
    });
    if (clickedElement) {
      clickedElement.textContent = 'Equipado'; clickedElement.disabled = true; clickedElement.classList.add('equipped');
    }
  } catch (e) {
    console.error('Erro ao equipar título:', e);
  }
}

// ════════════════════════════════════════════════════════════
// ESTILOS DE NOME
// ════════════════════════════════════════════════════════════
function renderNameStyles(profile) {
  const container = document.getElementById('nameStyleGrid');
  if (!container || typeof NAME_STYLES === 'undefined') return;
  container.innerHTML = '';

  const unlocked = Array.isArray(profile.unlocked_name_styles) ? profile.unlocked_name_styles : [];
  const equipped = profile.equipped_name_style || null;

  const defaultCard = document.createElement('div');
  defaultCard.className = `name-style-item unlocked${!equipped ? ' equipped' : ''}`;
  defaultCard.innerHTML = `<div class="name-style-preview">Username</div><div class="name-style-info"><h4>Padrão</h4><p>Visual simples e clássico.</p></div>`;
  defaultCard.onclick = e => equiparNameStyle(null, e.currentTarget);
  container.appendChild(defaultCard);

  Object.values(NAME_STYLES).forEach(style => {
    const isUnlocked = unlocked.includes(style.id);
    const isEquipped = equipped === style.id;
    const card = document.createElement('div');
    card.className = `name-style-item ${isUnlocked ? 'unlocked' : 'locked'}${isUnlocked && isEquipped ? ' equipped' : ''}`;
    card.innerHTML = `
      <div class="name-style-preview ${window.anigmaEscape(style.className || '')}" style="${window.anigmaEscape(style.style || '')}" ${style.dataText ? 'data-text-effect' : ''}>Username</div>
      <div class="name-style-info"><h4>${window.anigmaEscape(style.name)}</h4><p>${window.anigmaEscape(style.rarity)}</p></div>
      ${isUnlocked ? '' : '<div class="lock-icon">&#128274;</div>'}`;
    if (isUnlocked) card.onclick = e => equiparNameStyle(style.id, e.currentTarget);
    container.appendChild(card);
  });
}

async function equiparNameStyle(styleId, clickedElement) {
  if (clickedElement.classList.contains('equipped')) return;
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelectorAll('.name-style-item.equipped').forEach(el => el.classList.remove('equipped'));
  clickedElement.classList.add('equipped');

  try {
    const { error } = await window.supabaseClient.from('profiles').update({ equipped_name_style: styleId }).eq('id', session.user.id);
    if (error) throw error;

    const usernameEl = document.getElementById('pUsername');
    if (usernameEl) {
      usernameEl.style.cssText = '';
      usernameEl.removeAttribute('data-text-effect');
      usernameEl.removeAttribute('data-text');
      if (typeof NAME_STYLES !== 'undefined') {
        Object.values(NAME_STYLES).forEach(s => {
          if (s.className) usernameEl.classList.remove(...s.className.split(' ').filter(Boolean));
        });
      }
      if (styleId && NAME_STYLES[styleId]) {
        const s = NAME_STYLES[styleId];
        if (s.style) usernameEl.style.cssText = s.style;
        if (s.className) usernameEl.classList.add(...s.className.split(' ').filter(Boolean));
        if (s.dataText) { usernameEl.setAttribute('data-text-effect', ''); usernameEl.setAttribute('data-text', usernameEl.textContent); }
      }
    }
  } catch (e) {
    console.error('Erro ao equipar estilo:', e);
  }
}