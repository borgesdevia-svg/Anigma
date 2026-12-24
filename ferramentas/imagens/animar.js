// animar.js — recorta um GIF ou WebP animado e grava-o em WebP animado, sem perder fotogramas.
// O canvas do browser só vê o primeiro fotograma; por isso isto corre aqui, com o sharp (a única
// dependência da ferramenta; não vai para o site).
import { ErroPedido } from './armazem.js';
import { lerAnimacao, lerWebpAnimado } from './pagina/animacao.js';

export const LADO_ANIMADO = 256;
export const MAX_ANIMADO = 500 * 1024;
export const MAX_ORIGINAL = 20 * 1024 * 1024;
const MAX_FOTOGRAMAS = 600;
const MAX_PIXEIS = 400_000_000; // todos os fotogramas juntos: trava ficheiros pequenos que enchem a memória
// Tenta por esta ordem até caber: primeiro menos qualidade, depois menos tamanho (no site aparece a 110 px)
const TENTATIVAS = [
  [LADO_ANIMADO, 80],
  [LADO_ANIMADO, 60],
  [192, 60],
  [160, 50],
];

// Banner do passe: no perfil aparece com 1140 px de largura, mais do que isto só pesava. Quando não cabe,
// baixa a qualidade, depois os fotogramas e por fim o tamanho.
export const BANNER_ANIMADO = { largura: 1280, altura: 400 };
export const MAX_BANNER = 2 * 1024 * 1024;
const MAX_FOTOGRAMAS_BANNER = 300;
const ESPERA_MAXIMA = 130; // ms por fotograma: tirar mais do que isto deixava o movimento aos saltos
const TENTATIVAS_BANNER = [
  { escala: 1, quality: 75, passo: 1 },
  { escala: 1, quality: 55, passo: 1 },
  { escala: 0.75, quality: 55, passo: 2 },
  { escala: 0.5, quality: 50, passo: 2 },
  { escala: 0.5, quality: 35, passo: 3 },
];

const mb = (bytes) => `${(bytes / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} MB`;
const kb = (bytes) => `${Math.ceil(bytes / 1024)} KB`;
const segundos = (ms) => (ms / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 });

async function carregarSharp() {
  try {
    return (await import('sharp')).default;
  } catch (erro) {
    throw new ErroPedido('Falta uma peça para converter GIFs. Fecha a ferramenta, corre «npm install» e abre-a outra vez.', 500, { cause: erro });
  }
}

// Lê o original e confirma que se consegue tratar
function abrirAnimado(bytes, maximoFotogramas) {
  const original = lerAnimacao(bytes);
  if (!original) throw new ErroPedido('O ficheiro não é um GIF nem um WebP animado válido.', 415);
  const { largura, altura, fotogramas } = original;
  if (fotogramas > maximoFotogramas || largura * altura * fotogramas > MAX_PIXEIS) {
    throw new ErroPedido(`Este GIF é comprido demais (${fotogramas} fotogramas de ${largura} × ${altura}). Usa um mais curto ou mais pequeno.`, 413);
  }
  return original;
}

// corte = { x, y, lado } em píxeis do original
export async function converterAnimado(bytes, corte, { maximo = MAX_ANIMADO } = {}) {
  const original = abrirAnimado(bytes, MAX_FOTOGRAMAS);
  const { largura, altura, fotogramas } = original;
  const { x, y, lado } = corte;
  if (![x, y, lado].every(Number.isInteger) || x < 0 || y < 0 || lado < 16 || x + lado > largura || y + lado > altura) {
    throw new ErroPedido('O recorte sai fora da imagem.');
  }
  const sharp = await carregarSharp();
  let menor = Infinity;
  for (const [tamanho, quality] of TENTATIVAS) {
    let feito;
    try {
      feito = await sharp(bytes, { animated: true, limitInputPixels: MAX_PIXEIS })
        .extract({ left: x, top: y, width: lado, height: lado })
        .resize(tamanho, tamanho)
        .webp({ quality, effort: 4 })
        .toBuffer();
    } catch (erro) {
      throw new ErroPedido('Não consegui ler este GIF: pode estar estragado.', 415, { cause: erro });
    }
    if (!(lerWebpAnimado(feito)?.fotogramas > 1)) throw new ErroPedido('Nesta parte da imagem nada se mexe. Muda o recorte ou usa uma foto.');
    if (feito.length <= maximo) return feito;
    menor = Math.min(menor, feito.length);
  }
  throw new ErroPedido(
    `Mesmo comprimido, este avatar fica com ${kb(menor)} e o limite é ${kb(maximo)}. Tem ${fotogramas} fotogramas (${segundos(original.duracao)} s): usa um GIF mais curto.`,
    413
  );
}

// Junta de «passo» em «passo» os fotogramas: fica o primeiro de cada grupo, durante o tempo do grupo todo
export function juntarTempos(esperas, passo) {
  const saida = [];
  for (let i = 0; i < esperas.length; i += passo) saida.push({ indice: i, espera: esperas.slice(i, i + passo).reduce((a, b) => a + b, 0) });
  return saida;
}

// Um banner do passe. corte = { x, y, largura, altura } em píxeis do original, já em 16:5; parada =
// medidas da imagem parada. Devolve { animado, parado, largura, altura, fotogramas }.
export async function converterBanner(bytes, corte, parada, { maximo = MAX_BANNER } = {}) {
  const original = abrirAnimado(bytes, MAX_FOTOGRAMAS_BANNER);
  const { x, y, largura, altura } = corte;
  const proporcao = BANNER_ANIMADO.largura / BANNER_ANIMADO.altura;
  const dentro = [x, y, largura, altura].every(Number.isInteger) && x >= 0 && y >= 0 && x + largura <= original.largura && y + altura <= original.altura;
  if (!dentro || altura < 16 || Math.abs(largura - altura * proporcao) > proporcao) throw new ErroPedido('O recorte sai fora da imagem.');

  const sharp = await carregarSharp();
  const zona = { left: x, top: y, width: largura, height: altura };
  const cheia = Math.min(BANNER_ANIMADO.largura, largura); // nunca amplia: só fazia peso
  const media = original.duracao / original.fotogramas;
  let menor = Infinity;
  let ultima = '';
  try {
    for (const { escala, quality, passo: pedido } of TENTATIVAS_BANNER) {
      // Múltiplos de 16, para a altura dar certa. Um banner já pequeno não encolhe mais
      const w = Math.floor(Math.max(cheia * escala, Math.min(cheia, 480)) / 16) * 16;
      const h = w / proporcao;
      const passo = Math.max(1, Math.min(pedido, Math.floor(ESPERA_MAXIMA / media), Math.floor(original.fotogramas / 2)));
      const receita = `${w} ${quality} ${passo}`;
      // Baixar só a qualidade tira perto de um terço: se falta mais do que isso, nem se tenta
      if (receita === ultima || (escala === 1 && menor !== Infinity && menor > maximo * 1.6)) continue;
      ultima = receita;
      const pronta = sharp(bytes, { animated: true, limitInputPixels: MAX_PIXEIS }).extract(zona).resize(w, h, { fit: 'fill' });
      const saida = { quality, effort: 3 };
      const feito = passo === 1 ? await pronta.webp(saida).toBuffer() : await comMenosFotogramas(sharp, bytes, pronta, passo, saida);
      const { fotogramas } = lerWebpAnimado(feito) ?? { fotogramas: 1 };
      if (fotogramas < 2) throw new ErroPedido('Nesta parte da imagem nada se mexe. Muda o recorte ou usa uma foto.');
      if (feito.length <= maximo) {
        const parado = await sharp(bytes).extract(zona).resize(parada.largura, parada.altura, { fit: 'fill' }).webp({ quality: 86 }).toBuffer();
        return { animado: feito, parado, largura: w, altura: h, fotogramas };
      }
      menor = Math.min(menor, feito.length);
    }
  } catch (erro) {
    if (erro instanceof ErroPedido) throw erro;
    throw new ErroPedido('Não consegui ler este GIF: pode estar estragado.', 415, { cause: erro });
  }
  throw new ErroPedido(
    `Mesmo comprimido, este banner fica com ${mb(menor)} e o limite é ${mb(maximo)}. Tem ${original.fotogramas} fotogramas (${segundos(original.duracao)} s): usa um GIF mais curto.`,
    413
  );
}

async function comMenosFotogramas(sharp, bytes, pronta, passo, saida) {
  const { delay = [] } = await sharp(bytes, { animated: true, limitInputPixels: MAX_PIXEIS }).metadata();
  const { data, info } = await pronta.raw().toBuffer({ resolveWithObject: true });
  const altura = info.pageHeight ?? info.height / info.pages;
  const tamanho = info.width * altura * info.channels;
  // Os browsers mostram durante 100 ms os fotogramas que dizem durar 10 ms ou menos
  const ficam = juntarTempos(
    Array.from({ length: data.length / tamanho }, (_, i) => (delay[i] > 10 ? delay[i] : 100)),
    passo
  );
  const dados = Buffer.concat(ficam.map(({ indice }) => data.subarray(indice * tamanho, (indice + 1) * tamanho)));
  return sharp(dados, { raw: { width: info.width, height: altura * ficam.length, channels: info.channels, pageHeight: altura }, limitInputPixels: MAX_PIXEIS })
    .webp({ ...saida, delay: ficam.map((f) => f.espera), loop: 0 })
    .toBuffer();
}
