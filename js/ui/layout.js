// layout.js — eventos da sidebar (gaveta em mobile), rodapé, modal e toasts acessíveis.
// O HTML da sidebar e os ícones estão em cabecalho.js.
// Só apresentação: não toca em pontos, diamantes, Supabase nem estado dos jogos.
// montarLayout() é chamado pela entrada de cada página (js/paginas/comum.js), depois de
// a página ter o seu <main>.

import { anigmaIcone, htmlCabecalho, paginaDoCaminho } from './cabecalho.js';
import { textoComMoedas } from './moedas.js';

export { anigmaIcone };
const ico = anigmaIcone;

const MQ_GAVETA = '(max-width: 960px)';

function montarCabecalho() {
  // Já vem no HTML (plugin do vite.config.js); só se cria aqui se a página for servida sem ele
  let h = document.querySelector('header.site-header');
  if (!h) {
    h = document.createElement('header');
    h.className = 'site-header';
    h.innerHTML = htmlCabecalho(paginaDoCaminho(location.pathname));
    document.body.prepend(h);
    document.body.classList.add('has-sidebar'); // reserva o espaço da sidebar (css/base.css)
  }

  // ── Gaveta (só em ecrãs estreitos) ──
  const btn = h.querySelector('#navToggle');
  const painel = h.querySelector('#navPanel');
  const fundo = h.querySelector('#navBackdrop');
  const btnFechar = h.querySelector('#navClose');
  const mq = window.matchMedia(MQ_GAVETA);
  const aberta = () => painel.classList.contains('open');
  // Em modo gaveta e fechada, o painel sai da ordem de tabulação (inert)
  const sincronizarInert = () => { painel.inert = mq.matches && !aberta(); };
  const fechar = (devolverFoco) => {
    if (!aberta()) return;
    painel.classList.remove('open');
    fundo.hidden = true;
    document.body.classList.remove('nav-aberta');
    btn.setAttribute('aria-expanded', 'false');
    sincronizarInert();
    if (devolverFoco) btn.focus();
  };
  const abrir = () => {
    painel.classList.add('open');
    fundo.hidden = false;
    document.body.classList.add('nav-aberta');
    btn.setAttribute('aria-expanded', 'true');
    sincronizarInert();
    (painel.querySelector('.btn-nav.active') || painel.querySelector('.btn-nav'))?.focus();
  };
  btn.addEventListener('click', (e) => { e.stopPropagation(); if (aberta()) fechar(true); else abrir(); });
  btnFechar.addEventListener('click', () => fechar(true));
  fundo.addEventListener('click', () => fechar(true));
  document.addEventListener('keydown', (e) => {
    if (!aberta()) return;
    if (e.key === 'Escape') { fechar(true); return; }
    if (e.key === 'Tab') {
      // Foco preso na gaveta enquanto está aberta
      const f = [...painel.querySelectorAll('a[href], button:not([disabled]), [tabindex="0"]')].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  mq.addEventListener('change', () => { fechar(false); sincronizarInert(); });
  sincronizarInert();
}

// ── Rodapé com ano atual ────────────────────────────────────
function ajustarRodape() {
  document.querySelectorAll('footer').forEach((f) => {
    const ano = f.querySelector('[data-ano]');
    if (ano) ano.textContent = String(new Date().getFullYear());
    else if (/©|&copy;|\b20\d\d\b/.test(f.textContent)) {
      f.innerHTML = `&copy; <span data-ano>${new Date().getFullYear()}</span> ANIGMA`;
    }
  });
}

// ── Toasts ──────────────────────────────────────────────────
function regiaoToasts() {
  let r = document.getElementById('toastRegion');
  if (!r) {
    r = document.createElement('div');
    r.id = 'toastRegion'; r.className = 'toast-region';
    r.setAttribute('role', 'status'); r.setAttribute('aria-live', 'polite');
    document.body.appendChild(r);
  }
  return r;
}
// tipo: 'ok' | 'erro' | 'aviso' | 'info'
export function anigmaToast(mensagem, tipo, ms) {
  const t = tipo || 'info';
  const el = document.createElement('div');
  el.className = 'toast toast-' + t;
  const icone = { ok: 'check', erro: 'x', aviso: 'alert', info: 'info' }[t] || 'info';
  el.innerHTML = `<span class="toast-ico">${ico(icone, 18)}</span><span class="toast-txt"></span><button type="button" class="toast-x" aria-label="Fechar">${ico('close', 14)}</button>`;
  textoComMoedas(el.querySelector('.toast-txt'), mensagem);
  const fechar = () => { el.classList.add('saindo'); setTimeout(() => el.remove(), 220); };
  el.querySelector('.toast-x').addEventListener('click', fechar);
  regiaoToasts().appendChild(el);
  setTimeout(fechar, ms || 5000);
  return el;
}

// ── Modal (alert / confirm / prompt) ─────────────────────────────────
// Mensagens antigas começam por ✅ ❌ ⚠️: passam a ícone + cor.
function classificar(msg) {
  let m = String(msg ?? '');
  let tipo = 'info';
  const mt = m.match(/^\s*(✅|❌|⚠️?|🎉)\s*/u);
  if (mt) { tipo = { '✅': 'ok', '🎉': 'ok', '❌': 'erro' }[mt[1]] || 'aviso'; m = m.slice(mt[0].length); }
  else if (/^\s*Erro\b/i.test(m)) tipo = 'erro';
  return { texto: m, tipo };
}

const fila = [];
let aAbrir = false;
function abrirModal(opcoes) {
  return new Promise((resolve) => { fila.push({ opcoes, resolve }); if (!aAbrir) proximo(); });
}
function proximo() {
  const item = fila.shift();
  if (!item) { aAbrir = false; return; }
  aAbrir = true;
  const { opcoes, resolve } = item;
  const anterior = document.activeElement;
  const { texto, tipo } = classificar(opcoes.mensagem);
  const id = 'dlg' + Date.now();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `
    <div class="modal-box modal-${tipo}" role="${opcoes.confirmar ? 'alertdialog' : 'dialog'}" aria-modal="true" aria-labelledby="${id}t" aria-describedby="${id}d" tabindex="-1">
      <div class="modal-ico">${ico({ ok: 'check', erro: 'x', aviso: 'alert', info: 'info' }[tipo], 26)}</div>
      <h2 class="modal-titulo" id="${id}t"></h2>
      <p class="modal-texto" id="${id}d"></p>
      <div class="modal-acoes"></div>
    </div>`;
  const caixa = ov.querySelector('.modal-box');
  ov.querySelector('.modal-titulo').textContent = opcoes.titulo || (opcoes.entrada ? 'Introduzir' : opcoes.confirmar ? 'Confirmar' : { ok: 'Feito', erro: 'Algo correu mal', aviso: 'Atenção', info: 'Aviso' }[tipo]);
  textoComMoedas(ov.querySelector('.modal-texto'), texto);
  const acoes = ov.querySelector('.modal-acoes');
  let campo = null;
  if (opcoes.entrada) {
    campo = document.createElement('input');
    campo.type = 'text'; campo.className = 'modal-input'; campo.autocomplete = 'off';
    campo.setAttribute('aria-labelledby', id + 'd');
    if (opcoes.placeholder) campo.placeholder = opcoes.placeholder;
    campo.value = opcoes.valor || '';
    campo.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); fechar(campo.value); } });
    acoes.parentNode.insertBefore(campo, acoes);
  }
  // Valor ao cancelar: prompt → null; confirm → false; alert → undefined
  const cancelado = opcoes.entrada ? null : opcoes.confirmar ? false : undefined;
  const fechar = (valor) => {
    document.removeEventListener('keydown', teclas, true);
    ov.classList.add('saindo');
    setTimeout(() => { ov.remove(); if (anterior && anterior.focus) anterior.focus(); resolve(valor); proximo(); }, 160);
  };
  let btnCancelar = null;
  if (opcoes.confirmar) {
    btnCancelar = document.createElement('button');
    btnCancelar.type = 'button'; btnCancelar.className = 'modal-btn modal-btn-sec'; btnCancelar.textContent = 'Cancelar';
    btnCancelar.addEventListener('click', (e) => { if (e.detail <= 1) fechar(cancelado); });
    acoes.appendChild(btnCancelar);
  }
  const btnOk = document.createElement('button');
  btnOk.type = 'button'; btnOk.className = 'modal-btn modal-btn-pri'; btnOk.textContent = opcoes.ok || (opcoes.confirmar ? (opcoes.entrada ? 'OK' : 'Confirmar') : 'OK');
  // detail > 1: é o resto de um clique duplo feito antes de a janela aparecer; não confirma nada
  btnOk.addEventListener('click', (e) => { if (e.detail <= 1) fechar(opcoes.entrada ? campo.value : opcoes.confirmar ? true : undefined); });
  acoes.appendChild(btnOk);
  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(cancelado); }
    else if (e.key === 'Tab') {
      const f = [...caixa.querySelectorAll('input, button')];
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      else if (i === -1) { e.preventDefault(); f[0].focus(); }
    }
  }
  document.addEventListener('keydown', teclas, true);
  // Clicar fora cancela, menos o 2.º clique de um clique duplo no botão que abriu a janela
  ov.addEventListener('mousedown', (e) => {
    if (e.target !== ov) return;
    if (e.detail > 1) e.preventDefault(); // o foco fica na janela
    else fechar(cancelado);
  });
  document.body.appendChild(ov);
  (campo || btnCancelar || btnOk).focus();
}

export const anigmaAlert = (mensagem) => abrirModal({ mensagem, confirmar: false });
// opcoes: { titulo, ok } para mudar o título e o nome do botão de confirmar
export const anigmaConfirm = (mensagem, opcoes) => abrirModal({ ...opcoes, mensagem, confirmar: true });
// Promise<string|null>: o texto introduzido, ou null se cancelar (como window.prompt)
export const anigmaPrompt = (mensagem, valor, placeholder) =>
  abrirModal({ mensagem, confirmar: true, entrada: true, valor, placeholder });

// ── Arranque ────────────────────────────────────────────────
let _montado = false;
export function montarLayout() {
  if (_montado) return;
  _montado = true;
  montarCabecalho();
  ajustarRodape();
}
