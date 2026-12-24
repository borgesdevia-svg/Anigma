// DOM falso, pequeno, para correr as páginas em Node: lê HTML, procura por seletores simples,
// trata cliques e foco. Não desenha nada (sem CSS, sem medidas).
// Seletores aceites: tag, #id, .classe, [atr], [atr="v"], descendente, «>», «,» e «:scope >». Outro
// qualquer dá erro, para um teste nunca passar por não ter encontrado nada.

const VAZIAS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link', 'source', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon']);
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#96': '`', copy: '©', nbsp: ' ' };
const descodificar = (t) => t.replace(/&(#?\w+);/g, (tudo, n) => ENTIDADES[n] ?? tudo);

const PEDACOS = /<!--[\s\S]*?-->|<![^>]*>|<\/?[a-zA-Z][\w:-]*(?:\s+[^\s"'=<>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*\s*\/?>|[^<]+|</g;
const ATRIBUTOS = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

function lerHtml(doc, html) {
  const raiz = new Elemento(doc, 'fragmento');
  let atual = raiz;
  for (const [t] of String(html).matchAll(PEDACOS)) {
    if (t.startsWith('<!')) continue;
    if (t.startsWith('</')) {
      const nome = t.slice(2, -1).trim().toUpperCase();
      let n = atual;
      while (n !== raiz && n.tagName !== nome) n = n.parentNode;
      if (n !== raiz) atual = n.parentNode;
    } else if (t.length > 1 && t.startsWith('<')) {
      const nome = /^<([\w:-]+)/.exec(t)[1];
      const el = new Elemento(doc, nome);
      for (const m of t.slice(nome.length + 1, t.endsWith('/>') ? -2 : -1).matchAll(ATRIBUTOS)) {
        el.setAttribute(m[1], descodificar(m[2] ?? m[3] ?? m[4] ?? ''));
      }
      atual.appendChild(el);
      if (!t.endsWith('/>') && !VAZIAS.has(nome)) atual = el;
    } else atual.appendChild(new Texto(descodificar(t)));
  }
  return [...raiz.childNodes];
}

// ── Seletores ──
function lerSeletor(seletor) {
  return seletor.split(',').map((ramo) => {
    const passos = [];
    let filho = false;
    for (const parte of ramo.trim().match(/>|(?:\[[^\]]*\]|[^\s>[])+/g)) {
      if (parte === '>') { filho = true; continue; }
      const simples = parte.match(/\[[^\]]*\]|[#.]?[\w-]+/g) || [];
      if (simples.join('') !== parte) throw new Error(`dom-falso: seletor não suportado: ${seletor}`);
      passos.push({ simples, filho });
      filho = false;
    }
    return passos;
  });
}

function bate(el, s) {
  if (s[0] === '#') return el.getAttribute('id') === s.slice(1);
  if (s[0] === '.') return el.classList.contains(s.slice(1));
  if (s[0] !== '[') return el.tagName === s.toUpperCase();
  const [, nome, valor] = /^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/.exec(s);
  return el.hasAttribute(nome) && (valor === undefined || el.getAttribute(nome) === valor);
}

function bateCaminho(el, passos, i = passos.length - 1) {
  if (!passos[i].simples.every((s) => bate(el, s))) return false;
  if (i === 0) return true;
  for (let p = el.parentNode; p instanceof Elemento; p = p.parentNode) {
    if (bateCaminho(p, passos, i - 1)) return true;
    if (passos[i].filho) break;
  }
  return false;
}

// ── Nós ──
class No {
  parentNode = null;
  remove() {
    if (!this.parentNode) return;
    const irmaos = this.parentNode.childNodes;
    irmaos.splice(irmaos.indexOf(this), 1);
    this.parentNode = null;
  }
}

class Texto extends No {
  constructor(texto) { super(); this.textContent = String(texto); }
}

class Alvo extends No {
  ouvintes = {};
  addEventListener(tipo, fn) { (this.ouvintes[tipo] ||= []).push(fn); }
  removeEventListener(tipo, fn) { this.ouvintes[tipo] = (this.ouvintes[tipo] || []).filter((f) => f !== fn); }
}

export class Elemento extends Alvo {
  childNodes = [];
  atributos = new Map();
  scrollLeft = 0; scrollWidth = 0; clientWidth = 0; offsetLeft = 0;

  constructor(doc, nome) {
    super();
    this.ownerDocument = doc;
    this.tagName = nome.toUpperCase();
    const estilo = { cssText: '', setProperty(n, v) { this[n] = v; }, removeProperty(n) { delete this[n]; } };
    this.style = estilo;
    this.dataset = new Proxy({}, {
      get: (_, chave) => (typeof chave === 'string' ? this.getAttribute(`data-${hifen(chave)}`) ?? undefined : undefined),
      set: (_, chave, valor) => { this.setAttribute(`data-${hifen(chave)}`, valor); return true; },
    });
  }

  getAttribute(n) { return this.atributos.get(n) ?? null; }
  hasAttribute(n) { return this.atributos.has(n); }
  setAttribute(n, v) {
    this.atributos.set(n, String(v));
    if (n === 'style') for (const [, p, valor] of String(v).matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) this.style[p] = valor.trim();
  }
  removeAttribute(n) { this.atributos.delete(n); }

  get className() { return this.getAttribute('class') || ''; }
  set className(v) { this.setAttribute('class', v); }
  get id() { return this.getAttribute('id') || ''; }
  set id(v) { this.setAttribute('id', v); }
  get hidden() { return this.hasAttribute('hidden'); }
  set hidden(v) { if (v) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); }
  get disabled() { return this.hasAttribute('disabled'); }
  set disabled(v) { if (v) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); }

  get classList() {
    const lista = () => this.className.split(/\s+/).filter(Boolean);
    const gravar = (l) => { this.className = l.join(' '); };
    return {
      contains: (c) => lista().includes(c),
      add: (...c) => gravar([...new Set([...lista(), ...c])]),
      remove: (...c) => gravar(lista().filter((x) => !c.includes(x))),
      toggle: (c, forcar) => {
        const por = forcar ?? !lista().includes(c);
        gravar(por ? [...new Set([...lista(), c])] : lista().filter((x) => x !== c));
        return por;
      },
    };
  }

  get children() { return this.childNodes.filter((n) => n instanceof Elemento); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { return this.children.at(-1) || null; }
  get firstChild() { return this.childNodes[0] || null; }

  get textContent() { return this.childNodes.map((n) => n.textContent).join(''); }
  set textContent(v) { this.replaceChildren(...(v === '' || v == null ? [] : [new Texto(v)])); }
  set innerHTML(html) {
    this.replaceChildren(...lerHtml(this.ownerDocument, html));
    this.html = String(html);
  }
  // Só serve para guardar e repor o conteúdo de um botão
  get innerHTML() { return this.html ?? this.textContent; }

  get content() { return this; } // <template>.content

  _por(nos, indice) {
    for (let n of nos) {
      if (typeof n === 'string') n = new Texto(n);
      n.remove();
      n.parentNode = this;
      this.childNodes.splice(indice++, 0, n);
    }
    delete this.html;
  }
  appendChild(n) { this._por([n], this.childNodes.length); return n; }
  append(...n) { this._por(n, this.childNodes.length); }
  prepend(...n) { this._por(n, 0); }
  before(...n) { this.parentNode._por(n, this.parentNode.childNodes.indexOf(this)); }
  after(...n) { this.parentNode._por(n, this.parentNode.childNodes.indexOf(this) + 1); }
  insertBefore(n, ref) { this._por([n], ref ? this.childNodes.indexOf(ref) : this.childNodes.length); return n; }
  replaceWith(...n) { this.before(...n); this.remove(); }
  replaceChildren(...n) {
    for (const filho of [...this.childNodes]) filho.remove();
    this._por(n, 0);
  }
  insertAdjacentHTML(onde, html) {
    const nos = lerHtml(this.ownerDocument, html);
    if (onde === 'beforeend') this.append(...nos);
    else if (onde === 'afterbegin') this.prepend(...nos);
    else if (onde === 'afterend') this.after(...nos);
    else throw new Error(`dom-falso: insertAdjacentHTML ${onde}`);
  }
  insertAdjacentElement(onde, el) {
    if (onde !== 'afterend') throw new Error(`dom-falso: insertAdjacentElement ${onde}`);
    this.after(el);
    return el;
  }

  contains(n) {
    for (let p = n; p; p = p.parentNode) if (p === this) return true;
    return false;
  }
  matches(seletor) { return lerSeletor(seletor).some((passos) => bateCaminho(this, passos)); }
  closest(seletor) {
    for (let p = this; p instanceof Elemento; p = p.parentNode) if (p.matches(seletor)) return p;
    return null;
  }
  querySelectorAll(seletor) {
    if (seletor.startsWith(':scope > ')) return this.children.filter((f) => f.matches(seletor.slice(9)));
    const ramos = lerSeletor(seletor);
    const achados = [];
    const andar = (n) => {
      for (const filho of n.children) {
        if (ramos.some((passos) => bateCaminho(filho, passos))) achados.push(filho);
        andar(filho);
      }
    };
    andar(this);
    return achados;
  }
  querySelector(seletor) { return this.querySelectorAll(seletor)[0] || null; }

  focus() { this.ownerDocument.activeElement = this; }
  scrollIntoView() {}
  scrollBy() {}

  dispatchEvent(evento) {
    const e = evento;
    let parar = false;
    Object.defineProperty(e, 'target', { value: this, configurable: true });
    e.preventDefault = () => {};
    e.stopPropagation = () => { parar = true; };
    for (let n = this; n && !parar; n = n.parentNode) {
      for (const fn of [...(n.ouvintes[e.type] || [])]) fn.call(n, e);
      if (typeof n[`on${e.type}`] === 'function') n[`on${e.type}`](e);
    }
    return true;
  }

  // Como no browser: num botão desativado o clique não chega a ninguém
  click(detail = 1) {
    if (!this.disabled) this.dispatchEvent({ type: 'click', detail });
  }
}

const hifen = (nome) => nome.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);

export class Documento extends Alvo {
  constructor(html = '') {
    super();
    this.documentElement = new Elemento(this, 'html');
    this.documentElement.parentNode = this;
    this.head = new Elemento(this, 'head');
    this.body = new Elemento(this, 'body');
    this.documentElement.append(this.head, this.body);
    this.childNodes = [this.documentElement];
    const corpo = /<body([^>]*)>([\s\S]*)<\/body>/.exec(html);
    if (corpo) this.body.innerHTML = corpo[2].replace(/<script[\s\S]*?<\/script>/g, '');
    this.activeElement = this.body;
  }
  createElement(nome) { return new Elemento(this, nome); }
  createTextNode(texto) { return new Texto(texto); }
  getElementById(id) { return this.documentElement.querySelectorAll('[id]').find((el) => el.id === id) || null; }
  querySelector(seletor) { return this.documentElement.querySelector(seletor); }
  querySelectorAll(seletor) { return this.documentElement.querySelectorAll(seletor); }
  dispatchEvent(e) { for (const fn of [...(this.ouvintes[e.type] || [])]) fn.call(this, e); }
}
