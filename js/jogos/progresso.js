// progresso.js — regras do progresso do dia: mudança de dia, cópia local, fusão com a conta,
// gravação com novas tentativas, recompensas de convidado e saldo do cabeçalho quando a leitura
// falha. Sem DOM nem rede (quem grava é quem chama): usadas por motor.js e auth.js, testadas em
// tests/progresso.test.js.

import { hojeUTC, CARACTERISTICAS, CUSTO_TENTATIVA, MAX_TENTATIVAS } from './regras.js';

export const diaMudou = (diaCarregado, agora = new Date()) => hojeUTC(agora) !== diaCarregado;

// O que o dia escrito na linha da conta quer dizer, face ao dia em que o jogo carregou:
// 'hoje'; 'anterior' (começa-se do zero); 'adiante' (só um dia à frente: este aparelho ou este
// separador ficou para trás); 'sem-data' (vazia); 'futuro' (mais de um dia à frente: ou a escreveu
// um relógio adiantado, ou é este que está atrasado. Não fecha o jogo, mas também não se escreve
// por cima só por abrir a página).
export function situacaoDaLinha(dia, hoje) {
  if (!dia) return 'sem-data';
  if (dia === hoje) return 'hoje';
  if (dia < hoje) return 'anterior';
  const amanha = hojeUTC(new Date(Date.parse(`${hoje}T00:00:00Z`) + 86400000));
  return dia > amanha ? 'futuro' : 'adiante';
}

// A linha game_state_* da conta, no formato da cópia local. palpites_<sufixo> guarda um objeto JSON
// com palpites, dicas e bónus; as gravações antigas (só a lista de palpites) continuam a ser lidas.
export function lerLinha(linha, { sufixo, pontosIniciais }) {
  let extra = {};
  try {
    const bruto = linha[`palpites_${sufixo}`];
    const lido = typeof bruto === 'string' ? JSON.parse(bruto || '[]') : (bruto || []);
    extra = Array.isArray(lido) ? { palpites: lido } : lido;
  } catch (e) { console.warn('[progresso] Palpites guardados ilegíveis:', e); }
  return {
    ...extra,
    pontos:        linha[`pontos_${sufixo}`] ?? pontosIniciais,
    tentativas:    linha[`tentativas_${sufixo}`] ?? undefined,
    jogoTerminado: linha[`jogo_terminado_${sufixo}`] ?? false,
    claimFeito:    linha[`claim_feito_${sufixo}`] ?? false,
  };
}

function lerJson(texto) {
  try { return JSON.parse(texto || 'null'); } catch (e) { return null; }
}

// Onde fica a cópia: cada conta tem a sua, e o convidado outra
export const chaveDaCopia = (base, uid) => base + (uid ? '_' + uid : '');

// Cópia deste dispositivo (texto do localStorage): só vale se for do dia pedido
export function copiaDoDia(texto, dia) {
  const g = lerJson(texto);
  return g && typeof g === 'object' && g.data === dia ? g : null;
}

// Conta da sessão que o supabase-js guardou neste browser (para quando não se consegue confirmar)
export const uidGuardado = (textoSessao) => lerJson(textoSessao)?.user?.id || null;

const nomes = (g) => (g?.palpites || []).map((x) => (typeof x === 'string' ? x : x?.nome)).filter(Boolean);

// Junta o que a conta tem com a cópia deste dispositivo, ambos da mesma conta e do mesmo dia.
// servidor = null: a linha da conta ainda é de um dia anterior.
// Manda a conta, a não ser que a cópia tenha mais palpites (uma gravação que falhou) e o jogo da
// conta esteja por acabar e por receber. porGravar: a conta tem de ser atualizada.
export function fundirProgresso(servidor, copia) {
  if (!servidor) return { gravado: copia || null, porGravar: true };
  if (!copia) return { gravado: servidor, porGravar: false };

  const daConta = nomes(servidor), daqui = nomes(copia);
  const dicas = [...new Set([...(servidor.dicas || []), ...(copia.dicas || [])])];
  const dicasNovas = dicas.length > (servidor.dicas || []).length;
  const fechado = !!(servidor.jogoTerminado || servidor.claimFeito);
  if (!fechado && daqui.length > daConta.length) return { gravado: { ...copia, dicas }, porGravar: true };

  // Os mesmos palpites: se aqui já se recebeu, não se volta a oferecer
  const mesmos = daqui.length === daConta.length && daqui.every((n, i) => n === daConta[i]);
  const recebidoAqui = mesmos && !!copia.claimFeito && !servidor.claimFeito;
  return {
    gravado: { ...servidor, dicas, claimFeito: !!servidor.claimFeito || recebidoAqui },
    porGravar: dicasNovas || recebidoAqui,
  };
}

const iguais = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const mesmoEstado = (a, b) => iguais(nomes(a), nomes(b)) && iguais([...(a.dicas || [])].sort(), [...(b.dicas || [])].sort()) &&
  !!a.jogoTerminado === !!b.jogoTerminado && !!a.claimFeito === !!b.claimFeito;

// Outro separador pode ter avançado: junta o que está guardado com o que este separador tem (mesmo
// dia e mesma conta). Um jogo acabado ou recebido manda; a meio, juntam-se os palpites dos dois.
// mudou: este separador tem de mostrar outra coisa; porGravar: o guardado tem de ser atualizado.
export function juntarSeparadores(guardado, aqui, { segredo, pontosIniciais }) {
  const dicas = [...new Set([...(guardado.dicas || []), ...(aqui.dicas || [])])];
  const fechado = (g) => !!(g.jogoTerminado || g.claimFeito);
  const antes = nomes(guardado), daqui = nomes(aqui);
  let gravado;
  if (fechado(guardado)) gravado = { ...guardado, dicas, claimFeito: !!(guardado.claimFeito || aqui.claimFeito) };
  else if (fechado(aqui) || antes.every((n) => daqui.includes(n))) gravado = { ...aqui, dicas };
  else {
    const palpites = [...antes, ...daqui.filter((n) => !antes.includes(n))].slice(0, MAX_TENTATIVAS);
    gravado = {
      palpites, dicas, tentativas: palpites.length, claimFeito: false,
      pontos: Math.max(0, pontosIniciais - CUSTO_TENTATIVA * palpites.filter((n) => n !== segredo).length),
      jogoTerminado: palpites.includes(segredo) || palpites.length >= MAX_TENTATIVAS,
    };
  }
  return { gravado, mudou: !mesmoEstado(gravado, aqui), porGravar: !mesmoEstado(gravado, guardado) };
}

// Palpite errado com as seis características todas certas: há personagens iguais nas listas
export const palpiteGemeo = (r) => r.nome !== 'correct' && CARACTERISTICAS.every((k) => r[k] === 'correct');

// Corre um pedido com prazo: ao fim de «ms» é abortado e a promessa falha.
export function comPrazo(pedir, ms) {
  const corte = new AbortController();
  let relogio;
  const prazo = new Promise((_, falhar) => {
    relogio = setTimeout(() => { corte.abort(); falhar(new Error('Prazo esgotado.')); }, ms);
  });
  return Promise.race([Promise.resolve().then(() => pedir(corte.signal)), prazo]).finally(() => clearTimeout(relogio));
}

export const ESPERAS_GRAVACAO = [5000, 15000, 30000, 60000];

// Uma gravação de cada vez (nunca chegam fora de ordem) e, se falhar, novas tentativas com calma.
// gravar() lê o estado atual e devolve 'ok', 'falhou' ou 'parar' (já não se deve gravar).
export function criarGravador({ gravar, aoFalhar, aoRecuperar, esperas = ESPERAS_GRAVACAO, agendar = (f, ms) => setTimeout(f, ms), cancelar = (t) => clearTimeout(t) }) {
  let emCurso = null, outraVez = false, relogio = null, falhas = 0;

  async function correr() {
    let r;
    try {
      do {
        outraVez = false;
        try { r = await gravar(); } catch (e) { r = 'falhou'; }
      } while (outraVez && r !== 'parar');
      if (r === 'falhou') {
        falhas++;
        relogio = agendar(guardar, esperas[Math.min(falhas, esperas.length) - 1]);
        aoFalhar?.();
      } else {
        if (falhas && r === 'ok') aoRecuperar?.();
        falhas = 0;
      }
      return r;
    } finally {
      emCurso = null;
    }
  }

  function guardar() {
    if (relogio !== null) { cancelar(relogio); relogio = null; }
    if (emCurso) { outraVez = true; return emCurso; }
    emCurso = correr();
    return emCurso;
  }

  return { guardar, falhou: () => falhas > 0 };
}

// ── Saldo do cabeçalho ────────────────────────────────────
// Um erro a ler não é um zero. stats: a linha de profile_stats (null se não veio); falhou: houve um
// erro na leitura; conta: o que está na cache do cabeçalho. Na falha fica o último valor guardado
// da mesma conta, ou «—», e não se grava nada.
export function saldoDoCabecalho({ stats, falhou, conta, uid }) {
  if (stats || !falhou) {
    return { pontos: Math.max(0, Number(stats?.pontos_totais) || 0), diamantes: Number(stats?.diamantes) || 0, gravar: true };
  }
  const guardada = conta && conta.uid === uid ? conta : null;
  return { pontos: guardada?.pontos ?? '—', diamantes: guardada?.diamantes ?? '—', gravar: false };
}

// ── Recompensas de convidado ──────────────────────────────
// Os limites são do servidor (anigma_reclamar_jogo, jogo 'convidado'): aqui só se explicam.
export const CHAVE_PENDENTES = 'anigma_pending_rewards';
export const CONVIDADO = { diamantes: 58, pontos: 300, horas: 24 };

const inteiro = (v) => Math.max(0, Math.floor(Number(v) || 0));

// O que está por entregar, ou null se não houver nada
export function lerPendentes(texto) {
  const g = lerJson(texto);
  const total = { diamantes: inteiro(g?.diamantes), pontos: inteiro(g?.pontos) };
  return total.diamantes || total.pontos ? total : null;
}

export function somarPendentes(texto, diamantes, pontos) {
  const antes = lerPendentes(texto);
  return { diamantes: inteiro(antes?.diamantes) + inteiro(diamantes), pontos: inteiro(antes?.pontos) + inteiro(pontos) };
}

const moedas = (t) => `💎 ${t.diamantes} · ⭐ ${t.pontos}`;
const passaDoMaximo = (t) => t.diamantes > CONVIDADO.diamantes || t.pontos > CONVIDADO.pontos;
const MAXIMO = `no máximo 💎 ${CONVIDADO.diamantes} e ⭐ ${CONVIDADO.pontos}`;

// Texto do jogo depois de o convidado guardar as recompensas
export function textoGuardadas(total) {
  return `Guardado neste browser: ${moedas(total)}. Só uma conta nova os recebe: cria-a e entra nas primeiras ${CONVIDADO.horas} horas. ` +
    `Cada conta recebe uma só vez, ${MAXIMO}.` + (passaDoMaximo(total) ? ' O que passar do máximo não é entregue.' : '');
}

// O que fazer com a resposta do servidor à entrega. apagar: só quando a resposta é definitiva
// (recebido, AN001 ou AN008); numa falha de rede ou do servidor, ficam guardadas.
export function desfechoPendentes(rpc, pedidas) {
  if (rpc.ok) {
    const d = rpc.data?.diamantes_ganhos ?? pedidas.diamantes;
    const p = rpc.data?.pontos_ganhos ?? pedidas.pontos;
    const cortado = d < pedidas.diamantes || p < pedidas.pontos;
    return {
      apagar: true,
      tipo: cortado ? 'aviso' : 'ok',
      aviso: `Recompensas adicionadas!\n\n💎 +${d}\n⭐ +${p}` +
        (cortado ? `\n\nSem conta juntaste ${moedas(pedidas)}, mas cada conta recebe ${MAXIMO}.` : ''),
    };
  }
  const codigo = rpc.error?.code;
  if (codigo === 'AN001') {
    return {
      apagar: true, tipo: 'aviso',
      aviso: `O que ganhaste sem conta (${moedas(pedidas)}) não foi somado: esta conta já recebeu recompensas de convidado, e só há uma entrega por conta.`,
    };
  }
  if (codigo === 'AN008') {
    return {
      apagar: true, tipo: 'aviso',
      aviso: `O que ganhaste sem conta (${moedas(pedidas)}) não foi entregue: só vai para contas novas, nas primeiras ${CONVIDADO.horas} horas depois de criadas.`,
    };
  }
  return {
    apagar: false, tipo: 'aviso',
    aviso: `Ainda não foi possível entregar o que ganhaste sem conta (${moedas(pedidas)}). Continua guardado neste browser e voltamos a tentar. ` +
      `Só conta nas primeiras ${CONVIDADO.horas} horas da conta.`,
  };
}
