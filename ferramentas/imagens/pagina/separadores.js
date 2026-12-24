// separadores.js — Personagens, Passe e Avatares. O separador fica no endereço (#passe), para a página
// voltar ao mesmo sítio quando se recarrega. O Passe e os Avatares só carregam ao abrir.
const SEPARADORES = {
  personagens: { painel: 'painelPersonagens' },
  passe: { painel: 'painelPasse', iniciar: async (painel) => (await import('./passe.js')).iniciarPasse(painel) },
  avatares: { painel: 'painelAvatares', iniciar: async (painel) => (await import('./avatares.js')).iniciarAvatares(painel) },
};
const abas = [...document.querySelectorAll('[role=tab]')];

function mostrar(nome) {
  for (const aba of abas) {
    const ativa = aba.dataset.separador === nome;
    aba.setAttribute('aria-selected', String(ativa));
    aba.tabIndex = ativa ? 0 : -1;
    document.getElementById(SEPARADORES[aba.dataset.separador].painel).hidden = !ativa;
  }
  const s = SEPARADORES[nome];
  if (!s.iniciar) return;
  const painel = document.getElementById(s.painel);
  const { iniciar } = s;
  s.iniciar = null;
  iniciar(painel).catch((erro) => {
    s.iniciar = iniciar; // ao voltar ao separador tenta outra vez
    painel.textContent = erro.message;
  });
}

for (const [i, aba] of abas.entries()) {
  aba.addEventListener('click', () => {
    history.replaceState(null, '', `#${aba.dataset.separador}`);
    mostrar(aba.dataset.separador);
  });
  aba.addEventListener('keydown', (e) => {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!passo) return;
    const outra = abas[(i + passo + abas.length) % abas.length];
    outra.focus();
    outra.click();
  });
}
const pedido = location.hash.slice(1);
mostrar(Object.hasOwn(SEPARADORES, pedido) ? pedido : 'personagens');
