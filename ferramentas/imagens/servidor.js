// servidor.js — «npm run imagens»: as fotos das personagens, as imagens do passe e os avatares das caixas.
// Corre só neste computador (127.0.0.1) e não faz parte do site: não entra no build do Vite.
//
//   npm run imagens                 abre a página no browser
//   npm run imagens nao-abrir       só escreve o endereço
//   ANIGMA_IMAGENS_PASTA, ANIGMA_IMAGENS_MAPA   gravar noutro sítio (para experimentar); o passe
//                                   e os avatares vão para dentro da mesma pasta (_passe, _avatares, _dados)
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { carregarCatalogo, encontrar } from './personagens.js';
import { criarArmazem, ErroPedido, MAX_WEBP } from './armazem.js';
import { criarPedidor } from './pedidos.js';
import { FONTES, procurarNaWiki } from './fontes.js';
import { procurarImagens } from './procurar.js';
import { ErroProxy, obterImagem } from './proxy.js';
import { reservar } from './unica.js';
import { criarPasse } from './passe.js';
import { criarAvatares, MAX_ORIGINAL } from './avatares.js';
import { FUNDOS } from './fundos.js';
import { GIFS, GIFS_POR_FOLHA } from './gifs.js';
import { mesmoNome } from './nomes.js';
import { EPOCA, nomesDaPersonagem, serieDoJogo } from './series.js';
import { RARITY_CONFIG } from '../../js/features/avatares.js';
import { ladoServe, ligacaoSegura } from './pagina/escolha.js';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const PORTA = 5180;
const pastaDoSite = (raiz) => path.join(raiz, 'public', 'imagens', 'personagens');
const mapaDoSite = (raiz) => path.join(raiz, 'js', 'jogos', 'dados', 'imagens.js');

// O passe e os avatares: no site, ou dentro da pasta de teste
function outrosSitios(raiz, pasta) {
  if (pasta === pastaDoSite(raiz)) {
    const dados = path.join(raiz, 'js', 'features');
    return {
      passe: { pasta: path.join(raiz, 'public', 'imagens', 'passe', 'fotos'), mapa: path.join(dados, 'passe-imagens.js') },
      avatares: {
        pasta: path.join(raiz, 'public', 'imagens', 'avatares'),
        mapa: path.join(dados, 'avatares-caixas.js'),
        sql: path.join(raiz, 'supabase', 'sql', '16_avatares_caixas.sql'),
      },
    };
  }
  const dados = path.join(pasta, '_dados');
  return {
    passe: { pasta: path.join(pasta, '_passe'), mapa: path.join(dados, 'passe-imagens.js') },
    avatares: { pasta: path.join(pasta, '_avatares'), mapa: path.join(dados, 'avatares-caixas.js'), sql: path.join(dados, '16_avatares_caixas.sql') },
  };
}

// Os únicos ficheiros que o servidor entrega (o CSS do site dá as cores e os botões)
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
const PAGINA = {
  '/': 'index.html',
  '/estilo.css': 'estilo.css',
  '/app.js': 'app.js',
  '/webp.js': 'webp.js',
  '/escolha.js': 'escolha.js',
  '/grupo.js': 'grupo.js',
  ...Object.fromEntries(['comum', 'separadores', 'recorte', 'animacao', 'procura', 'passe', 'avatares'].map((n) => [`/${n}.js`, `${n}.js`])),
};
const DO_SITE = /^\/css\/(?:base\.css|fontes\.css|componentes\/ui\.css|fontes\/[\w-]+\.woff2)$/;

const SEGURANCA = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' blob: data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

function enviar(res, estado, tipo, corpo, extra = {}) {
  res.writeHead(estado, { ...SEGURANCA, 'Content-Type': tipo, 'Content-Length': Buffer.byteLength(corpo), ...extra });
  res.end(corpo);
}
const json = (res, dados, estado = 200) => enviar(res, estado, 'application/json; charset=utf-8', JSON.stringify(dados));

async function lerCorpo(req, maximo) {
  if (Number(req.headers['content-length']) > maximo) throw new ErroPedido('O pedido é grande demais.', 413);
  const partes = [];
  let total = 0;
  // destroyOnReturn: false, senão parar a meio fecha a ligação antes de se responder
  for await (const parte of req.iterator({ destroyOnReturn: false })) {
    total += parte.length;
    if (total > maximo) throw new ErroPedido('O pedido é grande demais.', 413);
    partes.push(parte);
  }
  return Buffer.concat(partes);
}

async function lerJson(req) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new ErroPedido('Esperava JSON.', 415);
  try {
    const dados = JSON.parse(await lerCorpo(req, 10_000));
    if (dados && typeof dados === 'object') return dados;
  } catch (erro) {
    if (erro instanceof ErroPedido) throw erro;
  }
  throw new ErroPedido('JSON inválido.');
}

// Outro site aberto no browser não pode usar a ferramenta. O Host trava o «DNS rebinding»; o Origin
// trava os pedidos de outras páginas (e tem de vir sempre nos que gravam ou apagam).
function confirmarOrigem(req, porta) {
  const host = req.headers.host;
  if (host !== `127.0.0.1:${porta}` && host !== `localhost:${porta}`) throw new ErroPedido('Host não permitido.', 403);
  const { origin } = req.headers;
  const mesma = origin === `http://${host}`;
  if (req.method === 'GET') {
    const externo = req.headers['sec-fetch-site'] === 'cross-site' && req.url !== '/';
    if ((origin && !mesma) || externo) throw new ErroPedido('Pedido de outro site.', 403);
  } else if (!mesma) {
    throw new ErroPedido('Pedido de outro site.', 403);
  }
}

export function criarServidor({
  raiz = RAIZ,
  pasta = pastaDoSite(raiz),
  mapa = mapaDoSite(raiz),
  fetch = globalThis.fetch,
  pedir = criarPedidor({ fetch }),
  fontes = FONTES,
  fundos = FUNDOS,
  gifs = GIFS,
  wiki = procurarNaWiki,
} = {}) {
  const armazem = criarArmazem({ pasta, mapa });
  const sitios = outrosSitios(raiz, pasta);
  const passe = criarPasse({ raiz, ...sitios.passe });
  const avatares = criarAvatares(sitios.avatares);
  const temporario = pasta !== pastaDoSite(raiz);

  async function exigir(idJogo, nome) {
    const catalogo = await carregarCatalogo(raiz);
    const achado = encontrar(catalogo, idJogo, nome);
    if (!achado) throw new ErroPedido('Esse jogo ou personagem não existe.', 404);
    return { catalogo, ...achado };
  }

  const comFotos = ({ jogo, personagem }, { guardadas, escolhida }) => ({
    nome: personagem.nome,
    pesquisa: personagem.nomes[0],
    escolhida,
    guardadas: guardadas.map((ficheiro) => ({
      ficheiro,
      url: `/api/guardada?${new URLSearchParams({ jogo: jogo.id, personagem: personagem.nome, ficheiro })}`,
    })),
  });
  const estadoDe = async (alvo) => comFotos(alvo, (await armazem.estado(alvo.jogo)).get(alvo.personagem.nome));

  // ── Passe e avatares: a mesma procura, com as fontes de personagens e as de imagens grandes ──
  const todasFontes = { ...fontes, ...fundos, ...gifs };
  const nomesFontes = (ids) => ids.filter((id) => Object.hasOwn(todasFontes, id)).map((id) => ({ id, nome: todasFontes[id].nome }));
  const DE_FUNDO = Object.keys(fundos);
  const DE_PERSONAGEM = [...Object.keys(fontes), 'wallhaven'];
  const DE_GIF = Object.keys(gifs);
  const POR_FOLHA = { wallhaven: 20, safebooru: GIFS_POR_FOLHA }; // só estas têm mais páginas

  function textoCurto(valor) {
    const texto = (valor ?? '').trim();
    if (!texto || texto.length > 80) throw new ErroPedido('Escreve o que queres procurar, com 80 letras no máximo.');
    return texto;
  }

  async function procurarPara(res, q, { possiveis, minimo, ...alvo }) {
    const ids = (q.get('fontes') ?? '').split(',').filter(Boolean);
    if (!ids.length || !ids.every((id) => possiveis.includes(id) && Object.hasOwn(todasFontes, id))) throw new ErroPedido('Escolhe pelo menos uma fonte.');
    const folha = Number(q.get('folha') ?? 1);
    if (!Number.isInteger(folha) || folha < 1 || folha > 50) throw new ErroPedido('Página inválida.');
    const parar = new AbortController();
    res.on('close', () => parar.abort());
    const r = await procurarImagens({
      outros: [],
      ...alvo,
      ids: folha > 1 ? ids.filter((id) => Object.hasOwn(POR_FOLHA, id)) : ids,
      pedir,
      fontes: todasFontes,
      sinal: parar.signal,
      mais: { folha, minimo },
      serve: (o) => !o.largura || !o.altura || ladoServe(o), // das proporções trata o recorte
    });
    const haMais = r.fontes.some((f) => f.total >= (POR_FOLHA[f.id] ?? Infinity));
    if (!res.destroyed) json(res, { ...r, haMais });
  }

  const inteiro = (q, nome) => (/^\d{1,5}$/.test(q.get(nome) ?? '') ? Number(q.get(nome)) : NaN);
  const corteDe = (q) => ({ x: inteiro(q, 'x'), y: inteiro(q, 'y'), lado: inteiro(q, 'lado') });

  const rotasPasse = {
    'GET /api/passe': async (req, res) =>
      json(res, {
        espacos: await passe.estado(),
        serie: EPOCA.serie.titulos[0],
        personagens: Object.keys(EPOCA.personagens),
        fontes: { fundo: nomesFontes(DE_FUNDO), avatar: nomesFontes(DE_PERSONAGEM.filter((id) => id !== 'anime')) },
        pasta: temporario ? pasta : null,
      }),
    'GET /api/passe/procurar': async (req, res, q) => {
      const { espaco } = await passe.exigir(q.get('espaco'));
      const texto = textoCurto(q.get('texto'));
      const avatar = espaco.tipo === 'avatar';
      const conhecida = Object.keys(EPOCA.personagens).find((n) => n.toLowerCase() === texto.toLowerCase());
      await procurarPara(res, q, {
        serie: EPOCA.serie,
        nomes: conhecida ? EPOCA.personagens[conhecida] : [texto],
        possiveis: avatar ? DE_PERSONAGEM : DE_FUNDO,
        minimo: avatar ? '512x512' : '1600x500',
      });
    },
    'GET /api/passe/original': async (req, res, q) => enviar(res, 200, 'image/svg+xml', await passe.original(q.get('espaco'))),
    'GET /api/passe/guardada': async (req, res, q) =>
      enviar(res, 200, 'image/webp', await passe.ler(q.get('espaco'), q.get('ficheiro'), q.get('animado') === '1')),
    // Corpo: um WebP já recortado (foto) ou, no banner que aceita, o GIF inteiro com o recorte no endereço
    'POST /api/passe/guardar': async (req, res, q) => {
      const maximo = await passe.limite(q.get('espaco'));
      const corte = { x: inteiro(q, 'x'), y: inteiro(q, 'y'), largura: inteiro(q, 'largura'), altura: inteiro(q, 'altura') };
      json(res, await passe.guardar(q.get('espaco'), await lerCorpo(req, maximo), corte));
    },
    'POST /api/passe/nome': async (req, res) => {
      const { espaco, nome } = await lerJson(req);
      json(res, await passe.mudarNome(espaco, nome));
    },
    'POST /api/passe/escolher': async (req, res) => {
      const { espaco, ficheiro } = await lerJson(req);
      json(res, await passe.escolher(espaco, ficheiro));
    },
    'POST /api/passe/apagar': async (req, res) => {
      const { espaco, ficheiro } = await lerJson(req);
      json(res, await passe.apagar(espaco, ficheiro));
    },
  };

  const rotasAvatares = {
    'GET /api/avatares': async (req, res) => {
      const catalogo = await carregarCatalogo(raiz);
      json(res, {
        avatares: await avatares.listar(),
        raridades: Object.entries(RARITY_CONFIG).map(([id, r]) => ({ id, nome: r.label, chance: r.chance })),
        jogos: catalogo.map((j) => ({ id: j.id, nome: j.nome, personagens: j.personagens.map((p) => p.nome) })),
        fontes: nomesFontes(DE_PERSONAGEM),
        fontesGif: nomesFontes(DE_GIF),
        pasta: temporario ? pasta : null,
      });
    },
    'GET /api/avatares/procurar': async (req, res, q) => {
      const texto = textoCurto(q.get('texto'));
      const catalogo = await carregarCatalogo(raiz);
      const jogo = catalogo.find((j) => j.id === q.get('jogo'));
      if (q.get('jogo') && !jogo) throw new ErroPedido('Esse jogo não existe.', 404);
      const achado = jogo && encontrar(catalogo, jogo.id, texto);
      let alvo;
      if (achado) alvo = { serie: jogo.serie, nomes: achado.personagem.nomes, outros: achado.personagem.outros };
      else if (jogo) alvo = { serie: jogo.serie, nomes: nomesDaPersonagem(jogo.id, texto) };
      else {
        const anime = textoCurto(q.get('anime'));
        const daEpoca = EPOCA.serie.titulos.some((t) => mesmoNome(t, anime)) ? Object.values(EPOCA.personagens) : [];
        alvo = { serie: serieDoJogo('', anime), nomes: daEpoca.find((nomes) => nomes.some((n) => mesmoNome(n, texto))) ?? [texto] };
      }
      const possiveis = q.get('tipo') === 'gifs' ? DE_GIF : DE_PERSONAGEM;
      await procurarPara(res, q, { ...alvo, possiveis, minimo: '512x512' });
    },
    'GET /api/avatares/imagem': async (req, res, q) => enviar(res, 200, 'image/webp', await avatares.ler(q.get('id'))),
    // Corpo: um WebP já recortado (foto) ou o GIF/WebP animado inteiro, com o recorte no endereço
    'POST /api/avatares/juntar': async (req, res, q) =>
      json(res, await avatares.juntar({ nome: q.get('nome'), raridade: q.get('raridade'), corte: corteDe(q) }, await lerCorpo(req, MAX_ORIGINAL))),
    'POST /api/avatares/trocar': async (req, res, q) =>
      json(res, await avatares.trocar({ id: q.get('id'), corte: corteDe(q) }, await lerCorpo(req, MAX_ORIGINAL))),
    'POST /api/avatares/editar': async (req, res) => json(res, await avatares.editar(await lerJson(req))),
    'POST /api/avatares/retirar': async (req, res) => json(res, await avatares.retirar(await lerJson(req))),
    'POST /api/avatares/repor': async (req, res) => json(res, await avatares.repor(await lerJson(req))),
  };

  const rotas = {
    ...rotasPasse,
    ...rotasAvatares,

    'GET /api/personagens': async (req, res) => {
      const catalogo = await carregarCatalogo(raiz);
      const jogos = await Promise.all(
        catalogo.map(async (jogo) => {
          const estado = await armazem.estado(jogo);
          return {
            id: jogo.id,
            nome: jogo.nome,
            erro: jogo.erro,
            personagens: jogo.personagens.map((p) => comFotos({ jogo, personagem: p }, estado.get(p.nome))),
          };
        })
      );
      json(res, { jogos, fontes: Object.entries(fontes).map(([id, f]) => ({ id, nome: f.nome })), pasta: temporario ? pasta : null });
    },

    'GET /api/procurar': async (req, res, q) => {
      const { jogo, personagem } = await exigir(q.get('jogo'), q.get('personagem'));
      const ids = (q.get('fontes') ?? '').split(',').filter(Boolean);
      if (!ids.length || !ids.every((id) => Object.hasOwn(fontes, id))) throw new ErroPedido('Escolhe pelo menos uma fonte.');
      const texto = (q.get('texto') ?? '').trim();
      if (texto.length > 80) throw new ErroPedido('O texto da pesquisa é longo demais.');
      // Texto escrito à mão: procura-se só isso, sem a tabela de nomes. A série continua a contar.
      const aMao = texto && texto !== personagem.nomes[0];
      const parar = new AbortController();
      res.on('close', () => parar.abort());
      const alvo = { serie: jogo.serie, nomes: aMao ? [texto] : personagem.nomes, outros: aMao ? [] : personagem.outros };
      const pedirWiki = (api, url) => pedir(api, url, { sinal: AbortSignal.any([parar.signal, AbortSignal.timeout(20_000)]) });
      const [resultado, paginaWiki] = await Promise.all([
        procurarImagens({ ...alvo, ids, pedir, fontes, sinal: parar.signal }),
        wiki({ ...alvo, pedir: pedirWiki }).catch(() => null), // é só um link: se falhar, não aparece
      ]);
      if (!res.destroyed) json(res, { ...resultado, wiki: ligacaoSegura(paginaWiki) });
    },

    'GET /api/imagem': async (req, res, q) => {
      const { tipo, bytes } = await obterImagem(q.get('url') ?? '', { fetch });
      enviar(res, 200, tipo, bytes);
    },

    'GET /api/guardada': async (req, res, q) => {
      const { jogo, personagem } = await exigir(q.get('jogo'), q.get('personagem'));
      enviar(res, 200, 'image/webp', await armazem.ler(jogo, personagem, q.get('ficheiro')));
    },

    // Corpo: os bytes do WebP
    'POST /api/guardar': async (req, res, q) => {
      const alvo = await exigir(q.get('jogo'), q.get('personagem'));
      const bytes = await lerCorpo(req, MAX_WEBP);
      await armazem.guardar(alvo.jogo, alvo.personagem, bytes, { seVazia: q.get('usar') === '1', catalogo: alvo.catalogo });
      json(res, await estadoDe(alvo));
    },

    'POST /api/escolher': async (req, res) => {
      const { jogo, personagem, ficheiro } = await lerJson(req);
      const alvo = await exigir(jogo, personagem);
      await armazem.escolher(alvo.jogo, alvo.personagem, ficheiro, alvo);
      json(res, await estadoDe(alvo));
    },

    'POST /api/apagar': async (req, res) => {
      const { jogo, personagem, ficheiro } = await lerJson(req);
      const alvo = await exigir(jogo, personagem);
      await armazem.apagar(alvo.jogo, alvo.personagem, ficheiro, alvo);
      json(res, await estadoDe(alvo));
    },
  };

  async function estatico(req, res, caminho) {
    let ficheiro = null;
    if (req.method === 'GET' && Object.hasOwn(PAGINA, caminho)) ficheiro = path.join(import.meta.dirname, 'pagina', PAGINA[caminho]);
    else if (req.method === 'GET' && DO_SITE.test(caminho)) ficheiro = path.join(raiz, caminho);
    if (!ficheiro) throw new ErroPedido('Não encontrado.', 404);
    enviar(res, 200, TIPOS[path.extname(ficheiro)], await readFile(ficheiro));
  }

  const servidor = http.createServer(async (req, res) => {
    try {
      confirmarOrigem(req, servidor.address()?.port);
      const url = new URL(req.url, 'http://127.0.0.1');
      const chave = `${req.method} ${url.pathname}`;
      if (Object.hasOwn(rotas, chave)) await rotas[chave](req, res, url.searchParams);
      else await estatico(req, res, url.pathname);
    } catch (erro) {
      const conhecido = erro instanceof ErroPedido || erro instanceof ErroProxy;
      if (!conhecido && erro.code !== 'ENOENT') console.error(erro);
      if (res.headersSent || res.destroyed) return res.destroy();
      const estado = conhecido ? erro.estado : erro.code === 'ENOENT' ? 404 : 500;
      req.resume(); // deita fora o corpo que ficou por ler, para a resposta chegar inteira
      json(res, { erro: conhecido ? erro.message : estado === 404 ? 'Não encontrado.' : 'Erro inesperado. Vê o terminal.' }, estado);
    }
  });
  return servidor;
}

// Só em 127.0.0.1. Se a porta estiver ocupada, tenta as seguintes.
export async function escutar(servidor, porta, tentativas = 20) {
  for (let i = 0; ; i++) {
    try {
      await new Promise((resolver, rejeitar) => {
        servidor.once('error', rejeitar);
        servidor.listen(porta + i, '127.0.0.1', () => {
          servidor.off('error', rejeitar);
          resolver();
        });
      });
      return servidor.address().port;
    } catch (erro) {
      if (erro.code !== 'EADDRINUSE' || i + 1 >= tentativas) throw erro;
    }
  }
}

// Arranca a ferramenta ou, se já houver uma aberta para a mesma pasta ou o mesmo mapa, diz onde está
export async function arrancar({ pasta = pastaDoSite(RAIZ), mapa = mapaDoSite(RAIZ), porta = PORTA, ...opcoes } = {}) {
  const reserva = await reservar([pasta, mapa]);
  if (reserva.aberta) return { url: reserva.aberta, jaAberta: true };
  try {
    const servidor = criarServidor({ pasta, mapa, ...opcoes });
    const url = `http://127.0.0.1:${await escutar(servidor, porta)}/`;
    servidor.on('close', reserva.largar);
    reserva.anunciar(url);
    return { url, servidor, jaAberta: false };
  } catch (erro) {
    await reserva.largar();
    throw erro;
  }
}

function abrirBrowser(url) {
  const [comando, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(comando, args, { stdio: 'ignore', detached: true, windowsHide: true })
    .on('error', () => console.log('Não consegui abrir o browser: abre o endereço à mão.'))
    .unref();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ANIGMA_IMAGENS_PASTA: pasta, ANIGMA_IMAGENS_MAPA: mapa } = process.env;
  if (Boolean(pasta) !== Boolean(mapa)) {
    console.error('Define as duas variáveis, ANIGMA_IMAGENS_PASTA e ANIGMA_IMAGENS_MAPA, ou nenhuma.');
    process.exit(1);
  }
  const { url, jaAberta } = await arrancar(pasta ? { pasta: path.resolve(pasta), mapa: path.resolve(mapa) } : {}).catch((erro) => {
    console.error(erro.message);
    process.exit(1);
  });
  if (jaAberta) console.log(`A ferramenta já está aberta para esta pasta: ${url}\nUsa essa. Para a fechar: Ctrl+C no terminal onde ela está.`);
  else console.log(`Imagens do Anigma: ${url}\nPara fechar: Ctrl+C`);
  if (pasta && !jaAberta) console.log(`A gravar em ${path.resolve(pasta)} (não no site).`);
  if (!process.argv.slice(2).some((a) => /^(--)?nao-abrir$/.test(a))) abrirBrowser(url);
}
