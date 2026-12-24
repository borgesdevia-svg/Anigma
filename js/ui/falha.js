// falha.js — «não foi possível carregar», com «Tentar outra vez» (por omissão recarrega a página).
// O estilo (.falha) está em css/componentes/ui.css.

import { anigmaIcone } from './layout.js';

// nivel: h2 quando a página já tem o seu h1 à vista
export function anigmaFalha(contentor, titulo, { tentar = () => location.reload(), nivel = 'h1' } = {}) {
  const caixa = document.createElement('div');
  caixa.className = 'falha panel';
  caixa.setAttribute('role', 'alert');
  caixa.innerHTML = `<span class="falha-ico">${anigmaIcone('alert', 28)}</span><${nivel}></${nivel}>
    <p>Verifica a ligação à internet e tenta outra vez.</p>
    <button type="button" class="btn btn-primary">Tentar outra vez</button>`;
  caixa.querySelector(nivel).textContent = titulo;
  caixa.querySelector('button').addEventListener('click', tentar);
  contentor.replaceChildren(caixa);
}
