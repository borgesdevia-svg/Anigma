// passe.js — as fotos do passe: cabeçalho, banners e avatares da época atual. Grava os ficheiros em
// public/imagens/passe/fotos/ e as escolhas em js/features/passe-imagens.js. Os espaços vêm de
// passe-cosmeticos.js; os desenhos e os nomes originais nunca se apagam nem se mudam.
// Um banner animado são dois ficheiros com o mesmo código: <id>-<hash>.webp (a imagem parada, que é a
// que fica em «banners») e <id>-<hash>-anim.webp (em «animados»).
import { readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { criarFila, ErroPedido, escreverAtomico, existe, impressao, lerWebp, listarPasta, mapaOuVazio } from './armazem.js';
import { importar } from './personagens.js';
import { converterBanner, MAX_ORIGINAL } from './animar.js';
import { lerAnimacao, lerWebpAnimado } from './pagina/animacao.js';
import { lerNomeBanner } from './pagina/escolha.js';

const URL_PUBLICO = '/imagens/passe/fotos';
export const MAX_FOTO = 1024 * 1024;
export const MEDIDAS = {
  cabecalho: { largura: 1600, altura: 500 },
  banner: { largura: 1600, altura: 500 },
  avatar: { largura: 512, altura: 512 },
};

const CABECALHO = `// passe-imagens.js — GERADO por «npm run imagens» (separador «Passe»): não editar à mão.
// As fotos escolhidas para o cabeçalho, os avatares e os banners do passe. O que não está aqui fica
// com o desenho original (passe-cosmeticos.js).
export default `;

// { cabecalho?, avatares: { id: url }, banners: { id: url }, nomes?: { id: texto }, animados?: { id: url } },
// sempre pela ordem dos espaços
export function escreverFotosPasse(mapa, espacos) {
  const doTipo = (tipo, fotos = {}) => {
    const ordem = espacos.filter((e) => e.tipo === tipo).map((e) => e.id);
    const chaves = [...ordem.filter((id) => Object.hasOwn(fotos, id)), ...Object.keys(fotos).filter((id) => !ordem.includes(id))];
    return Object.fromEntries(chaves.map((id) => [id, fotos[id]]));
  };
  const seHouver = (chave) => Object.keys(mapa[chave] ?? {}).length > 0 && { [chave]: doTipo('banner', mapa[chave]) };
  const saida = {
    ...(mapa.cabecalho && { cabecalho: mapa.cabecalho }),
    avatares: doTipo('avatar', mapa.avatares),
    banners: doTipo('banner', mapa.banners),
    ...seHouver('nomes'),
    ...seHouver('animados'),
  };
  return `${CABECALHO}${JSON.stringify(saida, null, 2)};\n`;
}

// Os espaços que se podem trocar: os da época atual (os «passado» já não se ganham)
export async function lerEspacos(raiz) {
  const { ORIGINAIS_PASSE: o } = await importar(path.join(raiz, 'js', 'features', 'passe-cosmeticos.js'));
  const linhas = (registo, tipo) =>
    Object.entries(registo)
      .filter(([, l]) => !l.passado)
      .map(([id, l]) => ({ id, tipo, nome: l.nome, original: l.img, aceitaAnimado: Boolean(l.aceitaAnimado) }));
  return [
    { id: 'cabecalho', tipo: 'cabecalho', nome: o.cabecalho.nome, original: o.cabecalho.img },
    ...linhas(o.banners, 'banner'),
    ...linhas(o.avatares, 'avatar'),
  ];
}

export function criarPasse({ raiz, pasta, mapa: ficheiroMapa }) {
  const emFila = criarFila();
  const lerDoMapa = (mapa, e) => (e.tipo === 'cabecalho' ? mapa.cabecalho : mapa[e.tipo === 'banner' ? 'banners' : 'avatares']?.[e.id]) ?? null;

  async function exigir(id) {
    const espacos = await lerEspacos(raiz);
    const espaco = espacos.find((e) => e.id === id);
    if (!espaco) throw new ErroPedido('Esse espaço do passe não existe.', 404);
    return { espaco, espacos };
  }

  // Só <id>-<hash>.webp: o nome nunca traz caminhos, e um espaço não apanha as fotos de outro
  const prefixo = (espaco) => `${espaco.id.replace(/_/g, '-')}-`;
  const eDele = (espaco, f) => typeof f === 'string' && f.startsWith(prefixo(espaco)) && /^[0-9a-f]{10}\.webp$/.test(f.slice(prefixo(espaco).length));
  function caminho(espaco, ficheiro) {
    if (!eDele(espaco, ficheiro)) throw new ErroPedido('Esse ficheiro não é deste espaço.');
    return path.join(pasta, ficheiro);
  }
  const animadoDe = (ficheiro) => ficheiro.replace(/\.webp$/, '-anim.webp');
  const temAnimado = (espaco, ficheiro) => espaco.aceitaAnimado && existe(path.join(pasta, animadoDe(ficheiro)));

  // Os nomes ficam sempre como estavam: são independentes das imagens
  async function marcar({ espaco, espacos }, ficheiro) {
    const mapa = await mapaOuVazio(ficheiroMapa);
    const url = ficheiro ? `${URL_PUBLICO}/${ficheiro}` : undefined;
    if (espaco.tipo === 'cabecalho') mapa.cabecalho = url;
    else {
      const chave = espaco.tipo === 'banner' ? 'banners' : 'avatares';
      const fotos = { ...mapa[chave], [espaco.id]: url };
      if (!url) delete fotos[espaco.id];
      mapa[chave] = fotos;
      const animados = { ...mapa.animados };
      delete animados[espaco.id];
      if (ficheiro && (await temAnimado(espaco, ficheiro))) animados[espaco.id] = `${URL_PUBLICO}/${animadoDe(ficheiro)}`;
      mapa.animados = animados;
    }
    await escreverAtomico(ficheiroMapa, escreverFotosPasse(mapa, espacos));
  }

  function resumo(espaco, ficheiros, mapa) {
    const endereco = (ficheiro, extra) => `/api/passe/guardada?${new URLSearchParams({ espaco: espaco.id, ficheiro, ...extra })}`;
    return {
      id: espaco.id,
      tipo: espaco.tipo,
      nome: (espaco.tipo === 'banner' && mapa.nomes?.[espaco.id]) || espaco.nome,
      nomeOriginal: espaco.nome,
      aceitaAnimado: Boolean(espaco.aceitaAnimado),
      medidas: MEDIDAS[espaco.tipo],
      original: `/api/passe/original?${new URLSearchParams({ espaco: espaco.id })}`,
      escolhida: lerDoMapa(mapa, espaco)?.split('/').pop() ?? null,
      guardadas: ficheiros
        .filter((f) => eDele(espaco, f))
        .sort()
        .map((ficheiro) => {
          const animado = Boolean(espaco.aceitaAnimado) && ficheiros.includes(animadoDe(ficheiro));
          return { ficheiro, animado, parada: endereco(ficheiro), url: endereco(ficheiro, animado && { animado: '1' }) };
        }),
    };
  }
  const estadoDe = async (espaco) => resumo(espaco, await listarPasta(pasta), await mapaOuVazio(ficheiroMapa));

  // Um GIF: converte-se aqui, com o recorte, e guardam-se a animação e a imagem parada
  async function guardarAnimado(alvo, bytes, corte) {
    if (!alvo.espaco.aceitaAnimado) throw new ErroPedido('No passe só entram imagens paradas. O único que aceita GIF é o banner final.', 415);
    const feito = await converterBanner(bytes, corte, MEDIDAS.banner);
    const ficheiro = `${prefixo(alvo.espaco)}${impressao(feito.animado)}.webp`;
    const destino = caminho(alvo.espaco, ficheiro);
    await escreverAtomico(animadoDe(destino), feito.animado);
    await escreverAtomico(destino, feito.parado);
    await marcar(alvo, ficheiro);
    const { largura, altura, fotogramas } = feito;
    return { ...(await estadoDe(alvo.espaco)), feito: { largura, altura, fotogramas, bytes: feito.animado.length } };
  }

  return {
    exigir,
    // O maior ficheiro que cada espaço pode receber: um GIF chega inteiro, uma foto já vem recortada
    limite: async (id) => ((await exigir(id)).espaco.aceitaAnimado ? MAX_ORIGINAL : MAX_FOTO),
    async estado() {
      const [espacos, ficheiros, mapa] = await Promise.all([lerEspacos(raiz), listarPasta(pasta), mapaOuVazio(ficheiroMapa)]);
      return espacos.map((e) => resumo(e, ficheiros, mapa));
    },

    // Grava e passa a ser a imagem do passe
    guardar: (id, bytes, corte) =>
      emFila(async () => {
        const alvo = await exigir(id);
        if (lerAnimacao(bytes)) return guardarAnimado(alvo, bytes, corte);
        const medida = lerWebp(bytes);
        if (!medida) throw new ErroPedido('O ficheiro não é um WebP válido.', 415);
        if (lerWebpAnimado(bytes)) throw new ErroPedido('Esse ficheiro só tem um momento: junta-o como foto.', 415);
        if (bytes.length > MAX_FOTO) throw new ErroPedido('A foto é pesada demais.', 413);
        const certa = MEDIDAS[alvo.espaco.tipo];
        if (medida.largura !== certa.largura || medida.altura !== certa.altura) throw new ErroPedido(`A imagem tem de ter ${certa.largura} × ${certa.altura}.`);
        const ficheiro = `${prefixo(alvo.espaco)}${impressao(bytes)}.webp`;
        await escreverAtomico(caminho(alvo.espaco, ficheiro), bytes);
        await marcar(alvo, ficheiro);
        return estadoDe(alvo.espaco);
      }),

    // ficheiro null: volta ao desenho original
    escolher: (id, ficheiro) =>
      emFila(async () => {
        const alvo = await exigir(id);
        if (ficheiro !== null && !(await existe(caminho(alvo.espaco, ficheiro)))) throw new ErroPedido('Essa foto já não existe.', 404);
        await marcar(alvo, ficheiro);
        return estadoDe(alvo.espaco);
      }),

    apagar: (id, ficheiro) =>
      emFila(async () => {
        const alvo = await exigir(id);
        const destino = caminho(alvo.espaco, ficheiro);
        if (!(await existe(destino))) throw new ErroPedido('Essa foto já não existe.', 404);
        // Primeiro o mapa: o site nunca aponta para um ficheiro apagado
        if (lerDoMapa(await mapaOuVazio(ficheiroMapa), alvo.espaco) === `${URL_PUBLICO}/${ficheiro}`) await marcar(alvo, null);
        await rm(destino);
        await rm(animadoDe(destino), { force: true });
        return estadoDe(alvo.espaco);
      }),

    // nome null: volta ao original. Não mexe na imagem, e o id (o que está nas contas) nunca muda.
    mudarNome: (id, texto) =>
      emFila(async () => {
        const { espaco, espacos } = await exigir(id);
        if (espaco.tipo !== 'banner') throw new ErroPedido('Só os banners podem mudar de nome.');
        const { nome, erro } = texto === null ? { nome: espaco.nome } : lerNomeBanner(texto);
        if (erro) throw new ErroPedido(erro);
        const mapa = await mapaOuVazio(ficheiroMapa);
        const nomes = { ...mapa.nomes, [id]: nome };
        if (nome === espaco.nome) delete nomes[id];
        await escreverAtomico(ficheiroMapa, escreverFotosPasse({ ...mapa, nomes }, espacos));
        return estadoDe(espaco);
      }),

    async ler(id, ficheiro, animado = false) {
      const destino = caminho((await exigir(id)).espaco, ficheiro);
      return readFile(animado ? animadoDe(destino) : destino);
    },
    // O desenho original é um SVG do próprio site: o caminho vem de passe-cosmeticos.js, não do browser
    original: async (id) => readFile(path.join(raiz, 'public', (await exigir(id)).espaco.original)),
  };
}
