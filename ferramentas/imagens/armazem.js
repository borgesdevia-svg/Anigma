// armazem.js — grava e apaga as fotos (public/imagens/personagens/) e o mapa das escolhidas
// (js/jogos/dados/imagens.js). Só recebe jogos e personagens já confirmados no catálogo.
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as dormir } from 'node:timers/promises';
import path from 'node:path';

export const MAX_WEBP = 4 * 1024 * 1024;
export const LADO_MAXIMO = 4096;
const URL_PUBLICO = '/imagens/personagens';

export class ErroPedido extends Error {
  constructor(mensagem, estado = 400, opcoes) {
    super(mensagem, opcoes);
    this.estado = estado;
  }
}

// Confirma os bytes (não o nome nem o content-type) e devolve as dimensões, ou null se não for WebP
export function lerWebp(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  if (b.readUInt32LE(4) + 8 !== b.length) return null; // cortado ou com dados a mais
  if (b.readUInt32LE(16) + 20 > b.length) return null;
  switch (b.toString('latin1', 12, 16)) {
    case 'VP8 ':
      if (b.readUIntBE(23, 3) !== 0x9d012a) return null;
      return { largura: b.readUInt16LE(26) & 0x3fff, altura: b.readUInt16LE(28) & 0x3fff };
    case 'VP8L': {
      if (b[20] !== 0x2f) return null;
      const n = b.readUInt32LE(21);
      return { largura: (n & 0x3fff) + 1, altura: ((n >>> 14) & 0x3fff) + 1 };
    }
    case 'VP8X':
      return { largura: b.readUIntLE(24, 3) + 1, altura: b.readUIntLE(27, 3) + 1 };
    default:
      return null;
  }
}

// Escreve ao lado e troca o nome: quem lê vê sempre o ficheiro antigo ou o novo, nunca metade
export async function escreverAtomico(ficheiro, conteudo) {
  await mkdir(path.dirname(ficheiro), { recursive: true });
  const temporario = `${ficheiro}.${process.pid}.tmp`;
  try {
    await writeFile(temporario, conteudo);
    for (let t = 0; ; t++) {
      try {
        await rename(temporario, ficheiro);
        return;
      } catch (erro) {
        // No Windows, o antivírus ou o Vite podem ter o ficheiro aberto por um instante
        if (t >= 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(erro.code)) throw erro;
        await dormir(50 * (t + 1));
      }
    }
  } catch (erro) {
    await rm(temporario, { force: true });
    throw erro;
  }
}

const CABECALHO = `// imagens.js — GERADO por «npm run imagens» (ferramentas/imagens): não editar à mão.
// A foto de cada personagem no jogo: jogo → nome → caminho público. Quem não está aqui fica com as iniciais.
export default `;

// Pela ordem dos jogos e das personagens; o que já não existir nos jogos fica no fim, sem se perder
export function escreverMapa(mapa, catalogo) {
  const ordenar = (objeto, ordem) => {
    const chaves = [
      ...ordem.filter((k) => Object.hasOwn(objeto, k)),
      ...Object.keys(objeto)
        .filter((k) => !ordem.includes(k))
        .sort(),
    ];
    return chaves.map((k) => [k, objeto[k]]);
  };
  const jogos = ordenar(
    mapa,
    catalogo.map((j) => j.id)
  ).map(([id, fotos]) => {
    const nomes = catalogo.find((j) => j.id === id)?.personagens.map((p) => p.nome) ?? [];
    return [id, Object.fromEntries(ordenar(fotos, nomes))];
  });
  return `${CABECALHO}${JSON.stringify(Object.fromEntries(jogos.filter(([, f]) => Object.keys(f).length)), null, 2)};\n`;
}

export function lerMapa(texto) {
  const json = texto.match(/export default\s*(\{[\s\S]*\})\s*;?\s*$/)?.[1];
  try {
    return JSON.parse(json);
  } catch {
    throw new ErroPedido('O mapa das imagens foi alterado à mão e não o consigo ler. Corrige-o ou apaga-o antes de continuar.', 500);
  }
}

// As escritas correm uma de cada vez: criarFila() devolve a função que recebe cada tarefa
export function criarFila() {
  let fila = Promise.resolve();
  return (tarefa) => {
    const vez = fila.then(tarefa);
    fila = vez.catch(() => {});
    return vez;
  };
}

export async function mapaOuVazio(ficheiro) {
  try {
    return lerMapa(await readFile(ficheiro, 'utf8'));
  } catch (erro) {
    if (erro.code === 'ENOENT') return {};
    throw erro;
  }
}

export async function listarPasta(pasta) {
  try {
    return await readdir(pasta);
  } catch (erro) {
    if (erro.code === 'ENOENT') return [];
    throw erro;
  }
}

export const existe = (ficheiro) =>
  stat(ficheiro).then(
    (s) => s.isFile(),
    () => false
  );

export const impressao = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 10);

export function criarArmazem({ pasta, mapa: ficheiroMapa }) {
  const emFila = criarFila();
  const mapaAtual = () => mapaOuVazio(ficheiroMapa);

  // O nome tem de ser exatamente <slug>-<hash>.webp: não há caminhos, e «cell» não apanha «cell-max»
  const eDela = (personagem, ficheiro) => {
    const prefixo = `${personagem.slug}-`;
    return typeof ficheiro === 'string' && ficheiro.startsWith(prefixo) && /^[0-9a-f]{10}\.webp$/.test(ficheiro.slice(prefixo.length));
  };

  function caminho(jogo, personagem, ficheiro) {
    if (!eDela(personagem, ficheiro)) throw new ErroPedido('Esse ficheiro não é desta personagem.');
    const destino = path.resolve(pasta, jogo.id, ficheiro);
    if (!destino.startsWith(path.resolve(pasta) + path.sep)) throw new ErroPedido('Caminho fora da pasta das imagens.');
    return destino;
  }

  const publico = (jogo, ficheiro) => `${URL_PUBLICO}/${jogo.id}/${ficheiro}`;

  const listar = (jogo) => listarPasta(path.join(pasta, jogo.id));

  async function marcar(jogo, personagem, ficheiro, catalogo) {
    const mapa = await mapaAtual();
    const fotos = { ...mapa[jogo.id] };
    if (ficheiro) fotos[personagem.nome] = publico(jogo, ficheiro);
    else delete fotos[personagem.nome];
    await escreverAtomico(ficheiroMapa, escreverMapa({ ...mapa, [jogo.id]: fotos }, catalogo));
  }

  return {
    // nome → { guardadas: [ficheiro], escolhida: ficheiro | null }
    async estado(jogo) {
      const [ficheiros, mapa] = await Promise.all([listar(jogo), mapaAtual()]);
      return new Map(
        jogo.personagens.map((p) => {
          const guardadas = ficheiros.filter((f) => eDela(p, f)).sort();
          const escolhida = mapa[jogo.id]?.[p.nome]?.split('/').pop() ?? null;
          return [p.nome, { guardadas, escolhida }];
        })
      );
    },

    // seVazia: passa a ser a foto do jogo se a personagem ainda não tiver nenhuma
    guardar: (jogo, personagem, bytes, { seVazia = false, catalogo }) =>
      emFila(async () => {
        if (bytes.length > MAX_WEBP) throw new ErroPedido('A imagem é grande demais.', 413);
        const medida = lerWebp(bytes);
        if (!medida) throw new ErroPedido('O ficheiro não é um WebP válido.', 415);
        if (!medida.largura || !medida.altura || Math.max(medida.largura, medida.altura) > LADO_MAXIMO)
          throw new ErroPedido('A imagem tem dimensões fora do limite.');
        const ficheiro = `${personagem.slug}-${impressao(bytes)}.webp`;
        await escreverAtomico(caminho(jogo, personagem, ficheiro), bytes);
        if (seVazia && !(await mapaAtual())[jogo.id]?.[personagem.nome]) await marcar(jogo, personagem, ficheiro, catalogo);
        return ficheiro;
      }),

    // ficheiro null: a personagem volta às iniciais
    escolher: (jogo, personagem, ficheiro, { catalogo }) =>
      emFila(async () => {
        if (ficheiro !== null && !(await existe(caminho(jogo, personagem, ficheiro)))) throw new ErroPedido('Essa foto já não existe.', 404);
        await marcar(jogo, personagem, ficheiro, catalogo);
      }),

    apagar: (jogo, personagem, ficheiro, { catalogo }) =>
      emFila(async () => {
        const destino = caminho(jogo, personagem, ficheiro);
        if (!(await existe(destino))) throw new ErroPedido('Essa foto já não existe.', 404);
        // Primeiro o mapa: se algo falhar a meio, o jogo nunca aponta para um ficheiro apagado
        if ((await mapaAtual())[jogo.id]?.[personagem.nome] === publico(jogo, ficheiro)) await marcar(jogo, personagem, null, catalogo);
        await rm(destino);
      }),

    ler: (jogo, personagem, ficheiro) => readFile(caminho(jogo, personagem, ficheiro)),
  };
}
