// recorte.js — recorte com proporção fixa (16:5 ou quadrado), aproximação e posição. As contas não
// usam DOM, para os testes; criarRecorte() é o quadro onde se ajusta.
import { el } from './comum.js';

const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

// A parte da imagem que fica, em píxeis inteiros e sempre dentro dela. zoom 1 = o maior recorte
// possível; x e y (0 a 1) dizem onde: 0 = esquerda ou cima.
export function calcularCorte({ largura, altura, proporcao, zoom = 1, x = 0.5, y = 0.5 }) {
  const maior = Math.min(largura, altura * proporcao) / Math.max(1, zoom);
  const w = limitar(Math.round(maior), 1, largura);
  const h = limitar(Math.round(maior / proporcao), 1, altura);
  return { x: Math.round((largura - w) * limitar(x, 0, 1)), y: Math.round((altura - h) * limitar(y, 0, 1)), largura: w, altura: h };
}

// Põe uma <img> numa caixa de maneira a só se ver o corte. Em percentagens, por isso serve para
// qualquer tamanho de caixa, e os GIFs continuam a mexer-se.
export function posicaoNaCaixa(corte, { largura, altura }) {
  return {
    width: `${(100 * largura) / corte.largura}%`,
    height: `${(100 * altura) / corte.altura}%`,
    left: `${(-100 * corte.x) / corte.largura}%`,
    top: `${(-100 * corte.y) / corte.altura}%`,
  };
}

export async function recortarParaWebp(imagem, corte, { largura, altura }, qualidade = 0.86) {
  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(imagem, corte.x, corte.y, corte.largura, corte.altura, 0, 0, largura, altura);
  const blob = await new Promise((resolver) => canvas.toBlob(resolver, 'image/webp', qualidade));
  if (blob?.type !== 'image/webp') throw new Error('Este browser não consegue criar WebP. Usa o Chrome, o Edge ou o Firefox.');
  return blob;
}

// O quadro de ajuste. aoMudar(corte) corre no início e a cada mudança. Devolve { no, corte() }.
export function criarRecorte({ endereco, largura, altura, proporcao, aoMudar }) {
  const estado = { zoom: 1, x: 0.5, y: altura > largura ? 0.1 : 0.5 }; // nos retratos altos, a cara está em cima
  const imagem = el('img', { src: endereco, alt: 'Imagem a recortar', draggable: 'false' });
  const quadro = el('div', { class: 'recorte-quadro' }, imagem);
  quadro.style.aspectRatio = String(proporcao);
  const corte = () => calcularCorte({ largura, altura, proporcao, ...estado });

  const barras = {};
  const barra = (chave, texto, min, max, passo) => {
    barras[chave] = el('input', {
      type: 'range',
      min,
      max,
      step: passo,
      oninput: (e) => {
        estado[chave] = Number(e.target.value);
        desenhar();
      },
    });
    return el('label', { class: 'ajuste' }, texto, barras[chave]);
  };
  const controlos = el(
    'div',
    { class: 'recorte-barras' },
    barra('zoom', 'Aproximar', 1, 5, 0.01),
    barra('x', 'Esquerda ↔ direita', 0, 1, 0.005),
    barra('y', 'Cima ↔ baixo', 0, 1, 0.005)
  );

  function desenhar() {
    const c = corte();
    Object.assign(imagem.style, posicaoNaCaixa(c, { largura, altura }));
    for (const [chave, b] of Object.entries(barras)) b.value = estado[chave];
    barras.x.disabled = c.largura >= largura; // não sobra nada para esse lado
    barras.y.disabled = c.altura >= altura;
    aoMudar(c);
  }

  // Arrastar a imagem com o rato ou o dedo; a roda não mexe, para não estragar o scroll da página
  quadro.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    quadro.setPointerCapture(e.pointerId);
    const inicio = { x: e.clientX, y: e.clientY, c: corte() };
    const escala = inicio.c.largura / quadro.clientWidth;
    const mover = (m) => {
      const { c } = inicio;
      const novo = (ponto, tamanho, total, passo) => (total > tamanho ? limitar((ponto - passo * escala) / (total - tamanho), 0, 1) : 0.5);
      estado.x = novo(c.x, c.largura, largura, m.clientX - inicio.x);
      estado.y = novo(c.y, c.altura, altura, m.clientY - inicio.y);
      desenhar();
    };
    const fim = () => {
      quadro.removeEventListener('pointermove', mover);
      quadro.removeEventListener('pointerup', fim);
      quadro.removeEventListener('pointercancel', fim);
    };
    quadro.addEventListener('pointermove', mover);
    quadro.addEventListener('pointerup', fim);
    quadro.addEventListener('pointercancel', fim);
  });

  desenhar();
  return { no: el('div', { class: 'recorte' }, quadro, controlos), corte };
}
