// loja.js — compras pelo RPC anigma_comprar (o preço e o prémio são do servidor).
// Preços, probabilidades das caixas e boosters mostrados vêm do catálogo (anigmaCatalogo, 07_catalogo.sql).

import { supabaseClient, anigmaItemLoja, anigmaCatalogo, anigmaRpc, anigmaGuardarBooster, anigmaBoosterInfo } from '../core/supabase.js';
import { anigmaCriarMedia } from '../core/util.js';
import { anigmaAlert, anigmaConfirm } from '../ui/layout.js';
import { atualizarHeaderStats } from '../core/auth.js';
import { setTheme, desbloquearTema } from '../ui/tema.js';
import { AVATARES, RARITY_CONFIG } from '../features/avatares.js';
import { NAME_STYLES, NAME_STYLE_RARITY_CONFIG } from '../features/estilos-nome.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

let isPurchasing = false;

// Botões de compra do loja.html: data-comprar-tema="<tema>" e data-comprar-item="<item>"
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-comprar-tema], button[data-comprar-item]');
  if (!b) return;
  if (b.dataset.comprarTema) comprarTema(b.dataset.comprarTema, b);
  else comprarItem(b.dataset.comprarItem, b);
});

// Temas já desbloqueados: o botão fica desativado
function atualizarBotoesTemas() {
  let unlocked = [];
  try { const s = localStorage.getItem('anigma_unlocked_themes'); if (s) unlocked = JSON.parse(s); } catch (e) { /* cache inválida */ }
  ['bleach', 'aot', 'jjk', 'dragonball', 'demonslayer', 'sailormoon', 'chainsawman'].forEach(tema => {
    const btn = document.getElementById(`btn-tema-${tema}`);
    if (btn && unlocked.includes(tema)) {
      btn.innerHTML = '✅ Desbloqueado';
      btn.disabled = true;
      btn.style.cssText = 'width:100%;padding:12px;border-radius:8px;border:none;font-weight:700;font-family:inherit;background:rgba(255,255,255,0.08);color:rgba(255,255,255,0.4);cursor:not-allowed;box-shadow:none;';
    }
  });
}
document.addEventListener('DOMContentLoaded', atualizarBotoesTemas);

function _botao(btnArg) {
  return btnArg instanceof HTMLElement ? btnArg : null;
}

async function _sessaoOuLogin() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    await anigmaAlert('Precisas de fazer login para comprar na loja.');
    window.location.href = '/login.html';
    return null;
  }
  return session;
}

function _restaurar(btn, html) {
  if (btn) { btn.disabled = false; btn.innerHTML = html; btn.style.background = ''; }
  isPurchasing = false;
}

function _msgErro(e) {
  return (e && (e.message || e.error_description)) || 'Erro desconhecido';
}

// Preço do item no catálogo (o servidor cobra o mesmo valor); null se o catálogo faltar
async function _precoCatalogo(item) {
  const l = await anigmaItemLoja(item);
  if (!l) await anigmaAlert('A loja está indisponível de momento. Tenta mais tarde.');
  return l ? l.preco : null;
}

// Preenche no loja.html os preços ([data-preco]) e as probabilidades das caixas ([data-chance="caixa:raridade"])
async function preencherCatalogoLoja() {
  const cat = await anigmaCatalogo();
  const fmt = (n) => String(n); // como antes: sem separador de milhares
  document.querySelectorAll('[data-preco]').forEach((el) => {
    const l = cat?.loja?.find((x) => x.item === el.dataset.preco);
    el.textContent = l ? fmt(l.preco) : '—';
    const btn = el.closest('button');
    if (btn && !l) btn.disabled = true;
  });
  // «ate» é o limite acumulado (0–100): a probabilidade de cada raridade é a diferença
  const chances = {};
  const porCaixa = {};
  (cat?.caixas || []).forEach((c) => { (porCaixa[c.caixa] = porCaixa[c.caixa] || []).push(c); });
  Object.entries(porCaixa).forEach(([cx, linhas]) => {
    let antes = 0;
    linhas.sort((a, b) => a.ate - b.ate).forEach((c) => { chances[`${cx}:${c.raridade}`] = Number(c.ate) - antes; antes = Number(c.ate); });
  });
  document.querySelectorAll('[data-chance]').forEach((el) => {
    const v = chances[el.dataset.chance];
    el.textContent = v == null ? '—' : v.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
  });
}
document.addEventListener('DOMContentLoaded', preencherCatalogoLoja);

// ── COMPRAR TEMA ──────────────────────────────────────────────
async function comprarTema(temaId, btnArg) {
  if (isPurchasing) return;
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';

  const session = await _sessaoOuLogin();
  if (!session) return;
  const custoDiamantes = await _precoCatalogo('tema_' + temaId);
  if (custoDiamantes == null) return;

  let unlockedLocal = [];
  try { const s = localStorage.getItem('anigma_unlocked_themes'); if (s) unlockedLocal = JSON.parse(s); } catch (e) { /* cache inválida */ }
  if (unlockedLocal.includes(temaId)) { await anigmaAlert('Já tens este tema desbloqueado!'); return; }
  if (!(await anigmaConfirm(`Desbloquear o tema por ${custoDiamantes} 💎?`))) return;

  try {
    isPurchasing = true;
    if (btn) { btn.disabled = true; btn.textContent = 'A processar...'; }

    let novosDiamantes, novosThemes;
    const rpc = await anigmaRpc('anigma_comprar', { p_item: 'tema_' + temaId });

    if (rpc.ok) {
      novosDiamantes = rpc.data?.diamantes;
      novosThemes = [...new Set([...unlockedLocal, temaId])];
    } else {
      await anigmaAlert(_msgErro(rpc.error));
      _restaurar(btn, textoOriginal); return;
    }

    localStorage.setItem('anigma_unlocked_themes', JSON.stringify(novosThemes));
    atualizarHeaderStats(novosDiamantes, null);
    desbloquearTema(temaId);

    if (btn) {
      btn.textContent = '✅ Desbloqueado!';
      btn.style.background = 'rgba(255,255,255,0.1)'; btn.style.color = 'rgba(255,255,255,0.5)'; btn.style.cursor = 'not-allowed';
    }
    setTimeout(async () => {
      if (await anigmaConfirm('Tema desbloqueado! Queres aplicá-lo agora?')) setTheme(temaId);
      isPurchasing = false;
    }, 500);

  } catch (e) {
    console.error('Erro ao comprar tema:', e);
    await anigmaAlert('Erro: ' + _msgErro(e));
    _restaurar(btn, textoOriginal);
  }
}

// ── COMPRAR ITEM (caixas avatar / estilos de nome) ────────────
async function comprarItem(itemId, btnArg) {
  if (isPurchasing) return;
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';

  const session = await _sessaoOuLogin();
  if (!session) return;
  if ((await _precoCatalogo(itemId)) == null) return;

  try {
    isPurchasing = true;
    if (btn) { btn.disabled = true; btn.textContent = 'A processar...'; }


    let novosDiamantes, avatarGanhoUrl = null, estiloGanhoId = null, overlayMessage = '', successMessage = 'Comprado!';

    const rpc = await anigmaRpc('anigma_comprar', { p_item: itemId });
    if (rpc.ok) {
      const r = rpc.data || {};
      novosDiamantes = r.diamantes;
      if (itemId.startsWith('caixa_avatar_')) avatarGanhoUrl = r.premio;
      else estiloGanhoId = r.premio;
      if (r.repetido) {
        successMessage = `Repetido! +${r.reembolso} 💎`;
        overlayMessage = `${estiloGanhoId ? 'Estilo Repetido' : 'Repetido'}! Reembolso: ${r.reembolso} 💎`;
      } else {
        successMessage = avatarGanhoUrl ? 'Novo Avatar!' : 'Novo Estilo!';
      }
    } else {
      await anigmaAlert(_msgErro(rpc.error));
      _restaurar(btn, textoOriginal); return;
    }

    if (btn) { btn.style.background = '#4ade80'; btn.textContent = successMessage; }
    atualizarHeaderStats(novosDiamantes, null);

    if (avatarGanhoUrl) iniciarRoleta(avatarGanhoUrl, overlayMessage);
    if (estiloGanhoId) mostrarAnimacaoEstilo(estiloGanhoId, overlayMessage);

    setTimeout(() => _restaurar(btn, textoOriginal), 2000);

  } catch (e) {
    console.error('Erro na compra:', e);
    await anigmaAlert('Erro: ' + _msgErro(e));
    _restaurar(btn, textoOriginal);
  }
}

// ── Animação caixa avatar (roleta) ────────────────────────────
function getAvatarInfo(url) {
  let rarity = 'easy';
  for (const [key, list] of Object.entries(AVATARES)) { if (list.includes(url)) { rarity = key; break; } }
  const config = RARITY_CONFIG[rarity];
  const filename = String(url).split('/').pop().split('.')[0];
  let name = filename.replace('avatar_', '').replace(/_/g, ' ');
  name = name.charAt(0).toUpperCase() + name.slice(1);
  return { url, name, rarityKey: rarity, rarityLabel: config.label, rarityColor: config.color };
}

function iniciarRoleta(finalUrl, overlayMessage) {
  const overlay = document.createElement('div'); overlay.className = 'gacha-overlay'; document.body.appendChild(overlay);
  const allAvatars = []; Object.values(AVATARES).forEach(list => allAvatars.push(...list));
  overlay.innerHTML = `<div class="gacha-container"><div class="gacha-card"><div class="gacha-media-wrap"></div><div class="gacha-info"><div class="gacha-name">Sorteando...</div><div class="gacha-rarity">...</div></div></div><button class="btn-close-reward" style="display:none;margin-top:20px;">Fechar</button></div>`;
  const mediaWrap = overlay.querySelector('.gacha-media-wrap'), nameEl = overlay.querySelector('.gacha-name'), rarityEl = overlay.querySelector('.gacha-rarity'), btnClose = overlay.querySelector('.btn-close-reward');
  btnClose.onclick = () => overlay.remove();
  let steps = 0, speed = 50;
  function updateDisplay(url) {
    const info = getAvatarInfo(url);
    mediaWrap.replaceChildren(anigmaCriarMedia(url, 'gacha-img', info.name));
    nameEl.textContent = info.name; rarityEl.textContent = info.rarityLabel; rarityEl.style.color = info.rarityColor; rarityEl.style.borderColor = info.rarityColor;
    const card = overlay.querySelector('.gacha-card'); card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse');
  }
  function cycle() {
    steps++;
    if (steps >= 30) {
      updateDisplay(finalUrl); overlay.querySelector('.gacha-card').classList.add('finished');
      if (overlayMessage) { const d = document.createElement('div'); d.style.cssText = 'color:#ffd700;font-weight:800;margin-top:10px;font-size:0.9rem;'; d.textContent = overlayMessage; overlay.querySelector('.gacha-info').appendChild(d); }
      btnClose.style.display = 'inline-block'; return;
    }
    updateDisplay(allAvatars[Math.floor(Math.random() * allAvatars.length)]);
    speed += steps > 22 ? 60 : 5; setTimeout(cycle, speed);
  }
  cycle();
}

function mostrarAnimacaoEstilo(finalStyleId, overlayMessage) {
  const overlay = document.createElement('div'); overlay.className = 'gacha-overlay'; document.body.appendChild(overlay);
  const allStyles = Object.values(NAME_STYLES);
  overlay.innerHTML = `<div class="gacha-container"><div class="gacha-card" style="padding:40px 20px;"><div class="name-style-preview" style="font-size:2.5rem;margin-bottom:20px;">Sorteando...</div><div class="gacha-info"><div class="gacha-name">...</div><div class="gacha-rarity">...</div></div></div><button class="btn-close-reward" style="display:none;margin-top:20px;">Fechar</button></div>`;
  const previewEl = overlay.querySelector('.name-style-preview'), nameEl = overlay.querySelector('.gacha-name'), rarityEl = overlay.querySelector('.gacha-rarity'), btnClose = overlay.querySelector('.btn-close-reward');
  btnClose.onclick = () => overlay.remove();
  function getRarityColor(label) { for (const k in NAME_STYLE_RARITY_CONFIG) { if (NAME_STYLE_RARITY_CONFIG[k].label.toLowerCase() === label.toLowerCase()) return NAME_STYLE_RARITY_CONFIG[k].color; } return '#ccc'; }
  function updateDisplay(s) {
    previewEl.style.cssText = 'font-size:2.5rem;margin-bottom:20px;'; previewEl.className = 'name-style-preview';
    if (s.style) previewEl.style.cssText += s.style;
    if (s.className) previewEl.classList.add(...s.className.split(' ').filter(Boolean));
    previewEl.textContent = 'Anigma'; if (s.dataText) previewEl.setAttribute('data-text', 'Anigma');
    nameEl.textContent = s.name; rarityEl.textContent = s.rarity; rarityEl.style.color = getRarityColor(s.rarity); rarityEl.style.borderColor = getRarityColor(s.rarity);
    const card = overlay.querySelector('.gacha-card'); card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse');
  }
  let steps = 0, speed = 50;
  function cycle() {
    steps++;
    if (steps >= 30) {
      const fs = NAME_STYLES[finalStyleId]; if (!fs) { overlay.remove(); return; }
      updateDisplay(fs); overlay.querySelector('.gacha-card').classList.add('finished');
      if (overlayMessage) { const d = document.createElement('div'); d.style.cssText = 'color:#ffd700;font-weight:800;margin-top:10px;font-size:0.9rem;'; d.textContent = overlayMessage; overlay.querySelector('.gacha-info').appendChild(d); }
      btnClose.style.display = 'inline-block'; return;
    }
    updateDisplay(allStyles[Math.floor(Math.random() * allStyles.length)]);
    speed += steps > 22 ? 60 : 5; setTimeout(cycle, speed);
  }
  cycle();
}

// ════════════════════════════════════════════════════════════
// BOOSTER XP DO SEASON PASS
// O multiplicador é aplicado no servidor, no XP dado por anigma_reclamar_jogo.
// ════════════════════════════════════════════════════════════
// Boosters do catálogo (tipo 'booster'; dados = { mult, horas })
let BOOSTERS = [];
async function carregarBoosters() {
  const cat = await anigmaCatalogo();
  BOOSTERS = (cat?.loja || []).filter((l) => l.tipo === 'booster').map((l) => ({
    item: l.item, mult: Number(l.dados?.mult) || 1, horas: Number(l.dados?.horas) || 0,
    custo: l.preco, titulo: l.titulo || l.item, desc: l.descricao || '',
  }));
  return BOOSTERS;
}

async function comprarBoosterXP(itemId, btnArg) {
  if (isPurchasing) return;
  const b = BOOSTERS.find(x => x.item === itemId);
  if (!b) return;
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';

  const session = await _sessaoOuLogin();
  if (!session) return;
  if (!(await anigmaConfirm(`Ativar ${b.titulo} por ${b.horas}h por ${b.custo} 💎?\n(Se já tiveres um booster ativo, o tempo soma-se e fica o maior multiplicador.)`))) return;

  try {
    isPurchasing = true;
    if (btn) { btn.disabled = true; btn.textContent = 'A ativar...'; }

    let novosDiamantes;
    const rpc = await anigmaRpc('anigma_comprar', { p_item: b.item });
    if (rpc.ok) {
      novosDiamantes = rpc.data?.diamantes;
      anigmaGuardarBooster(rpc.data?.multiplicador ?? b.mult, rpc.data?.expira);
    } else {
      await anigmaAlert(_msgErro(rpc.error));
      _restaurar(btn, textoOriginal); return;
    }

    atualizarHeaderStats(novosDiamantes, null);
    atualizarEstadoBooster();
    if (btn) { btn.textContent = '✅ Ativo!'; btn.style.background = '#a78bfa'; }
    setTimeout(() => _restaurar(btn, textoOriginal), 2500);
  } catch (e) {
    console.error(e);
    await anigmaAlert('Erro: ' + _msgErro(e));
    _restaurar(btn, textoOriginal);
  }
}

function atualizarEstadoBooster() {
  const el = document.getElementById('boosterEstado');
  if (!el) return;
  const info = anigmaBoosterInfo();
  el.textContent = info.ativo ? `⚡ Booster ${info.multiplicador}× ativo · faltam ${info.restante}` : 'Nenhum booster ativo.';
}

// Secção do booster criada aqui (o loja.html não tem de mudar)
async function montarSecaoBooster() {
  const primeira = document.querySelector('.shop-section');
  if (!primeira || document.getElementById('shopBoosters')) return;
  await carregarBoosters();
  if (!BOOSTERS.length || document.getElementById('shopBoosters')) return;

  const sec = document.createElement('div');
  sec.className = 'shop-section';
  sec.id = 'shopBoosters';

  const header = document.createElement('div');
  header.className = 'shop-section-header';
  const icon = document.createElement('span');
  icon.className = 'shop-section-icon'; icon.textContent = '⚡';
  const txt = document.createElement('div');
  const t = document.createElement('div'); t.className = 'shop-section-title'; t.textContent = 'Boosters de XP';
  const sub = document.createElement('div'); sub.className = 'shop-section-sub'; sub.id = 'boosterEstado';
  txt.append(t, sub);
  header.append(icon, txt);

  const grid = document.createElement('div');
  grid.className = 'shop-grid';
  BOOSTERS.forEach(b => {
    const card = document.createElement('div');
    card.className = 'shop-card';
    const glow = document.createElement('div'); glow.className = 'shop-card-glow'; glow.style.setProperty('--glow', 'rgba(167,139,250,0.3)');
    const ic = document.createElement('div'); ic.className = 'shop-card-icon'; ic.textContent = '⚡';
    const ti = document.createElement('div'); ti.className = 'shop-card-title'; ti.textContent = b.titulo;
    const de = document.createElement('div'); de.className = 'shop-card-desc'; de.textContent = b.desc;
    const bt = document.createElement('button'); bt.className = 'btn-buy'; bt.type = 'button';
    const preco = document.createElement('span'); preco.textContent = `${b.custo}💎`;
    bt.append(preco, ' Comprar');
    bt.addEventListener('click', () => comprarBoosterXP(b.item, bt));
    card.append(glow, ic, ti, de, bt);
    grid.appendChild(card);
  });

  sec.append(header, grid);
  primeira.insertAdjacentElement('afterend', sec);
  atualizarEstadoBooster();
}

document.addEventListener('DOMContentLoaded', montarSecaoBooster);
