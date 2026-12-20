// season-pass-nucleo.js — o pouco do Season Pass que as outras páginas precisam (os jogos).
// A UI do passe (recompensas, compra, níveis) está em js/paginas/season-pass.js.
// Os valores têm de bater com o SQL (anigma_sp_*, 04_batota.sql).

import { anigmaSessao } from '../core/supabase.js';
import { anigmaToast } from '../ui/layout.js';

export const ANIGMA_SP_NIVEIS = 75;
export const ANIGMA_SP_XP_POR_NIVEL = 200;
export const anigmaSpNivel = (xp) =>
  Math.min(ANIGMA_SP_NIVEIS, Math.floor((Number(xp) || 0) / ANIGMA_SP_XP_POR_NIVEL) + 1);

// O XP das fontes de jogo é dado pelo servidor dentro de anigma_reclamar_jogo
// (teto por ação, booster, +15% Premium e teto diário de 600). O jogo passa aqui
// o resultado ({ ganho, season_pass_xp }) para atualizar a cópia da sessão e avisar
// da subida de nível.
export async function spRegistarXp(sp) {
  if (!sp || typeof sp.season_pass_xp !== 'number') return;
  const s = await anigmaSessao();
  const velhoXp = s.seasonPass?.season_pass_xp ?? Math.max(0, sp.season_pass_xp - (Number(sp.ganho) || 0));
  if (s.seasonPass) s.seasonPass.season_pass_xp = sp.season_pass_xp;
  const novoLv = anigmaSpNivel(sp.season_pass_xp);
  if (novoLv > anigmaSpNivel(velhoXp)) {
    anigmaToast(`Season Pass: nível ${novoLv}! Vai ao Season Pass receber as recompensas.`, 'ok');
  }
}
