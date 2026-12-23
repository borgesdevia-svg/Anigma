// Testes da ferramenta local de imagens (ferramentas/imagens). Sem rede: as respostas das fontes são
// simuladas, e as gravações vão para uma pasta temporária.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { carregarDados, JOGOS, RAIZ } from './auxiliares/carregar.js';
import { JOGOS as CONFIG } from '../js/jogos/jogos.js';
import { carregarCatalogo, criarSlugs, encontrar } from '../ferramentas/imagens/personagens.js';
import { classificarNome, mesmoNome } from '../ferramentas/imagens/nomes.js';
import { ALTERNATIVOS, eDaSerie, serieDoJogo } from '../ferramentas/imagens/series.js';
import { criarPedidor } from '../ferramentas/imagens/pedidos.js';
import { FONTES, procurarNaWiki } from '../ferramentas/imagens/fontes.js';
import { procurarImagens, repartir, semRepetidos } from '../ferramentas/imagens/procurar.js';
import { hostPermitido, obterImagem } from '../ferramentas/imagens/proxy.js';
import { escreverMapa, lerMapa, lerWebp, MAX_WEBP } from '../ferramentas/imagens/armazem.js';
import { arrancar, criarServidor, escutar } from '../ferramentas/imagens/servidor.js';
import { amostra, lerOpcoes, porContar, porVerificar, verificar } from '../ferramentas/imagens/verificar.js';
import { calcularRecorte, calcularTamanho } from '../ferramentas/imagens/pagina/webp.js';
import { comVagas, impressaoDe, ladoServe, ligacaoSegura, selecionar, tamanhoServe } from '../ferramentas/imagens/pagina/escolha.js';
import { escolhidasDe, falhar, novoGrupo, porNaFila, receber, reporAntes, temResultados, textoConta } from '../ferramentas/imagens/pagina/grupo.js';
import { medir } from '../ferramentas/imagens/medir.js';
import { reservar } from '../ferramentas/imagens/unica.js';

const CATALOGO = await carregarCatalogo(RAIZ);
const WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64'); // 1 × 1
const OUTRO_WEBP = Buffer.from(WEBP);
OUTRO_WEBP[OUTRO_WEBP.length - 1] = 1;

const semRede = () => assert.fail('os testes não podem usar a rede');

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'anigma-imagens-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// ── Listas ──────────────────────────────────────────────────
test('imagens: as personagens vêm dos ficheiros dos jogos', async () => {
  assert.deepEqual(CATALOGO.map((j) => j.id), Object.keys(CONFIG));
  for (const id of JOGOS) {
    const { personagens } = await carregarDados(id);
    const jogo = CATALOGO.find((j) => j.id === id);
    assert.equal(jogo.erro, null);
    assert.deepEqual(jogo.personagens.map((p) => p.nome), personagens.map((p) => p.nome));
  }
  assert.equal(encontrar(CATALOGO, 'dragonball', 'Goku').personagem.slug, 'goku');
  assert.equal(encontrar(CATALOGO, 'dragonball', 'Tanjiro Kamado'), null);
  assert.equal(encontrar(CATALOGO, '__proto__', 'Goku'), null);
});

test('imagens: um jogo novo aparece sozinho, e um sem dados não estraga os outros', async (t) => {
  const raiz = pastaTemporaria(t);
  fs.mkdirSync(path.join(raiz, 'js/jogos/dados'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(raiz, 'js/jogos/jogos.js'), "export const JOGOS = { naruto: { nome: 'Naruto' }, vazio: { nome: 'Vazio' } };");
  fs.writeFileSync(path.join(raiz, 'js/jogos/dados/naruto.js'), "export default { personagens: [{ nome: 'Rock Lee' }], arcos: {} };");
  const [naruto, vazio] = await carregarCatalogo(raiz);
  assert.deepEqual(naruto.personagens.map((p) => [p.nome, p.slug]), [['Rock Lee', 'rock-lee']]);
  assert.deepEqual(naruto.serie, { titulos: ['Naruto'], wiki: 'naruto' });
  assert.match(vazio.erro, /vazio\.js/);
});

test('imagens: slugs únicos, seguros e que não dependem da ordem', () => {
  for (const jogo of CATALOGO) {
    const slugs = jogo.personagens.map((p) => p.slug);
    assert.equal(new Set(slugs).size, slugs.length, jogo.id);
    for (const s of slugs) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  }
  const a = criarSlugs(['Chi-Chi', 'Chi Chi', '悟空', 'Demónio da Mão']);
  const b = criarSlugs(['Demónio da Mão', '悟空', 'Chi Chi', 'Chi-Chi']);
  assert.equal(new Set(a.values()).size, 4);
  assert.equal(a.get('Demónio da Mão'), 'demonio-da-mao');
  for (const [nome, slug] of a) assert.equal(b.get(nome), slug);
});

test('imagens: os nomes alternativos são de personagens que existem', () => {
  for (const [jogo, nomes] of Object.entries(ALTERNATIVOS)) {
    for (const nome of Object.keys(nomes)) assert.ok(encontrar(CATALOGO, jogo, nome), `${jogo}: ${nome}`);
  }
});

// ── Nomes e série ───────────────────────────────────────────
test('imagens: o mesmo nome escrito de outra maneira', () => {
  for (const [a, b] of [
    ['Itadori, Yuuji', 'Yuji Itadori'], ['Yūji Itadori', 'Yuji Itadori'], ['Satoru Gojou', 'Satoru Gojo'], ['Douma', 'Doma'],
    ["Maki Zen'in", 'Maki Zenin'], ['Chichi', 'Chi-Chi'], ['Zen-Oh', 'Zeno'], ['Piccolo Daimaou', 'Piccolo Daimaoh'],
  ]) assert.ok(mesmoNome(a, b), `${a} = ${b}`);
  assert.ok(!mesmoNome('Mai Zenin', 'Maki Zenin'));
  assert.ok(!mesmoNome('', ''));
});

test('imagens: não confunde personagens do mesmo jogo', () => {
  const nota = (jogo, nome, candidato) => {
    const { nomes, outros } = encontrar(CATALOGO, jogo, nome).personagem;
    return classificarNome([candidato], nomes, outros);
  };
  assert.equal(nota('dragonball', 'Cell', 'Cell'), 2);
  assert.equal(nota('dragonball', 'Cell', 'Cell Max'), 0);
  assert.equal(nota('dragonball', 'Goku', 'Goku Black'), 0);
  assert.equal(nota('dragonball', 'Vegeta', 'King Vegeta'), 0);
  assert.equal(nota('dragonball', 'Rei Vegeta', 'King Vegeta'), 2);
  assert.equal(nota('dragonball', 'Trunks', 'Future Trunks'), 1);
  assert.equal(nota('dragonball', 'Mestre Kame', 'Muten Roshi'), 2);
  assert.equal(nota('jujutsukaisen', 'Mai Zenin', 'Maki Zenin'), 0);
  assert.equal(nota('demonslayer', 'Demónio da Mão', 'Hand Demon'), 2);
});

test('imagens: a série é confirmada pelo título', () => {
  const ds = serieDoJogo('demonslayer', 'Demon Slayer');
  assert.ok(eDaSerie(['Kimetsu no Yaiba: Mugen Ressha-hen'], ds));
  assert.ok(eDaSerie([null, 'Demon Slayer: Entertainment District Arc'], ds));
  assert.ok(!eDaSerie(['Dragon Ball Z', undefined], ds));
  assert.ok(!eDaSerie([], ds));
});

// ── Pedidos às APIs ─────────────────────────────────────────
const resposta = (corpo, status = 200, headers = {}) => new Response(typeof corpo === 'string' ? corpo : JSON.stringify(corpo), { status, headers });

test('imagens: num 429 espera o que a API pede e tenta outra vez', async () => {
  const esperas = [];
  const respostas = [resposta('', 429, { 'retry-after': '7' }), resposta({ ok: 1 })];
  let pedidos = 0;
  let agente;
  const pedir = criarPedidor({
    fetch: async (url, o) => {
      pedidos++;
      agente = o.headers['User-Agent'];
      return respostas.shift();
    },
    intervalos: { x: 0 },
    esperar: async (ms) => esperas.push(ms),
  });
  assert.deepEqual(await pedir('x', 'https://api.exemplo/1'), { ok: 1 });
  assert.deepEqual(await pedir('x', 'https://api.exemplo/1'), { ok: 1 });
  assert.equal(pedidos, 2, 'a segunda vez vem da memória');
  assert.ok(esperas.some((ms) => ms > 6000 && ms <= 7000), String(esperas));
  assert.doesNotMatch(agente, /anigma|borges|boga/i);
});

test('imagens: o cabeçalho Accept é o que a fonte pedir', async () => {
  const vistos = [];
  const pedir = criarPedidor({ fetch: async (url, o) => (vistos.push(o.headers.Accept), resposta({})), intervalos: { x: 0 } });
  await pedir('x', 'https://a.b/1');
  await pedir('x', 'https://a.b/2', { aceitar: 'application/vnd.api+json' });
  assert.deepEqual(vistos, ['application/json', 'application/vnd.api+json']);
});

test('imagens: desiste ao fim de três tentativas e diz porquê; 404 não é erro', async () => {
  let pedidos = 0;
  const criar = (status) => criarPedidor({ fetch: async () => (pedidos++, resposta('', status)), intervalos: { x: 0 }, esperar: async () => {} });
  await assert.rejects(criar(503)('x', 'https://a.b/'), /503/);
  assert.equal(pedidos, 3);
  await assert.rejects(criar(429)('x', 'https://a.b/'), /429/);
  pedidos = 0;
  await assert.rejects(criar(403)('x', 'https://a.b/'), /403/);
  assert.equal(pedidos, 1, 'um 403 não se repete');
  assert.equal(await criar(404)('x', 'https://a.b/'), null);
});

// ── Fontes, com respostas simuladas ─────────────────────────
const alvo = (jogo, nome) => {
  const { jogo: j, personagem } = encontrar(CATALOGO, jogo, nome);
  return { serie: j.serie, nomes: personagem.nomes, outros: personagem.outros };
};

test('imagens/AniList: só a personagem certa do anime certo', async () => {
  const c = (full, titulo, n) => ({ siteUrl: `https://anilist.co/character/${n}`, name: { full, alternative: [] }, image: { large: `https://s4.anilist.co/${n}.png` }, media: { nodes: [{ title: { romaji: titulo, english: null } }] } });
  const pedir = async (api, url, { corpo }) => {
    assert.equal(api, 'anilist');
    assert.equal(corpo.variables.nome, 'Panda');
    return { data: { Page: { characters: [c('Panda', 'Shirokuma Cafe', 1), c('Panda', 'Jujutsu Kaisen', 2)] } } };
  };
  const r = await FONTES.anilist.procurar({ ...alvo('jujutsukaisen', 'Panda'), pedir });
  assert.deepEqual(r.map((o) => o.url), ['https://s4.anilist.co/2.png']);
  await assert.rejects(FONTES.anilist.procurar({ ...alvo('jujutsukaisen', 'Panda'), pedir: async () => ({ errors: [{ message: 'fora de serviço' }] }) }), /fora de serviço/);
});

test('imagens/AniList: se o nome não der nada, procura por cada palavra', async () => {
  const pedidos = [];
  const c = (full) => ({ siteUrl: 'https://anilist.co/', name: { full }, image: { large: `https://s4.anilist.co/${full[0]}.png` }, media: { nodes: [{ title: { romaji: 'Kimetsu no Yaiba' } }] } });
  const pedir = async (api, url, { corpo }) => {
    pedidos.push(corpo.variables.nome);
    return { data: { Page: { characters: corpo.variables.nome === 'Kamado' ? [c('Nezuko Kamado'), c('Tanjirou Kamado')] : [] } } };
  };
  const r = await FONTES.anilist.procurar({ ...alvo('demonslayer', 'Tanjiro Kamado'), pedir });
  assert.deepEqual(pedidos, ['Tanjiro Kamado', 'Kamado']);
  assert.deepEqual(r.map((o) => o.titulo), ['Tanjirou Kamado']);
});

test('imagens/MyAnimeList: confirma a série na ficha e junta a galeria', async () => {
  const img = (n) => ({ jpg: { image_url: `https://cdn.myanimelist.net/images/characters/${n}.jpg` } });
  const pedir = async (api, url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith('/characters')) {
      return { data: [
        { mal_id: 1, name: 'Hit', favorites: 900, url: 'https://myanimelist.net/character/1', images: img('1') },
        { mal_id: 2, name: 'Hit', favorites: 5, url: 'https://myanimelist.net/character/2', images: img('2') },
        { mal_id: 3, name: 'Hitomi', favorites: 9999, images: img('3') },
      ] };
    }
    if (pathname.endsWith('/characters/1/full')) return { data: { anime: [{ anime: { title: 'Hitman' } }], manga: [] } };
    if (pathname.endsWith('/characters/2/full')) return { data: { anime: [], manga: [{ manga: { title: 'Dragon Ball Super' } }] } };
    if (pathname.endsWith('/characters/2/pictures')) return { data: [img('2'), img('2b')] };
    return assert.fail(pathname);
  };
  const r = await FONTES.myanimelist.procurar({ ...alvo('dragonball', 'Hit'), pedir });
  assert.deepEqual(semRepetidos(r).map((o) => o.url.split('/').pop()), ['2.jpg', '2b.jpg']);
  assert.ok(r.every((o) => o.pagina === 'https://myanimelist.net/character/2'));
});

test('imagens/Kitsu: lê a série nos dados incluídos', async () => {
  const c = (id, mc) => ({ type: 'characters', id, attributes: { canonicalName: 'Rui', names: {}, image: { original: `https://media.kitsu.app/${id}.jpg`, meta: { dimensions: { original: { width: 225, height: 350 } } } } }, relationships: { mediaCharacters: { data: [{ type: 'mediaCharacters', id: mc }] } } });
  const m = (id, anime) => ({ type: 'mediaCharacters', id, relationships: { media: { data: { type: 'anime', id: anime } } } });
  const a = (id, canonicalTitle) => ({ type: 'anime', id, attributes: { canonicalTitle, titles: {} } });
  const pedir = async (api, url, { aceitar }) => {
    assert.equal(aceitar, 'application/vnd.api+json', 'sem este cabeçalho o Kitsu responde 406');
    return { data: [c('1', '10'), c('2', '20')], included: [m('10', '100'), m('20', '200'), a('100', 'Outra Série'), a('200', 'Kimetsu no Yaiba')] };
  };
  const r = await FONTES.kitsu.procurar({ ...alvo('demonslayer', 'Rui'), pedir });
  assert.deepEqual(r.map((o) => [o.url, o.largura, o.altura]), [['https://media.kitsu.app/2.jpg', 225, 350]]);
});

test('imagens/API do anime: transformações incluídas, sem outras personagens; sem API não pede nada', async () => {
  const pedir = async (api, url) => {
    assert.equal(api, 'anime');
    if (url.endsWith('?limit=100')) return { items: [{ id: 1, name: 'Goku', image: 'https://dragonball-api.com/characters/goku.webp' }, { id: 5, name: 'Freezer', image: 'https://dragonball-api.com/characters/f.webp' }] };
    if (url.endsWith('/1')) return { transformations: [{ name: 'Goku SSJ', image: 'https://dragonball-api.com/transformaciones/ssj.webp' }] };
    return { transformations: [] };
  };
  const goku = await FONTES.anime.procurar({ ...alvo('dragonball', 'Goku'), pedir });
  assert.deepEqual(goku.map((o) => o.titulo), ['Goku', 'Goku SSJ']);
  assert.ok(goku.every((o) => hostPermitido(o.url)));
  assert.deepEqual((await FONTES.anime.procurar({ ...alvo('dragonball', 'Frieza'), pedir })).map((o) => o.titulo), ['Freezer']);
  const ds = async () => ({ content: [{ id: 7, name: 'Hand Demon', img: 'https://www.demonslayer-api.com/api/v1/characters/images/7.webp' }] });
  assert.equal((await FONTES.anime.procurar({ ...alvo('demonslayer', 'Demónio da Mão'), pedir: ds })).length, 1);
  assert.deepEqual(await FONTES.anime.procurar({ ...alvo('jujutsukaisen', 'Panda'), pedir: semRede }), []);
});

test('imagens/Fandom: dá só o link da página certa', async () => {
  const pagina = "https://jujutsu-kaisen.fandom.com/wiki/Mai_Zen'in";
  const pedir = async (api, url) => {
    assert.equal(new URL(url).hostname, 'jujutsu-kaisen.fandom.com');
    return { query: { redirects: [{ from: 'Mai Zenin', to: "Mai Zen'in" }], pages: [{ title: "Mai Zen'in", fullurl: pagina }] } };
  };
  assert.equal(await procurarNaWiki({ ...alvo('jujutsukaisen', 'Mai Zenin'), pedir }), pagina);
  const semPagina = async (api, url) => (url.includes('list=search') ? { query: { search: [{ title: 'Cell Max' }] } } : { query: { pages: [{ title: 'Cell', missing: true }] } });
  assert.equal(await procurarNaWiki({ ...alvo('dragonball', 'Cell'), pedir: semPagina }), null);
  await assert.rejects(procurarNaWiki({ ...alvo('dragonball', 'Cell'), pedir: async () => null }), /dragonball\.fandom\.com/);
});

// ── Juntar resultados ───────────────────────────────────────
test('imagens: reparte pelas fontes, uma de cada à vez', () => {
  const listas = [['a1', 'a2', 'a3', 'a4'], ['b1'], [], ['d1', 'd2']];
  assert.deepEqual(repartir(listas), ['a1', 'b1', 'd1', 'a2', 'd2', 'a3', 'a4']);
  assert.deepEqual(repartir([]), []);
});

// Candidatas «fonte + nome:impressão[:lado]»; «!» não carrega
const candidata = (texto) => {
  const [id, hash = id, lado = 300] = texto.split(':');
  return { id, hash, lado: Number(lado) };
};
const lerCandidata = async ({ hash, lado }) => {
  if (hash === '!') throw new Error('caiu');
  return { hash, largura: lado, altura: lado };
};
const escolher = (candidatas, quantidade, mais = {}) => selecionar({ candidatas: candidatas.map(candidata), quantidade, carregar: lerCandidata, ...mais });
const ids = (lista) => lista.map((o) => o.id);

test('imagens: por cada repetida, pequena ou estragada entra a candidata seguinte', async () => {
  // O caso do Cell: as três primeiras fontes dão a mesma imagem
  const cell = repartir([['a1:x'], ['m1:x', 'm2', 'm3', 'm4'], ['k1:x'], ['p1', 'p2']]);
  const r = await escolher(cell, 3);
  assert.deepEqual(ids(r.fotos), ['a1', 'p1', 'm2'], 'continua repartido pelas fontes');
  assert.equal(r.repetidas, 2);

  const mista = await escolher(['a:a:50', 'b:!', 'c', 'd:c', 'e', 'f', 'g'], 3);
  assert.deepEqual(ids(mista.fotos), ['c', 'e', 'f']);
  assert.deepEqual([mista.pequenas, mista.repetidas, mista.erros.length], [1, 1, 1]);

  const pedidas = [];
  await escolher(['a', 'b', 'c', 'd', 'e'], 3, { aoPedir: (lote) => pedidas.push(...ids(lote)) });
  assert.deepEqual(pedidas, ['a', 'b', 'c'], 'não descarrega mais do que precisa');
});

test('imagens: quando se esgotam, diz quantas fotos diferentes há', async () => {
  const r = await escolher(['a:x', 'b:x', 'c:y', 'd:x'], 3);
  assert.deepEqual(ids(r.fotos), ['a', 'c']);
  assert.match(textoConta(r), /Só encontrei 2 fotos diferentes, das 3 que pediste/);
  assert.match(textoConta(await escolher(['a:x', 'b:x'], 3)), /1 foto diferente,/);
  assert.equal(textoConta(await escolher(['a', 'b', 'c'], 3)), '3 fotos diferentes.');
  assert.match(textoConta(await escolher([], 3)), /Não encontrei fotos/);
  assert.equal(textoConta(await escolher(['a:!'], 3)), '1 não carregou: caiu');
  assert.equal(textoConta(null), '');
});

test('imagens: conta com o que já está no ecrã e pára se a procura for substituída', async () => {
  const vistas = new Set(['x']);
  assert.deepEqual(ids((await escolher(['a:x', 'b', 'c'], 1, { vistas })).fotos), ['b']);
  assert.ok(vistas.has('b'));
  let continua = true;
  const decididas = [];
  const parada = await escolher(['a', 'b', 'c'], 3, {
    continua: () => continua,
    aoDecidir: (o) => {
      decididas.push(o.id);
      continua = false;
    },
  });
  assert.equal(parada, null);
  assert.deepEqual(decididas, ['a']);
});

test('imagens: no máximo n tarefas ao mesmo tempo, e uma que falhe não tranca as outras', async () => {
  const comVaga = comVagas(2);
  let agora = 0;
  let maximo = 0;
  const tarefa = (i) => async () => {
    maximo = Math.max(maximo, ++agora);
    await new Promise((r) => setImmediate(r));
    agora--;
    if (i === 1) throw new Error('caiu');
    return i;
  };
  const r = await Promise.allSettled([0, 1, 2, 3, 4].map((i) => comVaga(tarefa(i))));
  assert.equal(maximo, 2);
  assert.deepEqual(r.map((x) => x.value ?? x.reason.message), [0, 'caiu', 2, 3, 4]);
});

test('imagens: links só http(s)', async () => {
  assert.equal(ligacaoSegura('https://anilist.co/character/1'), 'https://anilist.co/character/1');
  assert.equal(ligacaoSegura('http://exemplo.com/'), 'http://exemplo.com/');
  const maus = ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///C:/x', 'blob:https://x/1', '/relativo', '', null, undefined, 7, { href: 'https://x/' }];
  for (const mau of maus) assert.equal(ligacaoSegura(mau), null, String(mau));

  const fontes = { a: { nome: 'A', procurar: async () => maus.concat('https://anilist.co/1').map((pagina, i) => ({ url: `https://s4.anilist.co/${i}.png`, pagina, titulo: 'x' })) } };
  const { opcoes } = await procurarImagens({ ...alvo('dragonball', 'Goku'), fontes, pedir: semRede });
  assert.deepEqual(opcoes.map((o) => o.pagina), [...maus.map(() => null), 'https://anilist.co/1']);
});

// ── Estado de cada personagem na página ─────────────────────
const comResultados = (nome) => {
  const g = novoGrupo({ jogo: 'dragonball', nome }, nome);
  porNaFila(g);
  receber(g, { fontes: [{ id: 'a' }], wiki: null });
  g.opcoes.push({ id: `${nome}1`, imagem: {}, escolhida: true }, { id: `${nome}2`, imagem: {}, escolhida: false });
  return g;
};

test('imagens/página: Parar não apaga os resultados nem as escolhas de quem ficou por procurar', () => {
  const goku = comResultados('Goku');
  const nova = novoGrupo({ jogo: 'dragonball', nome: 'Cell' }, 'Cell');
  const comErro = novoGrupo({ jogo: 'dragonball', nome: 'Shu' }, 'Shu');
  falhar(comErro, 'caiu');
  for (const g of [goku, nova, comErro]) porNaFila(g);
  assert.deepEqual(ids(goku.opcoes), ['Goku1', 'Goku2'], 'na fila continuam lá');
  goku.estado = 'a-procurar';
  for (const g of [goku, nova, comErro]) reporAntes(g);
  assert.deepEqual([goku.estado, nova.estado, comErro.estado, comErro.erro], ['feito', 'parado', 'erro', 'caiu']);
  assert.deepEqual(ids(escolhidasDe([goku, nova]).map((x) => x.o)), ['Goku1']);
  assert.equal(goku.fontes.length, 1);

  // Só saem quando chegam os novos
  const vez = goku.vez;
  porNaFila(goku);
  assert.deepEqual(ids(receber(goku, { fontes: [], wiki: null })), ['Goku1', 'Goku2']);
  assert.deepEqual([goku.opcoes.length, goku.vez], [0, vez + 1]);
});

test('imagens/página: o que se pode guardar está sempre desenhado', () => {
  const g = novoGrupo({ jogo: 'dragonball', nome: 'Cell' }, 'Cell');
  assert.ok(!temResultados(g));
  g.opcoes.push({ id: 'pc', blob: {}, hash: 'h', imagem: {}, escolhida: true }, { id: 'a-carregar', escolhida: true });
  assert.deepEqual(ids(escolhidasDe([g]).map((x) => x.o)), ['pc'], 'só o que já tem imagem');
  // Juntar foto do PC › Procurar › Parar
  assert.ok(temResultados(g));
  porNaFila(g);
  assert.ok(temResultados(g));
  reporAntes(g);
  assert.equal(g.estado, 'parado');
  assert.ok(temResultados(g));
  // E uma procura nova não a perde, nem a mostra repetida
  receber(g, { fontes: [], wiki: null });
  assert.ok(g.opcoes.some((o) => o.id === 'pc'));
  assert.ok(g.vistas.has('h'));
});

test('imagens: tira repetidas, minúsculas e faixas', () => {
  const lista = [{ url: 'https://s4.anilist.co/a.png?1' }, { url: 'https://s4.anilist.co/a.png?2' }, { url: 'https://s4.anilist.co/b.png' }];
  assert.equal(semRepetidos(lista).length, 2);
  assert.ok(tamanhoServe({}));
  assert.ok(tamanhoServe({ largura: 225, altura: 350 }));
  assert.ok(!tamanhoServe({ largura: 64, altura: 64 }));
  assert.ok(!tamanhoServe({ largura: 1600, altura: 200 }));
  assert.ok(ladoServe({ largura: 1600, altura: 200 }));
});

const png = (largura, altura, resto = '') => {
  const b = Buffer.alloc(32);
  b.write('\x89PNG\r\n\x1a\n', 0, 'latin1');
  b.writeUInt32BE(largura, 16);
  b.writeUInt32BE(altura, 20);
  return Buffer.concat([b, Buffer.from(resto)]);
};

test('imagens: mede PNG, JPEG, GIF, WebP e AVIF pelo cabeçalho', async () => {
  assert.deepEqual(medir(png(225, 350)), { largura: 225, altura: 350 });
  // JPEG: um segmento APP0 e uma tabela DHT (0xC4, que não é o tamanho) antes do SOF2
  const jpeg = Buffer.from('ffd8ffe000040000ffc400040000ffc2000b08015e00e1010100000000', 'hex');
  assert.deepEqual(medir(jpeg), { largura: 225, altura: 350 });
  const gif = Buffer.alloc(30);
  gif.write('GIF89a', 0, 'latin1');
  gif.writeUInt16LE(200, 6);
  gif.writeUInt16LE(100, 8);
  assert.deepEqual(medir(gif), { largura: 200, altura: 100 });
  assert.deepEqual(medir(Buffer.concat([WEBP, Buffer.from('mais')])), { largura: 1, altura: 1 });
  const avif = Buffer.alloc(48);
  avif.write('ftypavif', 4, 'latin1');
  avif.write('ispe', 24, 'latin1');
  avif.writeUInt32BE(640, 32);
  avif.writeUInt32BE(480, 36);
  assert.deepEqual(medir(avif), { largura: 640, altura: 480 });
  for (const mau of [Buffer.alloc(0), Buffer.from('<html>'.repeat(9)), jpeg.subarray(0, 12), Buffer.from(`ffd8${'00'.repeat(30)}`, 'hex')]) assert.equal(medir(mau), null);
  assert.equal(await impressaoDe(Buffer.from('a')), await impressaoDe(Buffer.from('a')));
  assert.notEqual(await impressaoDe(Buffer.from('a')), await impressaoDe(Buffer.from('b')));
});

test('imagens: uma fonte que falha ou não responde não estraga as outras', async () => {
  const o = (n) => ({ url: `https://s4.anilist.co/${n}.png`, pagina: 'https://anilist.co/', titulo: n });
  const fontes = {
    boa: { nome: 'Boa', procurar: async () => [o('1'), o('2'), { url: 'https://exemplo.com/x.png' }] },
    repetida: { nome: 'Repetida', procurar: async () => [o('1')] },
    ma: { nome: 'Má', procurar: async () => { throw new Error('caiu'); } },
    lenta: { nome: 'Lenta', procurar: () => new Promise(() => {}) },
  };
  // Mantém o processo vivo: o temporizador do AbortSignal.timeout não o faz sozinho
  const vivo = setInterval(() => {}, 20);
  const r = await procurarImagens({ ...alvo('dragonball', 'Goku'), fontes, pedir: semRede, prazo: 60 });
  clearInterval(vivo);
  assert.deepEqual(r.opcoes.map((x) => [x.titulo, x.fonte]), [['1', 'boa'], ['2', 'boa']]);
  const erros = Object.fromEntries(r.fontes.map((f) => [f.id, f.erro]));
  assert.match(erros.boa, /exemplo\.com/);
  assert.equal(erros.repetida, null);
  assert.equal(erros.ma, 'caiu');
  assert.match(erros.lenta, /a tempo/);
  const so = await procurarImagens({ ...alvo('dragonball', 'Goku'), fontes, ids: ['repetida'], pedir: semRede });
  assert.deepEqual(so.fontes.map((f) => f.id), ['repetida']);
});

// ── Proxy ───────────────────────────────────────────────────
test('imagens/proxy: só https e só os hosts das fontes', async () => {
  assert.ok(hostPermitido('https://s4.anilist.co/a.png'));
  for (const url of [
    'http://s4.anilist.co/a.png', 'https://exemplo.com/a.png', 'https://s4.anilist.co.exemplo.com/a.png', 'https://s4.anilist.co@exemplo.com/a.png',
    'https://x:y@s4.anilist.co/a.png', 'https://s4.anilist.co:8443/a.png', 'https://127.0.0.1/a.png', 'file:///C:/x.png', 'nada',
  ]) {
    assert.ok(!hostPermitido(url), url);
    await assert.rejects(obterImagem(url, { fetch: semRede }), { estado: 403 }, url);
  }
});

test('imagens/proxy: segue só redirects para hosts da lista', async () => {
  const pedidos = [];
  const criar = (destino) => async (url, o) => {
    assert.equal(o.redirect, 'manual');
    pedidos.push(url);
    return pedidos.length === 1 ? new Response(null, { status: 302, headers: { location: destino } }) : new Response('ok', { headers: { 'content-type': 'image/png' } });
  };
  assert.equal((await obterImagem('https://media.kitsu.io/a', { fetch: criar('https://media.kitsu.app/b') })).tipo, 'image/png');
  assert.deepEqual(pedidos.splice(0), ['https://media.kitsu.io/a', 'https://media.kitsu.app/b']);
  for (const mau of ['https://exemplo.com/', 'http://media.kitsu.app/b', 'http://127.0.0.1:5180/', '//exemplo.com/x']) {
    await assert.rejects(obterImagem('https://media.kitsu.io/a', { fetch: criar(mau) }), { estado: 403 }, mau);
    assert.equal(pedidos.splice(0).length, 1, mau);
  }
  const roda = async () => new Response(null, { status: 302, headers: { location: 'https://media.kitsu.io/a' } });
  await assert.rejects(obterImagem('https://media.kitsu.io/a', { fetch: roda }), /redirects a mais/);
});

test('imagens/proxy: recusa SVG, HTML, erros e ficheiros enormes', async () => {
  const com = (tipo, corpo = 'x', status = 200) => async () => new Response(corpo, { status, headers: tipo ? { 'content-type': tipo } : {} });
  const url = 'https://s4.anilist.co/a';
  await assert.rejects(obterImagem(url, { fetch: com('image/svg+xml') }), { estado: 415 });
  await assert.rejects(obterImagem(url, { fetch: com('text/html; charset=utf-8') }), { estado: 415 });
  await assert.rejects(obterImagem(url, { fetch: com('image/png', 'x', 500) }), { estado: 502 });
  await assert.rejects(obterImagem(url, { fetch: com('image/png', 'x'.repeat(50)), maxBytes: 40 }), { estado: 413 });
  assert.equal((await obterImagem(url, { fetch: com('image/jpeg; x=1') })).tipo, 'image/jpeg');
});

// ── WebP, recorte e mapa ────────────────────────────────────
test('imagens: reconhece um WebP pelos bytes', () => {
  assert.deepEqual(lerWebp(WEBP), { largura: 1, altura: 1 });
  assert.equal(lerWebp(WEBP.subarray(0, 30)), null, 'cortado');
  assert.equal(lerWebp(Buffer.concat([WEBP, Buffer.from('<script>')])), null, 'com dados a mais');
  assert.equal(lerWebp(Buffer.from(`\x89PNG\r\n\x1a\n${'x'.repeat(40)}`, 'latin1')), null);
  assert.equal(lerWebp(Buffer.alloc(0)), null);
});

test('imagens: o recorte segue a posição e nunca se amplia', () => {
  const alta = { largura: 200, altura: 500, quadrado: true };
  assert.deepEqual(calcularRecorte({ ...alta, posicao: 0 }), { x: 0, y: 0, largura: 200, altura: 200 });
  assert.deepEqual(calcularRecorte({ ...alta, posicao: 1 }), { x: 0, y: 300, largura: 200, altura: 200 });
  assert.deepEqual(calcularRecorte({ largura: 500, altura: 200, quadrado: true, posicao: 0.5 }), { x: 150, y: 0, largura: 200, altura: 200 });
  assert.deepEqual(calcularRecorte({ ...alta, quadrado: false, posicao: 1 }), { x: 0, y: 0, largura: 200, altura: 500 });
  assert.deepEqual(calcularTamanho({ largura: 1000, altura: 500 }, 256), { largura: 256, altura: 128 });
  assert.deepEqual(calcularTamanho({ largura: 200, altura: 200 }, 512), { largura: 200, altura: 200 });
  assert.deepEqual(calcularTamanho({ largura: 1000, altura: 500 }, 0), { largura: 1000, altura: 500 });
});

test('imagens: o mapa tem ordem estável, lê-se de volta e não perde o que não conhece', () => {
  const mapa = { demonslayer: { Rui: '/r' }, antigo: { Z: '/z' }, dragonball: { Vegeta: '/v', Desconhecido: '/d', Goku: '/g' } };
  const texto = escreverMapa(mapa, CATALOGO);
  assert.deepEqual(lerMapa(texto), mapa);
  assert.deepEqual(Object.keys(lerMapa(texto)), ['dragonball', 'demonslayer', 'antigo']);
  assert.deepEqual(Object.keys(lerMapa(texto).dragonball), ['Goku', 'Vegeta', 'Desconhecido']);
  assert.equal(escreverMapa(lerMapa(texto), CATALOGO), texto);
  assert.deepEqual(lerMapa(escreverMapa({ dragonball: {} }, CATALOGO)), {});
  assert.throws(() => lerMapa('export default { a: 1, }; // mexido'), /alterado à mão/);
});

test('imagens: o mapa do site é válido e as fotos existem', async () => {
  const mapa = lerMapa(fs.readFileSync(path.join(RAIZ, 'js/jogos/dados/imagens.js'), 'utf8'));
  assert.deepEqual((await import('../js/jogos/dados/imagens.js')).default, mapa);
  for (const [jogo, fotos] of Object.entries(mapa)) {
    for (const [nome, url] of Object.entries(fotos)) {
      assert.ok(encontrar(CATALOGO, jogo, nome), `${jogo}: ${nome}`);
      assert.ok(fs.existsSync(path.join(RAIZ, 'public', url)), url);
    }
  }
  const motor = fs.readFileSync(path.join(RAIZ, 'js/jogos/motor.js'), 'utf8');
  assert.match(motor, /p\.img \|\| IMAGENS\[CFG\.id\]\?\.\[p\.nome\]/);
});

test('imagens: a ferramenta não entra no build do site', () => {
  assert.doesNotMatch(fs.readFileSync(path.join(RAIZ, 'vite.config.js'), 'utf8'), /ferramentas/);
});

// ── Servidor ────────────────────────────────────────────────
async function ligar(t, opcoes = {}) {
  const base = pastaTemporaria(t);
  const pasta = path.join(base, 'fotos');
  const mapa = path.join(base, 'imagens.js');
  const servidor = criarServidor({ pasta, mapa, fetch: semRede, ...opcoes });
  const porta = await escutar(servidor, 0);
  t.after(() => new Promise((r) => {
    servidor.close(r);
    servidor.closeAllConnections();
  }));
  // http.request e não fetch: é preciso escrever o Host e o Origin
  const pedir = (method, caminho, { headers = {}, corpo } = {}) =>
    new Promise((resolver, rejeitar) => {
      const req = http.request({ host: '127.0.0.1', port: porta, method, path: caminho, headers }, async (res) => {
        const partes = [];
        for await (const p of res) partes.push(p);
        const bytes = Buffer.concat(partes);
        resolver({ status: res.statusCode, headers: res.headers, bytes, json: () => JSON.parse(bytes) });
      });
      req.on('error', rejeitar);
      req.end(corpo);
    });
  const origem = { origin: `http://127.0.0.1:${porta}` };
  const q = (o) => new URLSearchParams({ jogo: 'dragonball', personagem: 'Goku', ...o });
  return {
    pasta, mapa, porta, pedir, origem, servidor,
    lerFotos: () => lerMapa(fs.readFileSync(mapa, 'utf8')),
    guardar: (corpo, o = {}, headers = origem) => pedir('POST', `/api/guardar?${q(o)}`, { headers: { 'content-type': 'image/webp', ...headers }, corpo }),
    mandar: (acao, o = {}, headers = origem) =>
      pedir('POST', `/api/${acao}`, { headers: { 'content-type': 'application/json', ...headers }, corpo: JSON.stringify({ jogo: 'dragonball', personagem: 'Goku', ...o }) }),
  };
}

test('imagens/servidor: escuta em 127.0.0.1, passa à porta seguinte e entrega só a página', async (t) => {
  const a = await ligar(t);
  assert.equal(a.servidor.address().address, '127.0.0.1');
  const outro = criarServidor({ pasta: a.pasta, mapa: a.mapa, fetch: semRede });
  t.after(() => outro.close());
  assert.ok((await escutar(outro, a.porta)) > a.porta);

  for (const c of ['/', '/app.js', '/webp.js', '/escolha.js', '/grupo.js', '/estilo.css', '/css/base.css', '/css/fontes/sora-latin.woff2']) assert.equal((await a.pedir('GET', c)).status, 200, c);
  for (const c of ['/servidor.js', '/package.json', '/css/../package.json', '/css/fontes/..%2f..%2fpackage.json', '/css/paginas/index.css', '/api/nada']) assert.equal((await a.pedir('GET', c)).status, 404, c);
  assert.match((await a.pedir('GET', '/')).headers['content-security-policy'], /default-src 'self'/);

  const { jogos, fontes } = (await a.pedir('GET', '/api/personagens')).json();
  assert.deepEqual(jogos.map((j) => j.personagens.length), CATALOGO.map((j) => j.personagens.length));
  assert.deepEqual(jogos[0].personagens[0], { nome: 'Goku', pesquisa: 'Goku', escolhida: null, guardadas: [] });
  assert.ok(fontes.length >= 3);
});

test('imagens/servidor: uma só ferramenta por pasta; a segunda recebe o endereço da primeira', async (t) => {
  const base = pastaTemporaria(t);
  const sitio = (nome, mapa = nome) => ({ pasta: path.join(base, nome), mapa: path.join(base, `${mapa}.js`), porta: 0, fetch: semRede });
  const abertos = [];
  const abrir = async (o) => {
    const r = await arrancar(o);
    if (r.servidor) abertos.push(r.servidor);
    return r;
  };
  const fechar = (s) => new Promise((r) => s.close(r));
  t.after(() => Promise.all(abertos.filter((s) => s.listening).map(fechar)));

  // Ao mesmo tempo: só uma fica, e a outra espera pelo endereço dela
  const duas = await Promise.all([abrir(sitio('a')), abrir(sitio('a'))]);
  assert.deepEqual(duas.map((r) => r.jaAberta).sort(), [false, true]);
  assert.equal(duas[0].url, duas[1].url);
  assert.match(duas[0].url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  assert.equal(abertos.length, 1);

  assert.equal((await abrir(sitio('b', 'a'))).url, duas[0].url, 'outra pasta, o mesmo mapa');
  const outra = await abrir(sitio('b'));
  assert.equal(outra.jaAberta, false, 'outra pasta e outro mapa: pode; e a tentativa anterior não ficou com a pasta');
  assert.notEqual(outra.url, duas[0].url);

  await fechar(abertos[0]);
  assert.equal((await abrir(sitio('a'))).jaAberta, false, 'fechada a primeira, pode abrir-se outra');
});

test('imagens/servidor: se não conseguir porta, larga a pasta', async (t) => {
  const base = pastaTemporaria(t);
  const o = { pasta: path.join(base, 'x'), mapa: path.join(base, 'x.js') };
  await assert.rejects(arrancar({ ...o, porta: 70_000 }));
  const reserva = await reservar([o.pasta, o.mapa]);
  assert.equal(reserva.aberta, undefined);
  await reserva.largar();
});

test('imagens/servidor: procura com as fontes pedidas e com texto escrito à mão', async (t) => {
  const vistos = [];
  const fontes = { a: { nome: 'A', procurar: async ({ nomes, outros }) => (vistos.push([nomes, outros.length]), [{ url: 'https://s4.anilist.co/1.png', pagina: 'https://anilist.co/', titulo: 'x' }]) } };
  const s = await ligar(t, { fontes, wiki: async ({ nomes }) => { if (nomes[0] === 'Jackie Chun') throw new Error('caiu'); return 'https://dragonball.fandom.com/wiki/Master_Roshi'; } });
  const procurar = (o) => s.pedir('GET', `/api/procurar?${new URLSearchParams({ jogo: 'dragonball', personagem: 'Mestre Kame', fontes: 'a', ...o })}`);
  const r = await procurar({ texto: 'Master Roshi' });
  assert.equal(r.status, 200);
  assert.equal(r.json().opcoes.length, 1);
  assert.equal(r.json().wiki, 'https://dragonball.fandom.com/wiki/Master_Roshi');
  assert.ok(vistos[0][0].includes('Muten Roshi') && vistos[0][1] > 0);
  assert.equal((await procurar({ texto: 'Jackie Chun' })).json().wiki, null, 'sem wiki a procura continua');
  assert.deepEqual(vistos[1], [['Jackie Chun'], 0]);
  assert.equal((await procurar({ fontes: '' })).status, 400);
  assert.equal((await procurar({ fontes: 'constructor' })).status, 400);
  assert.equal((await procurar({ personagem: 'Ninguém' })).status, 404);
});

test('imagens/servidor: guardar, escolher, trocar e apagar', async (t) => {
  const s = await ligar(t);
  const um = await s.guardar(WEBP, { usar: '1' });
  assert.equal(um.status, 200);
  const [{ ficheiro, url }] = um.json().guardadas;
  assert.match(ficheiro, /^goku-[0-9a-f]{10}\.webp$/);
  assert.equal(um.json().escolhida, ficheiro);
  assert.deepEqual(fs.readFileSync(path.join(s.pasta, 'dragonball', ficheiro)), WEBP);
  assert.deepEqual(s.lerFotos(), { dragonball: { Goku: `/imagens/personagens/dragonball/${ficheiro}` } });
  assert.deepEqual((await s.pedir('GET', url)).bytes, WEBP);

  // Outro conteúdo, outro nome; «usar» não tira a que já lá está
  const dois = (await s.guardar(OUTRO_WEBP, { usar: '1' })).json();
  assert.equal(dois.guardadas.length, 2);
  assert.equal(dois.escolhida, ficheiro);
  assert.equal((await s.guardar(WEBP)).json().guardadas.length, 2, 'a mesma imagem não se repete');
  const segundo = dois.guardadas.find((g) => g.ficheiro !== ficheiro).ficheiro;
  assert.equal((await s.mandar('escolher', { ficheiro: segundo })).json().escolhida, segundo);

  // Apagar a escolhida tira-a também do mapa
  const depois = (await s.mandar('apagar', { ficheiro: segundo })).json();
  assert.equal(depois.escolhida, null);
  assert.deepEqual(depois.guardadas.map((g) => g.ficheiro), [ficheiro]);
  assert.deepEqual(s.lerFotos(), {});
  assert.equal((await s.mandar('escolher', { ficheiro: segundo })).status, 404);

  assert.equal((await s.mandar('escolher', { ficheiro })).status, 200);
  assert.equal((await s.mandar('escolher', { ficheiro: null })).json().escolhida, null);
  assert.deepEqual(fs.readdirSync(path.dirname(s.mapa)).filter((f) => f.endsWith('.tmp')), []);
});

test('imagens/servidor: gravações ao mesmo tempo não se perdem', async (t) => {
  const s = await ligar(t);
  const nomes = ['Goku', 'Vegeta', 'Gohan', 'Piccolo', 'Cell', 'Cell Max'];
  const r = await Promise.all(nomes.map((personagem) => s.guardar(WEBP, { personagem, usar: '1' })));
  assert.ok(r.every((x) => x.status === 200));
  assert.deepEqual(Object.keys(s.lerFotos().dragonball), nomes);
  const cell = (await s.pedir('GET', '/api/personagens')).json().jogos[0].personagens.find((p) => p.nome === 'Cell');
  assert.equal(cell.guardadas.length, 1, 'as fotos do Cell Max não são do Cell');
});

test('imagens/servidor: outro site não pode gravar nem apagar', async (t) => {
  const s = await ligar(t);
  const { ficheiro } = (await s.guardar(WEBP, { usar: '1' })).json().guardadas[0];
  const maus = [{}, { origin: 'https://exemplo.com' }, { origin: 'null' }, { origin: `http://127.0.0.1:${s.porta + 1}` }, { ...s.origem, host: 'exemplo.com' }, { origin: 'http://exemplo.com', host: 'exemplo.com' }];
  for (const h of maus) {
    assert.equal((await s.guardar(OUTRO_WEBP, {}, h)).status, 403, JSON.stringify(h));
    assert.equal((await s.mandar('apagar', { ficheiro }, h)).status, 403, JSON.stringify(h));
    assert.equal((await s.mandar('escolher', { ficheiro: null }, h)).status, 403, JSON.stringify(h));
  }
  assert.equal((await s.pedir('GET', '/api/personagens', { headers: { host: 'exemplo.com' } })).status, 403);
  assert.equal((await s.pedir('GET', '/api/personagens', { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
  assert.deepEqual(fs.readdirSync(path.join(s.pasta, 'dragonball')), [ficheiro]);
  assert.equal(s.lerFotos().dragonball.Goku.split('/').pop(), ficheiro);
});

test('imagens/servidor: recusa jogos, personagens, ficheiros e caminhos inválidos', async (t) => {
  const s = await ligar(t);
  for (const o of [{ jogo: 'onepiece' }, { jogo: '..' }, { jogo: '__proto__' }, { personagem: 'Ninguém' }, { personagem: '../Goku' }, { jogo: 'demonslayer' }]) {
    assert.equal((await s.guardar(WEBP, o)).status, 404, JSON.stringify(o));
  }
  for (const mau of [Buffer.from('x'.repeat(100)), Buffer.alloc(0), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), WEBP.subarray(0, 20)]) assert.equal((await s.guardar(mau)).status, 415);
  assert.equal((await s.guardar(Buffer.alloc(MAX_WEBP + 1))).status, 413);
  assert.ok(!fs.existsSync(s.pasta), 'nada foi gravado');

  const vizinho = path.join(s.pasta, 'fora.webp');
  fs.mkdirSync(s.pasta, { recursive: true });
  fs.writeFileSync(vizinho, WEBP);
  for (const ficheiro of ['../fora.webp', '..\\fora.webp', 'goku-../../fora.webp', vizinho, 'vegeta-0123456789.webp', 'goku-0123456789.webp/..', '', undefined, 7, ['goku-0123456789.webp']]) {
    assert.equal((await s.mandar('apagar', { ficheiro })).status, 400, String(ficheiro));
    assert.equal((await s.mandar('escolher', { ficheiro })).status, 400, String(ficheiro));
  }
  const ler = await s.pedir('GET', `/api/guardada?${new URLSearchParams({ jogo: 'dragonball', personagem: 'Goku', ficheiro: '../fora.webp' })}`);
  assert.equal(ler.status, 400);
  assert.ok(fs.existsSync(vizinho));
  assert.equal((await s.pedir('POST', '/api/apagar', { headers: { ...s.origem, 'content-type': 'text/plain' }, corpo: '{}' })).status, 415);
});

test('imagens/servidor: a imagem passa pelo proxy com o tipo certo', async (t) => {
  const s = await ligar(t, { fetch: async () => new Response(WEBP, { headers: { 'content-type': 'image/webp' } }) });
  const boa = await s.pedir('GET', `/api/imagem?${new URLSearchParams({ url: 'https://s4.anilist.co/a.webp' })}`);
  assert.equal(boa.status, 200);
  assert.equal(boa.headers['content-type'], 'image/webp');
  assert.equal(boa.headers['x-content-type-options'], 'nosniff');
  assert.deepEqual(boa.bytes, WEBP);
  assert.equal((await s.pedir('GET', '/api/imagem?url=https://exemplo.com/a.png')).status, 403);
  assert.equal((await s.pedir('GET', '/api/imagem')).status, 403);
});

test('imagens/servidor: um mapa estragado não é substituído', async (t) => {
  const s = await ligar(t);
  fs.writeFileSync(s.mapa, 'export default { mexido: ');
  assert.equal((await s.guardar(WEBP, { usar: '1' })).status, 500);
  assert.equal(fs.readFileSync(s.mapa, 'utf8'), 'export default { mexido: ');
});

// ── Verificador ─────────────────────────────────────────────
test('imagens/verificar: opções e amostra', () => {
  assert.deepEqual(lerOpcoes([]), { curto: 0, jogo: null, recomecar: false });
  assert.deepEqual(lerOpcoes(['curto', 'jogo=dragonball']), { curto: 3, jogo: 'dragonball', recomecar: false });
  assert.deepEqual(lerOpcoes(['--curto=5', '--recomecar']), { curto: 5, jogo: null, recomecar: true });
  assert.throws(() => lerOpcoes(['curta']), /Não conheço/);
  assert.deepEqual(amostra([1, 2, 3, 4, 5], 3), [1, 3, 5]);
  assert.deepEqual(amostra([1, 2], 3), [1, 2]);
  assert.deepEqual(amostra([1, 2], 0), [1, 2]);
});

test('imagens/verificar: pára, continua, repete os erros e não grava fotos', async (t) => {
  const destino = pastaTemporaria(t);
  const antes = fs.readFileSync(path.join(RAIZ, 'js/jogos/dados/imagens.js'), 'utf8');
  const parar = new AbortController();
  let feitas = 0;
  let falha = true;
  let imagemFalha = false;
  const o = (n) => ({ url: `https://s4.anilist.co/${n}.png`, pagina: 'https://anilist.co/', titulo: n });
  const fontes = {
    boa: { nome: 'Boa', procurar: async ({ nomes }) => {
      if (++feitas === 2) parar.abort();
      return ['1', '4', '2', '3'].map((n) => o(`${nomes[0]}${n}`)); // a 4 é a 1 com outro endereço
    } },
    instavel: { nome: 'Instável', procurar: async () => { if (falha) throw new Error('caiu | hoje'); return []; } },
  };
  const comum = { emParalelo: 1, raiz: RAIZ, destino, fontes, pedir: semRede, dizer: () => {}, opcoes: lerOpcoes(['curto', 'jogo=demonslayer']), fetch: async (url) => { if (imagemFalha) throw new Error('rede'); return new Response(png(225, 350, url.replace('4.png', '1.png')), { headers: { 'content-type': 'image/png' } }); } };

  const primeiro = await verificar({ ...comum, sinal: parar.signal });
  assert.equal(primeiro.feitas, 1, 'a que ficou a meio não conta');
  assert.equal((await verificar(comum)).feitas, 3);
  assert.equal(feitas, 4, 'da primeira só se repete a fonte que falhou');

  falha = false;
  const fim = await verificar(comum);
  assert.deepEqual([fim.feitas, fim.comMinimo, fim.abaixo.length], [3, 3, 0]);
  assert.equal(fim.fontes.instavel.respondeu, 3);
  assert.deepEqual([fim.fontes.boa.opcoes, fim.fontes.boa.fotos], [12, 9], 'a repetida não conta');
  const paralela = await verificar({ ...comum, emParalelo: 4, opcoes: lerOpcoes(['curto', 'jogo=demonslayer', 'recomecar']) });
  assert.deepEqual([paralela.feitas, paralela.comMinimo], [3, 3]);
  const total = feitas;
  await verificar(comum);
  assert.equal(feitas, total, 'o que já está feito não se repete');

  // Imagens que não carregam: ficam no relatório e, na corrida seguinte, só elas se repetem
  imagemFalha = true;
  const semImagens = await verificar({ ...comum, opcoes: lerOpcoes(['curto', 'jogo=demonslayer', 'recomecar']) });
  assert.deepEqual([semImagens.comMinimo, semImagens.abaixo.length, semImagens.fontes.boa.imagensMas.length], [0, 3, 12]);
  imagemFalha = false;
  const antesDeContar = feitas;
  assert.equal((await verificar(comum)).comMinimo, 3);
  assert.equal(feitas, antesDeContar, 'não volta a pedir às fontes');
  assert.ok(porContar(undefined) && porContar({}) && !porContar({ fotos: [], imagensMas: [] }));

  assert.deepEqual(fs.readdirSync(destino).sort(), ['relatorio.json', 'relatorio.md']);
  assert.match(fs.readFileSync(path.join(destino, 'relatorio.md'), 'utf8'), /Tanjiro Kamado \| 3 \|/);
  assert.equal(fs.readFileSync(path.join(RAIZ, 'js/jogos/dados/imagens.js'), 'utf8'), antes);
});

test('imagens/verificar: refaz quando os nomes alternativos mudam', () => {
  const registo = { nomes: ['A'], fontes: { x: { total: 1, erro: null, opcoes: [] }, y: { total: 0, erro: 'caiu' }, antiga: { total: 1, erro: null, exemplos: [] } } };
  assert.deepEqual(porVerificar(registo, { nomes: ['A'] }, ['x']), []);
  assert.deepEqual(porVerificar(registo, { nomes: ['A'] }, ['x', 'y', 'nova', 'antiga']), ['y', 'nova', 'antiga']);
  assert.deepEqual(porVerificar(registo, { nomes: ['B', 'A'] }, ['x', 'y']), ['x', 'y']);
  assert.deepEqual(porVerificar(undefined, { nomes: ['A'] }, ['x']), ['x']);
});