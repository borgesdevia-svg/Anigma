// season-pass.js — ANIGMA Season Pass: UI da página do passe (season-pass.html).
// Época, preço do Premium e recompensas vêm do catálogo (anigmaCatalogo, 07_catalogo.sql);
// o que os jogos precisam está em js/features/season-pass-nucleo.js.

import { anigmaSessao, anigmaCatalogo, anigmaRpc } from '../core/supabase.js';
import { anigmaEscape } from '../core/util.js';
import { anigmaToast, anigmaAlert, anigmaConfirm, anigmaIcone } from '../ui/layout.js';
import { ANIGMA_SP_NIVEIS, ANIGMA_SP_XP_POR_NIVEL, anigmaSpNivel } from '../features/season-pass-nucleo.js';
import { atualizarHeaderStats } from '../core/auth.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

// ── Config (preenchida no arranque por usarCatalogoSP) ──
const SP = {
  id: null,
  numero: null,
  name: '',
  end: null,
  levels: ANIGMA_SP_NIVEIS,
  xp_per_lv: ANIGMA_SP_XP_POR_NIVEL,
  price_gems: null,
  price_eur: null,
  premium_xp_bonus: 0.15,   // +15% XP para quem tem Premium (aplicado no servidor, anigma_sp_xp_dar)
};
// Fim da época = fim do dia indicado (UTC); sem época conta como terminada
const spTerminou = () => !SP.end || new Date() > new Date(SP.end + 'T23:59:59Z');

// ── Recompensas ───────────────────────────────────────
// Formato da UI: { lv, free: { d, special, special2, special3 }, prem: { ... } }
let REWARDS = [];

function montarRecompensas(lista) {
  const R = [];
  for (let lv = 1; lv <= SP.levels; lv++) R.push({ lv, free: {}, prem: {} });
  for (const r of lista || []) {
    const linha = R[r.nivel - 1];
    if (!linha) continue;
    const lado = {};
    if (r.diamantes > 0) lado.d = r.diamantes;
    (r.cosmeticos || []).forEach((c, i) => { lado[i === 0 ? 'special' : 'special' + (i + 1)] = c; });
    linha[r.premium ? 'prem' : 'free'] = lado;
  }
  return R;
}

function usarCatalogoSP(cat) {
  const ep = cat.epoca;
  SP.id = ep.id; SP.numero = ep.numero; SP.name = ep.nome; SP.end = ep.fim;
  const premium = (cat.loja || []).find(l => l.item === 'sp_premium');
  SP.price_gems = premium?.preco ?? null;
  SP.price_eur = premium?.dados?.preco_eur ?? null;
  REWARDS = montarRecompensas(cat.sp_recompensas);
}

const MILESTONES = [10, 20, 25, 30, 40, 50, 60, 70, 75];

// Ícones SVG das recompensas (só apresentação). Os que não existem em layout.js ficam aqui.
const SP_SVG = {
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>',
  tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  frame: '<rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="7" width="10" height="10" rx="1.5"/>',
  gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8c-2-4-6-4-6-1.5S9 8 12 8zm0 0c2-4 6-4 6-1.5S15 8 12 8z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
};
function spIco(nome) {
  if (SP_SVG[nome]) return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${SP_SVG[nome]}</svg>`;
  return anigmaIcone(nome);
}
const SP_ICO_TIPO = { avatar: 'user', title: 'tag', style: 'sparkle', frame: 'frame', banner: 'image' };

const spLv = anigmaSpNivel;
const spXpInLv = xp => (xp || 0) % SP.xp_per_lv;
const daysLeft = d => Math.max(0, Math.ceil((new Date(d + 'T23:59:59Z') - new Date()) / 86400000));

let G = { session: null, profile: null, isPrem: false, xp: 0, level: 1 };

const naPaginaSP = () => !!document.getElementById('spMain');

// ── Boot: dados da sessão partilhada (anigmaSessao, supabase.js) ──
document.addEventListener('DOMContentLoaded', async () => {
  if (!naPaginaSP()) return;
  initBg();
  const sessao = await anigmaSessao();
  G.session = sessao.session;
  if (!sessao.session) {
    const wall = document.getElementById('spGuestWall');
    if (wall) wall.style.display = 'flex';
    return;
  }
  const cat = await anigmaCatalogo();
  if (!cat?.epoca) {
    anigmaToast('O Season Pass está indisponível de momento. Tenta mais tarde.', 'erro', 6000);
    return;
  }
  usarCatalogoSP(cat);

  const sp = sessao.seasonPass;
  const p = {
    ...sessao.profile,
    ...sessao.cosmetics,
    diamantes: sessao.stats?.diamantes ?? 0,
    season_pass_xp: sp?.season_pass_xp ?? 0,
    season_pass_level: sp?.season_pass_level ?? 1,
    season_pass_premium: sp?.season_pass_premium ?? false,
    season_claimed_rewards: sp?.season_claimed_rewards ?? [],
  };

  if (!p.id) return;
  G.profile = p;
  G.isPrem = p.season_pass_premium;
  G.xp = p.season_pass_xp;
  G.level = spLv(G.xp);

  document.getElementById('spMain').style.display = 'block';
  renderHero(); renderBuy(); renderProgress(); renderLevels(); initDrag();
});

// ── Hero ──────────────────────────────────────────────
function renderHero() {
  setText('spHeroSeason', `Época ${SP.numero}`);
  setText('spDaysLeft', spTerminou() ? '0 (época terminada)' : daysLeft(SP.end));
  setText('spHeroLv', G.level);
  const badge = document.getElementById('spPremBadge');
  if (badge) {
    if (G.isPrem) { badge.className = 'badge badge-gold sp-prem-badge'; badge.innerHTML = `${anigmaIcone('crown')} Premium ativo`; }
    else { badge.className = 'badge'; badge.textContent = 'Plano gratuito'; }
  }
}

// ── Cards de compra ───────────────────────────────────
function renderBuy() {
  const el = document.getElementById('spBuySection');
  if (!el) return;
  if (G.isPrem) {
    el.classList.add('is-prem');
    el.innerHTML = `<div class="sp-card sp-card-active">
      <span class="sp-card-active-ico">${anigmaIcone('crown')}</span>
      <div><div class="sp-card-name">Tens o Premium</div>
      <p class="sp-card-note">Aproveita todas as recompensas exclusivas da Época ${SP.numero} e +15% de XP.</p></div>
      <span class="badge badge-gold">Ativo</span></div>`;
    return;
  }
  const precoEur = SP.price_eur != null ? '€' + Number(SP.price_eur).toLocaleString('pt-PT', { minimumFractionDigits: 2 }) : '—';
  el.innerHTML = `
    <article class="sp-card sp-card-free">
      <span class="sp-card-tag badge">Incluído</span>
      <h3 class="sp-card-name">Gratuito</h3>
      <div class="sp-card-price">€0</div>
      <p class="sp-card-note">Sempre grátis com conta</p>
      <ul class="sp-card-list">
        <li>Acesso a todos os 75 níveis</li><li>Recompensas base por nível</li>
        <li>Diamantes nos marcos</li><li>Títulos gratuitos desbloqueáveis</li>
      </ul>
      <div class="sp-card-cta sp-card-owned">${anigmaIcone('check')} Já incluído</div>
    </article>
    <article class="sp-card sp-card-premium">
      <span class="sp-card-tag badge badge-gold">${anigmaIcone('star')} Recomendado</span>
      <h3 class="sp-card-name">Premium</h3>
      <div class="sp-card-price">${precoEur}</div>
      <p class="sp-card-note">Pagamento único · esta época</p>
      <ul class="sp-card-list">
        <li>Tudo do plano gratuito</li><li>Linha extra de diamantes por nível</li>
        <li>Avatares exclusivos do universo Frieren</li><li>Títulos animados únicos</li>
        <li>Estilos de nome rúnicos e élficos</li><li>Frames de perfil exclusivos</li>
        <li>+15% XP em todas as ações</li><li>Recompensa final lendária (nível 75)</li>
      </ul>
      <button type="button" class="btn btn-secondary btn-block sp-card-cta" disabled title="Pagamentos em euros ainda não estão disponíveis">${anigmaIcone('clock')} Em breve</button>
    </article>
    <article class="sp-card sp-card-gems">
      <span class="sp-card-tag badge badge-accent">${anigmaIcone('gem')} Com gemas</span>
      <h3 class="sp-card-name">Premium</h3>
      <div class="sp-card-price">${(SP.price_gems ?? 0).toLocaleString()} <span class="sp-card-gem">${anigmaIcone('gem')}</span></div>
      <p class="sp-card-note">Para os mais dedicados</p>
      <ul class="sp-card-list">
        <li>Exatamente igual ao Premium pago</li><li>Sem gastar dinheiro real</li>
        <li>Requer muito grind: és capaz?</li><li>Apenas para verdadeiros fãs</li>
      </ul>
      ${spTerminou()
        ? '<button type="button" class="btn btn-secondary btn-block sp-card-cta" disabled>Época terminada</button>'
        : `<button type="button" class="btn btn-primary btn-block sp-card-cta" data-sp-acao="comprar-gemas">${anigmaIcone('gem')} Comprar com gemas</button>`}
    </article>`;
}

// ── Progresso ─────────────────────────────────────────
function renderProgress() {
  const xpInLv = spXpInLv(G.xp);
  const pct = Math.round((xpInLv / SP.xp_per_lv) * 100);
  setText('spProgLv', `Nível ${G.level}`);
  setText('spProgNext', Math.min(G.level + 1, SP.levels));
  setText('spProgXp', `${xpInLv} / ${SP.xp_per_lv} XP`);
  setText('spHeroLv', G.level);
  setTimeout(() => { const bar = document.getElementById('spBarInner'); if (bar) bar.style.width = pct + '%'; }, 300);
  const ring = document.getElementById('spRing');
  if (ring) {
    ring.style.setProperty('--p', Math.round((Math.min(G.level, SP.levels) / SP.levels) * 100));
    ring.setAttribute('aria-label', `Nível ${G.level} de ${SP.levels} do passe`);
  }
}

// ── Níveis ────────────────────────────────────────────
function renderLevels(scrollToLv) {
  const scroll = document.getElementById('spLevelsScroll');
  if (!scroll) return;
  // 1.ª vez (ainda sem trilho): vai para o nível atual em vez de repor scrollLeft = 0
  const primeira = !scroll.querySelector('.sp-levels-inner');
  const savedScroll = (scrollToLv !== undefined || primeira) ? null : scroll.scrollLeft;
  const claimed = Array.isArray(G.profile?.season_claimed_rewards) ? G.profile.season_claimed_rewards : [];

  const temPendentes = REWARDS.some(r => {
    if (G.level < r.lv) return false;
    return !claimed.includes(`f${r.lv}`) || (G.isPrem && !claimed.includes(`p${r.lv}`));
  });

  let btnTudo = document.getElementById('spBtnReceberTudo');
  if (!btnTudo) {
    const trackHeader = document.querySelector('.sp-track-header');
    if (trackHeader) {
      btnTudo = document.createElement('button');
      btnTudo.id = 'spBtnReceberTudo'; btnTudo.type = 'button'; btnTudo.className = 'btn btn-primary btn-sm sp-btn-tudo'; btnTudo.onclick = receberTudo;
      (trackHeader.querySelector('.sp-track-tools') || trackHeader).prepend(btnTudo);
    }
  }
  if (btnTudo) {
    btnTudo.innerHTML = temPendentes ? `${spIco('gift')} Receber tudo` : `${anigmaIcone('check')} Tudo recebido`;
    btnTudo.disabled = !temPendentes;
    btnTudo.classList.toggle('btn-primary', temPendentes);
    btnTudo.classList.toggle('btn-secondary', !temPendentes);
  }

  const inner = document.createElement('div');
  inner.className = 'sp-levels-inner';

  REWARDS.forEach(r => {
    const unlocked = G.level >= r.lv;
    const current = G.level === r.lv;
    const milestone = MILESTONES.includes(r.lv);
    const claimedF = claimed.includes(`f${r.lv}`);
    const claimedP = claimed.includes(`p${r.lv}`);

    const cell = document.createElement('div');
    cell.dataset.lv = r.lv;
    cell.className = ['sp-level-cell', unlocked ? 'unlocked' : '', current ? 'current' : '', milestone ? 'milestone' : '', r.lv === SP.levels ? 'final' : ''].filter(Boolean).join(' ');
    cell.setAttribute('role', 'group');
    cell.setAttribute('aria-label', `Nível ${r.lv}${current ? ' (atual)' : ''}`);
    cell.innerHTML = `
      <div class="sp-slot sp-slot-prem">${buildRew(r.prem, unlocked, G.isPrem, claimedP, true, r.lv)}</div>
      <div class="sp-lv-badge"><span>${r.lv === SP.levels ? spIco('flag') : r.lv}</span></div>
      <div class="sp-slot sp-slot-free">${buildRew(r.free, unlocked, true, claimedF, false, r.lv)}</div>
    `;
    inner.appendChild(cell);
  });

  scroll.innerHTML = '';
  scroll.appendChild(inner);

  setTimeout(() => {
    if (scrollToLv !== undefined) {
      const targetCell = inner.querySelector(`[data-lv="${scrollToLv}"]`);
      if (targetCell) scroll.scrollLeft = targetCell.offsetLeft - (scroll.offsetWidth / 2 - targetCell.offsetWidth / 2);
    } else if (savedScroll !== null) {
      scroll.scrollLeft = savedScroll;
    } else {
      const idx = Math.max(0, G.level - 3);
      const cells = inner.querySelectorAll('.sp-level-cell');
      if (cells[idx]) scroll.scrollLeft = cells[idx].offsetLeft - 16;
    }
  }, 80);
}

function buildRew(rew, unlocked, hasAccess, claimed, isPrem, lv) {
  const cls = isPrem ? 'sp-rew-prem' : 'sp-rew-free';
  const btnCls = isPrem ? 'prem-btn' : 'free-btn';

  if (claimed) {
    return `<div class="${cls} claimed"><div class="sp-rew-icon">${anigmaIcone('check')}</div><div class="sp-rew-sub">Recebido</div></div><button type="button" class="sp-rew-btn done-btn" disabled>Recebido</button>`;
  }
  if (!hasAccess && isPrem) {
    return `<div class="${cls} locked-prem"><div class="sp-rew-icon">${anigmaIcone('lock')}</div><div class="sp-rew-sub">Premium</div></div><button type="button" class="sp-rew-btn prem-btn" data-sp-acao="ir-compra" style="${!unlocked ? 'display:none;' : ''}">Desbloquear</button>`;
  }

  let content, vazio = false;
  if (rew.special) {
    const icon = spIco(SP_ICO_TIPO[rew.special.type] || 'gift');
    const label = rew.special.type === 'title' ? rew.special.val.slice(0, 14) : capType(rew.special.type);
    content = `<div class="sp-rew-icon">${icon}</div><div class="sp-rew-val">${anigmaEscape(label)}</div>`;
    if (rew.special2) content += `<div class="sp-rew-sub">+${anigmaEscape(capType(rew.special2.type))}</div>`;
  } else if (rew.d) {
    content = `<div class="sp-rew-icon sp-rew-gem">${anigmaIcone('gem')}</div><div class="sp-rew-val num">${rew.d}</div>`;
  } else {
    vazio = true;
    content = `<div class="sp-rew-icon sp-rew-none" aria-label="Sem recompensa">—</div>`;
  }

  return `<div class="${cls}${vazio ? ' empty' : ''}${unlocked && !vazio ? ' ready' : ''}">${content}</div><button type="button" class="sp-rew-btn ${btnCls}" style="${!unlocked ? 'display:none;' : ''}" data-sp-receber="${isPrem ? 'p' : 'f'}${lv}" data-lv="${lv}">Receber</button>`;
}

function capType(t) { return { avatar: 'Avatar', title: 'Título', style: 'Estilo', frame: 'Frame', banner: 'Banner' }[t] || t; }

// ── Receber ───────────────────────────────────────────
// Diamantes e cosméticos: pelo RPC anigma_sp_receber (calculados e gravados no servidor).
async function _spCreditar(chaves) {
  const rpc = await anigmaRpc('anigma_sp_receber', { p_chaves: chaves });
  if (rpc.ok) {
    const d = rpc.data || {};
    return { ok: true, aceites: Array.isArray(d.aceites) ? d.aceites : [], diamantes: d.diamantes, ganhos: d.diamantes_ganhos || 0 };
  }
  return { ok: false, error: rpc.error };
}

function _spRecompensa(chave) {
  const lv = parseInt(chave.slice(1), 10);
  const r = REWARDS.find(x => x.lv === lv);
  return chave[0] === 'p' ? r?.prem : r?.free;
}

let _spAReceber = false;

async function receber(key, isPrem, lv) {
  if (!G.session || !G.profile || _spAReceber) return;
  if (spTerminou()) { await anigmaAlert('A época já terminou: as recompensas já não podem ser recebidas.'); return; }
  const claimed = Array.isArray(G.profile.season_claimed_rewards) ? [...G.profile.season_claimed_rewards] : [];
  if (claimed.includes(key)) return;
  const rew = _spRecompensa(key);
  if (!rew) return;

  _spAReceber = true;
  try {
    const cred = await _spCreditar([key]);
    if (!cred.ok) { await anigmaAlert('Não foi possível receber: ' + (cred.error?.message || 'erro')); return; }
    if (!cred.aceites.includes(key)) { await anigmaAlert('Esta recompensa ainda não está disponível.'); return; }

    claimed.push(key);
    // O servidor já gravou diamantes e cosméticos: aqui só se atualiza a cópia local
    if (rew.special) processarSpecial(rew.special);
    if (rew.special2) processarSpecial(rew.special2);
    if (rew.special3) processarSpecial(rew.special3);
    G.profile.diamantes = cred.diamantes ?? G.profile.diamantes;

    G.profile.season_claimed_rewards = claimed;
    atualizarHeaderStats(G.profile.diamantes, null);
    mostrarToast(rew);
    renderLevels(lv);
    initDrag();
  } finally {
    _spAReceber = false;
  }
}

// Atualiza a cópia local de G.profile com um cosmético recebido (o servidor já o gravou)
function processarSpecial(special) {
  const profile = G.profile;
  const juntar = (campo, valor) => {
    const arr = Array.isArray(profile[campo]) ? [...profile[campo]] : [];
    if (!arr.includes(valor)) arr.push(valor);
    profile[campo] = arr;
  };
  if (special.type === 'title') juntar('unlocked_titles', special.val);
  else if (special.type === 'style') juntar('unlocked_name_styles', special.val);
  else if (special.type === 'frame') juntar('unlocked_frames', special.val);
  else if (special.type === 'avatar') juntar('unlocked_avatars', special.val);
  else if (special.type === 'banner') {
    const arr = Array.isArray(profile.unlocked_banners) ? [...profile.unlocked_banners] : [];
    if (!arr.find(b => (b && b.url) === special.val)) arr.push({ url: special.val, name: special.name || 'Banner do Pass' });
    profile.unlocked_banners = arr;
  }
}

function _spToast(icon, title, sub, ms) {
  document.querySelectorAll('.sp-toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'sp-toast';
  t.setAttribute('role', 'status');
  [['sp-toast-icon', icon], ['sp-toast-title', title], ['sp-toast-sub', sub]].forEach(([cls, txt]) => {
    const d = document.createElement('div'); d.className = cls; d.textContent = txt; t.appendChild(d);
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms || 3200);
}

function mostrarToast(rew) {
  const icons = { avatar: '🖼️', title: '🏷️', style: '✨', frame: '🪟', banner: '🎴' };
  let icon = '💎', title = 'Recompensa Recebida!', sub = '';
  if (rew.special) {
    icon = icons[rew.special.type] || '🎁';
    title = rew.special.type === 'title' ? rew.special.val : `${capType(rew.special.type)} Desbloqueado`;
    sub = rew.d ? `+${rew.d} 💎 incluídos` : 'Vê no teu perfil';
  } else if (rew.d) { icon = '💎'; title = `+${rew.d} Diamantes!`; sub = 'Adicionados à tua conta'; }
  _spToast(icon, title, sub, 3200);
}

// ── Receber Tudo ──────────────────────────────────────
async function receberTudo() {
  if (!G.session || !G.profile || _spAReceber) return;
  if (spTerminou()) { await anigmaAlert('A época já terminou: as recompensas já não podem ser recebidas.'); return; }
  const btn = document.getElementById('spBtnReceberTudo');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ A processar...'; }

  _spAReceber = true;
  try {
    const claimed = Array.isArray(G.profile.season_claimed_rewards) ? [...G.profile.season_claimed_rewards] : [];
    const candidatas = [];
    for (const r of REWARDS) {
      if (G.level < r.lv) continue;
      if (!claimed.includes(`f${r.lv}`)) candidatas.push(`f${r.lv}`);
      if (G.isPrem && !claimed.includes(`p${r.lv}`)) candidatas.push(`p${r.lv}`);
    }
    if (!candidatas.length) { renderLevels(); return; }

    const cred = await _spCreditar(candidatas);
    if (!cred.ok) {
      await anigmaAlert('Não foi possível receber: ' + (cred.error?.message || 'erro'));
      if (btn) { btn.disabled = false; btn.textContent = '✦ Receber Tudo'; }
      return;
    }

    const itens = [];
    cred.aceites.forEach(chave => {
      const rew = _spRecompensa(chave);
      if (!rew) return;
      if (rew.special) {
        processarSpecial(rew.special);
        if (rew.special2) processarSpecial(rew.special2);
        if (rew.special3) processarSpecial(rew.special3);
        itens.push(rew.special.val || capType(rew.special.type));
      }
    });
    const novasClaimed = [...claimed, ...cred.aceites];
    const totalDiamantes = cred.ganhos;
    G.profile.diamantes = cred.diamantes ?? G.profile.diamantes;

    G.profile.season_claimed_rewards = novasClaimed;
    if (totalDiamantes > 0) animarDiamantes(totalDiamantes);

    const toastSub = itens.length > 0
      ? `+${totalDiamantes} 💎 · ${itens.slice(0, 2).join(' · ')}${itens.length > 2 ? ` +${itens.length - 2} mais` : ''}`
      : `+${totalDiamantes} 💎 adicionados`;
    _spToast('🎁', 'Tudo Recebido!', toastSub, 3500);
    renderLevels(); initDrag();
  } finally {
    _spAReceber = false;
  }
}


// ── Animação diamantes ────────────────────────────────
function animarDiamantes(total) {
  const count = Math.min(18, Math.max(6, Math.floor(total / 20)));
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const d = document.createElement('div');
      d.textContent = '💎';
      d.style.cssText = `position:fixed;left:${20 + Math.random() * 60}vw;bottom:${10 + Math.random() * 20}vh;font-size:${1.2 + Math.random() * 1.2}rem;z-index:99999;pointer-events:none;animation:diamUp ${1.2 + Math.random() * 0.8}s ease-out forwards;`;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 2200);
    }, i * 80);
  }
  if (!document.getElementById('diamCss')) {
    const s = document.createElement('style');
    s.id = 'diamCss';
    s.textContent = `@keyframes diamUp { 0%{transform:translateY(0) scale(1) rotate(0deg);opacity:1;} 60%{opacity:1;} 100%{transform:translateY(-60vh) scale(0.4) rotate(180deg);opacity:0;} }`;
    document.head.appendChild(s);
  }
  const hd = document.getElementById('headerDiamantes');
  if (hd && G.profile?.diamantes) {
    const start = G.profile.diamantes - total, end = G.profile.diamantes;
    let cur = start; const step = Math.ceil((end - start) / 30);
    const iv = setInterval(() => { cur = Math.min(cur + step, end); hd.textContent = cur; if (cur >= end) clearInterval(iv); }, 40);
  }
}

// ── Botões gerados (delegação: os cartões e as células são redesenhados) ──
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sp-acao], [data-sp-receber]');
  if (!b || !document.getElementById('spMain')?.contains(b)) return;
  if (b.dataset.spReceber) {
    const chave = b.dataset.spReceber;
    receber(chave, chave[0] === 'p', Number(b.dataset.lv));
  } else if (b.dataset.spAcao === 'comprar-gemas') comprarPremGemas();
  else if (b.dataset.spAcao === 'ir-compra') irParaCompra();
});

// Setas do trilho: deslizam ~80% da largura visível
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sp-scroll]');
  const el = document.getElementById('spLevelsScroll');
  if (!b || !el) return;
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollBy({ left: Number(b.dataset.spScroll) * el.clientWidth * 0.8, behavior: reduzir ? 'auto' : 'smooth' });
});

// ── Comprar Premium ───────────────────────────────────
// Pagamento em euros ainda não existe: o botão mostra «Em breve» e nada é ativado.

function irParaCompra() {
  document.getElementById('spBuySection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

let _spAComprar = false;
async function comprarPremGemas() {
  if (!G.session) { await anigmaAlert('Precisas de fazer login.'); return; }
  if (_spAComprar) return;
  if (spTerminou()) { await anigmaAlert('A época já terminou: o Premium desta época já não está à venda.'); return; }
  const custo = SP.price_gems, atual = G.profile?.diamantes || 0;
  if (atual < custo) { await anigmaAlert(`Precisas de ${custo.toLocaleString()} 💎.\nTens ${atual.toLocaleString()} 💎.`); return; }
  const ok = await anigmaConfirm(`Comprar Premium por ${custo.toLocaleString()} 💎?\nFicarás com ${(atual - custo).toLocaleString()} 💎.`);
  if (!ok) return;

  _spAComprar = true;
  try {
    const rpc = await anigmaRpc('anigma_comprar', { p_item: 'sp_premium' });
    if (rpc.ok) {
      G.profile.diamantes = rpc.data?.diamantes ?? (atual - custo);
      mostrarPremAtivado();
      return;
    }
    await anigmaAlert('Erro: ' + (rpc.error?.message || 'erro'));
  } finally {
    _spAComprar = false;
  }
}

function mostrarPremAtivado() {
  G.isPrem = true;
  _spToast('⭐', 'PREMIUM ATIVADO!', 'Todas as recompensas premium disponíveis', 2800);
  setTimeout(() => location.reload(), 2800);
}


// ── Fundo animado ─────────────────────────────────────
function initBg() {
  const starsEl = document.getElementById('spStars');
  if (starsEl) {
    for (let i = 0; i < 120; i++) {
      const s = document.createElement('div'); s.className = 'sp-star';
      const sz = Math.random() * 2 + 0.5;
      s.style.cssText = `width:${sz}px;height:${sz}px;left:${Math.random() * 100}%;top:${Math.random() * 100}%;--dur:${2 + Math.random() * 4}s;--delay:${Math.random() * 5}s;--lo:${0.05 + Math.random() * 0.1};--hi:${0.4 + Math.random() * 0.5};`;
      starsEl.appendChild(s);
    }
  }
  const runesEl = document.getElementById('spRunes');
  const runeChars = ['ᚠ', 'ᚢ', 'ᚦ', 'ᚨ', 'ᚱ', 'ᚲ', 'ᚷ', 'ᚹ', 'ᚺ', 'ᚾ', 'ᛁ', 'ᛃ', 'ᛇ', 'ᛈ', 'ᛉ', 'ᛊ', 'ᛏ', 'ᛒ', 'ᛖ', 'ᛗ', 'ᛚ', 'ᛜ', 'ᛞ', 'ᛟ'];
  if (runesEl) {
    for (let i = 0; i < 18; i++) {
      const r = document.createElement('div'); r.className = 'sp-rune';
      r.textContent = runeChars[Math.floor(Math.random() * runeChars.length)];
      r.style.cssText = `left:${Math.random() * 100}%;--sz:${0.8 + Math.random() * 1.2}rem;--dur:${18 + Math.random() * 20}s;--delay:${Math.random() * 18}s;`;
      runesEl.appendChild(r);
    }
  }
}

// ── Drag scroll ───────────────────────────────────────
function initDrag() {
  const el = document.getElementById('spLevelsScroll');
  if (!el) return;
  let dragging = false, startX = 0, scrollL = 0;
  el.onmousedown = e => { dragging = true; startX = e.pageX - el.offsetLeft; scrollL = el.scrollLeft; el.style.scrollBehavior = 'auto'; };
  el.onmouseleave = el.onmouseup = () => dragging = false;
  el.onmousemove = e => { if (!dragging) return; e.preventDefault(); el.scrollLeft = scrollL - (e.pageX - el.offsetLeft - startX) * 1.5; };
}

function setText(id, val) { const e = document.getElementById(id); if (e) e.textContent = val; }

// O spRegistarXp (usado pelos jogos) está em js/features/season-pass-nucleo.js.
