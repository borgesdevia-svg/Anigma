// formato.js — regras pequenas do que se mostra (sem DOM nem rede; testadas em tests/formato.test.js).

import { hojeUTC } from '../jogos/regras.js';

export const unidadeDias = (n) => (Number(n) === 1 ? 'dia' : 'dias');

// Nível do passe como se mostra: entre 1 e o total, com a percentagem e o texto da barra
export function passeProgresso(valor, total) {
  const nivel = Math.max(1, Math.min(total, Math.floor(Number(valor) || 1)));
  return { nivel, pct: Math.round((nivel / total) * 100), texto: `${nivel} / ${total} níveis` };
}

// «Jogos de hoje»: a linha game_state_* guarda o último dia jogado, que pode não ser hoje (UTC)
export function jogoDeHoje(linha, sufixo, agora = new Date()) {
  const eDeHoje = String(linha?.[`ultimo_jogo_${sufixo}`] ?? '').slice(0, 10) === hojeUTC(agora);
  const valor = (nome) => (eDeHoje ? linha[`${nome}_${sufixo}`] ?? '--' : '--');
  return { sufixo, pontos: valor('pontos'), tentativas: valor('tentativas') };
}
