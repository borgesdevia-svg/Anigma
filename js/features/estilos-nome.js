// estilos-nome.js — Estilos de Nome ANIGMA (catálogo, raridades e aplicação a um elemento)

import { anigmaInjetarCss } from '../core/util.js';
import { ESTILOS_PASSE } from './passe-cosmeticos.js';
// CSS dos estilos (classes .ns-*): fica depois do CSS da página, como sempre, para lhe ganhar.
// O vite.config.js também o liga no HTML, mas aí vem antes: serve só para o nome no cabeçalho já
// aparecer com o estilo certo na primeira pintura.
import cssEstilosNome from '../../css/componentes/estilos-nome.css?inline';

anigmaInjetarCss('name-styles-css', cssEstilosNome);

// ── RARIDADE ──────────────────────────────────────────────────
export const NAME_STYLE_RARITY_CONFIG = {
  comum:    { label: 'Comum',    chance: 60, color: '#9ca3af' },
  raro:     { label: 'Raro',     chance: 25, color: '#38bdf8' },
  epico:    { label: 'Épico',    chance: 13, color: '#a78bfa' },
  lendario: { label: 'Lendário', chance: 2,  color: '#fbbf24' },
};

// ── ESTILOS ───────────────────────────────────────────────────
export const NAME_STYLES = {

  // ════ COMUM ══════════════════════════════
  branco: {
    id: 'branco', name: 'Alma Branca', rarity: 'Comum',
    className: 'ns-white-soul',
    desc: 'Puro como a alma de um Shinigami novato.',
  },
  vermelho: {
    id: 'vermelho', name: 'Sangue Ninja', rarity: 'Comum',
    style: 'color:#ef4444; font-weight:700;',
    desc: 'A cor que corre nas batalhas shinobi.',
  },
  azul: {
    id: 'azul', name: 'Chakra Azul', rarity: 'Comum',
    style: 'color:#60a5fa; font-weight:700;',
    desc: 'O chakra elementar da água e do vento.',
  },
  verde: {
    id: 'verde', name: 'Força de Rock Lee', rarity: 'Comum',
    style: 'color:#4ade80; font-weight:700;',
    desc: 'A determinação de quem não desiste — nunca.',
  },
  roxo: {
    id: 'roxo', name: 'Reiatsu Capitão', rarity: 'Comum',
    style: 'color:#c084fc; font-weight:700;',
    desc: 'Energia espiritual ao nível de capitão da Soul Society.',
  },
  laranja: {
    id: 'laranja', name: 'Espírito de Naruto', rarity: 'Comum',
    style: 'color:#fb923c; font-weight:800;',
    desc: 'Acredita! A cor do futuro Hokage.',
  },
  amarelo: {
    id: 'amarelo', name: 'Relâmpago Dourado', rarity: 'Comum',
    style: 'color:#fbbf24; font-weight:700;',
    desc: 'Tão rápido quanto o Yondaime Hokage.',
  },
  crimson: {
    id: 'crimson', name: 'Clã Carmesim', rarity: 'Comum',
    className: 'ns-crimson',
    desc: 'A cor dos clãs guerreiros ancestrais.',
  },

  // ════ RARO ════════════════════════════════
  kira: {
    id: 'kira', name: '🔥 Chamas de Rengoku', rarity: 'Raro',
    className: 'ns-kira',
    desc: '"Arde, coração meu!" — Kyojuro Rengoku, Hashira das Chamas.',
  },
  ice: {
    id: 'ice', name: '❄️ Respiração da Água', rarity: 'Raro',
    className: 'ns-ice-breath',
    desc: 'Fluída e fria como a técnica mestra de Giyu Tomioka.',
  },
  sand: {
    id: 'sand', name: '🏜️ Areia do Kazekage', rarity: 'Raro',
    className: 'ns-sand-wind',
    desc: 'A areia que protege — e esmaga. Gaara do Deserto.',
  },
  sage: {
    id: 'sage', name: '🐸 Modo Sábio', rarity: 'Raro',
    className: 'ns-sage',
    desc: 'Energia natural em harmonia perfeita. Modo Sennin de Naruto.',
  },
  ocean_blue: {
    id: 'ocean_blue', name: '🌊 Grande Linha', rarity: 'Raro',
    className: 'ns-ocean-blue',
    desc: 'O oceano infinito onde piratas perseguem os seus sonhos.',
  },
  sunset: {
    id: 'sunset', name: '🌅 Aurora Final', rarity: 'Raro',
    className: 'ns-sunset',
    desc: 'O último amanhecer antes da batalha definitiva.',
  },
  titan: {
    id: 'titan', name: '⚔️ Rugido do Titã', rarity: 'Raro',
    className: 'ns-titan',
    desc: 'Pesado como os passos do Titã Colosso. Tatakae.',
  },
  cosmos: {
    id: 'cosmos', name: '⭐ Pequeno Cosmos', rarity: 'Raro',
    className: 'ns-cosmos',
    desc: 'O chama que arde no peito de cada Cavaleiro de Atena.',
  },
  forest: {
    id: 'forest', name: '🌿 Espírito da Floresta', rarity: 'Raro',
    className: 'ns-forest',
    desc: 'Verde e ciano — guardião da natureza e da vida.',
  },

  // ════ ÉPICO ═══════════════════════════════
  thunder: {
    id: 'thunder', name: '⚡ Primeira Forma: Trovão', rarity: 'Épico',
    className: 'ns-thunder',
    desc: 'Zenitsu Agatsuma — o único fio que domina com perfeição.',
  },
  sharingan: {
    id: 'sharingan', name: '👁️ Mangekyō Sharingan', rarity: 'Épico',
    className: 'ns-sharingan',
    desc: 'O dōjutsu dos Uchiha. Um olho que carrega dor e poder infinito.',
  },
  void_eye: {
    id: 'void_eye', name: '♾️ Infinito de Gojo', rarity: 'Épico',
    className: 'ns-void-eye',
    desc: 'O olho dos seis olhos. Nada o toca. Ninguém o iguala.',
  },
  demon_moon: {
    id: 'demon_moon', name: '🌑 Lua de Muzan', rarity: 'Épico',
    className: 'ns-demon-moon',
    desc: 'A transformação ao luar do rei dos demónios. Terror ancestral.',
  },
  pink_devil: {
    id: 'pink_devil', name: '💗 Diabo Cor-de-Rosa', rarity: 'Épico',
    className: 'ns-pink-devil',
    desc: 'Mitsuri Kanroji — a Hashira do Amor que ninguém subestima.',
  },
  glitch: {
    id: 'glitch', name: '💻 Jogador Sombra', rarity: 'Épico',
    className: 'ns-glitch',
    desc: 'Sung Jinwoo levantou-se sozinho. O sistema corrompido obedece-lhe.',
  },
  galaxy: {
    id: 'galaxy', name: '🌌 Ultra Instinto', rarity: 'Épico',
    className: 'ns-galaxy',
    desc: 'O poder que transcende deuses. Goku contra Jiren.',
  },

  // ════ LENDÁRIO ════════════════════════════
  gold_king: {
    id: 'gold_king', name: '👑 Rei dos Piratas', rarity: 'Lendário',
    className: 'ns-gold-king',
    desc: '"Quero ser o Rei dos Piratas!" — Monkey D. Luffy. O homem que conquistou tudo.',
  },
  rainbow: {
    id: 'rainbow', name: '🌈 Plus Ultra!', rarity: 'Lendário',
    className: 'ns-rainbow',
    desc: 'Izuku Midoriya — todas as cores do One For All a brilhar em simultâneo.',
  },
  ryomen: {
    id: 'ryomen', name: '💀 Ryomen Sukuna', rarity: 'Lendário',
    className: 'ns-ryomen',
    desc: 'O Rei das Maldições. Sukuna de quatro braços. Nada te pode.',
  },

  // ════ PASSE (não saem nas caixas nem se vendem) ════
  ...ESTILOS_PASSE,
};

// ── Aplicar um estilo de nome a um elemento (função única: header, ranking e perfil) ──
// Tira primeiro o estilo anterior (se houver) e aplica o novo; styleId vazio = padrão.
export function anigmaAplicarEstiloNome(el, styleId, texto) {
  if (!el) return;
  const anterior = el.dataset.estiloNome;
  if (anterior && NAME_STYLES[anterior]?.className) el.classList.remove(...NAME_STYLES[anterior].className.split(' ').filter(Boolean));
  if (anterior) { el.style.cssText = ''; el.removeAttribute('data-text-effect'); el.removeAttribute('data-text'); delete el.dataset.estiloNome; }
  const s = styleId ? NAME_STYLES[styleId] : null;
  if (!s) return;
  if (s.style) el.style.cssText = s.style;
  if (s.className) el.classList.add(...s.className.split(' ').filter(Boolean));
  if (s.dataText) { el.setAttribute('data-text-effect', ''); el.setAttribute('data-text', texto || el.textContent); }
  el.dataset.estiloNome = styleId;
}
