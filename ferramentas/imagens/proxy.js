// proxy.js — vai buscar uma imagem às fontes, para a página a poder pôr num canvas (sem CORS).
// Só https, só estes hosts (também depois de cada redirect) e só imagens raster.
import { ANIGMA_STORAGE_URL } from '../../js/core/config.js';
import { AGENTE } from './pedidos.js';

const HOSTS = new Set([
  's4.anilist.co',
  'cdn.myanimelist.net',
  'media.kitsu.app',
  'media.kitsu.io',
  'dragonball-api.com',
  'www.demonslayer-api.com',
  'w.wallhaven.cc',
  'th.wallhaven.cc',
  'safebooru.org', // os GIFs dos avatares
  new URL(ANIGMA_STORAGE_URL).hostname, // as imagens públicas do próprio site: os quatro primeiros avatares
]);
const TIPOS = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif']);
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_REDIRECTS = 3;

export class ErroProxy extends Error {
  constructor(mensagem, estado = 502) {
    super(mensagem);
    this.estado = estado;
  }
}

export function hostPermitido(endereco) {
  if (!URL.canParse(endereco)) return false;
  const u = new URL(endereco);
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && HOSTS.has(u.hostname);
}

export async function obterImagem(endereco, { fetch = globalThis.fetch, prazo = 25_000, maxBytes = MAX_BYTES } = {}) {
  const sinal = AbortSignal.timeout(prazo);
  let url = endereco;
  try {
    for (let salto = 0; salto <= MAX_REDIRECTS; salto++) {
      if (!hostPermitido(url)) {
        throw new ErroProxy(salto ? 'A imagem redireciona para um site fora da lista.' : 'Só se carregam imagens das fontes da ferramenta.', 403);
      }
      const r = await fetch(url, {
        redirect: 'manual',
        signal: sinal,
        headers: { 'User-Agent': AGENTE, Accept: 'image/webp,image/png,image/jpeg,image/gif;q=0.8' },
      });
      if (r.status >= 300 && r.status < 400) {
        const destino = r.headers.get('location');
        await r.body?.cancel();
        if (!destino || !URL.canParse(destino, url)) throw new ErroProxy('A fonte respondeu com um redirect inválido.');
        url = new URL(destino, url).href;
        continue;
      }
      if (!r.ok) {
        await r.body?.cancel();
        throw new ErroProxy(`A fonte respondeu ${r.status}.`);
      }
      const tipo = (r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (!TIPOS.has(tipo)) {
        await r.body?.cancel();
        throw new ErroProxy(`Isto não é uma imagem aceite (${tipo || 'sem tipo'}).`, 415);
      }
      // O content-length pode faltar ou mentir: conta-se o que chega
      const partes = [];
      let total = 0;
      for await (const parte of r.body ?? []) {
        total += parte.length;
        if (total > maxBytes) throw new ErroProxy('A imagem é grande demais.', 413);
        partes.push(parte);
      }
      return { tipo, bytes: Buffer.concat(partes) };
    }
    throw new ErroProxy('A imagem tem redirects a mais.');
  } catch (erro) {
    if (erro instanceof ErroProxy) throw erro;
    throw new ErroProxy(erro.name === 'TimeoutError' ? 'A imagem demorou demais a chegar.' : 'Não foi possível carregar a imagem.');
  }
}
