// procurar.js — corre as fontes em paralelo e junta os resultados de uma personagem.
import { FONTES } from './fontes.js';
import { hostPermitido } from './proxy.js';
import { ligacaoSegura, tamanhoServe } from './pagina/escolha.js';

// A mesma imagem pode vir com versões diferentes no endereço (?v=…)
export function chaveImagem(url) {
  const u = new URL(url);
  return (u.hostname + u.pathname).toLowerCase();
}

export function semRepetidos(opcoes, vistas = new Set()) {
  return opcoes.filter((o) => {
    const chave = chaveImagem(o.url);
    if (vistas.has(chave)) return false;
    vistas.add(chave);
    return true;
  });
}

// Uma de cada fonte, à vez: as primeiras não são todas da mesma
export function repartir(listas) {
  const saida = [];
  for (let i = 0; listas.some((l) => i < l.length); i++) {
    for (const lista of listas) if (i < lista.length) saida.push(lista[i]);
  }
  return saida;
}

// As listas das fontes sem endereços repetidos: cada imagem fica só na primeira fonte que a tiver
export function semRepetidosEntre(listas) {
  const vistas = new Set();
  return listas.map((l) => semRepetidos(l, vistas));
}

// Acaba quando a tarefa acabar ou o prazo passar, mesmo que a tarefa ignore o sinal
function comPrazo(tarefa, sinal) {
  let parar;
  const fim = new Promise((_, rejeitar) => {
    parar = () => rejeitar(sinal.reason);
    if (sinal.aborted) parar();
    else sinal.addEventListener('abort', parar, { once: true });
  });
  return Promise.race([tarefa, fim]).finally(() => sinal.removeEventListener('abort', parar));
}

function mensagem(erro) {
  if (erro?.name === 'TimeoutError') return 'não respondeu a tempo';
  if (erro?.name === 'AbortError') return 'pesquisa interrompida';
  return erro?.message || 'erro desconhecido';
}

// Devolve { opcoes, fontes: [{ id, nome, total, erro }] }. As opções são todas as candidatas, já
// repartidas; quem as usa fica com as que contam (selecionar, em pagina/escolha.js). Uma fonte que
// falhe fica com o erro e não estraga as outras. «ids» são as fontes ligadas (por omissão, todas);
// «mais» vai tal e qual para as fontes; «serve» diz que tamanhos interessam.
export async function procurarImagens({ serie, nomes, outros, ids, pedir, sinal, prazo = 45_000, fontes = FONTES, mais = {}, serve = tamanhoServe }) {
  const usadas = Object.entries(fontes).filter(([id]) => !ids || ids.includes(id));
  const resultados = await Promise.all(
    usadas.map(async ([id, fonte]) => {
      const tempo = AbortSignal.timeout(prazo);
      const limite = sinal ? AbortSignal.any([sinal, tempo]) : tempo;
      const pedirAqui = (api, url, opcoes) => pedir(api, url, { ...opcoes, sinal: limite });
      try {
        const brutas = await comPrazo(fonte.procurar({ ...mais, serie, nomes, outros, pedir: pedirAqui }), limite);
        const fora = brutas.filter((o) => !hostPermitido(o.url)).map((o) => (URL.canParse(o.url) ? new URL(o.url).hostname : 'endereço inválido'));
        const lista = brutas
          .filter((o) => hostPermitido(o.url) && serve(o))
          .map((o) => ({
            ...o,
            ...(o.miniatura && { miniatura: hostPermitido(o.miniatura) ? o.miniatura : undefined }),
            pagina: ligacaoSegura(o.pagina),
            fonte: id,
            fonteNome: fonte.nome,
          }));
        return { id, nome: fonte.nome, lista, erro: fora.length ? `imagens fora dos hosts permitidos: ${[...new Set(fora)].join(', ')}` : null };
      } catch (erro) {
        return { id, nome: fonte.nome, lista: [], erro: mensagem(erro) };
      }
    })
  );

  const listas = semRepetidosEntre(resultados.map((r) => r.lista));
  return {
    opcoes: repartir(listas),
    fontes: resultados.map(({ id, nome, erro }, i) => ({ id, nome, total: listas[i].length, erro })),
  };
}
