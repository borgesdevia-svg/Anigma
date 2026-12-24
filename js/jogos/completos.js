// completos.js — nos cartões dos jogos (página inicial e «Outros jogos»), marca os que já terminaram
// hoje: foto acinzentada, «Completo» e um botão «Treinar».
// Só lê: a cópia deste browser primeiro (logo, sem esperar pela rede) e depois a linha da conta.
// A decisão é a mesma do motor.js (progresso.js); testada em tests/completos.test.js.

import { supabaseClient } from '../core/supabase.js';
import { CHAVE_SESSAO } from '../core/config.js';
import { JOGOS, enderecoTreino } from './jogos.js';
import { hojeUTC } from './regras.js';
import { chaveDaCopia, comPrazo, copiaDoDia, fundirProgresso, lerLinha, situacaoDaLinha, uidGuardado } from './progresso.js';

const PRAZO = 8000;
const RELER = 30000; // ao voltar ao separador, a conta só se relê passado este tempo

// linha: a da conta (null ou undefined se não há ou não se leu); copia: o texto do localStorage.
// premio: terminou mas ainda há recompensas por receber.
export function desfechoDeHoje(jogo, { linha, copia }, hoje = hojeUTC()) {
  const situacao = linha ? situacaoDaLinha(linha[`ultimo_jogo_${jogo.sufixo}`], hoje) : 'sem-data';
  // A conta já vai no dia seguinte: este aparelho ficou para trás e «hoje» não é este
  if (situacao === 'adiante') return { completo: false, premio: false };
  const daConta = situacao === 'hoje' ? lerLinha(linha, jogo) : null;
  const { gravado } = fundirProgresso(daConta, copiaDoDia(copia, hoje));
  const completo = !!gravado?.jogoTerminado;
  return { completo, premio: completo && !gravado.claimFeito && gravado.diamantesPendentes > 0 };
}

function marcar(cartao, jogo, { completo, premio }) {
  const retrato = `${completo}-${premio}`;
  if (cartao.dataset.desfecho === retrato) return; // não mexer: o botão pode ter o foco
  cartao.dataset.desfecho = retrato;
  cartao.classList.toggle('completo', completo);

  const estado = cartao.querySelector('.badge-estado');
  estado.classList.toggle('on', !completo);
  estado.classList.toggle('feito', completo);
  estado.textContent = completo ? 'Completo' : 'Disponível';

  cartao.querySelector('.anime-premio')?.remove();
  if (premio) {
    const aviso = document.createElement('span');
    aviso.className = 'anime-premio';
    aviso.textContent = 'Prémio à espera';
    estado.after(aviso);
  }

  // Ao lado da ligação do cartão, nunca dentro dela
  const botao = cartao.querySelector('.btn-treinar');
  if (!completo) botao?.remove();
  else if (!botao) {
    const treinar = document.createElement('a');
    treinar.className = 'btn-treinar';
    treinar.setAttribute('href', enderecoTreino(jogo));
    treinar.setAttribute('aria-label', `Treinar ${jogo.nome}`);
    treinar.textContent = 'Treinar';
    cartao.appendChild(treinar);
  }
}

const lerGuardado = (chave) => { try { return localStorage.getItem(chave); } catch { return null; } };
const contaAtual = () => uidGuardado(lerGuardado(CHAVE_SESSAO));

export function iniciarCartoes() {
  const cartoes = [...document.querySelectorAll('.anime-card[data-cartao]')].filter((c) => JOGOS[c.dataset.cartao]);
  if (!cartoes.length) return;

  let uid = contaAtual();
  let linhas = {};       // jogo → linha da conta «uid»
  let lidoEm = -Infinity;

  function desenhar() {
    const agora = contaAtual();
    if (agora !== uid) { uid = agora; linhas = {}; lidoEm = -Infinity; } // nada de uma conta passa para outra
    const hoje = hojeUTC();
    for (const c of cartoes) {
      const jogo = JOGOS[c.dataset.cartao];
      marcar(c, jogo, desfechoDeHoje(jogo, { linha: linhas[jogo.id], copia: lerGuardado(chaveDaCopia(jogo.chaveLocal, uid)) }, hoje));
    }
  }

  // Se a leitura falhar, fica o que já se sabia (a cópia local ou o cartão normal)
  async function lerConta() {
    const dono = uid;
    if (!dono || Date.now() - lidoEm < RELER) return;
    lidoEm = Date.now();
    await Promise.all(cartoes.map(async (c) => {
      const jogo = JOGOS[c.dataset.cartao];
      try {
        const { data, error } = await comPrazo((sinal) => supabaseClient.from(jogo.tabela).select('*')
          .eq('user_id', dono).abortSignal(sinal).maybeSingle(), PRAZO);
        if (error) throw error;
        if (contaAtual() !== dono || uid !== dono) return; // a conta mudou com o pedido a caminho
        linhas[jogo.id] = data;
        desenhar();
      } catch (e) { console.warn(`[cartões] ${jogo.id}: estado de hoje por ler.`, e?.message || e); }
    }));
  }

  const atualizar = () => { desenhar(); return lerConta(); };

  atualizar();
  supabaseClient.auth.onAuthStateChange(() => { if (contaAtual() !== uid) setTimeout(atualizar, 0); });
  // Voltar atrás, voltar ao separador, ou outro separador que gravou ou saiu da conta
  window.addEventListener('pageshow', (e) => { if (e.persisted) atualizar(); });
  window.addEventListener('storage', atualizar);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') atualizar(); });
  // Meia-noite UTC: o desafio de hoje passou a ser o de ontem
  let dia = hojeUTC();
  setInterval(() => { if (hojeUTC() !== dia) { dia = hojeUTC(); atualizar(); } }, 1000);
}
