// animacao.js — lê GIF e WebP pelos bytes: medidas, fotogramas e duração. Usado pela página (para
// avisar) e pelo servidor (para decidir). Sem DOM nem Buffer: recebe um Uint8Array.

const texto = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));
const n16 = (b, i) => b[i] | (b[i + 1] << 8);
const n24 = (b, i) => n16(b, i) | (b[i + 2] << 16);
const n32 = (b, i) => n24(b, i) + b[i + 3] * 2 ** 24;

// Os browsers mostram durante 100 ms os fotogramas que dizem durar 10 ms ou menos
const tempo = (ms) => (ms <= 10 ? 100 : ms);

// { largura, altura, fotogramas, duracao (ms) }, ou null se não for um GIF inteiro
export function lerGif(b) {
  if (b.length < 14 || !/^GIF8[79]a$/.test(texto(b, 0, 6))) return null;
  const tabela = (marcas) => (marcas & 0x80 ? 3 * 2 ** ((marcas & 7) + 1) : 0);
  const saida = { largura: n16(b, 6), altura: n16(b, 8), fotogramas: 0, duracao: 0 };
  let i = 13 + tabela(b[10]);
  let espera = 0;
  // Os dados vêm em blocos com o tamanho à frente; um bloco de tamanho 0 acaba a sequência
  const saltarBlocos = () => {
    while (i < b.length && b[i]) i += b[i] + 1;
    i++;
    return i <= b.length;
  };
  while (i < b.length) {
    const marca = b[i];
    if (marca === 0x3b) break;
    if (marca === 0x21) {
      if (b[i + 1] === 0xf9) espera = n16(b, i + 4) * 10;
      i += 2;
      if (!saltarBlocos()) return null;
    } else if (marca === 0x2c) {
      i += 10 + tabela(b[i + 9]) + 1;
      if (!saltarBlocos()) return null;
      saida.fotogramas++;
      saida.duracao += tempo(espera);
      espera = 0;
    } else return null;
  }
  return saida.fotogramas && saida.largura && saida.altura ? saida : null;
}

// O mesmo para um WebP animado; null se não for WebP, se estiver cortado ou se não tiver animação
export function lerWebpAnimado(b) {
  if (b.length < 30 || texto(b, 0, 4) !== 'RIFF' || texto(b, 8, 8) !== 'WEBPVP8X') return null;
  const fim = n32(b, 4) + 8;
  if (fim > b.length || !(b[20] & 0x02)) return null;
  const saida = { largura: n24(b, 24) + 1, altura: n24(b, 27) + 1, fotogramas: 0, duracao: 0 };
  for (let i = 12; i < fim;) {
    if (i + 8 > fim) return null;
    const tamanho = n32(b, i + 4);
    if (i + 8 + tamanho > fim) return null;
    if (texto(b, i, 4) === 'ANMF') {
      if (tamanho < 16) return null;
      saida.fotogramas++;
      saida.duracao += tempo(n24(b, i + 20));
    }
    i += 8 + tamanho + (tamanho % 2);
  }
  return saida.fotogramas ? saida : null;
}

// Só o que mexe mesmo: um GIF de um fotograma é uma foto
export function lerAnimacao(b) {
  const a = lerGif(b) ?? lerWebpAnimado(b);
  return a && a.fotogramas > 1 ? a : null;
}

// PNG ou AVIF animado: o browser abre-o, mas a ferramenta só guarda um momento. Devolve 'PNG',
// 'AVIF' ou null.
export function formatoQueFicaParado(b) {
  const be = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  if (b.length >= 8 && be(0) === 0x89504e47) {
    // O acTL, com o número de fotogramas, vem sempre antes da imagem (IDAT)
    for (let i = 8; i + 12 <= b.length; i += be(i) + 12) {
      const tipo = texto(b, i + 4, 4);
      if (tipo === 'IDAT') break;
      if (tipo === 'acTL') return be(i + 8) > 1 ? 'PNG' : null;
    }
    return null;
  }
  if (b.length >= 16 && texto(b, 4, 4) === 'ftyp') {
    // «avis» é a marca das sequências de imagens AVIF
    const fim = Math.min(be(0), b.length);
    for (let i = 8; i + 4 <= fim; i += 4) if (i !== 12 && texto(b, i, 4) === 'avis') return 'AVIF';
  }
  return null;
}
