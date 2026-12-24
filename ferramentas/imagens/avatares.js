// avatares.js — os avatares das caixas da loja: juntar, mudar o nome ou a raridade, trocar a imagem,
// retirar e repor. Grava as imagens em public/imagens/avatares/, a lista em
// js/features/avatares-caixas.js e o SQL que a leva ao servidor (sql-avatares.js).
// Um avatar que já existiu nunca sai da lista: fica «retirado», porque alguém o pode ter ganho.
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { AVATARES_ORIGINAIS, juntarAvatares, RARITY_CONFIG } from '../../js/features/avatares.js';
import { criarFila, ErroPedido, escreverAtomico, impressao, lerWebp, mapaOuVazio } from './armazem.js';
import { converterAnimado, MAX_ANIMADO, MAX_ORIGINAL } from './animar.js';
import { base } from './personagens.js';
import { gerarSql, RARIDADES } from './sql-avatares.js';
import { lerAnimacao } from './pagina/animacao.js';
import { FALTA_RARIDADE } from './pagina/escolha.js';

const URL_PUBLICO = '/imagens/avatares';
export const LADO_FOTO = 512;
export { MAX_ORIGINAL };

const CABECALHO = `// avatares-caixas.js — GERADO por «npm run imagens» (separador «Avatares»): não editar à mão.
// Os avatares juntados às caixas da loja. A chave é o que fica guardado na conta de quem o ganha:
// nunca se muda nem se apaga. Os animados têm «animado»: quem os ganha pode usá-los, com ou sem plano pago.
export default `;

function confirmarNome(nome) {
  const limpo = typeof nome === 'string' ? nome.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
  if (/[<>]/.test(limpo)) throw new ErroPedido('O nome do avatar não pode ter os sinais < e >.');
  if (!limpo || limpo.length > 40 || /\p{C}/u.test(limpo)) throw new ErroPedido('Escreve um nome para o avatar, com 40 letras no máximo.');
  return limpo;
}
function confirmarRaridade(raridade) {
  if (!RARIDADES.includes(raridade)) throw new ErroPedido(FALTA_RARIDADE);
  return raridade;
}

export function criarAvatares({ pasta, mapa: ficheiroMapa, sql }) {
  const emFila = criarFila();
  const eOriginal = (id) => Object.hasOwn(AVATARES_ORIGINAIS, id);

  async function exigir(id) {
    const mapa = await mapaOuVazio(ficheiroMapa);
    const todos = juntarAvatares(mapa);
    if (typeof id !== 'string' || !Object.hasOwn(todos, id)) throw new ErroPedido('Esse avatar não existe.', 404);
    return { mapa, avatar: todos[id], todos };
  }

  // Uma raridade sem avatares estragava a caixa: o servidor recusava a compra
  function confirmarRestantes(todos, id, raridade) {
    if (!Object.entries(todos).some(([outro, a]) => outro !== id && a.raridade === raridade && !a.retirado)) {
      throw new ErroPedido(`É o único avatar ${RARITY_CONFIG[raridade].label} nas caixas. Junta primeiro outro com essa raridade.`, 409);
    }
  }

  async function gravar(mapa) {
    const texto = gerarSql(juntarAvatares(mapa)); // se der erro, nada foi gravado
    await escreverAtomico(ficheiroMapa, `${CABECALHO}${JSON.stringify(mapa, null, 2)};\n`);
    await escreverAtomico(sql, texto);
  }

  function resumo(id, a) {
    return {
      id,
      nome: a.nome,
      raridade: a.raridade,
      animado: Boolean(a.animado),
      retirado: Boolean(a.retirado),
      original: eOriginal(id),
      // As imagens dos quatro primeiros estão no Supabase: a ferramenta mostra-as, mas não as troca
      url: eOriginal(id) ? `/api/imagem?${new URLSearchParams({ url: id })}` : `/api/avatares/imagem?${new URLSearchParams({ id, v: a.img })}`,
    };
  }
  const listar = async () => Object.entries(juntarAvatares(await mapaOuVazio(ficheiroMapa))).map(([id, a]) => resumo(id, a));

  // Os bytes já prontos a gravar. Decide pelo conteúdo: o que mexe é convertido aqui, com o recorte;
  // uma foto tem de vir da página já recortada e em WebP.
  async function preparar(bytes, corte) {
    if (lerAnimacao(bytes)) return { prontos: await converterAnimado(bytes, corte), animado: true };
    const medida = lerWebp(bytes);
    if (!medida) throw new ErroPedido('O ficheiro não é uma imagem válida.', 415);
    if (medida.largura !== LADO_FOTO || medida.altura !== LADO_FOTO) throw new ErroPedido(`A foto tem de ter ${LADO_FOTO} × ${LADO_FOTO}.`);
    if (bytes.length > MAX_ANIMADO) throw new ErroPedido('A foto é pesada demais para um avatar.', 413);
    return { prontos: bytes, animado: false };
  }

  async function gravarImagem(mapa, nome, bytes) {
    const hash = impressao(bytes);
    const igual = Object.values(mapa).find((a) => a.img?.endsWith(`-${hash}.webp`));
    if (igual) throw new ErroPedido(`Essa imagem já é a do avatar «${igual.nome}».`, 409);
    const slug = base(nome).slice(0, 40).replace(/-$/, '') || 'avatar';
    const ficheiro = `${slug}-${hash}.webp`;
    await escreverAtomico(path.join(pasta, ficheiro), bytes);
    return { slug, hash, img: `${URL_PUBLICO}/${ficheiro}` };
  }

  // O caminho sai do nosso ficheiro gerado, mas confirma-se na mesma: pode ter sido mexido à mão
  function caminho(img) {
    const ficheiro = String(img).slice(URL_PUBLICO.length + 1);
    if (!String(img).startsWith(`${URL_PUBLICO}/`) || !/^[a-z0-9-]+-[0-9a-f]{10}\.webp$/.test(ficheiro)) {
      throw new ErroPedido('A imagem deste avatar tem um caminho inválido.', 500);
    }
    return path.join(pasta, ficheiro);
  }

  const mudar = (id, campos) =>
    emFila(async () => {
      const { mapa, avatar, todos } = await exigir(id);
      const novo = { ...avatar, ...campos };
      if (!avatar.retirado && (novo.retirado || novo.raridade !== avatar.raridade)) confirmarRestantes(todos, id, avatar.raridade);
      const linha = { ...mapa[id], nome: novo.nome, raridade: novo.raridade, retirado: true };
      if (!novo.retirado) delete linha.retirado;
      await gravar({ ...mapa, [id]: linha });
      return { id, avatares: await listar() };
    });

  return {
    listar,

    juntar: ({ nome, raridade, corte }, bytes) =>
      emFila(async () => {
        const certo = { nome: confirmarNome(nome), raridade: confirmarRaridade(raridade) };
        const mapa = await mapaOuVazio(ficheiroMapa);
        const { prontos, animado } = await preparar(bytes, corte);
        const { slug, hash, img } = await gravarImagem(mapa, certo.nome, prontos);
        // Nunca acabar em «.gif»: o servidor reserva esses para o plano pago (04_batota.sql), e um avatar
        // das caixas, mesmo animado, é de quem o ganha
        const id = `av_${slug}_${hash}`;
        await gravar({ ...mapa, [id]: { ...certo, img, ...(animado && { animado: true }) } });
        return { id, avatares: await listar() };
      }),

    // A chave não muda: quem já tem o avatar passa a ver a imagem nova
    trocar: ({ id, corte }, bytes) =>
      emFila(async () => {
        const { mapa, avatar } = await exigir(id);
        if (eOriginal(id)) throw new ErroPedido('A imagem dos quatro primeiros avatares não se troca aqui. Retira-o e junta um novo.');
        const { prontos, animado } = await preparar(bytes, corte);
        if (animado !== Boolean(avatar.animado)) {
          throw new ErroPedido(
            animado ? 'Este avatar é uma foto: para um GIF, junta um avatar novo.' : 'Este avatar é animado: para uma foto, junta um avatar novo.'
          );
        }
        const antiga = caminho(avatar.img);
        const { img } = await gravarImagem(mapa, avatar.nome, prontos);
        await gravar({ ...mapa, [id]: { ...mapa[id], img } });
        await rm(antiga, { force: true });
        return { id, avatares: await listar() };
      }),

    editar: async ({ id, nome, raridade }) => mudar(id, { nome: confirmarNome(nome), raridade: confirmarRaridade(raridade) }),
    retirar: ({ id }) => mudar(id, { retirado: true }),
    repor: ({ id }) => mudar(id, { retirado: false }),

    async ler(id) {
      const { avatar } = await exigir(id);
      if (eOriginal(id)) throw new ErroPedido('Não encontrado.', 404);
      return readFile(caminho(avatar.img));
    },
  };
}
