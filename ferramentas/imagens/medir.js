// medir.js — largura e altura de uma imagem, lidas do cabeçalho (o Node não descodifica imagens).
import { lerWebp } from './armazem.js';

function medirJpeg(b) {
  let i = 2;
  while (i + 9 <= b.length) {
    if (b[i] !== 0xff) return null;
    const marca = b[i + 1];
    if (marca === 0xff)
      i++; // enchimento
    else if (marca === 0x01 || (marca >= 0xd0 && marca <= 0xd8)) i += 2;
    else if (marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca)) return { largura: b.readUInt16BE(i + 7), altura: b.readUInt16BE(i + 5) };
    else i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// { largura, altura }, ou null se não reconhecer o formato
export function medir(b) {
  if (b.length < 24) return null;
  const inicio = b.toString('latin1', 0, 12);
  if (inicio.startsWith('\x89PNG\r\n\x1a\n')) return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20) };
  if (/^GIF8[79]a/.test(inicio)) return { largura: b.readUInt16LE(6), altura: b.readUInt16LE(8) };
  if (b[0] === 0xff && b[1] === 0xd8) return medirJpeg(b);
  // Os browsers aceitam bytes a mais no fim; lerWebp não
  if (inicio.startsWith('RIFF') && inicio.endsWith('WEBP')) return lerWebp(b.subarray(0, b.readUInt32LE(4) + 8));
  if (/^ftypavi[fs]/.test(inicio.slice(4))) {
    const i = b.indexOf('ispe', 0, 'latin1');
    if (i > 0 && i + 16 <= b.length) return { largura: b.readUInt32BE(i + 8), altura: b.readUInt32BE(i + 12) };
  }
  return null;
}
