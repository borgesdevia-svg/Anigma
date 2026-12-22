// tema.js — ANIGMA: fundo do site, preto (Escuro) ou branco (Claro), e o botão que os troca.
// O branco é a classe .light-mode no body (css/base.css); o preto é a base, sem classe.
// Antes da primeira pintura já foi aplicado por um script no HTML (pre-pintura.js), sem clarão.

import { anigmaLogoSrc } from './cabecalho.js';

const CHAVE = 'anigma_tema'; // guarda 'escuro' ou 'claro'

// Qualquer outro valor (os antigos temas de anime, por exemplo) conta como escuro
function lerTema() {
  try { return localStorage.getItem(CHAVE) === 'claro' ? 'claro' : 'escuro'; } catch { return 'escuro'; }
}

function guardarTema(tema) {
  try { localStorage.setItem(CHAVE, tema); } catch { /* sem armazenamento: vale só nesta página */ }
}

function aplicarTema(tema) {
  const claro = tema === 'claro';
  document.body.classList.toggle('light-mode', claro);
  document.documentElement.classList.toggle('fundo-branco', claro);

  const logo = document.getElementById('logoImg');
  if (logo) logo.src = anigmaLogoSrc(tema);

  const nome = claro ? 'Branco' : 'Preto';
  const etiqueta = document.getElementById('themeLabel');
  if (etiqueta) etiqueta.textContent = nome;
  document.getElementById('themeBtn')?.setAttribute('aria-label', `Fundo: ${nome}. Mudar para ${claro ? 'preto' : 'branco'}`);
}

// Chamado pela entrada de cada página (js/paginas/comum.js), depois de montarLayout()
export function iniciarTema() {
  const tema = lerTema();
  guardarTema(tema); // substitui os ids antigos
  aplicarTema(tema);

  document.getElementById('themeBtn')?.addEventListener('click', () => {
    const novo = document.body.classList.contains('light-mode') ? 'escuro' : 'claro';
    guardarTema(novo);
    aplicarTema(novo);
  });
  // Voltar atrás para uma página em cache: o fundo pode ter mudado entretanto
  window.addEventListener('pageshow', (e) => { if (e.persisted) aplicarTema(lerTema()); });
}
