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

// Emojis que o Windows 10 não tem (saem como um quadrado vazio): aqui mostra-se um desenho.
// O 🥷 é o único do catálogo do 07 nesse caso.
const DESENHOS_ICONE = {
  '🥷': '<svg class="ach-desenho" viewBox="0 0 32 32" width="32" height="32" role="img" aria-label="Ninja">'
    + '<g stroke="#111" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">'
    + '<path fill="#3d4f8f" d="M24 11l7-3-2 5 3 3-8-1z"/>'
    + '<circle fill="#4a5d9e" cx="15" cy="17" r="12.5"/>'
    + '<path fill="#ffc83d" d="M5.500 14.500h19a4 4 0 0 1 0 8h-19a4 4 0 0 1 0-8z"/>'
    + '<path fill="#7189d8" d="M3 10q12-4 24 0l.5 4.500q-12.500-3-25 0z"/>'
    + '<path fill="#cfd6de" d="M10 8.500q5-.8 10 0v4q-5-.8-10 0z"/>'
    + '</g>'
    + '<path fill="#111" d="M9 16.500l4.500 1.500v2.500H10.500zM21 16.500L16.500 18v2.500h3z"/>'
    + '</svg>',
};

// O ⭐ sozinho só é a estrela dos pontos numa conquista de pontos; noutra fica como está
export function iconeHtml(ach) {
  const icone = ach.icon || '🏆';
  if (Object.hasOwn(DESENHOS_ICONE, icone)) return DESENHOS_ICONE[icone];
  const moeda = icone === '💎' || (icone === '⭐' && ['pontos', 'pontos_db_total'].includes(ach.condicao));
  return moeda ? htmlMoeda(icone) : anigmaEscape(icone);
}
