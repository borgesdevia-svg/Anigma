// conquistas-regras.js — regras das conquistas no cliente (sem DOM nem rede; testadas em
// tests/naruto-ranking.test.js). Quem decide é sempre o servidor (anigma_reclamar_conquista).

import { anigmaNivel } from '../core/nivel.js';
import { anigmaEscape } from '../core/util.js';
import { comMoedas, htmlMoeda } from '../ui/moedas.js';

// ── Conquistas (catálogo: catalogo_conquistas, 07_catalogo.sql) ──────
// condicao + alvo dizem o que contar; o servidor confirma sempre com os mesmos dados.
// Aqui o check só evita pedidos inúteis.
// O nível usa a fórmula única do cliente (anigmaNivel, core/nivel.js).
const CONDICAO_VALOR = {
  nivel:           (p) => anigmaNivel(p.pontos_totais || 0),
  pontos:          (p) => p.pontos_totais || 0,
  diamantes:       (p) => p.diamantes || 0,
  avatares:        (p) => p.unlocked_avatars?.length || 0,
  estilos:         (p) => p.unlocked_name_styles?.length || 0,
  sp_nivel:        (p) => p.season_pass_level || 0,
  dias_seguidos:   (p) => p.dias_seguidos || 0,
  jogos_db:        (p) => p.jogos_db || 0,
  jogos_jjk:       (p) => p.jogos_jjk || 0,
  jogos_ds:        (p) => p.jogos_ds || 0,
  pontos_db_total: (p) => p.pontos_db_total || 0,
  acertos_1a:      (p) => p.acertos_1a || 0,
  max_erros:       (p) => p.max_erros || 0,
  dias_maratona:   (p) => p.dias_maratona || 0,
};

// Posições (quanto menor, melhor): vêm de anigma_conquistas_progresso (15_naruto_ranking.sql).
// Sem o 15 aplicado os campos não existem e nenhuma se cumpre.
const CONDICAO_POSICAO = {
  // ranking_faltam[id] = jogadores com pontos que faltam para a conquista contar
  ranking: (p, c) => (p.ranking_faltam?.[c.id] === 0 ? p.ranking_position : null),
  // o servidor só devolve a posição de semanas fechadas com jogadores suficientes
  semanal: (p) => p.best_weekly_position,
};

function cumpre(c, p) {
  const posicao = CONDICAO_POSICAO[c.condicao];
  if (posicao) {
    const lugar = posicao(p, c);
    return lugar > 0 && lugar <= c.alvo;
  }
  const valor = CONDICAO_VALOR[c.condicao];
  return !!valor && valor(p) >= c.alvo;
}

const jogadores = (n) => (n === 1 ? 'falta 1 jogador com pontos' : `faltam ${n} jogadores com pontos`);

// Linha com a posição atual ou o que falta para a conquista contar; '' se não houver o que dizer
function textoPosicao(c, p) {
  if (c.condicao === 'ranking') {
    const faltam = p.ranking_faltam?.[c.id];
    if (faltam == null) return '';
    const lugar = p.ranking_position ? `Estás em ${p.ranking_position}.º lugar.` : 'Ainda não estás no ranking.';
    return faltam > 0 ? `${lugar} Para abrir, ${jogadores(faltam)}.` : lugar;
  }
  if (c.condicao === 'semanal') {
    if (p.semanal_faltam == null) return '';
    const melhor = p.best_weekly_position
      ? `Melhor semana fechada: ${p.best_weekly_position}.º lugar.`
      : 'Ainda não tens uma semana fechada que conte.';
    return p.semanal_faltam > 0 ? `${melhor} Para esta semana contar, ${jogadores(p.semanal_faltam)}.` : melhor;
  }
  return '';
}

// O cartão leva a linha da posição? Só por ganhar e disponível; numa oculta seria uma pista.
export function temLinhaPosicao(ach, ganha) {
  return !ganha && !ach.emBreve && !ach.hidden;
}

// Converte uma linha do catálogo no formato usado por conquistas.js
export function conquistaDoCatalogo(c) {
  return {
    name: c.nome,
    description: c.descricao,
    icon: c.icone,
    rarity: c.raridade,
    reward: { diamonds: c.diamantes || 0, ...(c.titulo ? { title: c.titulo } : {}) },
    emBreve: !c.disponivel,
    hidden: !!c.oculta,
    check: (p) => cumpre(c, p),
    posicao: (p) => textoPosicao(c, p),
    condicao: c.condicao,
  };
}

// HTML da descrição e do ícone: o texto do catálogo é escapado antes de os emojis virarem desenhos
export const descricaoHtml = (ach) => comMoedas(anigmaEscape(ach.description));

// O ⭐ sozinho só é a estrela dos pontos numa conquista de pontos; noutra fica como está
export function iconeHtml(ach) {
  const icone = ach.icon || '🏆';
  const moeda = icone === '💎' || (icone === '⭐' && ['pontos', 'pontos_db_total'].includes(ach.condicao));
  return moeda ? htmlMoeda(icone) : anigmaEscape(icone);
}
