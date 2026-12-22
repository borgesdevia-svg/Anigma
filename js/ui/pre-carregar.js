// pre-carregar.js — descarrega antes do clique o que a página seguinte vai pedir (HTML, CSS e JS).
// Só descarrega: nunca executa a página (nada de prerender), porque o auth.js atribui o streak
// diário e as recompensas ao arrancar. As «speculation rules» que o vite.config.js põe no HTML
// fazem o mesmo ao documento nos browsers que as suportam; aqui tratam-se também o CSS e o JS.

const vistas = new Set();

function poupar() {
  const c = navigator.connection;
  return !!c && (c.saveData || /2g/.test(c.effectiveType || ''));
}

async function preparar(href) {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin || !/(\.html|\/)$/.test(url.pathname)) return;
  if (url.pathname === location.pathname || url.pathname.startsWith('/admin/') || vistas.has(url.pathname)) return;
  vistas.add(url.pathname);
  try {
    const r = await fetch(url.pathname, { priority: 'low', credentials: 'same-origin' });
    if (!r.ok) return;
    const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
    doc.querySelectorAll('link[rel="stylesheet"][href], link[rel="modulepreload"][href], script[type="module"][src]').forEach((el) => {
      const caminho = el.getAttribute('href') || el.getAttribute('src');
      const tipo = el.rel === 'stylesheet' ? 'style' : 'script';
      if (vistas.has(caminho) || document.querySelector(`link[href="${caminho}"], script[src="${caminho}"]`)) return;
      vistas.add(caminho);
      const l = document.createElement('link');
      l.rel = 'prefetch'; l.as = tipo; l.href = caminho; l.crossOrigin = 'anonymous';
      document.head.appendChild(l);
    });
  } catch { vistas.delete(url.pathname); /* sem rede: a navegação normal trata do resto */ }
}

export function iniciarPreCarregamento() {
  // Em desenvolvimento os ficheiros são locais e o Vite serve o mesmo CSS de duas formas
  // (folha de estilo ou módulo): pré-carregá-lo podia trocar uma pela outra.
  if (import.meta.env.DEV) return;

  // Intenção: rato por cima, foco do teclado ou toque numa ligação
  const intencao = (e) => {
    const a = e.target.closest?.('a[href]');
    if (a) preparar(a.href);
  };
  for (const tipo of ['pointerover', 'focusin', 'touchstart']) document.addEventListener(tipo, intencao, { passive: true });

  // As páginas do menu são poucas e leves: ficam prontas assim que a atual acabar de carregar
  if (poupar()) return;
  const menu = () => document.querySelectorAll('.header-nav a[href]').forEach((a) => preparar(a.href));
  const quandoLivre = () => (window.requestIdleCallback ? requestIdleCallback(menu, { timeout: 3000 }) : setTimeout(menu, 800));
  if (document.readyState === 'complete') quandoLivre();
  else window.addEventListener('load', quandoLivre, { once: true });
}
