// servidor.js — «npm run imagens»: procurar, escolher e guardar as fotos das personagens.
// Corre só neste computador (127.0.0.1) e não faz parte do site: não entra no build do Vite.
//
//   npm run imagens                 abre a página no browser
//   npm run imagens nao-abrir       só escreve o endereço
//   ANIGMA_IMAGENS_PASTA, ANIGMA_IMAGENS_MAPA   gravar noutro sítio (para experimentar)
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
import { ligacaoSegura } from './pagina/escolha.js';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const PORTA = 5180;
const pastaDoSite = (raiz) => path.join(raiz, 'public', 'imagens', 'personagens');
const mapaDoSite = (raiz) => path.join(raiz, 'js', 'jogos', 'dados', 'imagens.js');

// Os únicos ficheiros que o servidor entrega (o CSS do site dá as cores e os botões)
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
const PAGINA = {
  '/': 'index.html',
  '/estilo.css': 'estilo.css',
  '/app.js': 'app.js',
  '/webp.js': 'webp.js',
  '/escolha.js': 'escolha.js',
  '/grupo.js': 'grupo.js',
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
  wiki = procurarNaWiki,
} = {}) {
  const armazem = criarArmazem({ pasta, mapa });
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

  const rotas = {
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
  else console.log(`Imagens das personagens: ${url}\nPara fechar: Ctrl+C`);
  if (pasta && !jaAberta) console.log(`A gravar em ${path.resolve(pasta)} (não no site).`);
  if (!process.argv.slice(2).some((a) => /^(--)?nao-abrir$/.test(a))) abrirBrowser(url);
}
