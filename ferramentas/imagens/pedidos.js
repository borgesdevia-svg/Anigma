// pedidos.js — pedidos JSON às APIs, com uma fila por API, espera e nova tentativa.
import { setTimeout as dormir } from 'node:timers/promises';

// Genérico de propósito: não leva nome, e-mail nem projeto de ninguém
export const AGENTE = 'Mozilla/5.0 (compatible; image-picker/1.0)';

// Milissegundos entre pedidos à mesma API. AniList: o limite normal é 90/min, mas pode baixar para
// 30/min. Tenrai: 120/min e 4/s, um pedido de cada vez. Wallhaven: 45/min.
// Safebooru: não diz um número, só pede que não se sobrecarregue.
const INTERVALOS = { anilist: 2100, tenrai: 550, kitsu: 500, fandom: 350, anime: 500, wallhaven: 1400, safebooru: 1000 };
const TENTATIVAS = 3;
const ESPERA_MAXIMA = 65_000;

export class ErroFonte extends Error {}

// Quanto esperar antes de tentar outra vez: o que a API pedir (Retry-After) ou 2 s, 4 s…
function esperaPedida(resposta, tentativa) {
  const cabecalho = resposta?.headers.get('retry-after');
  if (cabecalho) {
    const segundos = Number(cabecalho);
    const ms = Number.isFinite(segundos) ? segundos * 1000 : Date.parse(cabecalho) - Date.now();
    if (Number.isFinite(ms)) return Math.max(1000, ms);
  }
  return 2000 * 2 ** tentativa;
}

export function criarPedidor({
  fetch = globalThis.fetch,
  intervalos = INTERVALOS,
  esperar = (ms, sinal) => dormir(ms, undefined, { signal: sinal }),
  prazoPedido = 20_000,
} = {}) {
  const filas = new Map(); // api → { fim, livre: hora a partir da qual se pode pedir }
  const cache = new Map();

  function naFila(api, tarefa) {
    const fila = filas.get(api) ?? { fim: Promise.resolve(), livre: 0 };
    filas.set(api, fila);
    const vez = fila.fim.then(() => tarefa(fila));
    fila.fim = vez.catch(() => {});
    return vez;
  }

  async function tentar(fila, api, url, { corpo, sinal, aceitar = 'application/json', vazio = false }) {
    let ultimo;
    for (let t = 0; t < TENTATIVAS; t++) {
      sinal?.throwIfAborted();
      const falta = fila.livre - Date.now();
      if (falta > 0) await esperar(falta, sinal);
      fila.livre = Date.now() + (intervalos[api] ?? 500);

      let resposta;
      try {
        const limite = AbortSignal.timeout(prazoPedido);
        resposta = await fetch(url, {
          method: corpo ? 'POST' : 'GET',
          headers: { 'User-Agent': AGENTE, Accept: aceitar, ...(corpo && { 'Content-Type': 'application/json' }) },
          body: corpo ? JSON.stringify(corpo) : undefined,
          signal: sinal ? AbortSignal.any([sinal, limite]) : limite,
        });
        if (resposta.ok && !vazio) return await resposta.json();
        if (resposta.ok) {
          const texto = await resposta.text();
          return texto.trim() ? JSON.parse(texto) : null;
        }
      } catch (erro) {
        sinal?.throwIfAborted();
        if (erro instanceof SyntaxError) throw new ErroFonte('a resposta não é JSON');
        ultimo = new ErroFonte(erro.name === 'TimeoutError' ? 'não respondeu a tempo' : `sem ligação (${erro.cause?.code ?? erro.message})`);
        fila.livre = Date.now() + esperaPedida(null, t);
        continue;
      }
      await resposta.body?.cancel();
      if (resposta.status === 404) return null;
      ultimo = new ErroFonte(resposta.status === 429 ? 'limite de pedidos atingido (429)' : `respondeu ${resposta.status}`);
      if (resposta.status !== 429 && resposta.status < 500) break;
      const espera = esperaPedida(resposta, t);
      fila.livre = Date.now() + Math.min(espera, ESPERA_MAXIMA);
      if (espera > ESPERA_MAXIMA) break;
    }
    throw ultimo;
  }

  // Devolve o JSON, ou null num 404 (com «vazio», também se o corpo vier vazio). As respostas boas ficam em memória enquanto o programa correr:
  // mudar só a quantidade não repete pedidos.
  return async function pedirJson(api, url, { corpo, sinal, aceitar, vazio } = {}) {
    const chave = `${url} ${corpo ? JSON.stringify(corpo) : ''}`;
    if (cache.has(chave)) return cache.get(chave);
    const dados = await naFila(api, (fila) => tentar(fila, api, url, { corpo, sinal, aceitar, vazio }));
    if (cache.size > 2000) cache.clear();
    // Um corpo com «errors» (GraphQL) pode ser passageiro: não se guarda
    if (!dados?.errors && !dados?.error) cache.set(chave, dados);
    return dados;
  };
}
