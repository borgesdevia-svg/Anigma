// conquistas.js — ANIGMA: verificar, reclamar (servidor) e desenhar conquistas no perfil

import { anigmaCatalogo, anigmaRpc } from '../core/supabase.js';
import { anigmaEscape, anigmaInjetarCss } from '../core/util.js';
import { atualizarHeaderStats } from '../core/auth.js';
import { comMoedas } from '../ui/moedas.js';
import { conquistaDoCatalogo, temLinhaPosicao, descricaoHtml, iconeHtml } from './conquistas-regras.js';

// CSS da raridade (toast e cartões): fica depois do CSS da página, como sempre
import cssConquistas from '../../css/componentes/conquistas.css?inline';

anigmaInjetarCss('ach-rarity-css', cssConquistas);

// ── Raridade ──────────────────────────────────────────────────
export const ACHIEVEMENT_RARITY = {
  bronze: { label: 'Bronze', color: '#cd7f32', glow: 'rgba(205,127,50,0.3)' },
  prata: { label: 'Prata', color: '#b0b8c8', glow: 'rgba(176,184,200,0.3)' },
  ouro: { label: 'Ouro', color: '#ffd700', glow: 'rgba(255,215,0,0.3)' },
  diamante: { label: 'Diamante', color: '#38bdf8', glow: 'rgba(56,189,248,0.3)' },
  lendario: { label: 'Lendário', color: '#a78bfa', glow: 'rgba(167,139,250,0.35)' },
};

// { id: conquista } a partir do catálogo (uma vez por página); {} se o catálogo faltar
let _conquistas = null;
export async function obterConquistas() {
  if (_conquistas) return _conquistas;
  const cat = await anigmaCatalogo();
  const mapa = {};
  for (const c of cat?.conquistas || []) mapa[c.id] = conquistaDoCatalogo(c);
  if (cat) _conquistas = mapa;
  return mapa;
}


// Os textos vêm do catálogo (base de dados): escapar antes de ir para innerHTML
const _achEsc = (t) => anigmaEscape(t);

// ── Toast ────────────────────────────────────────────────────
function mostrarToastConquista(ach) {
  document.querySelector('.achievement-toast')?.remove();
  const r = ACHIEVEMENT_RARITY[ach.rarity] || ACHIEVEMENT_RARITY.bronze;
  const rewardStr = [
    (ach.reward?.diamonds || 0) > 0 ? comMoedas(`💎 +${Number(ach.reward.diamonds)}`) : '',
    ach.reward?.title ? `🏷️ "${_achEsc(ach.reward.title)}"` : '',
  ].filter(Boolean).join(' · ');

  const t = document.createElement('div');
  t.className = 'achievement-toast';
  t.style.setProperty('--ac', r.color);
  t.style.setProperty('--ag', r.glow);
  t.innerHTML = `
    <div class="ach-ti">${iconeHtml(ach)}</div>
    <div>
      <div class="ach-tl" style="color:${r.color}">${r.label} · Conquista!</div>
      <div class="ach-tn">${_achEsc(ach.name)}</div>
      <div class="ach-td">${descricaoHtml(ach)}</div>
      ${rewardStr ? `<div class="ach-tr">${rewardStr}</div>` : ''}
    </div>
  `;
  document.body.appendChild(t);
  setTimeout(() => {
    t.style.cssText += 'transition:opacity .4s,transform .4s;opacity:0;transform:translateX(120%)';
    setTimeout(() => t.remove(), 400);
  }, 5500);
}

// ── Posição nas conquistas de ranking ─────────────────────────
// Preenche a linha «Estás em N.º lugar» dos cartões já desenhados. O perfil desenha a grelha
// antes de o progresso chegar, por isso verificarConquistas volta a chamar isto.
function atualizarPosicoes(profile, conquistas) {
  document.querySelectorAll('#achievementsGrid [data-ach-posicao]').forEach((linha) => {
    linha.textContent = conquistas[linha.dataset.achPosicao]?.posicao(profile) || '';
    linha.hidden = !linha.textContent;
  });
}

// ── Verificar e guardar conquistas ────────────────────────────
// Streak, jogos, sniper, noob e maratonista contam com dados que só o servidor escreve
// (game_claims): vêm de anigma_conquistas_progresso() e juntam-se ao perfil antes dos checks.
// Quem decide é sempre o servidor (anigma_reclamar_conquista); o check local só evita
// pedidos inúteis.
export async function verificarConquistas(profile) {
  if (!profile?.id) return;
  const uid = profile.id; // a conta destes pedidos: o saldo só vai para o cabeçalho se ainda for ela
  const prog = await anigmaRpc('anigma_conquistas_progresso', {});
  if (prog.ok && prog.data) Object.assign(profile, prog.data);
  else console.warn('[Achievements] Progresso indisponível:', prog.error?.message);

  const ACHIEVEMENTS = await obterConquistas();
  atualizarPosicoes(profile, ACHIEVEMENTS);
  const unlocked = profile.unlocked_achievements || [];
  const candidatas = [];
  for (const [id, ach] of Object.entries(ACHIEVEMENTS)) {
    if (unlocked.includes(id)) continue;
    if (ach.emBreve) continue; // indisponível no catálogo: o servidor recusa
    try { if (ach.check(profile)) candidatas.push(id); } catch (e) { /* ignora */ }
  }
  if (!candidatas.length) return;

  const aceites = []; const titulos = []; let diamantes = null;
  for (const id of candidatas) {
    const rpc = await anigmaRpc('anigma_reclamar_conquista', { p_id: id });
    if (rpc.ok) {
      aceites.push(id);
      if (rpc.data?.titulo) titulos.push(rpc.data.titulo);
      if (rpc.data?.diamantes != null) diamantes = rpc.data.diamantes;
      const ach = ACHIEVEMENTS[id];
      setTimeout(() => mostrarToastConquista(ach), 900 * aceites.length);
    } else if (rpc.error?.code === 'AN001') aceites.push(id); // já paga antes: só falta a lista local
    else if (rpc.error?.code !== 'AN006') console.warn('[Achievements]', id, rpc.error?.message);
  }
  profile.unlocked_achievements = [...unlocked, ...aceites];
  profile.unlocked_titles = [...new Set([...(profile.unlocked_titles || []), ...titulos])];
  if (diamantes != null) {
    profile.diamantes = diamantes;
    atualizarHeaderStats(diamantes, profile.pontos_totais, uid);
  }
}

// ── Render no perfil ──
// aoEquiparTitulo(titulo, botao): quem desenha (perfil) decide como equipar o título.
export async function renderAchievements(profile, aoEquiparTitulo) {
  const container = document.getElementById('achievementsGrid');
  if (!container) return;
  const ACHIEVEMENTS = await obterConquistas();
  container.innerHTML = '';
  if (!Object.keys(ACHIEVEMENTS).length) {
    container.textContent = 'As conquistas estão indisponíveis de momento.';
    return;
  }

  const unlocked = profile.unlocked_achievements || [];
  const equippedTitle = profile.equipped_title;

  // Resumo de progresso: conquistas desbloqueadas / disponíveis (só apresentação)
  {
    const disponiveis = Object.entries(ACHIEVEMENTS).filter(([, a]) => !a.emBreve);
    const feitas = disponiveis.filter(([id]) => unlocked.includes(id)).length;
    const pct = disponiveis.length ? Math.round((feitas / disponiveis.length) * 100) : 0;
    const antigo = document.getElementById('achSummary');
    if (antigo) antigo.remove();
    const resumo = document.createElement('div');
    resumo.id = 'achSummary';
    resumo.className = 'ach-summary';
    resumo.innerHTML = '<div class="ach-summary-top"><strong></strong><span></span></div><div class="bar" role="progressbar" aria-label="Conquistas desbloqueadas" aria-valuemin="0" aria-valuemax="100"><div class="bar-fill"></div></div>';
    resumo.querySelector('strong').textContent = feitas + ' de ' + disponiveis.length + ' conquistas';
    resumo.querySelector('span').textContent = pct + '%';
    resumo.querySelector('.bar').setAttribute('aria-valuenow', String(pct));
    resumo.querySelector('.bar-fill').style.width = pct + '%';
    container.parentNode.insertBefore(resumo, container);
  }

  // Separar por raridade para agrupar visualmente
  const order = ['lendario', 'diamante', 'ouro', 'prata', 'bronze'];

  order.forEach(rarity => {
    const grupo = Object.entries(ACHIEVEMENTS).filter(([, a]) => a.rarity === rarity);
    if (!grupo.length) return;

    const r = ACHIEVEMENT_RARITY[rarity];

    grupo.forEach(([id, ach]) => {
      const isUnlocked = unlocked.includes(id);
      const emBreve = !!ach.emBreve && !isUnlocked;
      const isHidden = ach.hidden && !isUnlocked && !emBreve;

      const card = document.createElement('div');
      card.className = [
        'ach-card',
        `rarity-${rarity}`,
        isUnlocked ? 'unlocked' : 'locked',
        isHidden ? 'hidden-locked' : '',
        emBreve ? 'em-breve' : '',
      ].filter(Boolean).join(' ');

      const rewardText = [
        (ach.reward?.diamonds || 0) > 0 ? comMoedas(`💎 ${Number(ach.reward.diamonds)}`) : '',
        ach.reward?.title ? `🏷️ "${_achEsc(ach.reward.title)}"` : '',
      ].filter(Boolean).join(' · ') || 'Sem recompensa';

      card.innerHTML = `
        <div class="ach-icon" style="font-size:1.8rem;margin-bottom:6px;">${iconeHtml(ach)}</div>
        <div class="ach-info">
          <div class="ach-badge" style="color:${r.color}">${r.label}</div>${emBreve ? '<span class="ach-em-breve">Em breve</span>' : ''}
          <h4 class="ach-name">${isHidden ? '???' : _achEsc(ach.name)}</h4>
          <p class="ach-desc">${isHidden ? 'Conquista oculta. Descobre como desbloquear.' : descricaoHtml(ach)}${emBreve ? ' Ainda não disponível.' : ''}</p>
          <div class="ach-reward">${rewardText}</div>
        </div>
        ${temLinhaPosicao(ach, isUnlocked) ? `<p class="ach-posicao" data-ach-posicao="${_achEsc(id)}" hidden></p>` : ''}
        ${isUnlocked || emBreve ? '' : '<div class="ach-lock-overlay"><span>🔒</span></div>'}
      `;

      // Botão de equipar título
      if (isUnlocked && ach.reward?.title) {
        const btnWrap = document.createElement('div');
        btnWrap.className = 'ach-button-wrap';
        const equipBtn = document.createElement('button');
        equipBtn.className = 'btn-equip-title' + (equippedTitle === ach.reward.title ? ' equipped' : '');
        equipBtn.textContent = equippedTitle === ach.reward.title ? 'Equipado' : 'Equipar Título';
        equipBtn.disabled = equippedTitle === ach.reward.title;
        equipBtn.dataset.titulo = ach.reward.title;
        equipBtn.addEventListener('click', (e) => { e.stopPropagation(); aoEquiparTitulo?.(ach.reward.title, equipBtn); });
        btnWrap.appendChild(equipBtn);
        card.appendChild(btnWrap);
      }

      container.appendChild(card);
    });
  });
  atualizarPosicoes(profile, ACHIEVEMENTS);
}

