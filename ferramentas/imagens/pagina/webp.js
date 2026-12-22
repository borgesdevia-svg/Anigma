// webp.js — recorte e conversão para WebP, com canvas (as contas não usam DOM, para os testes).

const LADO_MAXIMO = 4096; // o mesmo limite do servidor

// Que parte da imagem fica. «posicao» (0 a 1) é a do lado que sobra: 0 = cima ou esquerda.
// É a mesma conta do object-position do CSS, por isso o cartão mostra o recorte exato.
export function calcularRecorte({ largura, altura, quadrado, posicao }) {
  if (!quadrado) return { x: 0, y: 0, largura, altura };
  const lado = Math.min(largura, altura);
  return {
    x: largura > altura ? Math.round((largura - lado) * posicao) : 0,
    y: altura > largura ? Math.round((altura - lado) * posicao) : 0,
    largura: lado,
    altura: lado,
  };
}

// Reduz para caber em «maximo» (0 = tamanho original); nunca amplia
export function calcularTamanho({ largura, altura }, maximo) {
  const limite = Math.min(maximo || LADO_MAXIMO, LADO_MAXIMO);
  const escala = Math.min(1, limite / Math.max(largura, altura));
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) };
}

export async function converterParaWebp(imagem, { quadrado, posicao, maximo, qualidade }) {
  const corte = calcularRecorte({ largura: imagem.naturalWidth, altura: imagem.naturalHeight, quadrado, posicao });
  const fim = calcularTamanho(corte, maximo);
  const canvas = document.createElement('canvas');
  canvas.width = fim.largura;
  canvas.height = fim.altura;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagem, corte.x, corte.y, corte.largura, corte.altura, 0, 0, fim.largura, fim.altura);
  const blob = await new Promise((resolver) => canvas.toBlob(resolver, 'image/webp', qualidade));
  // Um browser sem WebP devolve PNG em silêncio: não se grava outro formato
  if (blob?.type !== 'image/webp') throw new Error('Este browser não consegue criar WebP. Usa o Chrome, o Edge ou o Firefox.');
  return blob;
}
