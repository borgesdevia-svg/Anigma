// escolha.js — quais as candidatas que contam como fotos. Usado pela página e pelo verificador
// (Node), para os dois contarem da mesma maneira. Sem DOM.
export const FALTA_RARIDADE = 'Falta escolher a raridade: Comum, Raro, Épico ou Lendário.'; // página e servidor

// O nome de um banner do passe: { nome } já limpo ou { erro }. Usado pela página e pelo servidor.
export const MAX_NOME_BANNER = 40;
export function lerNomeBanner(texto) {
  const nome = typeof texto === 'string' ? texto.normalize('NFC').trim() : '';
  // Cc: controlo e mudanças de linha; Zl e Zp: separadores de linha; o resto troca a direção do texto
  if (/[\p{Cc}\p{Zl}\p{Zp}\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(nome))
    return { erro: 'O nome tem de ficar numa só linha, sem caracteres escondidos.' };
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(nome)) return { erro: 'Escreve um nome para o banner.' };
  if ([...nome].length > MAX_NOME_BANNER) return { erro: `O nome só pode ter ${MAX_NOME_BANNER} letras.` };
  return { nome };
}
// Outro banner com o mesmo nome (sem contar maiúsculas), ou undefined. Só serve para avisar.
export const bannerComNome = (espacos, id, nome) =>
  espacos.find((e) => e.tipo === 'banner' && e.id !== id && e.nome.toLowerCase() === nome.trim().toLowerCase());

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
