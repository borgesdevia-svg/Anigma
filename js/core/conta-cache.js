// conta-cache.js — cache local do que o cabeçalho mostra da conta (nome, avatar, pontos, diamantes).
// Só apresentação: serve para a sidebar abrir já preenchida (pre-pintura.js) enquanto o auth.js
// confirma os valores no servidor. Nunca decide acessos, e não guarda e-mail nem tokens.
// O «uid» diz de quem é a cache: se não for o da sessão atual, não é mostrada.
// Limpa-se ao sair e quando não há sessão; ao mudar de conta é substituída.

import { CHAVE_CONTA, CHAVE_SESSAO } from './config.js';

export function guardarConta(conta) {
  try { localStorage.setItem(CHAVE_CONTA, JSON.stringify(conta)); } catch { /* sem armazenamento: a página seguinte espera pelo servidor */ }
  document.documentElement.classList.add('com-sessao');
}

// Muda só alguns campos, se já houver cache e for da conta com sessão: os valores de uma conta nunca
// entram na cache de outra. null e undefined não mexem no que lá está.
export function atualizarConta(campos) {
  try {
    const conta = JSON.parse(localStorage.getItem(CHAVE_CONTA) || 'null');
    const uid = JSON.parse(localStorage.getItem(CHAVE_SESSAO) || 'null')?.user?.id;
    if (!conta || !uid || conta.uid !== uid) return;
    for (const [k, v] of Object.entries(campos)) if (v !== null && v !== undefined) conta[k] = v;
    localStorage.setItem(CHAVE_CONTA, JSON.stringify(conta));
  } catch { /* cache estragada: é refeita no próximo carregamento */ }
}

export function limparConta() {
  try { localStorage.removeItem(CHAVE_CONTA); } catch { /* nada a limpar */ }
  document.documentElement.classList.remove('com-sessao');
}
