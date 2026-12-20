// season-pass.js — ANIGMA Season Pass: UI da página do passe (season-pass.html).
// Época, preço do Premium e recompensas vêm do catálogo (anigmaCatalogo, 07_catalogo.sql);
// o que os jogos precisam está em js/features/season-pass-nucleo.js.

import { anigmaSessao, anigmaCatalogo, anigmaRpc } from '../core/supabase.js';
import { anigmaEscape } from '../core/util.js';
import { anigmaToast, anigmaAlert, anigmaConfirm } from '../ui/layout.js';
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
  setText('spHeroSeason', `✦ ÉPOCA ${SP.numero} ✦`);
  setText('spDaysLeft', spTerminou() ? '0 (época terminada)' : daysLeft(SP.end));
  setText('spHeroLv', G.level);
  const badge = document.getElementById('spPremBadge');
  if (badge) {
    if (G.isPrem) badge.innerHTML = '<span class="sp-prem-badge">★ PREMIUM ATIVO</span>';
    else badge.textContent = 'Gratuito';
  }
}

// ── Cards de compra ───────────────────────────────────
function renderBuy() {
  const el = document.getElementById('spBuySection');
  if (!el) return;
  if (G.isPrem) {
    el.innerHTML = `<div class="sp-card sp-card-premium" style="grid-column:1/-1;max-width:480px;margin:0 auto;text-align:center;"><div class="sp-card-tag gold">✦ Premium Ativo</div><div class="sp-card-name">Tens o Premium!</div><p style="font-size:.82rem;color:rgba(255,255,255,.38);margin:8px 0 0;line-height:1.6;">Aproveita todas as recompensas exclusivas da Época ${SP.numero} e +15% de XP.</p></div>`;
    return;
  }
  el.innerHTML = `
    <div class="sp-card sp-card-free">
      <div class="sp-card-tag free">Incluído</div>
      <div class="sp-card-name">Gratuito</div>
      <div class="sp-card-price freep">€0</div>
      <div class="sp-card-note">Sempre grátis com conta</div>
      <ul class="sp-card-list">
        <li>Acesso a todos os 75 níveis</li><li>Recompensas base por nível</li>
        <li>Diamantes nos milestones</li><li>Títulos gratuitos desbloqueáveis</li>
      </ul>
      <div class="sp-card-cta owned-cta">✓ Já Incluído</div>
    </div>
    <div class="sp-card sp-card-premium">
      <div class="sp-card-tag gold">★ Recomendado</div>
      <div class="sp-card-name">Premium</div>
      <div class="sp-card-price gold">${SP.price_eur != null ? '€' + Number(SP.price_eur).toLocaleString('pt-PT', { minimumFractionDigits: 2 }) : '—'}</div>
      <div class="sp-card-note">pagamento único · esta época</div>
      <ul class="sp-card-list">
        <li>Tudo do plano gratuito</li><li>Linha extra de diamantes por nível</li>
        <li>Avatares exclusivos do universo Frieren</li><li>Títulos animados únicos</li>
        <li>Estilos de nome rúnicos e élfico</li><li>Frames de perfil exclusivos</li>
        <li>+15% XP em todas as ações</li><li>Recompensa final lendária (Lv 75)</li>
      </ul>
      <button class="sp-card-cta gold-cta" disabled style="opacity:.6;cursor:not-allowed;" title="Pagamentos em euros ainda não estão disponíveis">Em breve</button>
    </div>
    <div class="sp-card sp-card-gems">
      <div class="sp-card-tag magic">💎 Gemas</div>
      <div class="sp-card-name">Premium</div>
      <div class="sp-card-price magic">${(SP.price_gems ?? 0).toLocaleString()} 💎</div>
      <div class="sp-card-note">para os mais dedicados</div>
      <ul class="sp-card-list">
        <li>Exatamente igual ao Premium pago</li><li>Sem gastar dinheiro real</li>
        <li>Requer muito grind — és capaz?</li><li>Apenas para verdadeiros fãs</li>
      </ul>
      ${spTerminou()
        ? '<button class="sp-card-cta magic-cta" disabled style="opacity:.6;cursor:not-allowed;">Época terminada</button>'
        : '<button class="sp-card-cta magic-cta" data-sp-acao="comprar-gemas">Comprar com Gemas</button>'}
    </div>`;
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
}

// ── Níveis ────────────────────────────────────────────
function renderLevels(scrollToLv) {
  const scroll = document.getElementById('spLevelsScroll');
  if (!scroll) return;
  const savedScroll = scrollToLv !== undefined ? null : scroll.scrollLeft;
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
      btnTudo.id = 'spBtnReceberTudo'; btnTudo.className = 'sp-btn-tudo'; btnTudo.onclick = receberTudo;
      trackHeader.appendChild(btnTudo);
    }
  }
  if (btnTudo) {
    btnTudo.textContent = temPendentes ? '✦ Receber Tudo' : '✓ Tudo Recebido';
    btnTudo.disabled = !temPendentes; btnTudo.style.opacity = temPendentes ? '1' : '0.4';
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
    cell.className = ['sp-level-cell', unlocked ? 'unlocked' : '', current ? 'current' : '', milestone ? 'milestone' : ''].filter(Boolean).join(' ');
    cell.innerHTML = `
      ${buildRew(r.prem, unlocked, G.isPrem, claimedP, true, r.lv)}
      <div class="sp-lv-badge">${r.lv === 75 ? '🏁' : r.lv}</div>
      ${buildRew(r.free, unlocked, true, claimedF, false, r.lv)}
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
      if (cells[idx]) scroll.scrollLeft = cells[idx].offsetLeft - 40;
    }
  }, 80);
}

function buildRew(rew, unlocked, hasAccess, claimed, isPrem, lv) {
  const cls = isPrem ? 'sp-rew-prem' : 'sp-rew-free';
  const btnCls = isPrem ? 'prem-btn' : 'free-btn';

  if (claimed) {
    return `<div class="${cls} claimed"><div class="sp-rew-icon">✅</div></div><button class="sp-rew-btn done-btn" disabled>✓ Recebido</button>`;
  }
  if (!hasAccess && isPrem) {
    return `<div class="${cls} locked-prem"><div class="sp-rew-icon">🔒</div><div class="sp-rew-sub">Premium</div></div><button class="sp-rew-btn prem-btn" data-sp-acao="ir-compra" style="${!unlocked ? 'display:none;' : ''}">Desbloquear</button>`;
  }

  let content;
  if (rew.special) {
    const icons = { avatar: '🖼️', title: '🏷️', style: '✨', frame: '🪟' };
    const icon = icons[rew.special.type] || '🎁';
    const label = rew.special.type === 'title' ? rew.special.val.slice(0, 14) : capType(rew.special.type);
    content = `<div class="sp-rew-icon">${icon}</div><div class="sp-rew-val">${anigmaEscape(label)}</div>`;
    if (rew.special2) content += `<div class="sp-rew-sub">+${anigmaEscape(capType(rew.special2.type))}</div>`;
  } else if (rew.d) {
    content = `<div class="sp-rew-icon">💎</div><div class="sp-rew-val">${rew.d}</div>`;
  } else {
    content = `<div class="sp-rew-icon">—</div>`;
  }

  return `<div class="${cls}">${content}</div><button class="sp-rew-btn ${btnCls}" style="${!unlocked ? 'display:none;' : ''}" data-sp-receber="${isPrem ? 'p' : 'f'}${lv}" data-lv="${lv}">Receber</button>`;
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
