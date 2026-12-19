// ranking.js — top 100 por Pontos / Nível / Streak, num só pedido (join) e com realtime com debounce

const RANKING_LIMITE = 100;
const RANKING_DEBOUNCE_MS = 2500;

const RANKING_TABS = {
  pontos: { ordem: 'pontos_totais',  coluna: 'Pontos Totais' },
  nivel:  { ordem: 'pontos_totais',  coluna: 'Pontos Totais' }, // nível deriva dos pontos
  streak: { ordem: 'current_streak', coluna: 'Streak' },
};

let rankingTab = 'pontos';
let rankingChannel = null;
let rankingDebounce = null;
let rankingPedido = 0;

let rankingSemJoin = false; // true quando o embed profiles!inner(...) falha (PGRST200: sem FKs)

function umOuPrimeiro(v) { return Array.isArray(v) ? v[0] : v; }

// Sem as FKs, o PostgREST não faz o embed: top de profile_stats e depois as outras
// tabelas com .in('user_id', ids). Devolve linhas no mesmo formato do embed.
async function rankingSemEmbed(tab) {
  const c = window.supabaseClient;
  const { data: stats, error } = await c.from('profile_stats')
    .select('user_id, pontos_totais, current_streak')
    .order(tab.ordem, { ascending: false, nullsFirst: false })
    .order('pontos_totais', { ascending: false })
    .limit(RANKING_LIMITE + 20); // margem para contas sem username
  if (error) throw error;
  const ids = (stats || []).map(s => s.user_id);
  if (!ids.length) return [];
  const [perfis, passes, cosmeticos] = await Promise.all([
    c.from('profiles').select('id, username, avatar_url, equipped_name_style').in('id', ids),
    c.from('season_pass').select('user_id, season_pass_premium').in('user_id', ids),
    c.from('profile_cosmetics').select('user_id, banner_url').in('user_id', ids),
  ]);
  if (perfis.error) throw perfis.error;
  const porId = (res, chave) => new Map((res.data || []).map(r => [r[chave], r]));
  const mPerfis = porId(perfis, 'id'), mPasses = porId(passes, 'user_id'), mCosm = porId(cosmeticos, 'user_id');
  return stats
    .filter(s => mPerfis.get(s.user_id)?.username)
    .slice(0, RANKING_LIMITE)
    .map(s => ({
      ...s,
      profiles: { ...mPerfis.get(s.user_id), season_pass: mPasses.get(s.user_id) || null, profile_cosmetics: mCosm.get(s.user_id) || null },
    }));
}

async function carregarRanking() {
  const rankingBody = document.getElementById('rankingBody');
  const pedido = ++rankingPedido;
  if (!rankingBody.children.length || rankingBody.querySelector('.ranking-empty')) {
    rankingBody.innerHTML = '<div class="loading-spinner"></div>';
  }

  try {
    const tab = RANKING_TABS[rankingTab] || RANKING_TABS.pontos;
    let data = null;
    if (!rankingSemJoin) {
      const res = await window.supabaseClient
        .from('profile_stats')
        .select('user_id, pontos_totais, current_streak, profiles!inner(id, username, avatar_url, equipped_name_style, season_pass(season_pass_premium), profile_cosmetics(banner_url))')
        .not('profiles.username', 'is', null)
        .order(tab.ordem, { ascending: false, nullsFirst: false })
        .order('pontos_totais', { ascending: false })
        .limit(RANKING_LIMITE);
      if (res.error && res.error.code === 'PGRST200') rankingSemJoin = true; // faltam as FKs do embed
      else if (res.error) throw res.error;
      else data = res.data;
    }
    if (rankingSemJoin) data = await rankingSemEmbed(tab);
    if (pedido !== rankingPedido) return; // chegou um pedido mais recente

    const lista = (data || []).map(s => {
      const p = s.profiles || {};
      const pts = s.pontos_totais ?? 0;
      return {
        id: p.id || s.user_id,
        username: p.username,
        avatar_url: p.avatar_url,
        equipped_name_style: p.equipped_name_style,
        pontos_totais: pts,
        current_streak: s.current_streak ?? 0,
        level: window.anigmaNivel(pts),
        season_pass_premium: umOuPrimeiro(p.season_pass)?.season_pass_premium === true,
        banner_url: umOuPrimeiro(p.profile_cosmetics)?.banner_url || null,
      };
    });

    renderRanking(lista);
    renderPodio(lista);
    ligarRealtime();

  } catch (e) {
    if (pedido !== rankingPedido) return;
    console.error('Erro ao carregar ranking:', e);
    rankingBody.innerHTML =
      '<div class="ranking-empty">Ocorreu um erro ao carregar o ranking. Tenta novamente mais tarde.</div>';
  }
}

// Atualizações em tempo real: junta várias numa só recarga (debounce)
function ligarRealtime() {
  if (rankingChannel) return;
  rankingChannel = window.supabaseClient.channel('ranking-profile-stats')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profile_stats' }, () => {
      clearTimeout(rankingDebounce);
      rankingDebounce = setTimeout(carregarRanking, RANKING_DEBOUNCE_MS);
    })
    .subscribe();
}

function renderRanking(data) {
  const rankingBody = document.getElementById('rankingBody');
  rankingBody.innerHTML = '';

  if (!data.length) {
    rankingBody.innerHTML = '<div class="ranking-empty">Ainda não há jogadores no ranking. Sê o primeiro!</div>';
    return;
  }

  const epoca = Number(window.ANIGMA_EPOCA?.numero) || 2;
  const frag = document.createDocumentFragment();

  data.forEach((profile, index) => {
    const isPrem = profile.season_pass_premium === true;
    const row = document.createElement('div');
    row.className = 'ranking-row' + (index < 3 ? ` top-${index + 1}` : '') + (isPrem ? ' rank-prem' : '');
    row.dataset.userId = profile.id;

    // ── Banner de fundo (URL validado, só como atributo) ──
    const bannerSeguro = window.anigmaUrlSegura(profile.banner_url);
    if (bannerSeguro) {
      const bannerBg = document.createElement('div');
      bannerBg.className = 'rank-banner-bg';
      const img = document.createElement('img');
      img.src = bannerSeguro; img.alt = ''; img.loading = 'lazy';
      bannerBg.appendChild(img);
      row.appendChild(bannerBg);

      const overlay = document.createElement('div');
      overlay.className = 'rank-banner-overlay';
      row.appendChild(overlay);
    }

    // ── Coluna #pos ──
    const posCol = document.createElement('div');
    posCol.className = 'rank-col rank-pos';
    posCol.textContent = index + 1;
    row.appendChild(posCol);

    // ── Coluna utilizador ──
    const avatarEl = window.anigmaCriarMedia(profile.avatar_url, 'rank-avatar' + (isPrem ? ' rank-avatar-prem' : ''), 'Avatar');

    const usernameSpan = document.createElement('span');
    usernameSpan.className = 'rank-username';
    usernameSpan.textContent = profile.username;
    if (profile.equipped_name_style && typeof NAME_STYLES !== 'undefined' && NAME_STYLES[profile.equipped_name_style]) {
      const s = NAME_STYLES[profile.equipped_name_style];
      if (s.style) usernameSpan.style.cssText = s.style;
      if (s.className) usernameSpan.classList.add(...s.className.split(' ').filter(Boolean));
    }

    const userLink = document.createElement('a');
    userLink.href = `../perfil.html?username=${encodeURIComponent(profile.username)}`;
    userLink.className = 'rank-col rank-user';
    userLink.appendChild(avatarEl);
    userLink.appendChild(usernameSpan);
    if (isPrem) {
      const badge = document.createElement('span');
      badge.className = 'rank-prem-badge';
      badge.textContent = `★ S${epoca}`;
      userLink.appendChild(badge);
    }
    row.appendChild(userLink);

    // ── Coluna nível ──
    const levelCol = document.createElement('div');
    levelCol.className = 'rank-col rank-level';
    const lvBadge = document.createElement('span');
    lvBadge.className = 'rank-level-badge';
    lvBadge.textContent = `LVL ${profile.level}`;
    levelCol.appendChild(lvBadge);
    row.appendChild(levelCol);

    // ── Coluna pontos / streak ──
    const pointsCol = document.createElement('div');
    pointsCol.className = 'rank-col rank-points';
    pointsCol.textContent = rankingTab === 'streak'
      ? `${profile.current_streak.toLocaleString('pt-PT')} dias`
      : profile.pontos_totais.toLocaleString('pt-PT');
    row.appendChild(pointsCol);

    frag.appendChild(row);
  });

  rankingBody.appendChild(frag);
}

// ── Pódio top 3 (só apresentação; usa a mesma lista) ──
function renderPodio(lista) {
  const el = document.getElementById('rankingPodium');
  if (!el) return;
  el.innerHTML = '';
  if (lista.length < 3) { el.hidden = true; return; }
  el.hidden = false;
  const ordem = [1, 0, 2]; // 2.º, 1.º, 3.º
  ordem.forEach(i => {
    const p = lista[i];
    const item = document.createElement('a');
    item.className = 'podium-item podium-' + (i + 1);
    item.href = `../perfil.html?username=${encodeURIComponent(p.username)}`;
    const av = window.anigmaCriarMedia(p.avatar_url, 'podium-avatar', 'Avatar de ' + p.username);
    const medalha = document.createElement('span');
    medalha.className = 'podium-medal';
    medalha.textContent = i + 1;
    const nome = document.createElement('span');
    nome.className = 'podium-name';
    nome.textContent = p.username;
    if (p.equipped_name_style && typeof NAME_STYLES !== 'undefined' && NAME_STYLES[p.equipped_name_style]) {
      const s = NAME_STYLES[p.equipped_name_style];
      if (s.style) nome.style.cssText = s.style;
      if (s.className) nome.classList.add(...s.className.split(' ').filter(Boolean));
    }
    const valor = document.createElement('span');
    valor.className = 'podium-value';
    valor.textContent = rankingTab === 'streak'
      ? `${p.current_streak.toLocaleString('pt-PT')} dias`
      : `${p.pontos_totais.toLocaleString('pt-PT')} pts`;
    const nivel = document.createElement('span');
    nivel.className = 'podium-level';
    nivel.textContent = 'Nível ' + p.level;
    const base = document.createElement('span');
    base.className = 'podium-base';
    base.appendChild(medalha);
    item.append(av, nome, valor, nivel, base);
    el.appendChild(item);
  });
}

// ── Tabs Pontos / Nível / Streak ──
function mudarTabRanking(tab) {
  if (!RANKING_TABS[tab] || tab === rankingTab) return;
  rankingTab = tab;
  document.querySelectorAll('[data-ranking-tab]').forEach(b => b.classList.toggle('active', b.dataset.rankingTab === tab));
  const colHeader = document.querySelector('.ranking-header .rank-points');
  if (colHeader) colHeader.textContent = RANKING_TABS[tab].coluna;
  document.getElementById('rankingBody').innerHTML = '<div class="loading-spinner"></div>';
  carregarRanking();
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-ranking-tab]').forEach(b => b.addEventListener('click', () => mudarTabRanking(b.dataset.rankingTab)));
  carregarRanking();
});

window.addEventListener('beforeunload', () => {
  clearTimeout(rankingDebounce);
  if (rankingChannel) window.supabaseClient.removeChannel(rankingChannel);
});
