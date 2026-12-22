// escolha.js — quais as candidatas que contam como fotos. Usado pela página e pelo verificador
// (Node), para os dois contarem da mesma maneira. Sem DOM.
const LADO_MINIMO = 120;
const PROPORCAO_MAXIMA = 3.5; // mais do que isto é uma faixa, não um retrato

export const ladoServe = ({ largura, altura }) => Math.min(largura, altura) >= LADO_MINIMO;

export function tamanhoServe({ largura, altura }) {
  if (!largura || !altura) return true; // a fonte não diz: confirma-se depois de carregar a imagem
  return ladoServe({ largura, altura }) && Math.max(largura, altura) / Math.min(largura, altura) <= PROPORCAO_MAXIMA;
}

// O endereço, só se for http(s): os links vêm das APIs e não podem trazer javascript: nem data:
export function ligacaoSegura(endereco) {
  if (typeof endereco !== 'string' || !URL.canParse(endereco)) return null;
  const u = new URL(endereco);
  return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
}

export async function impressaoDe(bytes) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// No máximo n tarefas ao mesmo tempo: comVagas(4) devolve uma função que recebe a tarefa
export function comVagas(n) {
  let ativas = 0;
  const espera = [];
  const seguir = () => {
    while (ativas < n && espera.length) {
      ativas++;
      espera.shift()();
    }
  };
  return (tarefa) =>
    new Promise((resolver, rejeitar) => {
      espera.push(() =>
        Promise.resolve()
          .then(tarefa)
          .then(resolver, rejeitar)
          .finally(() => {
            ativas--;
            seguir();
          })
      );
      seguir();
    });
}

// Percorre as candidatas pela ordem dada até ter «quantidade» fotos diferentes e com tamanho válido.
// Por cada repetida, pequena ou que não carregue, entra a candidata seguinte.
//   carregar(o) → { hash, largura, altura, … } ou erro
//   vistas: impressões já no ecrã; continua(): false interrompe (devolve null)
//   aoPedir(lote) e aoDecidir(o, motivo, lida): para a página desenhar; motivo null = aceite
export async function selecionar({
  candidatas,
  quantidade,
  carregar,
  vistas = new Set(),
  serve = tamanhoServe,
  continua = () => true,
  aoPedir = () => {},
  aoDecidir = () => {},
}) {
  const fotos = [];
  const erros = [];
  let repetidas = 0;
  let pequenas = 0;
  let i = 0;
  while (fotos.length < quantidade && i < candidatas.length) {
    const lote = candidatas.slice(i, i + quantidade - fotos.length);
    i += lote.length;
    aoPedir(lote);
    const promessas = lote.map((o) =>
      carregar(o).then(
        (lida) => ({ lida }),
        (erro) => ({ erro })
      )
    );
    for (const [k, o] of lote.entries()) {
      const { lida, erro } = await promessas[k];
      if (!continua()) return null;
      let motivo = null;
      if (erro) {
        motivo = 'erro';
        erros.push({ candidata: o, mensagem: erro.message });
      } else if (vistas.has(lida.hash)) {
        motivo = 'repetida';
        repetidas++;
      } else if (!serve(lida)) {
        motivo = 'pequena';
        pequenas++;
      } else {
        vistas.add(lida.hash);
        fotos.push(o);
      }
      aoDecidir(o, motivo, lida);
    }
  }
  return { pedidas: quantidade, fotos, repetidas, pequenas, erros };
}
