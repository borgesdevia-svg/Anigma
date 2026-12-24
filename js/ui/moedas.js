// moedas.js — o diamante e a estrela do Anigma no meio do texto, em vez dos emojis 💎 e ⭐.
// As mensagens continuam a escrever-se com os emojis; aqui trocam-se pelo desenho ao mostrá-las.
// O «alt» é o próprio emoji: copiar o texto ou ouvi-lo num leitor de ecrã dá o mesmo que antes.

const DESENHOS = { '💎': '/imagens/loja/diamante.svg', '⭐': '/imagens/loja/estrela.svg' };
// A estrela só conta como pontos antes de um número: há nomes de cosméticos com ⭐ («⭐ Pequeno Cosmos»)
const MOEDAS = /(💎|⭐(?= \+?\d))/u;

export const htmlMoeda = (emoji) => `<img class="moeda" src="${DESENHOS[emoji]}" alt="${emoji}" width="20" height="20" draggable="false">`;

// Para innerHTML: recebe HTML já seguro (o que vem de fora tem de vir escapado)
export const comMoedas = (html) => html.split(MOEDAS).map((p) => (DESENHOS[p] ? htmlMoeda(p) : p)).join('');

// Para texto simples: substitui o textContent e nunca lê o texto como HTML
export function textoComMoedas(el, texto) {
  el.replaceChildren(...String(texto ?? '').split(MOEDAS).filter(Boolean).map((p) => {
    if (!DESENHOS[p]) return document.createTextNode(p);
    const molde = document.createElement('template');
    molde.innerHTML = htmlMoeda(p);
    return molde.content.firstChild;
  }));
}
