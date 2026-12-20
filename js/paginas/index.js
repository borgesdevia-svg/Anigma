// index.js — página inicial: jogo do dia no hero e contagem para o próximo personagem (só apresentação).

import { arrancarPagina } from './comum.js';

arrancarPagina();

(function () {
  const cartoes = [...document.querySelectorAll('a.anime-card[data-jogo]')];
  const btn = document.getElementById('heroJogar');
  const txt = document.getElementById('heroJogarTxt');
  if (btn && cartoes.length) {
    // Dia UTC (o personagem muda à meia-noite UTC) decide a sugestão
    const dia = Math.floor(Date.now() / 86400000);
    const c = cartoes[dia % cartoes.length];
    btn.href = c.getAttribute('data-jogo');
    txt.textContent = 'Jogar ' + c.getAttribute('data-nome');
  }

  const timer = document.getElementById('heroTimer');
  if (!timer) return;
  const dois = (n) => String(n).padStart(2, '0');
  function tick() {
    const agora = new Date();
    const prox = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1);
    const s = Math.max(0, Math.floor((prox - agora.getTime()) / 1000));
    timer.textContent = `${dois(Math.floor(s / 3600))}:${dois(Math.floor((s % 3600) / 60))}:${dois(s % 60)}`;
  }
  tick();
  setInterval(tick, 1000);
})();
