// molduras.js — molduras de avatar: decoração por cima do avatar, que sai um pouco para fora dele.
// O desenho é todo de css/componentes/molduras.css, que o vite.config.js liga em todas as páginas.
// O botão da conta no cabeçalho monta a mesma estrutura à mão (js/ui/pre-pintura.js não pode importar).

import { molduraValida } from './passe-cosmeticos.js';

// Põe, troca ou tira (id vazio ou desconhecido) a moldura de um avatar.
//   alvo: a <img>/<video> do avatar, que passa a ficar dentro de um .moldura-base, ou um elemento já
//         posicionado e à medida do avatar (fica como está e só recebe a moldura).
//   parada: sem animação (listas grandes, como o ranking).
// Devolve o elemento a pôr na página: o .moldura-base, ou o próprio alvo.
export function anigmaAplicarMoldura(alvo, id, { parada = false } = {}) {
  if (!alvo) return alvo;
  const media = alvo.tagName === 'IMG' || alvo.tagName === 'VIDEO';
  let base = media ? alvo.closest('.moldura-base') : alvo;
  base?.querySelector(':scope > .moldura')?.remove();

  const valida = molduraValida(id);
  if (!valida) return base || alvo;

  if (!base) {
    base = document.createElement('span');
    base.className = 'moldura-base';
    if (alvo.parentNode) alvo.replaceWith(base);
    base.appendChild(alvo);
  }
  const moldura = document.createElement('span');
  moldura.className = 'moldura' + (parada ? ' moldura-parada' : '');
  moldura.dataset.moldura = valida;
  moldura.setAttribute('aria-hidden', 'true');
  base.appendChild(moldura);
  return base;
}
