// Abre uma página do site em Node: o HTML verdadeiro num DOM falso e o JS verdadeiro de
// js/paginas/, com o servidor e a sessão trocados pelos de falsos.js.
// Precisa de module.registerHooks (Node 22.15 ou mais recente).
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { RAIZ } from './carregar.js';
import { Documento, Elemento } from './dom-falso.js';

const FALSOS = new URL('./falsos.js', import.meta.url).href;
const TROCADOS = ['/js/core/supabase.js', '/js/core/auth.js', '/js/paginas/comum.js', '/js/features/conquistas.js'];

registerHooks({
  resolve(especificador, contexto, seguinte) {
    // O CSS que o Vite entrega como texto não existe no Node
    if (especificador.endsWith('.css?inline')) return { url: 'data:text/javascript,export default ""', shortCircuit: true };
    const r = seguinte(especificador, contexto);
    return TROCADOS.some((f) => r.url.endsWith(f)) ? { url: FALSOS, shortCircuit: true } : r;
  },
});

const guardado = () => {
  const dados = new Map();
  return { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, String(v)), removeItem: (k) => dados.delete(k) };
};

// Deixa correr o que está pendente sem gastar tempo (setImmediate não entra no relógio falso)
export async function assentar() {
  for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
}

let aberturas = 0;

// t: o contexto do teste, para o relógio falso. html: caminho desde a raiz. modulo: nome em js/paginas.
// guardar: o que já está no localStorage antes de a página abrir.
export async function abrirPagina(t, html, modulo, { search = '', guardar = {} } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const document = new Documento(fs.readFileSync(path.join(RAIZ, html), 'utf8'));
  const location = { search, pathname: `/${html}`, href: '', recargas: 0, reload() { this.recargas++; } };
  const janela = new Documento(); // só para os eventos de window
  const history = { state: null, replaceState(_, __, url) { location.search = url.includes('?') ? url.slice(url.indexOf('?')) : ''; } };
  Object.assign(globalThis, {
    history,
    document, location,
    window: { location, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: (n, f) => janela.addEventListener(n, f) },
    localStorage: guardado(), sessionStorage: guardado(),
    HTMLElement: Elemento,
    CSS: { escape: (v) => v },
    Image: class { set src(v) { queueMicrotask(() => this.onload?.()); } },
  });

  for (const [k, v] of Object.entries(guardar)) localStorage.setItem(k, v);

  // Uma cópia nova do módulo por teste: os trincos e o estado da página começam do zero
  const url = pathToFileURL(path.join(RAIZ, 'js/paginas', `${modulo}.js`)).href;
  await import(`${url}?teste=${++aberturas}`);
  document.dispatchEvent({ type: 'DOMContentLoaded' });
  await assentar();

  // Avança o relógio falso (fecho das janelas, botões que voltam ao normal)
  const passar = async (ms = 200) => { await assentar(); t.mock.timers.tick(ms); await assentar(); };
  const janelas = () => document.querySelectorAll('.modal-overlay');
  // Carrega num botão da janela aberta: 'pri' confirma, 'sec' cancela
  const responder = async (botao, detail = 1) => {
    const b = document.querySelector(`.modal-btn-${botao}`);
    if (!b) throw new Error('não há janela aberta');
    b.click(detail);
    await passar();
  };
  // A fila de janelas é do layout.js, que fica carregado entre testes: não pode sobrar nenhuma aberta
  t.after(async () => {
    for (let i = 0; i < 10 && janelas().length; i++) await responder(document.querySelector('.modal-btn-sec') ? 'sec' : 'pri');
  });
  return { document, location, passar, janelas, responder, texto: (sel) => document.querySelector(sel)?.textContent ?? null };
}
