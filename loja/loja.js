// loja.js — compras: primeiro o RPC anigma_comprar (preço do servidor);
// se a função ainda não existir no Supabase, cai no método antigo.

let isPurchasing = false;

// Os onclick do loja.html não passam o evento: guardamos o último botão clicado
// (listener em captura corre antes do onclick inline).
let _ultimoBotao = null;
document.addEventListener('click', e => {
  const b = e.target && e.target.closest ? e.target.closest('button') : null;
  if (b) _ultimoBotao = b;
}, true);

function _botao(btnArg) {
  return btnArg instanceof HTMLElement ? btnArg : _ultimoBotao;
}

async function _sessaoOuLogin() {
  const { data: { session } } = await window.supabaseClient.auth.getSession();
  if (!session) {
    await window.anigmaAlert('Precisas de fazer login para comprar na loja.');
    window.location.href = '../login.html';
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

// ── COMPRAR TEMA ──────────────────────────────────────────────
async function comprarTema(temaId, custoDiamantes, btnArg) {
  if (isPurchasing) return;
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';

  const session = await _sessaoOuLogin();
  if (!session) return;

  let unlockedLocal = [];
  try { const s = localStorage.getItem('anigma_unlocked_themes'); if (s) unlockedLocal = JSON.parse(s); } catch (e) { /* cache inválida */ }
  if (unlockedLocal.includes(temaId)) { await window.anigmaAlert('Já tens este tema desbloqueado!'); return; }
  if (!(await window.anigmaConfirm(`Desbloquear o tema por ${custoDiamantes} 💎?`))) return;

  try {
    isPurchasing = true;
    if (btn) { btn.disabled = true; btn.textContent = 'A processar...'; }

    let novosDiamantes, novosThemes;
    const rpc = await window.anigmaRpc('anigma_comprar', { p_item: 'tema_' + temaId });

    if (rpc.ok) {
      novosDiamantes = rpc.data?.diamantes;
      novosThemes = [...new Set([...unlockedLocal, temaId])];
    } else if (rpc.semFuncao) {
      // Fallback (SQL ainda não aplicado)
      const [statsRes, cosmeticsRes] = await Promise.all([
        window.supabaseClient.from('profile_stats').select('diamantes').eq('user_id', session.user.id).single(),
        window.supabaseClient.from('profile_cosmetics').select('unlocked_themes').eq('user_id', session.user.id).single(),
      ]);
      if (statsRes.error) throw statsRes.error;
      const stats = statsRes.data;
      const unlockedDB = Array.isArray(cosmeticsRes.data?.unlocked_themes) ? cosmeticsRes.data.unlocked_themes : [];
      if (unlockedDB.includes(temaId)) { await window.anigmaAlert('Já tens este tema desbloqueado!'); _restaurar(btn, textoOriginal); return; }
      if ((stats.diamantes || 0) < custoDiamantes) {
        await window.anigmaAlert(`Não tens diamantes suficientes! (Tens: ${stats.diamantes || 0}, Custo: ${custoDiamantes})`);
        _restaurar(btn, textoOriginal); return;
      }
      novosDiamantes = (stats.diamantes || 0) - custoDiamantes;
      novosThemes = [...unlockedDB, temaId];
      const [statsUpd, cosmeticsUpd] = await Promise.all([
        window.supabaseClient.from('profile_stats').update({ diamantes: novosDiamantes }).eq('user_id', session.user.id),
        window.supabaseClient.from('profile_cosmetics').update({ unlocked_themes: novosThemes }).eq('user_id', session.user.id),
      ]);
      if (statsUpd.error) throw statsUpd.error;
      if (cosmeticsUpd.error) throw cosmeticsUpd.error;
    } else {
      await window.anigmaAlert(_msgErro(rpc.error));
      _restaurar(btn, textoOriginal); return;
    }

    localStorage.setItem('anigma_unlocked_themes', JSON.stringify(novosThemes));
    if (typeof atualizarHeaderStats === 'function') atualizarHeaderStats(novosDiamantes, null);
    if (typeof updateThemeMenu === 'function') {
      if (typeof _temasDesbloqueados !== 'undefined') _temasDesbloqueados.push(temaId);
      updateThemeMenu();
    }

    if (btn) {
      btn.textContent = '✅ Desbloqueado!';
      btn.style.background = 'rgba(255,255,255,0.1)'; btn.style.color = 'rgba(255,255,255,0.5)'; btn.style.cursor = 'not-allowed';
    }
    setTimeout(async () => {
      if (await window.anigmaConfirm('Tema desbloqueado! Queres aplicá-lo agora?')) { if (typeof setTheme === 'function') setTheme(temaId); }
      isPurchasing = false;
    }, 500);

  } catch (e) {
    console.error('Erro ao comprar tema:', e);
    await window.anigmaAlert('Erro: ' + _msgErro(e));
    _restaurar(btn, textoOriginal);
  }
}

// ── COMPRAR ITEM (caixas avatar / estilos de nome) ────────────
async function comprarItem(itemId, custoDiamantes, _ganhoPontos = 0, btnArg) {
  if (isPurchasing) return;
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';

  const session = await _sessaoOuLogin();
  if (!session) return;

  try {
    isPurchasing = true;
    if (btn) { btn.disabled = true; btn.textContent = 'A processar...'; }

    if (typeof AVATARES === 'undefined' || typeof RARITY_CONFIG === 'undefined') throw new Error('Erro de configuração: avatars.js não carregado.');
    if (typeof NAME_STYLES === 'undefined' || typeof NAME_STYLE_RARITY_CONFIG === 'undefined') throw new Error('Erro de configuração: nameStyles.js não carregado.');

    let novosDiamantes, avatarGanhoUrl = null, estiloGanhoId = null, overlayMessage = '', successMessage = 'Comprado!';

    const rpc = await window.anigmaRpc('anigma_comprar', { p_item: itemId });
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
    } else if (rpc.semFuncao) {
      ({ novosDiamantes, avatarGanhoUrl, estiloGanhoId, overlayMessage, successMessage } =
        await _comprarItemAntigo(session, itemId, custoDiamantes));
      if (novosDiamantes === null) { _restaurar(btn, textoOriginal); return; }
    } else {
      await window.anigmaAlert(_msgErro(rpc.error));
      _restaurar(btn, textoOriginal); return;
    }

    if (btn) { btn.style.background = '#4ade80'; btn.textContent = successMessage; }
    if (typeof atualizarHeaderStats === 'function') atualizarHeaderStats(novosDiamantes, null);

    if (avatarGanhoUrl) iniciarRoleta(avatarGanhoUrl, overlayMessage);
    if (estiloGanhoId) mostrarAnimacaoEstilo(estiloGanhoId, overlayMessage);

    setTimeout(() => _restaurar(btn, textoOriginal), 2000);

  } catch (e) {
    console.error('Erro na compra:', e);
    await window.anigmaAlert('Erro: ' + _msgErro(e));
    _restaurar(btn, textoOriginal);
  }
}

// Método antigo (cliente escreve direto). Só corre se o SQL ainda não foi aplicado.
async function _comprarItemAntigo(session, itemId, custoDiamantes) {
  const [statsRes, cosmeticsRes] = await Promise.all([
    window.supabaseClient.from('profile_stats').select('diamantes, pontos_totais').eq('user_id', session.user.id).single(),
    window.supabaseClient.from('profile_cosmetics').select('unlocked_avatars, unlocked_name_styles').eq('user_id', session.user.id).single(),
  ]);
  if (statsRes.error) throw statsRes.error;
  const stats = statsRes.data;
  const cosmetics = cosmeticsRes.data || {};

  if ((stats.diamantes || 0) < custoDiamantes) {
    await window.anigmaAlert(`Não tens diamantes suficientes! (Tens: ${stats.diamantes || 0}, Custo: ${custoDiamantes})`);
    return { novosDiamantes: null };
  }

  let novosDiamantes = (stats.diamantes || 0) - custoDiamantes;
  const statsUpdate = { diamantes: novosDiamantes };
  const cosmeticsUpdate = {};
  let successMessage = 'Comprado!', avatarGanhoUrl = null, estiloGanhoId = null, overlayMessage = '';

  if (itemId.startsWith('caixa_avatar_')) {
    const rand = Math.random() * 100;
    let rarity = 'impossible';
    if (rand < RARITY_CONFIG.easy.chance) rarity = 'easy';
    else if (rand < RARITY_CONFIG.easy.chance + RARITY_CONFIG.medium.chance) rarity = 'medium';
    else if (rand < RARITY_CONFIG.easy.chance + RARITY_CONFIG.medium.chance + RARITY_CONFIG.hard.chance) rarity = 'hard';

    const pool = AVATARES[rarity];
    if (!pool || pool.length === 0) throw new Error(`Pool de avatares vazia: ${rarity}`);
    const avatarGanho = pool[Math.floor(Math.random() * pool.length)];
    const unlocked = Array.isArray(cosmetics.unlocked_avatars) ? cosmetics.unlocked_avatars : [];
    avatarGanhoUrl = avatarGanho;

    if (unlocked.includes(avatarGanho)) {
      const refund = { easy: 15, medium: 25, hard: 40, impossible: 75 }[rarity] || 15;
      novosDiamantes += refund; statsUpdate.diamantes = novosDiamantes;
      successMessage = `Repetido! +${refund} 💎`; overlayMessage = `Repetido! Reembolso: ${refund} 💎`;
    } else {
      cosmeticsUpdate.unlocked_avatars = [...unlocked, avatarGanho];
      successMessage = 'Novo Avatar!';
    }
  } else if (itemId.startsWith('caixa_nome_')) {
    const C = NAME_STYLE_RARITY_CONFIG;
    const rand = Math.random() * 100;
    let rarityKey = 'lendario';
    if (rand < C.comum.chance) rarityKey = 'comum';
    else if (rand < C.comum.chance + C.raro.chance) rarityKey = 'raro';
    else if (rand < C.comum.chance + C.raro.chance + C.epico.chance) rarityKey = 'epico';

    const rarityLabel = C[rarityKey].label;
    const pool = Object.values(NAME_STYLES).filter(s => s.rarity.toLowerCase() === rarityLabel.toLowerCase());
    if (!pool.length) throw new Error(`Pool de estilos vazia: ${rarityLabel}`);
    const estiloGanho = pool[Math.floor(Math.random() * pool.length)];
    const unlocked = Array.isArray(cosmetics.unlocked_name_styles) ? cosmetics.unlocked_name_styles : [];
    estiloGanhoId = estiloGanho.id;

    if (unlocked.includes(estiloGanhoId)) {
      const refund = { comum: 10, raro: 25, epico: 40, lendario: 75 }[rarityKey] || 10;
      novosDiamantes += refund; statsUpdate.diamantes = novosDiamantes;
      successMessage = `Repetido! +${refund} 💎`; overlayMessage = `Estilo Repetido! Reembolso: ${refund} 💎`;
    } else {
      cosmeticsUpdate.unlocked_name_styles = [...unlocked, estiloGanhoId];
      successMessage = 'Novo Estilo!';
    }
  } else {
    throw new Error('Item desconhecido.');
  }

  const ops = [window.supabaseClient.from('profile_stats').update(statsUpdate).eq('user_id', session.user.id)];
  if (Object.keys(cosmeticsUpdate).length) ops.push(window.supabaseClient.from('profile_cosmetics').update(cosmeticsUpdate).eq('user_id', session.user.id));
  const results = await Promise.all(ops);
  const falha = results.find(r => r.error);
  if (falha) throw new Error('Erro ao atualizar: ' + falha.error.message);

  return { novosDiamantes, avatarGanhoUrl, estiloGanhoId, overlayMessage, successMessage };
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
    mediaWrap.replaceChildren(window.anigmaCriarMedia(url, 'gacha-img', info.name));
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
// O multiplicador é aplicado em window.spAddXp (Seasonpass.js).
// ════════════════════════════════════════════════════════════
const BOOSTERS = [
  { item: 'booster_xp_2x_1h',   mult: 2,   horas: 1,  custo: 300,  titulo: 'Booster 2× XP',   desc: 'Dobra o XP do Season Pass durante 1 hora.' },
  { item: 'booster_xp_15x_24h', mult: 1.5, horas: 24, custo: 1500, titulo: 'Booster 1,5× XP', desc: '+50% de XP do Season Pass durante 24 horas.' },
];

async function comprarBoosterXP(itemId, btnArg) {
  if (isPurchasing) return;
  const b = BOOSTERS.find(x => x.item === itemId);
  if (!b) return;
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';

  const session = await _sessaoOuLogin();
  if (!session) return;
  if (!(await window.anigmaConfirm(`Ativar ${b.titulo} por ${b.horas}h por ${b.custo} 💎?\n(Se já tiveres um booster ativo, o tempo soma-se e fica o maior multiplicador.)`))) return;

  try {
    isPurchasing = true;
    if (btn) { btn.disabled = true; btn.textContent = 'A ativar...'; }

    let novosDiamantes;
    const rpc = await window.anigmaRpc('anigma_comprar', { p_item: b.item });
    if (rpc.ok) {
      novosDiamantes = rpc.data?.diamantes;
      window.anigmaGuardarBooster(rpc.data?.multiplicador ?? b.mult, rpc.data?.expira);
    } else if (rpc.semFuncao) {
      // Fallback (SQL ainda não aplicado)
      const { data: stats, error } = await window.supabaseClient.from('profile_stats').select('diamantes').eq('user_id', session.user.id).single();
      if (error) throw error;
      if ((stats.diamantes || 0) < b.custo) {
        await window.anigmaAlert(`Diamantes insuficientes! (Tens: ${stats.diamantes || 0})`);
        _restaurar(btn, textoOriginal); return;
      }
      novosDiamantes = (stats.diamantes || 0) - b.custo;
      const atual = window.anigmaBoosterInfo();
      const base = atual.ativo ? new Date(atual.expiresAt) : new Date();
      const expira = new Date(base.getTime() + b.horas * 3600000).toISOString();
      // Com um booster ativo fica o maior multiplicador (comprar 1,5× com 2× ativo não baixa)
      const mult = atual.ativo ? Math.max(b.mult, atual.multiplicador || 1) : b.mult;
      const { error: e2 } = await window.supabaseClient.from('profile_stats').update({
        diamantes: novosDiamantes, xp_boost_active: true, xp_boost_multiplier: mult, xp_boost_expires_at: expira,
      }).eq('user_id', session.user.id);
      if (e2) throw e2;
      window.anigmaGuardarBooster(mult, expira);
    } else {
      await window.anigmaAlert(_msgErro(rpc.error));
      _restaurar(btn, textoOriginal); return;
    }

    if (typeof atualizarHeaderStats === 'function') atualizarHeaderStats(novosDiamantes, null);
    atualizarEstadoBooster();
    if (btn) { btn.textContent = '✅ Ativo!'; btn.style.background = '#a78bfa'; }
    setTimeout(() => _restaurar(btn, textoOriginal), 2500);
  } catch (e) {
    console.error(e);
    await window.anigmaAlert('Erro: ' + _msgErro(e));
    _restaurar(btn, textoOriginal);
  }
}

function atualizarEstadoBooster() {
  const el = document.getElementById('boosterEstado');
  if (!el) return;
  const info = window.anigmaBoosterInfo();
  el.textContent = info.ativo ? `⚡ Booster ${info.multiplicador}× ativo · faltam ${info.restante}` : 'Nenhum booster ativo.';
}

// Secção do booster criada aqui (o loja.html não tem de mudar)
function montarSecaoBooster() {
  const primeira = document.querySelector('.shop-section');
  if (!primeira || document.getElementById('shopBoosters')) return;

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

// Compatibilidade com código antigo
window.getBoosterXP = () => window.anigmaBoosterInfo().multiplicador;
window.getBoosterInfo = () => window.anigmaBoosterInfo();
