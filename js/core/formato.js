// formato.js — regras pequenas do que se mostra (sem DOM nem rede; testadas em tests/formato.test.js).

import { hojeUTC } from '../jogos/regras.js';

export const unidadeDias = (n) => (Number(n) === 1 ? 'dia' : 'dias');

// Nível do passe como se mostra: entre 1 e o total, com a percentagem e o texto da barra
export function passeProgresso(valor, total) {
  const nivel = Math.max(1, Math.min(total, Math.floor(Number(valor) || 1)));
  return { nivel, pct: Math.round((nivel / total) * 100), texto: `${nivel} / ${total} níveis` };
}

// Streak que se mostra: a mesma regra do SQL 18. Parado (último dia antes de ontem, em UTC, ou
// nunca) conta 0; o valor guardado no servidor não se mexe.
export function streakAtivo(dias, ultimoDia, agora = new Date()) {
  const ontem = hojeUTC(new Date(agora.getTime() - 86400000));
  return String(ultimoDia ?? '').slice(0, 10) >= ontem ? Number(dias) || 0 : 0;
}

// «Jogos de hoje»: a linha game_state_* guarda o último dia jogado, que pode não ser hoje (UTC)
export function jogoDeHoje(linha, sufixo, agora = new Date()) {
  const eDeHoje = String(linha?.[`ultimo_jogo_${sufixo}`] ?? '').slice(0, 10) === hojeUTC(agora);
  const valor = (nome) => (eDeHoje ? linha[`${nome}_${sufixo}`] ?? '—' : '—');
  return { sufixo, pontos: valor('pontos'), tentativas: valor('tentativas') };
}
