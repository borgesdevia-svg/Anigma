// ranking.js — top 100 por Pontos / Nível / Streak, montado no servidor (RPC anigma_ranking,
// 05_ranking.sql) e atualizado por polling a cada 60 s (só com a página visível).

import { supabaseClient, anigmaEpoca, anigmaSessao } from '../core/supabase.js';
import { anigmaCriarMedia } from '../core/util.js';
import { anigmaCriarBanner } from '../features/banners.js';
import { anigmaAplicarMoldura } from '../features/molduras.js';
import { anigmaNivelInfo, anigmaNivel } from '../core/nivel.js';
import { anigmaAplicarEstiloNome } from '../features/estilos-nome.js';
import { anigmaIcone } from '../ui/layout.js';
import { unidadeDias } from '../core/formato.js';
import { anigmaFalha } from '../ui/falha.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

const RANKING_POLL_MS = 60000;

// coluna = cabeçalho da última coluna; o servidor ordena pela aba
const RANKING_TABS = {
  pontos: { coluna: 'Pontos Totais' },
  nivel:  { coluna: 'Progresso' },      // ordena por nível e, no mesmo nível, por pontos
  streak: { coluna: 'Streak' },
};

let rankingTab = 'pontos';
let rankingPoll = null;
let rankingPedido = 0;
let rankingEpoca = null; // número da época (catálogo), para o selo ★ S<n>
let animarPodio = true;  // o pódio só anima na primeira carga e ao mudar de separador
let meuId = null;       // jogador com sessão: a linha dele fica realçada (só apresentação)
let desenhado = '';     // o que está à vista (separador e dados)

// Texto da última coluna (e do pódio) para a aba atual
function rankingValor(p, curto) {
  if (rankingTab === 'streak') return `${p.current_streak.toLocaleString('pt-PT')} ${unidadeDias(p.current_streak)}`;
  if (rankingTab === 'nivel') {
    const info = anigmaNivelInfo(p.pontos_totais);
    return curto ? `${Math.floor(info.pct)}% p/ nível ${info.nivel + 1}` : `${Math.floor(info.pct)}% para o nível ${info.nivel + 1}`;
  }
  return p.pontos_totais.toLocaleString('pt-PT') + (curto ? ' pts' : '');
}

// Percentagem da barra: progresso para o nível seguinte, ou distância ao melhor valor da lista
function rankingPct(p, maximo) {
  if (rankingTab === 'nivel') return anigmaNivelInfo(p.pontos_totais).pct;
  const v = rankingTab === 'streak' ? p.current_streak : p.pontos_totais;
  return maximo > 0 ? (v / maximo) * 100 : 0;
}

async function carregarRanking() {
  const rankingBody = document.getElementById('rankingBody');
  const pedido = ++rankingPedido;
  // Com o aviso de falha à vista não se põe a roda: o foco fica em «Tentar outra vez»
  if (!rankingBody.querySelector('.ranking-row, .falha')) {
    rankingBody.innerHTML = '<div class="loading-spinner"></div>';
  }

  try {
    const [res, ep, sessao] = await Promise.all([
      supabaseClient.rpc('anigma_ranking', { p_tab: rankingTab }),
      anigmaEpoca(),
      anigmaSessao().catch(() => null),
    ]);
    rankingEpoca = ep?.numero ?? null;
    meuId = sessao?.session?.user?.id || null;
    if (res.error) throw res.error;
    if (pedido !== rankingPedido) return; // chegou um pedido mais recente

    const lista = (Array.isArray(res.data) ? res.data : []).map(p => ({
      id: p.id,
      username: p.username,
      avatar_url: p.avatar_url,
      equipped_name_style: p.equipped_name_style,
      pontos_totais: Number(p.pontos_totais) || 0,
      current_streak: Number(p.current_streak) || 0,
      level: Number(p.level) || anigmaNivel(p.pontos_totais),
      season_pass_premium: p.season_pass_premium === true,
      banner_url: p.banner_url || null,
      equipped_frame: p.equipped_frame || null, // só vem depois do 12_molduras.sql
    }));

    // Igual ao que já está à vista: não se redesenha, para o foco do teclado ficar onde está
    const agora = JSON.stringify([rankingTab, rankingEpoca, meuId, lista]);
    if (agora !== desenhado || !rankingBody.querySelector('.ranking-row')) {
      renderRanking(lista);
      renderPodio(lista);
      mostrarMinhaPosicao(lista);
      desenhado = agora;
    }
    ligarPolling();

  } catch (e) {
    if (pedido !== rankingPedido) return;
    console.error('Erro ao carregar ranking:', e);
    document.getElementById('rankingPodium').hidden = true;
    if (!rankingBody.querySelector('.falha')) {
      anigmaFalha(rankingBody, 'Não foi possível carregar o ranking', { tentar: tentarOutraVez, nivel: 'h2' });
    }
  }
}

// Sem recarregar a página: o separador escolhido mantém-se
function tentarOutraVez() {
  document.getElementById('rankingBody').innerHTML = '<div class="loading-spinner"></div>';
  carregarRanking();
}

// Atualização periódica (antes: Realtime em profile_stats, que recarregava todos os
// clientes a cada jogo recebido). Pára com o separador escondido.
function ligarPolling() {
  if (rankingPoll) return;
  rankingPoll = setInterval(() => { if (!document.hidden) carregarRanking(); }, RANKING_POLL_MS);
}

function renderRanking(data) {
  const rankingBody = document.getElementById('rankingBody');
  rankingBody.innerHTML = '';

  if (!data.length) {
    rankingBody.innerHTML = '<div class="ranking-empty">Ainda não há jogadores no ranking. Sê o primeiro!</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  const maximo = Math.max(...data.map(p => (rankingTab === 'streak' ? p.current_streak : p.pontos_totais)));

  data.forEach((profile, index) => {
    const isPrem = profile.season_pass_premium === true;
    const souEu = !!meuId && profile.id === meuId;
    const row = document.createElement('div');
    row.className = 'ranking-row' + (index < 3 ? ` top-${index + 1}` : '') + (isPrem ? ' rank-prem' : '') + (souEu ? ' is-me' : '');
    row.dataset.userId = profile.id;
    if (souEu) row.id = 'rkMinhaLinha';

    // ── Banner de fundo (URL validado, só como atributo) ──
    const banner = anigmaCriarBanner(profile.banner_url);
    if (banner) {
      const bannerBg = document.createElement('div');
      bannerBg.className = 'rank-banner-bg';
      banner.loading = 'lazy';
      bannerBg.appendChild(banner);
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
    const avatarEl = anigmaCriarMedia(profile.avatar_url, 'rank-avatar' + (isPrem ? ' rank-avatar-prem' : ''), 'Avatar', { adiar: true });

    const usernameSpan = document.createElement('span');
    usernameSpan.className = 'rank-username';
    usernameSpan.textContent = profile.username;
    anigmaAplicarEstiloNome(usernameSpan, profile.equipped_name_style, profile.username);

    const userLink = document.createElement('a');
    userLink.href = `../perfil.html?username=${encodeURIComponent(profile.username)}`;
    userLink.className = 'rank-col rank-user';
    userLink.appendChild(anigmaAplicarMoldura(avatarEl, profile.equipped_frame, { parada: true }));
    userLink.appendChild(usernameSpan);
    if (souEu) {
      const tu = document.createElement('span');
      tu.className = 'rank-me-badge';
      tu.textContent = 'Tu';
      userLink.appendChild(tu);
    }
    if (isPrem) {
      const badge = document.createElement('span');
      badge.className = 'rank-prem-badge';
      badge.textContent = rankingEpoca ? `★ S${rankingEpoca}` : '★';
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
    pointsCol.textContent = rankingValor(profile, false);
    const pct = Math.max(0, Math.min(100, rankingPct(profile, maximo)));
    if (pct > 0) {
      const barra = document.createElement('span');
      barra.className = 'rank-bar';
      barra.setAttribute('aria-hidden', 'true');
      const cheio = document.createElement('span');
      cheio.style.width = pct + '%';
      barra.appendChild(cheio);
      pointsCol.appendChild(barra);
    }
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
  el.classList.toggle('entra', animarPodio);
  animarPodio = false;
  const ordem = [1, 0, 2]; // 2.º, 1.º, 3.º
  ordem.forEach(i => {
    const p = lista[i];
    const item = document.createElement('a');
    item.className = 'podium-item podium-' + (i + 1) + (meuId && p.id === meuId ? ' is-me' : '');
    item.setAttribute('aria-label', `${i + 1}.º lugar: ${p.username}, ${rankingValor(p, false)}`);
    item.href = `../perfil.html?username=${encodeURIComponent(p.username)}`;
    const av = anigmaCriarMedia(p.avatar_url, 'podium-avatar', 'Avatar de ' + p.username);
    const medalha = document.createElement('span');
    medalha.className = 'podium-medal';
    medalha.textContent = i + 1;
    const nome = document.createElement('span');
    nome.className = 'podium-name';
    nome.textContent = p.username;
    anigmaAplicarEstiloNome(nome, p.equipped_name_style, p.username);
    const valor = document.createElement('span');
    valor.className = 'podium-value';
    valor.textContent = rankingValor(p, true);
    const nivel = document.createElement('span');
    nivel.className = 'podium-level';
    nivel.textContent = 'Nível ' + p.level;
    const base = document.createElement('span');
    base.className = 'podium-base';
    base.appendChild(medalha);
    const avWrap = document.createElement('span');
    avWrap.className = 'podium-avatar-wrap';
    avWrap.appendChild(av);
    anigmaAplicarMoldura(avWrap, p.equipped_frame, { parada: true });
    if (i === 0) avWrap.insertAdjacentHTML('beforeend', `<span class="podium-crown">${anigmaIcone('crown')}</span>`);
    const faixa = document.createElement('span');
    faixa.className = 'podium-banner';
    const banner = anigmaCriarBanner(p.banner_url);
    if (banner) faixa.appendChild(banner);
    item.append(faixa, avWrap, nome, valor, nivel, base);
    el.appendChild(item);
  });
}

// ── «A tua posição»: atalho para a linha do jogador com sessão (só apresentação) ──
function mostrarMinhaPosicao(lista) {
  const btn = document.getElementById('rkMe');
  if (!btn) return;
  const idx = meuId ? lista.findIndex(p => p.id === meuId) : -1;
  if (idx < 0) { btn.hidden = true; return; }
  btn.hidden = false;
  btn.innerHTML = `<span class="rk-me-label">A tua posição</span><strong class="num">#${idx + 1}</strong>`;
  btn.onclick = () => {
    const linha = document.getElementById('rkMinhaLinha');
    if (!linha) return;
    const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    linha.scrollIntoView({ behavior: reduzir ? 'auto' : 'smooth', block: 'center' });
    linha.classList.remove('is-flash'); void linha.offsetWidth; linha.classList.add('is-flash');
  };
}

// ── Arte e cor do separador ──
function mostrarArte(tab) {
  document.getElementById('conteudo').dataset.tab = tab;
  document.querySelectorAll('.rk-arte').forEach(img => {
    const ativa = img.dataset.arte === tab;
    if (ativa && img.dataset.src) { img.src = img.dataset.src; img.removeAttribute('data-src'); }
    img.classList.toggle('is-active', ativa);
  });
}

// ── Tabs Pontos / Nível / Streak ──
function mudarTabRanking(tab) {
  if (!RANKING_TABS[tab] || tab === rankingTab) return;
  rankingTab = tab;
  animarPodio = true;
  mostrarArte(tab);
  document.querySelectorAll('[data-ranking-tab]').forEach(b => {
    const ativo = b.dataset.rankingTab === tab;
    b.classList.toggle('active', ativo);
    b.setAttribute('aria-pressed', String(ativo));
  });
  const colHeader = document.querySelector('.ranking-header .rank-points');
  if (colHeader) colHeader.textContent = RANKING_TABS[tab].coluna;
  document.getElementById('rankingBody').innerHTML = '<div class="loading-spinner"></div>';
  carregarRanking();
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('[data-ranking-tab]').forEach(b => b.addEventListener('click', () => mudarTabRanking(b.dataset.rankingTab)));
  carregarRanking();
});

window.addEventListener('pagehide', () => { clearInterval(rankingPoll); rankingPoll = null; });
document.addEventListener('visibilitychange', () => { if (!document.hidden && rankingPoll) carregarRanking(); });
