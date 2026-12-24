// perfil.js — suporta perfil próprio + perfil público (?username=X)

import { ANIGMA_AVATAR_PADRAO } from '../core/config.js';
import { supabaseClient, anigmaSessao, anigmaRpc } from '../core/supabase.js';
import { anigmaCriarMedia, anigmaAvatarUrl, anigmaEscape } from '../core/util.js';
import { anigmaCriarBanner, nomeBanner } from '../features/banners.js';
import { atualizarConta } from '../core/conta-cache.js';
import { anigmaNivelInfo } from '../core/nivel.js';
import { anigmaPrompt, anigmaAlert, anigmaConfirm, anigmaIcone } from '../ui/layout.js';
import { anigmaAplicarEstiloNome, NAME_STYLES } from '../features/estilos-nome.js';
import { AVATARES_CAIXAS, RARITY_CONFIG } from '../features/avatares.js';
import { renderAchievements, verificarConquistas } from '../features/conquistas.js';
import { anigmaAplicarMoldura } from '../features/molduras.js';
import { AVATARES_PASSE, MOLDURAS, molduraValida } from '../features/passe-cosmeticos.js';
import { criarBannerPasse } from '../ui/premium-banner.js';
import { CAPAS, JOGOS } from '../jogos/jogos.js';
import { ANIGMA_SP_NIVEIS } from '../features/season-pass-nucleo.js';
import { jogoDeHoje, passeProgresso, streakAtivo, unidadeDias } from '../core/formato.js';
import { anigmaFalha } from '../ui/falha.js';
import { arrancarPagina } from './comum.js';
import { EVENTO_BONUS, atualizarBotaoConta } from '../core/auth.js';

arrancarPagina();

// O bónus diário corre ao mesmo tempo que o perfil se lê: pode chegar antes ou depois de este se
// desenhar. Fica guardado e aplica-se por cima do streak e dos diamantes lidos.
let bonusDeHoje = null;
let diamantesLidos = null; // null: o perfil próprio ainda não está desenhado
let uidDesenhado = null;
function mostrarBonusDeHoje() {
  if (!bonusDeHoje || diamantesLidos === null || bonusDeHoje.uid !== uidDesenhado) return; // de outra conta
  preencherStreak(bonusDeHoje.streak);
  const el = document.getElementById('pDiamonds');
  if (el) el.textContent = Math.max(diamantesLidos, Number(bonusDeHoje.diamantes) || 0).toLocaleString();
}
document.addEventListener(EVENTO_BONUS, (e) => { bonusDeHoje = e.detail; mostrarBonusDeHoje(); });

// ── Jogos de hoje: um cartão por jogo de JOGOS (um jogo novo aparece sozinho) ──
const LISTA_JOGOS = Object.values(JOGOS);

function desenharJogosHoje() {
  const grelha = document.getElementById('jogosHoje');
  if (!grelha) return;
  const valor = (rotulo, id) => `<div class="stat-item"><span class="stat-item-label">${rotulo}</span><span id="${id}" class="stat-item-value">—</span></div>`;
  grelha.innerHTML = LISTA_JOGOS.map((j) => `
    <div class="game-stat-card">
      <div class="game-stat-header"><img src="${CAPAS + j.capa}" alt="" loading="lazy"><h3>${anigmaEscape(j.nome)}</h3></div>
      <div class="game-stat-body">${valor('Pontos hoje', `pPontos_${j.sufixo}`)}${valor('Tentativas', `pTentativas_${j.sufixo}`)}</div>
    </div>`).join('');
}
desenharJogosHoje();

// Pontos e tentativas de hoje em cada jogo (a linha guarda o último dia jogado). Sem linha, sem
// jogo hoje, ou se a tabela do jogo ainda não existir no servidor, esse jogo fica com «—» (como no
// perfil dos outros) e os outros não são afetados.
async function lerJogosHoje(uid) {
  return Promise.all(LISTA_JOGOS.map(async ({ tabela, sufixo }) => {
    const { data } = await supabaseClient.from(tabela).select(`pontos_${sufixo},tentativas_${sufixo},ultimo_jogo_${sufixo}`).eq('user_id', uid).maybeSingle();
    return jogoDeHoje(data, sufixo);
  }));
}

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);
  const targetUsername = params.get('username');
  const { data: { session } } = await supabaseClient.auth.getSession();

  // ── MODO PÚBLICO ──────────────────────────────────────────
  if (targetUsername) {
    let ownProfile = null;
    if (session) ownProfile = (await anigmaSessao()).profile?.username; // sessão partilhada
    if (!session || ownProfile?.toLowerCase() !== targetUsername.toLowerCase()) {
      await carregarPerfilPublico(targetUsername);
      return;
    }
  }

  // Tabs: <button class="tab-btn" data-tab="..."> (mapa do data-tab para o id do painel)
  const mudarTab = (tabId, btn) => {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));

    // Mapa: valor do data-tab → id do elemento no HTML
    const panelMap = {
      'avatars': 'panel-avatars',
      'molduras': 'panel-molduras',
      'banners': 'panel-banners',
      'titulos': 'panel-titulos',
      'nameStyles': 'nameStyles',       // id="nameStyles" no HTML
      'conquistas': 'panel-conquistas',
    };

    const panelId = panelMap[tabId] || tabId;
    const panel = document.getElementById(panelId);
    if (panel) panel.classList.add('active');
    if (btn) btn.classList.add('active');
    document.querySelectorAll('.tab-btn').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
  };
  document.querySelectorAll('.tab-btn[data-tab]').forEach(b => b.addEventListener('click', () => mudarTab(b.dataset.tab, b)));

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
  anigmaAplicarEstiloNome(usernameEl, styleId, username);
}

let molduraEquipada = null; // moldura do perfil que está aberto (o próprio ou o público)

function mostrarAvatarPrincipal(url, extraClass) {
  const wrap = document.querySelector('.profile-avatar-wrap');
  if (!wrap) return;
  wrap.replaceChildren(anigmaCriarMedia(url, 'profile-avatar-img' + (extraClass ? ' ' + extraClass : ''), 'Avatar'));
  anigmaAplicarMoldura(wrap, molduraEquipada);
}

function preencherNivel(totalPoints) {
  const info = anigmaNivelInfo(totalPoints);
  const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const fill = document.getElementById('pLevelFill');
  if (fill) fill.style.width = `${info.pct}%`;
  setEl('pCurrentXP', info.xpAtual.toLocaleString());
  setEl('pNextXP', info.xpNecessario.toLocaleString());
  setEl('pLevel', info.nivel);
  setEl('pNextLevel', info.nivel + 1);
}

function preencherStreak(dias) {
  document.getElementById('pStreak').textContent = dias || 0;
  document.getElementById('pStreakUnidade').textContent = unidadeDias(dias || 0);
}

// Cartão «Passe da época»: nível, barra e texto saem do mesmo número
function preencherPasse(valor) {
  const { nivel, pct, texto } = passeProgresso(valor, ANIGMA_SP_NIVEIS);
  document.getElementById('pSpLevel').textContent = nivel;
  document.getElementById('pSpBar').style.width = `${pct}%`;
  document.getElementById('pSpBarWrap').setAttribute('aria-valuenow', String(nivel));
  document.getElementById('pSpBarTxt').textContent = texto;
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
    // Um só pedido, já com os campos públicos (anigma_perfil_publico, 05_ranking.sql):
    // as tabelas profile_stats/profile_cosmetics/season_pass de outros deixam de ser lidas.
    const rpc = await anigmaRpc('anigma_perfil_publico', { p_username: username });
    if (!rpc.ok) throw rpc.error;
    const profileData = rpc.data;
    if (!profileData) { mostrarNaoExiste(main, username); return; }

    const bannerUrl = profileData.banner_url || null;
    const isPrem = profileData.season_pass_premium === true;
    const stats = { pontos_totais: profileData.pontos_totais, current_streak: profileData.current_streak, plano_pago: profileData.plano_pago };
    const totalPoints = stats.pontos_totais || 0;

    renderizarBanner(bannerUrl, isPrem);
    molduraEquipada = molduraValida(profileData.equipped_frame); // só vem depois do 12_molduras.sql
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

    // Os dados de jogo (game_state_*) são privados (só o dono os lê): mostram "—"
    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('pPoints', totalPoints.toLocaleString());
    preencherStreak(stats.current_streak);
    LISTA_JOGOS.forEach(({ sufixo }) => { setEl(`pPontos_${sufixo}`, '—'); setEl(`pTentativas_${sufixo}`, '—'); });
    preencherPasse(profileData.season_pass_level);
    // Os diamantes também são privados: sem o cartão, em vez de um 0 que não é verdade
    document.querySelector('.stat-gems').remove();
    document.querySelector('.stats-grid').classList.add('is-publico');

    aplicarEstiloNome(usernameEl, profileData.equipped_name_style, profileData.username);

    // Botão voltar
    const backRow = document.createElement('div');
    backRow.className = 'perfil-back';
    backRow.innerHTML = `<a href="ranking/ranking.html" class="btn btn-secondary">${anigmaIcone('chevronLeft')} Voltar ao ranking</a>`;
    main.appendChild(backRow);

  } catch (e) {
    console.error('Erro ao carregar perfil público:', e);
    anigmaFalha(main, 'Não foi possível carregar o perfil');
  }
}

// Só quando o servidor respondeu e não há ninguém com esse nome
function mostrarNaoExiste(main, username) {
  main.innerHTML = `
    <div class="perfil-vazio panel">
      <span class="perfil-vazio-ico">${anigmaIcone('search')}</span>
      <h1>Utilizador não encontrado</h1>
      <p id="pNaoEncontrado"></p>
      <a href="index.html" class="btn btn-secondary">${anigmaIcone('chevronLeft')} Voltar ao início</a>
    </div>`;
  document.getElementById('pNaoEncontrado').textContent = `O utilizador "${username}" não existe.`;
}

// ════════════════════════════════════════════════════════════
// PERFIL PRÓPRIO
// ════════════════════════════════════════════════════════════
async function carregarPerfilProprio(session) {
  const uid = session.user.id;
  const [profileRes, statsRes, cosmeticsRes, jogosHoje, spRes] = await Promise.all([
    supabaseClient.from('profiles').select('id,username,avatar_url,equipped_title,equipped_name_style,created_at,bio').eq('id', uid).maybeSingle(),
    supabaseClient.from('profile_stats').select('*').eq('user_id', uid).maybeSingle(),
    supabaseClient.from('profile_cosmetics').select('*').eq('user_id', uid).maybeSingle(),
    lerJogosHoje(uid),
    supabaseClient.from('season_pass').select('season_pass_premium, season_pass_level').eq('user_id', uid).maybeSingle(),
  ]);

  // Uma leitura falhada não é uma conta sem nada: mostrar 0 diamantes e tudo bloqueado enganava
  if ([profileRes, statsRes, cosmeticsRes, spRes].some((r) => r.error) || !profileRes.data) {
    anigmaFalha(document.querySelector('.perfil-main'), 'Não foi possível carregar o perfil');
    return;
  }

  const profile = {
    ...profileRes.data,
    ...statsRes.data,
    ...cosmeticsRes.data,
    season_pass_premium: spRes.data?.season_pass_premium ?? false,
    season_pass_level: spRes.data?.season_pass_level ?? 1,
    plano_pago: statsRes.data?.plano_pago ?? false,
    id: uid, // o da conta: as tabelas acima podem ter um «id» seu, e as conquistas pagam a «profile.id»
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
      const url = await anigmaPrompt('Cola aqui o LINK DIRETO da imagem ou GIF (tem de começar por https://).\nExemplo: https://site.com/imagem.png ou .gif', '', 'https://');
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
  // No perfil dos outros é o servidor que aplica esta regra (SQL 18)
  preencherStreak(streakAtivo(profile.current_streak, profile.last_streak_date));
  diamantesLidos = profile.diamantes || 0;
  uidDesenhado = session.user.id;
  mostrarBonusDeHoje();
  jogosHoje.forEach((j) => { setEl(`pPontos_${j.sufixo}`, j.pontos); setEl(`pTentativas_${j.sufixo}`, j.tentativas); });
  preencherPasse(profile.season_pass_level);

  // Avatar atual
  const currentAvatar = anigmaAvatarUrl(profile.avatar_url);
  molduraEquipada = molduraValida(profile.equipped_frame);
  mostrarAvatarPrincipal(profile.avatar_url);

  // Grid de avatares
  const avatarContainer = document.getElementById('avatarGrid');
  avatarContainer.innerHTML = '';
  let unlocked = Array.isArray(profile.unlocked_avatars) ? profile.unlocked_avatars : [];
  const defaultAvatar = ANIGMA_AVATAR_PADRAO;
  if (!unlocked.includes(defaultAvatar)) unlocked = [defaultAvatar, ...unlocked];

  const criarSeccao = (titulo, cor, itens) => {
    const section = document.createElement('div');
    section.className = 'rarity-section';
    const h3 = document.createElement('h3');
    h3.className = 'rarity-title';
    if (cor) h3.style.color = cor;
    h3.textContent = titulo;
    const grid = document.createElement('div');
    grid.className = 'avatars-grid';
    grid.append(...itens);
    section.append(h3, grid);
    avatarContainer.appendChild(section);
  };
  // valor = o que fica na conta: URL (caixas da loja) ou id (passe)
  const criarAvatar = (valor, nome) => {
    const isUnlocked = unlocked.includes(valor);
    const equipado = anigmaAvatarUrl(valor) === currentAvatar;
    const div = document.createElement('div');
    div.className = `avatar-item ${isUnlocked ? 'unlocked' : 'locked'}`;
    if (equipado) div.classList.add('equipped');
    const media = anigmaCriarMedia(valor, '', nome || 'Avatar', { adiar: true });
    if (media.tagName === 'VIDEO') media.style.cssText = 'width:100%;height:100%;object-fit:cover;';
    div.appendChild(media);
    if (!isUnlocked) div.insertAdjacentHTML('beforeend', `<div class="lock-icon">${anigmaIcone('lock')}</div>`);
    div.title = (nome ? nome + ' · ' : '') + (isUnlocked ? (equipado ? 'Equipado' : 'Equipar avatar') : 'Bloqueado');
    if (isUnlocked) { div.onclick = () => equiparAvatar(valor, div); tornarClicavel(div); }
    return div;
  };
  criarSeccao('Passe de Batalha', null, Object.entries(AVATARES_PASSE)
    .filter(([id, a]) => !a.passado || unlocked.includes(id)).map(([id, a]) => criarAvatar(id, a.nome)));
  ['impossible', 'hard', 'medium', 'easy'].forEach(rarity => {
    criarSeccao(RARITY_CONFIG[rarity].label, RARITY_CONFIG[rarity].color, Object.entries(AVATARES_CAIXAS)
      .filter(([valor, a]) => a.raridade === rarity && (!a.retirado || unlocked.includes(valor)))
      .map(([valor, a]) => criarAvatar(valor, a.animado ? `${a.nome} (animado)` : a.nome)));
  });
  renderMolduras(profile);

  renderNameStyles(profile);
  tituloEquipado = profile.equipped_title || null;
  renderTitulos(profile);
  renderAchievements(profile, equiparTitulo);
  await verificarConquistas(profile);
  renderTitulos(profile); // pode ter ganho títulos agora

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
// EQUIPAR — sempre pelo servidor (anigma_equipar, 04_batota.sql), que confirma
// que o item é teu (e GIF só com plano pago). O site já não escreve estas colunas.
// ════════════════════════════════════════════════════════════
async function equiparNoServidor(tipo, valor) {
  const rpc = await anigmaRpc('anigma_equipar', { p_tipo: tipo, p_valor: valor ?? null });
  if (!rpc.ok) throw rpc.error;
  return rpc.data;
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

  // Banners animados do passe: o das épocas de Frieren e o Premium da época atual (sem outro escolhido)
  if (valor === BANNER_SP_ID || (!valor && isPremium)) {
    container.replaceChildren(criarBannerPasse(valor ? 'frieren' : 'epoca', isPremium));
    return;
  }

  const img = anigmaCriarBanner(valor);
  if (!img) {
    container.innerHTML = '<div class="banner-placeholder">ANIGMA</div>';
    return;
  }

  img.alt = 'Banner';
  img.style.cssText += 'width:100%;height:100%;object-fit:cover;display:block;';
  img.onerror = () => { container.innerHTML = '<div class="banner-placeholder">ERRO AO CARREGAR</div>'; };
  container.replaceChildren(img);
}

async function uploadBanner(file, isPlanoPago) {
  if (!file) return;

  const ext = BANNER_MIME_OK[file.type];
  if (!ext) {
    await anigmaAlert('❌ Formato não suportado. Usa PNG, JPEG, WEBP ou GIF.');
    return;
  }

  if (ext === 'gif' && !isPlanoPago) {
    await anigmaAlert('⚠️ Apenas utilizadores com Plano Pago podem usar GIFs no banner!');
    return;
  }

  const maxSizeBytes = 2 * 1024 * 1024;
  if (file.size > maxSizeBytes) {
    await anigmaAlert('❌ O ficheiro é demasiado grande! O limite é de 2MB. Tenta usar um link externo se for maior.');
    return;
  }

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;

  const btn = document.querySelector('.btn-edit-banner');
  const originalHtml = btn?.innerHTML;
  if (btn) { btn.textContent = '⏳ A carregar...'; btn.style.pointerEvents = 'none'; }

  try {
    const filePath = `banners/${session.user.id}_banner_${Date.now()}.${ext}`;

    const { error: uploadError } = await supabaseClient.storage
      .from('profiles_assets').upload(filePath, file, { contentType: file.type });
    if (uploadError) throw uploadError;

    const { data: { publicUrl } } = supabaseClient.storage
      .from('profiles_assets').getPublicUrl(filePath);

    await equiparNoServidor('banner', publicUrl);

    renderizarBanner(publicUrl, isPlanoPago);
    await anigmaAlert('✅ Banner atualizado com sucesso!');

  } catch (e) {
    console.error('Erro no upload do banner:', e);
    await anigmaAlert('❌ Erro ao atualizar o banner: ' + (e?.message || e));
  } finally {
    if (btn) { btn.innerHTML = originalHtml; btn.style.pointerEvents = 'auto'; }
  }
}

async function equiparBannerPorURL(url, isPlanoPago) {
  if (!url || !url.trim()) return;

  const trimmedUrl = url.trim();
  let parsed;
  try { parsed = new URL(trimmedUrl); } catch {
    await anigmaAlert('❌ O link que introduziste não é válido. Certifica-te que começa por https://');
    return;
  }
  if (parsed.protocol !== 'https:') {
    await anigmaAlert('❌ Só são aceites links https://');
    return;
  }

  const cleanUrl = (parsed.origin + parsed.pathname).toLowerCase();
  const isGif = cleanUrl.endsWith('.gif');

  if (isGif && !isPlanoPago) {
    await anigmaAlert('⚠️ Apenas utilizadores com Plano Pago podem usar GIFs no banner!');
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
    const prosseguir = await anigmaConfirm('⚠️ O link não parece terminar numa imagem direta (ex: .png ou .gif).' + hint + '\n\nQueres tentar aplicar mesmo assim?');
    if (!prosseguir) return;
  }

  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) { await anigmaAlert('❌ Não estás autenticado!'); return; }

    await equiparNoServidor('banner', parsed.href);

    renderizarBanner(parsed.href, isPlanoPago);
    await anigmaAlert('✅ Banner aplicado com sucesso!');

  } catch (e) {
    console.error('[Banner] Erro geral:', e);
    await anigmaAlert('❌ Erro ao atualizar o banner: ' + (e.message || e));
  }
}

// Cartão clicável também com teclado (Enter/Espaço chamam o mesmo onclick)
function tornarClicavel(el) {
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); }
  });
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
  tornarClicavel(defaultItem);
  container.appendChild(defaultItem);

  unlocked.forEach(banner => {
    const bannerUrl = (typeof banner === 'object' && banner !== null) ? banner.url : banner;
    const bannerName = nomeBanner(bannerUrl, banner?.name);
    if (!bannerUrl || typeof bannerUrl !== 'string') return;

    const isSp = bannerUrl === BANNER_SP_ID;
    const img = isSp ? null : anigmaCriarBanner(bannerUrl);
    if (!isSp && !img) return;

    const item = document.createElement('div');
    item.className = `banner-item ${current === bannerUrl ? 'equipped' : ''}`;
    if (img) {
      img.className = 'banner-item-media';
      item.appendChild(img);
    }
    item.appendChild(criarInfo(String(bannerName)));
    item.onclick = () => equiparBanner(bannerUrl, item, profile.season_pass_premium);
    tornarClicavel(item);
    container.appendChild(item);
  });

  const countEl = document.getElementById('countBanners');
  if (countEl) countEl.textContent = unlocked.length;
}

async function equiparBanner(url, element, isPremium) {
  if (element.classList.contains('equipped')) return;

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelectorAll('#bannersGrid .banner-item').forEach(el => el.classList.remove('equipped'));
  element.classList.add('equipped');

  try {
    await equiparNoServidor('banner', url);
    renderizarBanner(url, isPremium);
  } catch (e) {
    console.error('Erro ao equipar banner:', e);
    element.classList.remove('equipped');
    await anigmaAlert('Erro ao equipar banner: ' + (e?.message || e));
  }
}

// ════════════════════════════════════════════════════════════
// AVATAR
// ════════════════════════════════════════════════════════════
async function equiparAvatar(url, clickedElement) {
  if (clickedElement.classList.contains('equipped')) return;
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelector('.avatar-item.equipped')?.classList.remove('equipped');
  clickedElement.classList.add('equipped');

  try {
    await equiparNoServidor('avatar', url);

    mostrarAvatarPrincipal(url);

    const oldHeaderAvatar = document.getElementById('headerUserAvatar');
    if (oldHeaderAvatar) {
      const el = anigmaCriarMedia(url, '', 'avatar');
      el.id = 'headerUserAvatar';
      oldHeaderAvatar.replaceWith(el);
    }
    atualizarConta({ avatar: anigmaAvatarUrl(url) });
    await atualizarBotaoConta({ perfil: { avatar_url: url } });
  } catch (e) {
    console.error('Erro ao equipar avatar:', e);
    clickedElement.classList.remove('equipped');
    await anigmaAlert('Não foi possível equipar o avatar: ' + (e?.message || e));
  }
}

// ════════════════════════════════════════════════════════════
// MOLDURAS — todas as da época atual (com cadeado as que faltam) e as antigas que já tens
// ════════════════════════════════════════════════════════════
function renderMolduras(profile) {
  const container = document.getElementById('moldurasGrid');
  if (!container) return;
  const minhas = Array.isArray(profile.unlocked_frames) ? profile.unlocked_frames : [];

  const criar = (id, nome) => {
    const tenho = !id || minhas.includes(id);
    const item = document.createElement('div');
    item.className = `moldura-item ${tenho ? 'unlocked' : 'locked'}${id === molduraEquipada ? ' equipped' : ''}`;
    const palco = document.createElement('div');
    palco.className = 'moldura-palco';
    palco.appendChild(anigmaAplicarMoldura(anigmaCriarMedia(profile.avatar_url, 'moldura-avatar', ''), id));
    const texto = document.createElement('span');
    texto.className = 'moldura-nome';
    texto.textContent = nome;
    item.append(palco, texto);
    if (tenho) { item.onclick = () => equiparMoldura(id, item); tornarClicavel(item); }
    else item.insertAdjacentHTML('beforeend', `<div class="lock-icon">${anigmaIcone('lock')}<span class="sr-only">Bloqueada</span></div>`);
    return item;
  };
  container.replaceChildren(criar(null, 'Sem moldura'), ...Object.entries(MOLDURAS)
    .filter(([id, m]) => !m.passado || minhas.includes(id)).map(([id, m]) => criar(id, m.nome)));
  document.getElementById('countMolduras').textContent = minhas.filter(molduraValida).length;
}

async function equiparMoldura(id, item) {
  if (item.classList.contains('equipped')) return;
  try {
    await equiparNoServidor('frame', id);
    molduraEquipada = id;
    document.querySelectorAll('.moldura-item').forEach(el => el.classList.toggle('equipped', el === item));
    anigmaAplicarMoldura(document.querySelector('.profile-avatar-wrap'), id);
    anigmaAplicarMoldura(document.getElementById('headerUserAvatar'), id);
    atualizarConta({ moldura: id || '' }); // '' = sem moldura (null não mexe na cache)
    await atualizarBotaoConta({ cosmeticos: { equipped_frame: id } });
  } catch (e) {
    console.error('Erro ao equipar moldura:', e);
    await anigmaAlert('Não foi possível equipar a moldura: ' + (e?.message || e));
  }
}

// ════════════════════════════════════════════════════════════
// TÍTULO
// ════════════════════════════════════════════════════════════
let tituloEquipado = null;

// O mesmo título pode ter botão nas conquistas e no separador Títulos (data-titulo; '' = sem título)
function marcarTitulos() {
  document.querySelectorAll('.btn-equip-title').forEach(btn => {
    const equipado = btn.dataset.titulo === (tituloEquipado || '');
    btn.textContent = equipado ? 'Equipado' : 'Equipar Título';
    btn.disabled = equipado;
    btn.classList.toggle('equipped', equipado);
  });
}

async function equiparTitulo(titulo) {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;
  try {
    await equiparNoServidor('titulo', titulo);
    tituloEquipado = titulo;
    const titleEl = document.getElementById('pTitle');
    if (titleEl) { titleEl.textContent = titulo || ''; titleEl.style.display = titulo ? 'inline-block' : 'none'; }
    marcarTitulos();
  } catch (e) {
    console.error('Erro ao equipar título:', e);
    await anigmaAlert('Não foi possível equipar o título: ' + (e?.message || e));
  }
}

// Todos os títulos da conta: conquistas, passe e loja
function renderTitulos(profile) {
  const container = document.getElementById('titulosGrid');
  if (!container) return;
  const titulos = (Array.isArray(profile.unlocked_titles) ? profile.unlocked_titles : []).filter(t => typeof t === 'string' && t);
  container.replaceChildren(...['', ...titulos].map(t => {
    const item = document.createElement('div');
    item.className = 'titulo-item';
    const nome = document.createElement('span');
    nome.className = t ? 'profile-title-badge' : 'titulo-nenhum';
    nome.textContent = t || 'Sem título';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-equip-title';
    btn.dataset.titulo = t;
    btn.addEventListener('click', () => equiparTitulo(t || null));
    item.append(nome, btn);
    return item;
  }));
  document.getElementById('countTitulos').textContent = titulos.length;
  marcarTitulos();
}

// ════════════════════════════════════════════════════════════
// ESTILOS DE NOME
// ════════════════════════════════════════════════════════════
function renderNameStyles(profile) {
  const container = document.getElementById('nameStyleGrid');
  if (!container) return;
  container.innerHTML = '';

  const unlocked = Array.isArray(profile.unlocked_name_styles) ? profile.unlocked_name_styles : [];
  const equipped = profile.equipped_name_style || null;

  const defaultCard = document.createElement('div');
  defaultCard.className = `name-style-item unlocked${!equipped ? ' equipped' : ''}`;
  defaultCard.innerHTML = `<div class="name-style-preview">Username</div><div class="name-style-info"><h4>Padrão</h4><p>Visual simples e clássico.</p></div>`;
  defaultCard.onclick = e => equiparNameStyle(null, e.currentTarget);
  tornarClicavel(defaultCard);
  container.appendChild(defaultCard);

  Object.values(NAME_STYLES).forEach(style => {
    const isUnlocked = unlocked.includes(style.id);
    if (style.passado && !isUnlocked) return; // de uma época que já acabou
    const isEquipped = equipped === style.id;
    const card = document.createElement('div');
    card.className = `name-style-item ${isUnlocked ? 'unlocked' : 'locked'}${isUnlocked && isEquipped ? ' equipped' : ''}`;
    card.innerHTML = `
      <div class="name-style-preview"><span class="${anigmaEscape(style.className || '')}" style="${anigmaEscape(style.style || '')}" ${style.dataText ? 'data-text-effect' : ''}>Username</span></div>
      <div class="name-style-info"><h4>${anigmaEscape(style.name)}</h4><p>${anigmaEscape(style.rarity || 'Passe de Batalha')}</p></div>
      ${isUnlocked ? '' : `<div class="lock-icon">${anigmaIcone('lock')}</div>`}`;
    if (isUnlocked) { card.onclick = e => equiparNameStyle(style.id, e.currentTarget); tornarClicavel(card); }
    container.appendChild(card);
  });
}

async function equiparNameStyle(styleId, clickedElement) {
  if (clickedElement.classList.contains('equipped')) return;
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) return;

  document.querySelectorAll('.name-style-item.equipped').forEach(el => el.classList.remove('equipped'));
  clickedElement.classList.add('equipped');

  try {
    await equiparNoServidor('estilo', styleId);

    aplicarEstiloNome(document.getElementById('pUsername'), styleId);
    await atualizarBotaoConta({ perfil: { equipped_name_style: styleId } });
  } catch (e) {
    console.error('Erro ao equipar estilo:', e);
    clickedElement.classList.remove('equipped');
    await anigmaAlert('Não foi possível equipar o estilo: ' + (e?.message || e));
  }
}