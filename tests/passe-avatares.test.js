// Testes dos separadores «Passe» e «Avatares» da ferramenta de imagens (ferramentas/imagens) e do que
// o site lê deles. Sem rede, e com as gravações numa pasta temporária.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { RAIZ } from './auxiliares/carregar.js';
import { desenharHtml } from '../vite.config.js';
import { ANIGMA_AVATAR_PADRAO } from '../js/core/config.js';
import { anigmaAvatarUrl, anigmaCriarMedia, anigmaPreCarregar } from '../js/core/util.js';
import { AVATARES, AVATARES_CAIXAS, AVATARES_ORIGINAIS, avatarDaCaixa, infoDoPremio, juntarAvatares, RARITY_CONFIG } from '../js/features/avatares.js';
import { AVATARES_PASSE, BANNERS_PASSE, CABECALHO_PASSE, juntarBanners, nomeCosmetico, ORIGINAIS_PASSE } from '../js/features/passe-cosmeticos.js';
import { lerMapa } from '../ferramentas/imagens/armazem.js';
import { nomeBanner } from '../js/features/banners.js';
import { BANNER_ANIMADO, converterAnimado, converterBanner, juntarTempos, LADO_ANIMADO, MAX_ANIMADO, MAX_BANNER, MAX_ORIGINAL } from '../ferramentas/imagens/animar.js';
import { FUNDOS } from '../ferramentas/imagens/fundos.js';
import { escreverFotosPasse, lerEspacos, MAX_FOTO, MEDIDAS } from '../ferramentas/imagens/passe.js';
import { eSugestiva, GIFS, GIFS_POR_FOLHA } from '../ferramentas/imagens/gifs.js';
import { criarPedidor } from '../ferramentas/imagens/pedidos.js';
import { hostPermitido, obterImagem } from '../ferramentas/imagens/proxy.js';
import { criarServidor, escutar } from '../ferramentas/imagens/servidor.js';
import { gerarSql, RARIDADES } from '../ferramentas/imagens/sql-avatares.js';
import { formatoQueFicaParado, lerAnimacao, lerGif, lerWebpAnimado } from '../ferramentas/imagens/pagina/animacao.js';
import { bannerComNome, lerNomeBanner } from '../ferramentas/imagens/pagina/escolha.js';
import { calcularCorte, posicaoNaCaixa } from '../ferramentas/imagens/pagina/recorte.js';

const ler = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const semRede = () => assert.fail('os testes não podem usar a rede');
const ORIGINAIS = Object.keys(AVATARES_ORIGINAIS);

// ── Imagens de teste ────────────────────────────────────────
const parada = (largura, altura, cor = '#a02040') => sharp({ create: { width: largura, height: altura, channels: 3, background: cor } });
const webp = (largura, altura, cor) => parada(largura, altura, cor).webp().toBuffer();

// Cada fotograma tem uma cor; ruido: píxeis ao acaso, que não comprimem
function animada(formato, { largura = 40, altura = 30, fotogramas = 3, espera = 120, ruido = false } = {}) {
  const dados = Buffer.alloc(largura * altura * fotogramas * 3);
  let semente = 7;
  for (let i = 0; i < dados.length; i++) {
    semente = (semente * 1103515245 + 12345) % 2 ** 31;
    dados[i] = ruido ? semente >> 16 : (Math.floor(i / (largura * altura * 3)) * 70 + (i % 3) * 40) % 256;
  }
  const imagem = sharp(dados, { raw: { width: largura, height: altura * fotogramas, channels: 3, pageHeight: altura } });
  return imagem.toFormat(formato, { delay: Array(fotogramas).fill(espera), loop: 0 }).toBuffer();
}

// ── Recorte ─────────────────────────────────────────────────
test('recorte: 16:5 e quadrado, sempre dentro da imagem', () => {
  assert.deepEqual(calcularCorte({ largura: 1920, altura: 1080, proporcao: 3.2 }), { x: 0, y: 240, largura: 1920, altura: 600 });
  assert.deepEqual(calcularCorte({ largura: 1600, altura: 500, proporcao: 3.2 }), { x: 0, y: 0, largura: 1600, altura: 500 });
  assert.deepEqual(calcularCorte({ largura: 4000, altura: 500, proporcao: 3.2, x: 1 }), { x: 2400, y: 0, largura: 1600, altura: 500 });
  assert.deepEqual(calcularCorte({ largura: 300, altura: 450, proporcao: 1, y: 0 }), { x: 0, y: 0, largura: 300, altura: 300 });
  for (const proporcao of [3.2, 1]) {
    for (const [largura, altura] of [[1920, 1080], [333, 777], [5001, 121], [120, 120]]) {
      for (const zoom of [0.2, 1, 1.37, 5]) {
        for (const x of [-1, 0, 0.33, 1, 2]) {
          const c = calcularCorte({ largura, altura, proporcao, zoom, x, y: x });
          assert.ok(Object.values(c).every(Number.isInteger));
          assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.largura <= largura && c.y + c.altura <= altura, JSON.stringify(c));
          assert.ok(Math.abs(c.largura - c.altura * proporcao) <= proporcao, 'a proporção mantém-se');
        }
      }
    }
  }
  const p = posicaoNaCaixa({ x: 100, y: 50, largura: 200, altura: 200 }, { largura: 400, altura: 300 });
  assert.deepEqual(p, { width: '200%', height: '150%', left: '-50%', top: '-25%' });
  assert.deepEqual(MEDIDAS, { cabecalho: { largura: 1600, altura: 500 }, banner: { largura: 1600, altura: 500 }, avatar: { largura: 512, altura: 512 } });
});

// ── GIF e WebP animado ──────────────────────────────────────
test('animação: lê GIF e WebP animado, e recusa ficheiros parados, cortados ou de outro tipo', async () => {
  const gif = await animada('gif');
  const web = await animada('webp');
  const esperado = { largura: 40, altura: 30, fotogramas: 3, duracao: 360 };
  assert.deepEqual(lerGif(gif), esperado);
  assert.deepEqual(lerWebpAnimado(web), esperado);
  assert.deepEqual(lerAnimacao(new Uint8Array(gif)), esperado, 'também lê o que vem do browser');
  assert.equal(lerWebpAnimado(gif), null);

  const gifParado = await parada(20, 20).gif().toBuffer();
  assert.equal(lerGif(gifParado).fotogramas, 1);
  for (const nada of [gifParado, await webp(20, 20), Buffer.alloc(0), Buffer.from('GIF89a'), Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), Buffer.from('GIF89a' + 'x'.repeat(200)), web.subarray(0, web.length - 20)]) {
    assert.equal(lerAnimacao(nada), null);
  }
  assert.equal((lerGif(gif.subarray(0, 60))?.fotogramas ?? 0) < 3, true, 'um GIF cortado não conta os fotogramas que faltam');
});

test('animação: a conversão recorta, encolhe e não perde o movimento', async () => {
  const gif = await animada('gif', { largura: 400, altura: 300, fotogramas: 6 });
  const feito = await converterAnimado(gif, { x: 100, y: 0, lado: 300 });
  const a = lerWebpAnimado(feito);
  assert.deepEqual([a.largura, a.altura, a.fotogramas, a.duracao], [LADO_ANIMADO, LADO_ANIMADO, 6, 720]);
  assert.ok(feito.length <= MAX_ANIMADO);
  assert.equal(lerWebpAnimado(await converterAnimado(await animada('webp'), { x: 0, y: 0, lado: 30 })).fotogramas, 3);

  for (const corte of [{ x: 101, y: 0, lado: 300 }, { x: -1, y: 0, lado: 100 }, { x: 0, y: 0, lado: 8 }, { x: NaN, y: 0, lado: 100 }, { x: 0.5, y: 0, lado: 100 }]) {
    await assert.rejects(converterAnimado(gif, corte), /recorte/);
  }
  await assert.rejects(converterAnimado(await webp(64, 64), { x: 0, y: 0, lado: 64 }), { estado: 415 });
});

test('animação: se não couber baixa o tamanho, e se mesmo assim não der avisa em vez de cortar', async () => {
  const gif = await animada('gif', { largura: 128, altura: 128, fotogramas: 4, ruido: true });
  const corte = { x: 0, y: 0, lado: 128 };
  const inteiro = await converterAnimado(gif, corte);
  const apertado = await converterAnimado(gif, corte, { maximo: Math.floor(inteiro.length / 2) });
  assert.ok(apertado.length <= inteiro.length / 2);
  assert.equal(lerWebpAnimado(apertado).fotogramas, 4);
  await assert.rejects(converterAnimado(gif, corte, { maximo: 1000 }), (e) => e.estado === 413 && /limite é 1 KB/.test(e.message) && /4 fotogramas/.test(e.message));
  const comprido = await animada('gif', { largura: 16, altura: 16, fotogramas: 601 });
  await assert.rejects(converterAnimado(comprido, { x: 0, y: 0, lado: 16 }), /comprido demais/);
});

// ── O ficheiro do passe ─────────────────────────────────────
test('passe: os espaços são o cabeçalho, os 6 banners e os 9 avatares, separados', async () => {
  const espacos = await lerEspacos(RAIZ);
  assert.deepEqual(['cabecalho', 'banner', 'avatar'].map((t) => espacos.filter((e) => e.tipo === t).length), [1, 6, 9]);
  assert.ok(espacos.filter((e) => e.tipo === 'avatar').every((e) => e.id.startsWith('sp_sao_')));
  assert.equal(new Set(espacos.map((e) => e.id)).size, 16);
  for (const e of espacos) assert.ok(fs.existsSync(path.join(RAIZ, 'public', e.original)), `${e.id}: o desenho original continua lá`);
});

test('passe: o ficheiro gerado lê-se, tem ordem estável e só aponta para fotos que existem', async () => {
  const espacos = await lerEspacos(RAIZ);
  const [b1, b2] = espacos.filter((e) => e.tipo === 'banner').map((e) => e.id);
  const mapa = { banners: { [b2]: '/b.webp', [b1]: '/a.webp' }, cabecalho: '/c.webp', avatares: {} };
  const texto = escreverFotosPasse(mapa, espacos);
  assert.deepEqual(lerMapa(texto), mapa);
  assert.ok(texto.indexOf(b1) < texto.indexOf(b2));
  assert.match(texto, /^\/\/ passe-imagens\.js — GERADO/);

  const real = lerMapa(ler('js/features/passe-imagens.js'));
  assert.equal(escreverFotosPasse(real, espacos).replace(/\r/g, ''), ler('js/features/passe-imagens.js').replace(/\r/g, ''));
  const urls = [real.cabecalho, ...Object.values(real.avatares), ...Object.values(real.banners), ...Object.values(real.animados ?? {})].filter(Boolean);
  for (const u of urls) {
    assert.match(u, /^\/imagens\/passe\/fotos\/[a-z0-9-]+-[0-9a-f]{10}(-anim)?\.webp$/);
    assert.ok(fs.existsSync(path.join(RAIZ, 'public', u)), u);
  }
  // Por cima dos valores de origem, com os mesmos ids
  assert.deepEqual(Object.keys(AVATARES_PASSE), Object.keys(ORIGINAIS_PASSE.avatares));
  assert.deepEqual(Object.keys(BANNERS_PASSE), Object.keys(ORIGINAIS_PASSE.banners));
  assert.equal(CABECALHO_PASSE.img, real.cabecalho ?? ORIGINAIS_PASSE.cabecalho.img);
});

test('passe: nomes e animação entram por cima do original, e um ficheiro sem eles continua a servir', async () => {
  const espacos = await lerEspacos(RAIZ);
  const antigo = { avatares: {}, banners: { sp_sao_campo: '/a.webp' } };
  assert.deepEqual(lerMapa(escreverFotosPasse(antigo, espacos)), antigo, 'sem nomes nem animados, o ficheiro fica igual ao antigo');
  assert.deepEqual(lerMapa(escreverFotosPasse({ ...antigo, nomes: {}, animados: {} }, espacos)), antigo);
  const semNomes = juntarBanners(antigo);
  assert.deepEqual([semNomes.sp_sao_campo.nome, semNomes.sp_sao_campo.img, semNomes.sp_sao_campo.animado], ['Campo de Partida', '/a.webp', undefined]);
  assert.equal(juntarBanners({}).sp_sao_final.nome, 'O Último Andar');

  const novo = { avatares: {}, banners: { sp_sao_final: '/f.webp' }, nomes: { sp_sao_campo: 'Kirito & "Asuna" <3', sp_sao_final: 'Fim' }, animados: { sp_sao_final: '/f-anim.webp', sp_sao_lago: '/x-anim.webp' } };
  assert.deepEqual(lerMapa(escreverFotosPasse(novo, espacos)), { ...novo, animados: novo.animados });
  const b = juntarBanners(novo);
  assert.equal(b.sp_sao_campo.nome, 'Kirito & "Asuna" <3');
  assert.equal(b.sp_sao_campo.img, ORIGINAIS_PASSE.banners.sp_sao_campo.img, 'o nome não precisa de foto');
  assert.deepEqual([b.sp_sao_final.img, b.sp_sao_final.animado], ['/f.webp', '/f-anim.webp']);
  assert.equal(b.sp_sao_lago.animado, undefined, 'só anima o banner marcado');
  assert.deepEqual(Object.keys(b), Object.keys(ORIGINAIS_PASSE.banners), 'os ids nunca mudam');
  assert.deepEqual(espacos.filter((e) => e.aceitaAnimado).map((e) => e.id), ['sp_sao_final']);

  // O nome do site ganha ao que ficou guardado na conta; os que o site não conhece ficam com o da conta
  const { nome } = BANNERS_PASSE.sp_sao_campo;
  assert.equal(nomeBanner('sp_sao_campo', 'nome antigo'), nome);
  assert.equal(nomeCosmetico({ type: 'banner', val: 'sp_sao_campo', name: 'nome antigo' }), nome);
  assert.equal(nomeBanner('sp_frieren_banner', 'Frieren'), 'Frieren');
  assert.equal(nomeBanner('constructor'), 'Banner');
});

test('passe: o nome de um banner é limpo e validado, e um repetido só avisa', () => {
  assert.deepEqual(lerNomeBanner('  Castelo de Aincrad '), { nome: 'Castelo de Aincrad' });
  for (const bom of ['A', 'x'.repeat(40), 'Kirito & "Asuna" <3', '⚔️ Duelo 👨‍👩‍👧', '剣']) assert.deepEqual(lerNomeBanner(bom), { nome: bom.normalize('NFC') });
  for (const mau of ['', '   ', 'x'.repeat(41), 'a\nb', 'a\r\nb', 'a\tb', 'a\u0000b', 'a\u2028b', 'a\u202eb', '\u200d', null, undefined, 7, {}]) assert.ok(lerNomeBanner(mau).erro, JSON.stringify(mau));
  const espacos = [{ id: 'a', tipo: 'banner', nome: 'Lago' }, { id: 'b', tipo: 'banner', nome: 'Bosque' }, { id: 'c', tipo: 'avatar', nome: 'Luz' }];
  assert.equal(bannerComNome(espacos, 'b', ' lago ').id, 'a');
  assert.equal(bannerComNome(espacos, 'a', 'Lago'), undefined, 'o próprio não conta');
  assert.equal(bannerComNome(espacos, 'a', 'Luz'), undefined, 'os avatares não contam');
});

test('banner animado: não amplia, cabe no limite, guarda a parada e mantém a duração', async () => {
  const parada = MEDIDAS.banner;
  const pequeno = await animada('gif', { largura: 330, altura: 120, fotogramas: 6 });
  const f = await converterBanner(pequeno, { x: 4, y: 10, largura: 320, altura: 100 }, parada);
  const a = lerWebpAnimado(f.animado);
  assert.deepEqual([a.largura, a.altura, a.fotogramas, a.duracao], [320, 100, 6, 720]);
  assert.equal(lerAnimacao(f.parado), null);
  const m = await sharp(f.parado).metadata();
  assert.deepEqual([m.format, m.width, m.height], ['webp', 1600, 500]);
  assert.equal(MAX_BANNER, 2 * 1024 * 1024);

  const grande = await converterBanner(await animada('webp', { largura: 1600, altura: 500, fotogramas: 2 }), { x: 0, y: 0, largura: 1600, altura: 500 }, parada);
  assert.deepEqual([grande.largura, grande.altura], [BANNER_ANIMADO.largura, BANNER_ANIMADO.altura]);

  // Apertado: tira fotogramas, mas dura o mesmo
  const ruido = await animada('gif', { largura: 640, altura: 200, fotogramas: 8, espera: 40, ruido: true });
  const corte = { x: 0, y: 0, largura: 640, altura: 200 };
  const inteiro = await converterBanner(ruido, corte, parada);
  const apertado = await converterBanner(ruido, corte, parada, { maximo: Math.floor(inteiro.animado.length / 3) });
  assert.ok(apertado.animado.length <= inteiro.animado.length / 3);
  assert.equal(apertado.fotogramas, 4);
  assert.equal(lerWebpAnimado(apertado.animado).duracao, 320);
  await assert.rejects(converterBanner(ruido, corte, parada, { maximo: 1000 }), { estado: 413 });
  assert.deepEqual(juntarTempos([10, 20, 30, 40, 50], 2), [{ indice: 0, espera: 30 }, { indice: 2, espera: 70 }, { indice: 4, espera: 50 }]);

  for (const mau of [{ x: 0, y: 0, largura: 641, altura: 200 }, { x: 1, y: 0, largura: 640, altura: 200 }, { x: 0, y: 0, largura: 200, altura: 200 }, { x: 0, y: 0, largura: 32, altura: 10 }, { x: NaN, y: 0, largura: 640, altura: 200 }]) {
    await assert.rejects(converterBanner(ruido, mau, parada), /recorte/);
  }
  await assert.rejects(converterBanner(await animada('gif', { largura: 64, altura: 20, fotogramas: 301 }), { x: 0, y: 0, largura: 64, altura: 20 }, parada), /comprido demais/);
});

test('passe: o Season Pass e o cartão do início mostram a arte do cabeçalho', () => {
  for (const [pagina, classe] of [['season-pass.html', 'sp-hero-arte'], ['index.html', 'home-pass-art']]) {
    const img = desenharHtml(ler(pagina), pagina).match(new RegExp(`<img class="${classe}"[^>]*>`))?.[0];
    assert.ok(img?.includes(`src="${CABECALHO_PASSE.img}"`), pagina);
    assert.ok(img.includes('object-position'), pagina);
  }
});

// ── Avatares das caixas e SQL 16 ────────────────────────────
const linhasDoSql = (sql) => JSON.parse(sql.match(/\$avatares\$([\s\S]+?)\$avatares\$/)[1]);

test('avatares: o ficheiro gerado é válido e nenhum avatar acaba em .gif', () => {
  const real = lerMapa(ler('js/features/avatares-caixas.js'));
  for (const [id, a] of Object.entries(real)) {
    assert.ok(RARIDADES.includes(a.raridade) && a.nome, id);
    if (ORIGINAIS.includes(id)) continue;
    assert.match(id, /^av_[a-z0-9-]+_[0-9a-f]{10}$/);
    assert.ok(fs.existsSync(path.join(RAIZ, 'public', a.img)), a.img);
  }
  for (const id of ORIGINAIS) assert.ok(AVATARES_CAIXAS[id], 'os quatro primeiros nunca desaparecem');
  assert.deepEqual(RARIDADES, Object.keys(RARITY_CONFIG));
});

test('SQL 16: está de acordo com a lista do site', () => {
  assert.equal(ler('supabase/sql/16_avatares_caixas.sql').replace(/\r/g, ''), gerarSql(AVATARES_CAIXAS), 'corre a ferramenta outra vez');
  const sai = linhasDoSql(ler('supabase/sql/16_avatares_caixas.sql')).filter((l) => l.sai);
  for (const r of RARIDADES) assert.deepEqual(sai.filter((l) => l.raridade === r).map((l) => l.valor), AVATARES[r]);
});

test('SQL 16: a soma das probabilidades de cada raridade fica igual, com mais ou menos avatares', () => {
  // Os limites do servidor (07): 60, 90, 99 e 100
  const linhas = ler('supabase/sql/07_catalogo.sql').match(/^\{"caixa": "caixa_avatar_1".*\}/gm).map((l) => JSON.parse(l));
  const ate = RARIDADES.map((r) => linhas.find((l) => l.raridade === r).ate);
  const novos = juntarAvatares({
    av_a_0000000001: { nome: 'A', raridade: 'easy' },
    av_b_0000000002: { nome: 'B', raridade: 'easy', animado: true },
    av_c_0000000003: { nome: 'C', raridade: 'impossible' },
    av_d_0000000004: { nome: 'D', raridade: 'hard', retirado: true },
  });
  for (const lista of [AVATARES_CAIXAS, novos]) {
    const sql = gerarSql(lista);
    const sai = linhasDoSql(sql).filter((l) => l.sai);
    const cada = (l) => (ate[RARIDADES.indexOf(l.raridade)] - (ate[RARIDADES.indexOf(l.raridade) - 1] ?? 0)) / sai.filter((o) => o.raridade === l.raridade).length;
    for (const r of RARIDADES) {
      const soma = sai.filter((l) => l.raridade === r).reduce((s, l) => s + cada(l), 0);
      assert.ok(Math.abs(soma - RARITY_CONFIG[r].chance) < 1e-9, `${r}: ${soma}`);
    }
    // Só escreve premios, numa transação; nada de ate, nem das contas dos jogadores
    const semComentarios = sql.replace(/--.*$/gm, '');
    assert.deepEqual(semComentarios.match(/\b(update|insert|delete|drop|alter|create|truncate|grant)\b[^\n]*/gi), ['update public.catalogo_caixas c']);
    assert.match(semComentarios, /set premios = n\.premios/);
    assert.match(semComentarios, /^\s*begin;[\s\S]*commit;[\s\S]*select/);
  }
});

test('SQL 16: recusa raridades vazias ou desconhecidas e valores que saiam das aspas ou caiam na regra dos GIFs', () => {
  const com = (extra) => () => gerarSql(juntarAvatares(extra));
  assert.throws(com({ [ORIGINAIS[3]]: { nome: 'R', raridade: 'impossible', retirado: true } }), /sem avatares/);
  assert.throws(com({ av_a: { nome: 'A', raridade: 'mitico' } }), /desconhecida/);
  for (const mau of ["av_a'); drop table x; --", 'av_$avatares$', 'av_a.gif', 'https://exemplo.com/a.gif']) assert.throws(com({ [mau]: { nome: 'A', raridade: 'easy' } }), /inesperado/, mau);
  // A regra do plano pago é a do 04, sem alterações: um avatar das caixas passa, um GIF não
  const regra = ler('supabase/sql/04_batota.sql').match(/v_valor ~\* '([^']+)' and not v_pago/)[1];
  assert.ok(!new RegExp(regra, 'i').test('av_kirito_0123456789'));
  assert.ok(new RegExp(regra, 'i').test('https://exemplo.com/a.GIF?x=1'));
});

// ── O que o site lê ─────────────────────────────────────────
// A lista gerada pode estar vazia: o avatar de exemplo é posto na lista do site só durante o teste
test('site: um id «av_…» das caixas dá a imagem, o nome e a raridade certos', (t) => {
  const id = 'av_exemplo_0123456789';
  const img = '/imagens/avatares/exemplo-0123456789.webp';
  assert.equal(anigmaAvatarUrl(id), ANIGMA_AVATAR_PADRAO, 'antes de estar na lista');
  AVATARES_CAIXAS[id] = juntarAvatares({ [id]: { nome: 'Exemplo', raridade: 'hard', img } })[id];
  globalThis.document = { createElement: (tag) => ({ tagName: tag.toUpperCase() }) };
  t.after(() => {
    delete AVATARES_CAIXAS[id];
    delete globalThis.document;
  });
  assert.equal(anigmaAvatarUrl(id), img);
  const { nome, raridade } = avatarDaCaixa(id);
  assert.deepEqual([nome, RARITY_CONFIG[raridade].label], ['Exemplo', 'Épico']);
  const media = anigmaCriarMedia(id, 'x', nome, { adiar: true });
  assert.deepEqual([media.tagName, media.src, media.alt, media.loading], ['IMG', img, 'Exemplo', 'lazy']);
  assert.equal(anigmaCriarMedia(id, 'x', nome).loading, undefined);
});

test('site: a espera pelas imagens da roleta acaba mesmo com imagens partidas ou que não chegam', async (t) => {
  let comportamento;
  globalThis.Image = class {
    set src(url) {
      const sinal = comportamento;
      if (sinal) queueMicrotask(() => this[sinal]());
    }
  };
  t.after(() => delete globalThis.Image);
  for (comportamento of ['onload', 'onerror']) await anigmaPreCarregar(['https://exemplo.com/a.webp'], 60_000);
  comportamento = null; // nunca responde
  await anigmaPreCarregar(['https://exemplo.com/a.webp'], 20);
});

test('animação: reconhece o PNG e o AVIF animados, que a ferramenta não consegue manter a mexer', async () => {
  const bloco = (tipo, dados) => {
    const tamanho = Buffer.alloc(4);
    tamanho.writeUInt32BE(dados.length);
    return Buffer.concat([tamanho, Buffer.from(tipo), dados, Buffer.alloc(4)]);
  };
  const png = await parada(20, 20).png().toBuffer();
  const actl = Buffer.alloc(8);
  actl.writeUInt32BE(3);
  const apng = Buffer.concat([png.subarray(0, 33), bloco('acTL', actl), png.subarray(33)]); // 33: depois do IHDR
  assert.equal(formatoQueFicaParado(apng), 'PNG');
  const ftyp = (...marcas) => {
    const b = bloco('ftyp', Buffer.from(marcas.join(''))).subarray(0, -4);
    b.writeUInt32BE(b.length);
    return b;
  };
  assert.equal(formatoQueFicaParado(ftyp('avis', '0000', 'avif')), 'AVIF');
  assert.equal(formatoQueFicaParado(ftyp('avif', '0000', 'mif1', 'avis')), 'AVIF');
  for (const nada of [png, await webp(20, 20), await animada('gif'), await parada(20, 20).avif().toBuffer(), Buffer.alloc(0)]) assert.equal(formatoQueFicaParado(nada), null);
});

// ── Fontes de imagens grandes ───────────────────────────────
test('fundos: só conteúdo seguro, com o título da série e a página de origem', async () => {
  const pedidos = [];
  const pedir = async (fonte, url) => {
    pedidos.push(new URL(url));
    if (fonte === 'kitsu') {
      const capa = { large: 'https://media.kitsu.app/a.jpg', tiny: 'https://media.kitsu.app/t.jpg', meta: { dimensions: { large: { width: 3360, height: 800 } } } };
      return { data: [
        { attributes: { canonicalTitle: 'Sword Art Online', coverImage: capa, slug: 'sao' } },
        { attributes: { canonicalTitle: 'Sword Art Online', coverImage: capa, nsfw: true, slug: 'x' } },
        { attributes: { canonicalTitle: 'Outra Coisa', coverImage: capa, slug: 'y' } },
      ] };
    }
    const x = (purity) => ({ purity, path: `https://w.wallhaven.cc/${purity}.jpg`, url: 'https://wallhaven.cc/w/1', thumbs: { large: 'https://th.wallhaven.cc/1.jpg' }, dimension_x: 1920, dimension_y: 1080 });
    return { data: [x('sfw'), x('sketchy'), x('nsfw')] };
  };
  const serie = { titulos: ['Sword Art Online'] };
  const w = await FUNDOS.wallhaven.procurar({ serie, nomes: ['Asuna'], pedir });
  assert.deepEqual(w.map((o) => o.url), ['https://w.wallhaven.cc/sfw.jpg']);
  assert.equal(w[0].pagina, 'https://wallhaven.cc/w/1');
  assert.equal(pedidos[0].searchParams.get('q'), 'Sword Art Online Asuna');
  assert.equal(pedidos[0].searchParams.get('purity'), '100');
  const k = await FUNDOS.capas.procurar({ serie, nomes: ['Asuna'], pedir });
  assert.deepEqual(k.map((o) => o.pagina), ['https://kitsu.app/anime/sao']);
  assert.ok(hostPermitido('https://w.wallhaven.cc/a.jpg') && hostPermitido('https://th.wallhaven.cc/a.jpg'));
  assert.ok(!hostPermitido('http://w.wallhaven.cc/a.jpg') && !hostPermitido('https://w.wallhaven.cc.exemplo.com/a.jpg'));
});

// ── GIFs do Safebooru ───────────────────────────────────────
let idGif = 0;
const post = (tags, extra = {}) => {
  const id = ++idGif;
  return { id, rating: 'safe', status: 'active', width: 500, height: 280, tags: `animated animated_gif ${tags}`, file_url: `https://safebooru.org/images/1/${id}.gif`, ...extra };
};
// Responde como a API: só os posts com todas as etiquetas pedidas; null quando não há nenhum
const apiGifs = (posts, pedidos = []) => async (api, url, opcoes) => {
  pedidos.push({ api, url: new URL(url), opcoes });
  const pedidas = new URL(url).searchParams.get('tags').split(' ');
  const r = posts.filter((p) => pedidas.every((e) => p.tags.split(' ').includes(e)));
  return r.length ? r : null;
};
const SAO = { titulos: ['Sword Art Online'] };
const gifsDe = (posts, alvo, pedidos) => GIFS.safebooru.procurar({ serie: SAO, nomes: ['Kirito', 'Kazuto Kirigaya'], ...alvo, pedir: apiGifs(posts, pedidos) });

test('gifs: só a classificação mais segura e sem etiquetas sugestivas', async () => {
  const certo = post('kirito sword_art_online');
  const novo = post('kirito sword_art_online', { rating: 'general' });
  const maus = [
    ...['sensitive', 'questionable', 'explicit', 'q', '', undefined].map((rating) => post('kirito sword_art_online', { rating })),
    ...['large_breasts', 'bikini_armor', 'cleavage', 'panties', 'ass', 'school_swimsuit', 'see-through', 'skirt_lift', 'loli'].map((e) => post(`kirito sword_art_online ${e}`)),
    post('kirito sword_art_online', { status: 'deleted' }),
  ];
  const r = await gifsDe([certo, novo, ...maus]);
  assert.deepEqual(r.map((o) => o.url), [novo.file_url, certo.file_url]);
  for (const boa of ['glasses', 'grass', 'embrace', 'bra_(dragon_ball)', 'class', 'smile', 'kirito_(sao-ggo)']) assert.ok(!eSugestiva(boa), boa);
});

test('gifs: tem de trazer a etiqueta da personagem e a da série', async () => {
  const certos = ['kirito', 'kirito_(sao-ggo)', 'kirigaya_kazuto'].map((e) => post(`${e} sword_art_online`));
  const outros = [post('sword_art_online'), post('asuna_(sao) sword_art_online'), post('kirito outra_serie')];
  assert.equal((await gifsDe([...certos, ...outros])).length, 3);
  assert.deepEqual((await gifsDe([...certos, ...outros], { nomes: ['Asuna', 'Asuna Yuuki'] })).map((o) => o.url), [outros[1].file_url]);
  // Uma API que ignore as etiquetas não engana a ferramenta
  const surda = await GIFS.safebooru.procurar({ serie: SAO, nomes: ['Kirito'], pedir: async () => outros });
  assert.deepEqual(surda, []);
  // «Luffy» chega para monkey_d._luffy; «Red» não é red_hair, nem «Goku» é a Goku Black de outra personagem
  const op = { titulos: ['One Piece'] };
  assert.equal((await gifsDe([post('monkey_d._luffy one_piece')], { serie: op, nomes: ['Luffy'] })).length, 1);
  assert.equal((await gifsDe([post('red_hair one_piece')], { serie: op, nomes: ['Red'] })).length, 0);
  assert.equal((await gifsDe([post('goku_black one_piece')], { serie: op, nomes: ['Goku'], outros: [['Goku Black']] })).length, 0);
});

test('gifs: só ficheiros animados, GIF ou WebP, com a página de origem', async () => {
  const e = 'kirito sword_art_online';
  const webpAnimado = post(e, { file_url: 'https://safebooru.org/images/1/a.webp' });
  const maus = ['a.png', 'a.jpg', 'a.mp4', 'a.webm', 'a.gif.html', 'a.svg'].map((f) => post(e, { file_url: `https://safebooru.org/images/1/${f}` }));
  const r = await gifsDe([webpAnimado, ...maus, post(e, { file_url: undefined }), post(e, { file_url: 'http://safebooru.org/a.gif' }), post(e, { tags: e })]);
  assert.deepEqual(r.map((o) => o.url), [webpAnimado.file_url]);
  assert.equal(r[0].pagina, `https://safebooru.org/index.php?page=post&s=view&id=${webpAnimado.id}`);
});

test('gifs: folhas, etiqueta da personagem quando a série não dá nada, e resposta estranha', async () => {
  const muitos = Array.from({ length: GIFS_POR_FOLHA + 2 }, () => post('kirito sword_art_online'));
  assert.equal((await gifsDe(muitos)).length, GIFS_POR_FOLHA);
  assert.equal((await gifsDe(muitos, { folha: 2 })).length, 2);
  const pedidos = [];
  const eren = await gifsDe([post('eren_yeager shingeki_no_kyojin')], { serie: { titulos: ['Attack on Titan'] }, nomes: ['Eren Yeager'] }, pedidos);
  assert.equal(eren.length, 1);
  assert.ok(pedidos.every((p) => p.api === 'safebooru' && p.url.hostname === 'safebooru.org' && (p.url.searchParams.get('tags').endsWith(' animated') || p.url.searchParams.get('limit') === '1')));
  await assert.rejects(GIFS.safebooru.procurar({ serie: SAO, nomes: ['Kirito'], pedir: async () => ({ success: false, message: 'search down' }) }), /search down/);
});

test('gifs: um corpo vazio é «sem resultados», e os pedidos ao Safebooru esperam a sua vez', async () => {
  const esperas = [];
  const pedir = criarPedidor({ fetch: async () => new Response('', { status: 200 }), esperar: async (ms) => esperas.push(ms) });
  assert.equal(await pedir('safebooru', 'https://safebooru.org/index.php?a=1', { vazio: true }), null);
  assert.equal(await pedir('safebooru', 'https://safebooru.org/index.php?a=2', { vazio: true }), null);
  assert.ok(esperas.length === 1 && esperas[0] > 500 && esperas[0] <= 1000, String(esperas));
  await assert.rejects(pedir('safebooru', 'https://safebooru.org/index.php?a=3'), /não é JSON/);
});

test('proxy: do Safebooru só entra o anfitrião exato, por https, com o mesmo limite e só imagens', async () => {
  const url = 'https://safebooru.org/images/1/a.gif';
  assert.ok(hostPermitido(url));
  const fora = ['http://safebooru.org/a.gif', 'https://www.safebooru.org/a.gif', 'https://safebooru.org.exemplo.com/a.gif', 'https://safebooru.org:8443/a.gif', 'https://a@safebooru.org/a.gif', 'https://safebooru.donmai.us/a.gif', 'https://gelbooru.com/a.gif', 'https://tenor.com/a.gif', 'https://www.google.com/a.gif'];
  for (const mau of fora) await assert.rejects(obterImagem(mau, { fetch: semRede }), { estado: 403 }, mau);
  const com = (tipo, corpo = 'x') => async () => new Response(corpo, { headers: { 'content-type': tipo } });
  assert.equal((await obterImagem(url, { fetch: com('image/gif') })).tipo, 'image/gif');
  await assert.rejects(obterImagem(url, { fetch: com('video/mp4') }), { estado: 415 });
  await assert.rejects(obterImagem(url, { fetch: com('image/gif', 'x'.repeat(50)), maxBytes: 40 }), { estado: 413 });
  await assert.rejects(obterImagem(url, { fetch: async () => new Response(null, { status: 302, headers: { location: 'https://exemplo.com/a.gif' } }) }), { estado: 403 });
});

// ── Servidor ────────────────────────────────────────────────
test('servidor/avatares: sem raridade não se junta, e a mensagem diz o que falta', async (t) => {
  const s = await ligar(t);
  const foto = await webp(512, 512);
  for (const q of [{ nome: 'Kirito' }, { nome: 'Kirito', raridade: '' }, { nome: 'Kirito', raridade: 'null' }]) {
    const r = await s.pedir('POST', '/api/avatares/juntar', { q, corpo: foto });
    assert.equal(r.status, 400);
    assert.match(r.json().erro, /raridade.*Comum, Raro, Épico ou Lendário/);
  }
  assert.ok(!fs.existsSync(s.pasta), 'nada foi gravado');
  for (const [i, raridade] of RARIDADES.entries()) {
    const r = await s.pedir('POST', '/api/avatares/juntar', { q: { nome: `K${i}`, raridade }, corpo: await webp(512, 512, `#0000${i}0`) });
    assert.equal(s.avatares()[r.json().id].raridade, raridade);
  }
});

test('servidor/avatares: «GIFs» só usa a fonte de GIFs, e «Fotos» nunca a usa', async (t) => {
  const pedidos = [];
  const posts = [...Array.from({ length: GIFS_POR_FOLHA + 1 }, () => post('son_goku dragon_ball')), post('asuna_(sao) sword_art_online')];
  const s = await ligar(t, { pedir: apiGifs(posts, pedidos) });
  assert.deepEqual((await s.pedir('GET', '/api/avatares')).json().fontesGif, [{ id: 'safebooru', nome: 'Safebooru' }]);
  const procurar = (q) => s.pedir('GET', '/api/avatares/procurar', { q: { jogo: 'dragonball', texto: 'Goku', tipo: 'gifs', fontes: 'safebooru', ...q } });
  const r = (await procurar()).json();
  assert.equal(r.opcoes.length, GIFS_POR_FOLHA);
  assert.equal(r.haMais, true);
  assert.match(r.opcoes[0].pagina, /^https:\/\/safebooru\.org\/index\.php\?page=post/);
  const segunda = (await procurar({ folha: 2 })).json();
  assert.deepEqual([segunda.opcoes.length, segunda.haMais], [1, false]);
  assert.equal((await procurar({ jogo: '', anime: 'sword art online', texto: 'Asuna Yuuki' })).json().opcoes.length, 1, 'usa os nomes da época');
  assert.ok(pedidos.every((p) => p.opcoes.vazio));
  assert.equal((await procurar({ fontes: 'anilist' })).status, 400);
  assert.equal((await procurar({ tipo: 'fotos' })).status, 400);
});

async function ligar(t, opcoes = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'anigma-passe-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const pasta = path.join(base, 'fotos');
  const servidor = criarServidor({ pasta, mapa: path.join(base, 'imagens.js'), fetch: semRede, ...opcoes });
  const porta = await escutar(servidor, 0);
  t.after(() => new Promise((r) => {
    servidor.close(r);
    servidor.closeAllConnections();
  }));
  const origem = { origin: `http://127.0.0.1:${porta}` };
  const pedir = (method, caminho, { q, corpo, headers = method === 'POST' ? origem : {} } = {}) =>
    new Promise((resolver, rejeitar) => {
      const json = corpo && !Buffer.isBuffer(corpo);
      const req = http.request({ host: '127.0.0.1', port: porta, method, path: q ? `${caminho}?${new URLSearchParams(q)}` : caminho, headers: { 'content-type': json ? 'application/json' : 'application/octet-stream', ...headers } }, async (res) => {
        const partes = [];
        for await (const p of res) partes.push(p);
        const bytes = Buffer.concat(partes);
        resolver({ status: res.statusCode, headers: res.headers, bytes, json: () => JSON.parse(bytes) });
      });
      req.on('error', rejeitar);
      req.end(json ? JSON.stringify(corpo) : corpo);
    });
  const dados = (f) => fs.readFileSync(path.join(pasta, '_dados', f), 'utf8');
  return { pasta, pedir, dados, passe: () => lerMapa(dados('passe-imagens.js')), avatares: () => lerMapa(dados('avatares-caixas.js')) };
}

test('servidor/passe: guardar, voltar ao original e apagar, sem mexer nos outros espaços', async (t) => {
  const s = await ligar(t);
  const { espacos } = (await s.pedir('GET', '/api/passe')).json();
  const ilhas = espacos.find((e) => e.nome === 'Ilhas Suspensas');
  const cabecalho = espacos.find((e) => e.tipo === 'cabecalho');
  assert.match((await s.pedir('GET', cabecalho.original)).headers['content-type'], /svg/);

  const foto = await webp(1600, 500);
  const r = await s.pedir('POST', '/api/passe/guardar', { q: { espaco: 'cabecalho' }, corpo: foto });
  assert.equal(r.status, 200);
  const { escolhida } = r.json();
  assert.match(escolhida, /^cabecalho-[0-9a-f]{10}\.webp$/);
  assert.deepEqual(s.passe(), { cabecalho: `/imagens/passe/fotos/${escolhida}`, avatares: {}, banners: {} }, 'o banner Ilhas Suspensas não muda');
  assert.deepEqual((await s.pedir('GET', r.json().guardadas[0].url)).bytes, foto);

  await s.pedir('POST', '/api/passe/guardar', { q: { espaco: ilhas.id }, corpo: await webp(1600, 500, '#00ff00') });
  assert.equal(s.passe().cabecalho, `/imagens/passe/fotos/${escolhida}`);
  assert.deepEqual(Object.keys(s.passe().banners), [ilhas.id]);

  const original = (await s.pedir('POST', '/api/passe/escolher', { corpo: { espaco: 'cabecalho', ficheiro: null } })).json();
  assert.equal(original.escolhida, null);
  assert.equal(original.guardadas.length, 1, 'a foto fica guardada');
  assert.equal(s.passe().cabecalho, undefined);
  await s.pedir('POST', '/api/passe/escolher', { corpo: { espaco: 'cabecalho', ficheiro: escolhida } });
  assert.deepEqual((await s.pedir('POST', '/api/passe/apagar', { corpo: { espaco: 'cabecalho', ficheiro: escolhida } })).json().guardadas, []);
  assert.equal(s.passe().cabecalho, undefined, 'o site não aponta para uma foto apagada');
});

test('servidor/passe: o nome guarda-se à parte da imagem', async (t) => {
  const s = await ligar(t);
  const id = 'sp_sao_campo';
  const nome = (v, espaco = id) => s.pedir('POST', '/api/passe/nome', { corpo: { espaco, nome: v } });
  const r = await nome('  Primeiro Andar ');
  assert.equal(r.status, 200);
  assert.deepEqual([r.json().nome, r.json().nomeOriginal, r.json().escolhida], ['Primeiro Andar', 'Campo de Partida', null]);
  assert.deepEqual(s.passe(), { avatares: {}, banners: {}, nomes: { [id]: 'Primeiro Andar' } });

  // Pôr, trocar e apagar a imagem não mexe no nome
  const { escolhida } = (await s.pedir('POST', '/api/passe/guardar', { q: { espaco: id }, corpo: await webp(1600, 500) })).json();
  await s.pedir('POST', '/api/passe/escolher', { corpo: { espaco: id, ficheiro: null } });
  await s.pedir('POST', '/api/passe/escolher', { corpo: { espaco: id, ficheiro: escolhida } });
  await nome('Outro');
  assert.ok(s.passe().banners[id], 'mudar o nome não mexe na imagem');
  await s.pedir('POST', '/api/passe/apagar', { corpo: { espaco: id, ficheiro: escolhida } });
  assert.deepEqual(s.passe(), { avatares: {}, banners: {}, nomes: { [id]: 'Outro' } });

  assert.equal((await nome('Lago Gelado')).status, 200, 'repetido: avisa a página, não se proíbe');
  for (const mau of ['', ' ', 'x'.repeat(41), 'a\nb', 7, undefined]) assert.equal((await nome(mau)).status, 400, JSON.stringify(mau));
  assert.equal((await nome('A', 'cabecalho')).status, 400);
  assert.equal((await nome('A', 'sp_sao_cristal')).status, 400);
  for (const mau of ['nada', '__proto__', null]) assert.equal((await nome('A', mau)).status, 404);
  assert.equal((await nome(null)).json().nome, 'Campo de Partida');
  assert.deepEqual(s.passe(), { avatares: {}, banners: {} }, 'voltar ao original não deixa rasto');
});

test('servidor/passe: só o banner final aceita GIF, com a imagem parada ao lado', async (t) => {
  const s = await ligar(t);
  const gif = await animada('gif', { largura: 330, altura: 120 });
  const guardar = (espaco, corpo, q = { x: 0, y: 0, largura: 320, altura: 100 }) => s.pedir('POST', '/api/passe/guardar', { q: { espaco, ...q }, corpo });
  for (const espaco of ['cabecalho', 'sp_sao_campo', 'sp_sao_cristal']) {
    const r = await guardar(espaco, gif);
    assert.equal(r.status, 415);
    assert.match(r.json().erro, /só entram imagens paradas/);
  }
  assert.equal((await guardar('sp_sao_final', gif, {})).status, 400, 'sem recorte');
  assert.equal((await guardar('sp_sao_final', Buffer.alloc(MAX_ORIGINAL + 1))).status, 413);
  assert.ok(!fs.existsSync(s.pasta), 'nada foi gravado');

  const r = (await guardar('sp_sao_final', gif)).json();
  assert.deepEqual([r.feito.largura, r.feito.altura, r.feito.fotogramas], [320, 100, 3]);
  assert.equal(r.guardadas.length, 1, 'os dois ficheiros contam como uma imagem');
  const [g] = r.guardadas;
  assert.equal(g.animado, true);
  assert.equal(lerWebpAnimado((await s.pedir('GET', g.url)).bytes).fotogramas, 3);
  assert.equal(lerAnimacao((await s.pedir('GET', g.parada)).bytes), null);
  const url = `/imagens/passe/fotos/${g.ficheiro}`;
  assert.deepEqual(s.passe(), { avatares: {}, banners: { sp_sao_final: url }, animados: { sp_sao_final: url.replace('.webp', '-anim.webp') } });

  // Uma foto parada também serve; voltar ao GIF guardado traz a animação
  await guardar('sp_sao_final', await webp(1600, 500), {});
  assert.equal(s.passe().animados, undefined);
  await s.pedir('POST', '/api/passe/escolher', { corpo: { espaco: 'sp_sao_final', ficheiro: g.ficheiro } });
  assert.ok(s.passe().animados.sp_sao_final);
  await s.pedir('POST', '/api/passe/apagar', { corpo: { espaco: 'sp_sao_final', ficheiro: g.ficheiro } });
  assert.deepEqual(s.passe(), { avatares: {}, banners: {} });
  assert.equal(fs.readdirSync(path.join(s.pasta, '_passe')).filter((f) => f.startsWith(g.ficheiro.slice(0, -5))).length, 0, 'apaga os dois');
});

test('servidor/passe: recusa medidas, formatos, tamanhos, espaços e caminhos errados', async (t) => {
  const s = await ligar(t);
  const guardar = async (corpo, espaco = 'cabecalho') => (await s.pedir('POST', '/api/passe/guardar', { q: { espaco }, corpo })).status;
  assert.equal(await guardar(await webp(1600, 501)), 400);
  assert.equal(await guardar(await webp(512, 512)), 400);
  assert.equal(await guardar(await webp(1600, 500), 'nada'), 404);
  assert.equal(await guardar(await webp(1600, 500), '__proto__'), 404);
  assert.equal(await guardar(await animada('webp', { largura: 1600, altura: 500, fotogramas: 2 })), 415);
  assert.equal(await guardar(await animada('gif')), 415);
  assert.equal(await guardar(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="500"/>')), 415);
  assert.equal(await guardar(Buffer.alloc(MAX_FOTO + 1)), 413);
  for (const ficheiro of ['../x.webp', '..\\x.webp', 'cabecalho-../../x.webp', 'sp-sao-kirito-0123456789.webp', '', 7, undefined]) {
    for (const acao of ['escolher', 'apagar']) assert.equal((await s.pedir('POST', `/api/passe/${acao}`, { corpo: { espaco: 'cabecalho', ficheiro } })).status, 400, `${acao} ${ficheiro}`);
  }
  assert.ok(!fs.existsSync(s.pasta), 'nada foi gravado');
});

test('servidor/avatares: juntar foto e GIF, trocar, editar, retirar e repor', async (t) => {
  const s = await ligar(t);
  const foto = await webp(512, 512);
  const r = await s.pedir('POST', '/api/avatares/juntar', { q: { nome: '  Kirito  (SAO) ', raridade: 'hard' }, corpo: foto });
  assert.equal(r.status, 200);
  const { id } = r.json();
  assert.match(id, /^av_kirito-sao_[0-9a-f]{10}$/);
  assert.deepEqual({ ...s.avatares()[id], img: '' }, { nome: 'Kirito (SAO)', raridade: 'hard', img: '' });
  assert.equal((await s.pedir('POST', '/api/avatares/juntar', { q: { nome: 'Outro', raridade: 'easy' }, corpo: foto })).status, 409, 'a mesma imagem duas vezes');

  const g = await s.pedir('POST', '/api/avatares/juntar', { q: { nome: 'Asuna', raridade: 'easy', x: 0, y: 0, lado: 30 }, corpo: await animada('gif') });
  assert.equal(g.status, 200, g.bytes.toString());
  const gif = g.json().avatares.find((a) => a.id === g.json().id);
  assert.ok(gif.animado && !gif.id.endsWith('.gif'));
  const img = await s.pedir('GET', gif.url);
  assert.equal(img.headers['content-type'], 'image/webp');
  assert.equal(lerWebpAnimado(img.bytes).fotogramas, 3);
  assert.deepEqual(linhasDoSql(s.dados('16_avatares_caixas.sql')).find((l) => l.valor === gif.id), { valor: gif.id, raridade: 'easy', animado: true, sai: true });

  // Trocar mantém a chave (é a que está nas contas) e apaga a imagem antiga
  assert.equal((await s.pedir('POST', '/api/avatares/trocar', { q: { id }, corpo: await webp(512, 512, '#123456') })).status, 200);
  assert.equal(fs.readdirSync(path.join(s.pasta, '_avatares')).length, 2);
  assert.equal((await s.pedir('POST', '/api/avatares/trocar', { q: { id, x: 0, y: 0, lado: 30 }, corpo: await animada('gif') })).status, 400);
  assert.equal((await s.pedir('POST', '/api/avatares/trocar', { q: { id: ORIGINAIS[0] }, corpo: foto })).status, 400);

  assert.equal((await s.pedir('POST', '/api/avatares/editar', { corpo: { id, nome: 'Kirito', raridade: 'impossible' } })).status, 200);
  assert.equal(s.avatares()[id].raridade, 'impossible');

  // Retirar: sai das caixas, mas continua na lista, para quem já o tem
  assert.equal((await s.pedir('POST', '/api/avatares/retirar', { corpo: { id } })).status, 200);
  assert.equal(s.avatares()[id].retirado, true);
  assert.ok(fs.existsSync(path.join(s.pasta, '_avatares', s.avatares()[id].img.split('/').pop())));
  assert.equal(linhasDoSql(s.dados('16_avatares_caixas.sql')).find((l) => l.valor === id).sai, false);
  await s.pedir('POST', '/api/avatares/repor', { corpo: { id } });
  assert.equal(s.avatares()[id].retirado, undefined);

  // Um dos quatro primeiros só sai se a raridade não ficar vazia
  assert.equal((await s.pedir('POST', '/api/avatares/retirar', { corpo: { id: ORIGINAIS[1] } })).status, 409);
  assert.equal((await s.pedir('POST', '/api/avatares/editar', { corpo: { id: ORIGINAIS[1], nome: 'Naruto', raridade: 'easy' } })).status, 409);
  assert.equal((await s.pedir('POST', '/api/avatares/retirar', { corpo: { id: ORIGINAIS[3] } })).status, 200);
});

test('servidor/avatares: recusa nomes, raridades, ficheiros e pedidos de fora', async (t) => {
  const s = await ligar(t);
  const foto = await webp(512, 512);
  const juntar = async (o, corpo = foto, headers) => (await s.pedir('POST', '/api/avatares/juntar', { q: { nome: 'A', raridade: 'easy', ...o }, corpo, headers })).status;
  for (const nome of ['', '   ', 'x'.repeat(41), '<b>a</b>', 'a\u202eb']) assert.equal(await juntar({ nome }), 400, nome);
  // A mensagem diz o que está mal: os sinais, e não o limite de letras
  const erroDe = async (nome) => (await s.pedir('POST', '/api/avatares/juntar', { q: { nome, raridade: 'easy' }, corpo: foto })).json().erro;
  for (const nome of ['a<b', 'a>b']) assert.match(await erroDe(nome), /sinais < e >/, nome);
  assert.match(await erroDe('x'.repeat(41)), /40 letras/);
  for (const raridade of ['', 'mitico', '__proto__']) assert.equal(await juntar({ raridade }), 400, raridade);
  assert.equal(await juntar({}, await webp(511, 512)), 400);
  assert.equal(await juntar({}, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')), 415);
  assert.equal(await juntar({}, await parada(512, 512).png().toBuffer()), 415);
  assert.equal(await juntar({ x: 0, y: 0, lado: 31 }, await animada('gif')), 400);
  assert.equal(await juntar({}, await animada('gif')), 400, 'um GIF sem recorte');
  assert.equal(await juntar({}, Buffer.alloc(MAX_ORIGINAL + 1)), 413);
  assert.equal(await juntar({}, foto, {}), 403);
  assert.equal(await juntar({}, foto, { origin: 'https://exemplo.com' }), 403);
  for (const id of ['../x', '__proto__', 'av_nada_0123456789', undefined, 7]) assert.equal((await s.pedir('POST', '/api/avatares/retirar', { corpo: { id } })).status, 404, String(id));
  assert.equal((await s.pedir('GET', '/api/avatares/imagem', { q: { id: '../../package.json' } })).status, 404);
  assert.ok(!fs.existsSync(s.pasta), 'nada foi gravado');
});

test('servidor: procura do passe e dos avatares, com fontes, folhas e texto validados', async (t) => {
  const vistos = [];
  const fonte = (id) => ({ nome: id, procurar: async (o) => { vistos.push({ id, ...o }); return [{ url: `https://s4.anilist.co/${id}${o.folha}.png`, pagina: 'https://anilist.co/1', titulo: 'x', largura: 1920, altura: 1080 }]; } });
  const s = await ligar(t, { fontes: { anilist: fonte('anilist') }, fundos: { wallhaven: fonte('wallhaven'), capas: fonte('capas') } });
  const passe = (o) => s.pedir('GET', '/api/passe/procurar', { q: { espaco: 'cabecalho', texto: 'kirito', fontes: 'wallhaven,capas', ...o } });
  assert.equal((await passe()).json().opcoes.length, 2);
  assert.deepEqual(vistos[0].serie.titulos, ['Sword Art Online']);
  assert.ok(vistos[0].nomes.includes('Kazuto Kirigaya'));
  assert.equal(vistos[0].minimo, '1600x500');
  assert.deepEqual((await passe({ folha: '2' })).json().fontes.map((f) => f.id), ['wallhaven']);
  for (const mau of [{ texto: '' }, { texto: 'x'.repeat(81) }, { fontes: '' }, { fontes: 'constructor' }, { fontes: 'anilist' }, { folha: '0' }, { folha: '51' }, { folha: '1.5' }]) assert.equal((await passe(mau)).status, 400, JSON.stringify(mau));
  assert.equal((await passe({ espaco: 'x' })).status, 404);

  const avatar = (o) => s.pedir('GET', '/api/avatares/procurar', { q: { texto: 'Goku', fontes: 'anilist', ...o } });
  vistos.length = 0;
  assert.equal((await avatar({ jogo: 'dragonball' })).status, 200);
  assert.ok(vistos[0].nomes.includes('Goku'));
  assert.equal((await avatar({ anime: 'Bleach', texto: 'Ichigo' })).status, 200);
  assert.deepEqual([vistos[1].serie.titulos[0], vistos[1].nomes[0]], ['Bleach', 'Ichigo']);
  assert.equal((await avatar({ jogo: 'x' })).status, 404);
  assert.equal((await avatar({})).status, 400, 'falta o anime');
});

// ── Fora do site ────────────────────────────────────────────
test('o sharp é só da ferramenta: versão fixa, em devDependencies, e o site não o importa', () => {
  const pacote = JSON.parse(ler('package.json'));
  assert.match(pacote.devDependencies.sharp, /^\d+\.\d+\.\d+$/);
  assert.equal(pacote.dependencies.sharp, undefined);
  assert.equal(JSON.parse(ler('package-lock.json')).packages['node_modules/sharp'].version, pacote.devDependencies.sharp);
  for (const f of fs.readdirSync(path.join(RAIZ, 'js'), { recursive: true }).filter((n) => n.endsWith('.js'))) {
    assert.doesNotMatch(ler(path.join('js', f)), /from\s*['"](sharp|[^'"]*ferramentas\/)|import\(\s*['"](sharp|[^'"]*ferramentas\/)/, f);
  }
});

// ── Reparos da procura de GIFs ──────────────────────────────
test('gifs: um GIF pequeno não encurta a folha nem tira o «Mostrar mais»', async (t) => {
  const bons = Array.from({ length: GIFS_POR_FOLHA + 1 }, () => post('son_goku dragon_ball'));
  const pequeno = post('son_goku dragon_ball', { width: 100, height: 90 }); // o mais recente: caía na primeira folha
  const semMedidas = post('son_goku dragon_ball', { width: 0, height: 0 });
  const s = await ligar(t, { pedir: apiGifs([...bons, semMedidas, pequeno]) });
  const procurar = async (folha) => (await s.pedir('GET', '/api/avatares/procurar', { q: { jogo: 'dragonball', texto: 'Goku', tipo: 'gifs', fontes: 'safebooru', folha } })).json();
  const primeira = await procurar(1);
  assert.deepEqual([primeira.opcoes.length, primeira.haMais], [GIFS_POR_FOLHA, true]);
  assert.equal((await procurar(2)).opcoes.length, 2);
});

test('gifs: a procura só pela personagem fica para quando o arquivo não conhece a série', async () => {
  const homonimo = post('eren_yeager outra_serie');
  const serie = { titulos: ['Attack on Titan'] };
  const nomes = ['Eren Yeager'];
  // A série existe, mas não tem esta personagem, ou nada dela serve, ou nada dela mexe
  const conhecidas = [
    post('mikasa_ackerman attack_on_titan'),
    post('eren_yeager attack_on_titan', { rating: 'explicit' }),
    { ...post(''), tags: 'eren_yeager attack_on_titan' },
  ];
  for (const daSerie of conhecidas) assert.deepEqual(await gifsDe([homonimo, daSerie], { serie, nomes }), [], daSerie.tags);
  assert.equal((await gifsDe([homonimo], { serie, nomes })).length, 1);
});

test('gifs: as etiquetas novas saem, sem levar as inocentes que têm as mesmas letras', () => {
  const novas = ['buttocks', 'boob_grab', 'anus', 'paizuri', 'bar_censor', 'convenient_censoring', 'pelvic_curtain', 'wardrobe_malfunction', 'bath', 'bathing'];
  for (const ma of [...novas, 'self_boob_grab']) assert.ok(eSugestiva(ma), ma);
  for (const boa of ['bar', 'crowbar_censorship', 'curtain', 'curtains', 'wardrobe', 'bathrobe', 'bathroom', 'bloodbath', 'manus', 'button', 'convenient']) {
    assert.ok(!eSugestiva(boa), boa);
  }
});

// Um DOM de brincar, só com o que a procura usa
function domDeBrincar(t) {
  const criar = (tag) => {
    const no = {
      tag,
      filhos: [],
      atributos: {},
      ouvintes: {},
      textContent: '',
      addEventListener: (tipo, f) => (no.ouvintes[tipo] = f),
      setAttribute: (k, v) => (no.atributos[k] = v),
      append: (...filhos) => {
        for (const f of filhos) {
          no.filhos.push(f);
          if (typeof f === 'object') f.pai = no;
        }
      },
      replaceChildren: (...filhos) => {
        no.filhos = [];
        no.append(...filhos);
      },
      replaceWith: (outro) => {
        no.pai.filhos[no.pai.filhos.indexOf(no)] = outro;
        outro.pai = no.pai;
      },
      remove: () => no.pai.filhos.splice(no.pai.filhos.indexOf(no), 1),
      get firstChild() {
        return no.filhos[0];
      },
      get childElementCount() {
        return no.filhos.length;
      },
    };
    return no;
  };
  const antes = { document: globalThis.document, Image: globalThis.Image, fetch: globalThis.fetch };
  globalThis.document = { createElement: criar };
  globalThis.Image = class {
    naturalWidth = 500;
    naturalHeight = 500;
    decode = () => Promise.resolve();
  };
  const libertados = [];
  const libertar = URL.revokeObjectURL;
  t.mock.method(URL, 'revokeObjectURL', (e) => {
    libertados.push(e);
    libertar(e);
  });
  t.after(() => Object.assign(globalThis, antes));
  const todos = (no) => [no, ...(no.filhos ?? []).filter((f) => typeof f === 'object').flatMap(todos)];
  return { todos, libertados };
}

test('procura: uma imagem ou um ficheiro que chegue depois de parar() é ignorado e libertado', async (t) => {
  const { todos, libertados } = domDeBrincar(t);
  const { criarProcura } = await import('../ferramentas/imagens/pagina/procura.js');
  const png = new Blob([await parada(200, 200).png().toBuffer()], { type: 'image/png' });
  let soltar; // a imagem inteira só chega quando o teste quiser
  globalThis.fetch = async (caminho) => {
    if (caminho.startsWith('/api/imagem?')) {
      if (caminho.includes('inteira')) await new Promise((r) => (soltar = r));
      return new Response(png);
    }
    return Response.json({ fontes: [], haMais: false, opcoes: [{ url: 'https://s4.anilist.co/inteira.png', miniatura: 'https://s4.anilist.co/mini.png', titulo: 'x', fonteNome: 'AniList' }] });
  };
  const nova = () => {
    const abertas = [];
    const ditos = [];
    const procura = criarProcura({ caminho: '/api/x', pedido: () => ({}), campos: [], fontes: [{ id: 'anilist', nome: 'AniList' }], textoFicheiro: 'f', dizer: (texto, erro) => erro && ditos.push(texto), aoAbrir: (i) => abertas.push(i) });
    // As caixas de brincar não trazem o «checked»
    for (const n of todos(procura.no)) if (n.tag === 'input') Object.assign(n, { checked: true, value: 'anilist' });
    return { procura, abertas, ditos };
  };
  const ficheiro = () => Object.assign(new Blob([png], { type: 'image/png' }), { name: 'a.png' });
  const carregarNaImagem = async (procura) => {
    await procura.procurar();
    const foto = todos(procura.no).find((n) => n.atributos.class === 'foto' && !n.atributos.disabled && n.ouvintes.click);
    foto.ouvintes.click();
    while (!soltar) await new Promise((r) => setImmediate(r));
  };
  const assentar = () => new Promise((r) => setTimeout(r, 50));

  for (const parar of [false, true]) {
    const s = nova();
    await carregarNaImagem(s.procura);
    if (parar) s.procura.parar();
    const antes = libertados.length;
    soltar();
    soltar = undefined;
    await assentar();
    assert.equal(s.abertas.length, parar ? 0 : 1, 'imagem da grelha');
    assert.equal(libertados.length - antes, parar ? 1 : 0, 'o blob da imagem ignorada é libertado');
  }

  const doPc = nova();
  await doPc.procura.receberFicheiros([ficheiro()]);
  assert.equal(doPc.abertas.length, 1);
  const tarde = doPc.procura.receberFicheiros([ficheiro()]);
  doPc.procura.parar();
  const antes = libertados.length;
  await tarde;
  assert.equal(doPc.abertas.length, 1, 'ficheiro do PC');
  assert.equal(libertados.length - antes, 1);
  assert.deepEqual(doPc.ditos, []);
});

test('loja: um prémio que a página ainda não conhece não ganha nome nem raridade', () => {
  const novo = infoDoPremio('av_ainda-nao_0123456789');
  assert.deepEqual([novo.name, novo.porConhecer, novo.rarityLabel, novo.rarityKey], ['Recarrega a página para veres o prémio', true, '', undefined]);
  for (const id of ORIGINAIS) {
    const { name, rarityLabel, porConhecer } = infoDoPremio(id);
    assert.deepEqual([name, rarityLabel, porConhecer], [AVATARES_CAIXAS[id].nome, RARITY_CONFIG[AVATARES_CAIXAS[id].raridade].label, undefined]);
  }
  // Um endereço que não é das caixas tem imagem, mas não se lhe inventa uma raridade
  const fora = infoDoPremio('https://exemplo.com/a.webp');
  assert.deepEqual(fora, { url: 'https://exemplo.com/a.webp', name: 'Avatar', animado: false, rarityLabel: 'Prémio', rarityColor: '' });
  assert.ok(!Object.values(RARITY_CONFIG).some((r) => r.label === fora.rarityLabel), 'o texto neutro não é o nome de uma raridade');
});
