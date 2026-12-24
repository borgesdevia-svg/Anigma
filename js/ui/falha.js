// falha.js — «não foi possível carregar», com «Tentar outra vez» (recarrega a página).
// O estilo (.falha) está em css/base.css.

import { anigmaIcone } from './layout.js';

export function anigmaFalha(contentor, titulo) {
  const caixa = document.createElement('div');
  caixa.className = 'falha panel';
  caixa.setAttribute('role', 'alert');
  caixa.innerHTML = `<span class="falha-ico">${anigmaIcone('alert', 28)}</span><h1></h1>
    <p>Verifica a ligação à internet e tenta outra vez.</p>
    <button type="button" class="btn btn-primary">Tentar outra vez</button>`;
  caixa.querySelector('h1').textContent = titulo;
  caixa.querySelector('button').addEventListener('click', () => location.reload());
  contentor.replaceChildren(caixa);
}
