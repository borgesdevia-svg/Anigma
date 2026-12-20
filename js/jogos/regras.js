// regras.js — regras puras dos jogos (sem DOM nem rede): personagem do dia, comparação,
// bónus de diamantes e texto de partilha. Usadas por motor.js e testadas em tests/regras.test.js.

// ── Regras ────────────────────────────────────────────────
export const CUSTO_TENTATIVA  = 2;
export const DICAS_GRATIS     = 3;
export const TENTATIVAS_DICAS = 10;
export const MAX_TENTATIVAS   = 50;

// As 6 características comparadas (o nome decide se acertou)
export const CARACTERISTICAS = ['genero', 'raca', 'afiliacao', 'altura', 'arco', 'estado'];

// ── Datas: uma só referência, UTC ─────────────────────────
export const hojeUTC = (agora = new Date()) => agora.toISOString().slice(0, 10);

// Índice do personagem do dia (muda à meia-noite UTC). Hash multiplicativo (Knuth) do dia:
// dias seguidos não dão personagens seguidos da lista.
export function indicePersonagemDoDia(total, agora = new Date()) {
  const seed = agora.getUTCFullYear() * 10000 + (agora.getUTCMonth() + 1) * 100 + agora.getUTCDate();
  return (Math.imul(seed, 2654435761) >>> 0) % total;
}

// Viva/Vivo e Morta/Morto contam como o mesmo estado
export function normalizarEstado(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s === 'viva') return 'vivo';
  if (s === 'morta') return 'morto';
  return s;
}

// ── Comparação ────────────────────────────────────────────
// p = palpite, s = secreto. 'correct' | 'close' | 'wrong' por característica.
export function comparar(p, s) {
  const dAltura = p.altura - s.altura;
  const dArco = p.primeiroArco - s.primeiroArco;
  return {
    nome:      p.nome === s.nome ? 'correct' : 'wrong',
    genero:    p.genero === s.genero ? 'correct' : 'wrong',
    raca:      p.raca === s.raca ? 'correct' : 'wrong',
    afiliacao: p.afiliacao === s.afiliacao ? 'correct' : 'wrong',
    altura:    dAltura === 0 ? 'correct' : Math.abs(dAltura) <= 10 ? 'close' : 'wrong',
    arco:      dArco === 0 ? 'correct' : Math.abs(dArco) === 1 ? 'close' : 'wrong',
    estado:    normalizarEstado(p.estado) === normalizarEstado(s.estado) ? 'correct' : 'wrong',
    dAltura, dArco,
  };
}

// ── Diamantes ─────────────────────────────────────────────
// Bónus de diamantes de um palpite (nTentativa = n.º deste palpite, a contar de 1).
// Altera o estado e: primeiroAmarelo, primeiroVerde e diamantesPendentes.
export function aplicarDiamantes(e, r, nTentativa) {
  let ganho = 0;
  const algumVerde = CARACTERISTICAS.some((k) => r[k] === 'correct');
  if (!e.primeiroAmarelo && algumVerde) { e.primeiroAmarelo = true; ganho += 10; }
  if (r.nome === 'correct' && !e.primeiroVerde) { e.primeiroVerde = true; ganho += 25 + Math.max(0, 25 - nTentativa * 2); }
  e.diamantesPendentes += ganho;
  return ganho;
}

// Refaz os bónus a partir dos palpites (gravações antigas sem os campos novos)
export function recalcularDiamantes(e, personagens) {
  e.diamantesPendentes = 0; e.primeiroAmarelo = false; e.primeiroVerde = false;
  const s = personagens[e.secretoIdx];
  e.palpitesDados.forEach((nome, i) => {
    const p = personagens.find((x) => x.nome === nome);
    if (p) aplicarDiamantes(e, comparar(p, s), i + 1);
  });
}

// ── Partilhar ─────────────────────────────────────────────
// Texto com quadrados de cores (sem revelar nomes).
// opcoes = { jogo, treino, data, link }; e = estado do jogo; personagens = lista do jogo
export function textoPartilha(e, personagens, { jogo, treino = false, data = hojeUTC(), link = '' } = {}) {
  const s = personagens[e.secretoIdx];
  const porNome = (nome) => personagens.find((x) => x.nome === nome);
  const quadrado = (c) => (c === 'correct' ? '🟩' : c === 'close' ? '🟨' : '🟥');
  const linhas = e.palpitesDados.map((nome) => {
    const r = comparar(porNome(nome), s);
    return CARACTERISTICAS.map((k) => quadrado(r[k])).join('') + (r.nome === 'correct' ? ' ✅' : '');
  });
  const n = e.tentativas;
  const ganhou = e.palpitesDados.includes(s.nome);
  const resumo = e.jogoTerminado
    ? (ganhou ? `Acertei em ${n} tentativa${n === 1 ? '' : 's'}` : `Não acertei em ${n} tentativas`)
    : `Em curso · ${n} tentativa${n === 1 ? '' : 's'}`;
  const cabeca = `ANIGMA · ${jogo} · ${treino ? 'treino' : data}`;
  return [cabeca, resumo, ...linhas, link].filter(Boolean).join('\n');
}
