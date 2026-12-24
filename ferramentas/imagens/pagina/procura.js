// procura.js — procurar uma imagem nas fontes, ou trazê-la do PC, e abri-la para recortar. Usado pelo
// Passe e pelos Avatares. Escolhe-se uma de cada vez.
import { api, comVaga, el, lerImagem, origem } from './comum.js';
import { ladoServe, selecionar } from './escolha.js';
import { formatoQueFicaParado, lerAnimacao } from './animacao.js';

const MAX_FICHEIRO = 20 * 1024 * 1024;
export const emSegundos = (ms) => (ms / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 });

// Lê a imagem inteira de uma opção { url } ou { blob } e diz se mexe
async function lerComAnimacao(o) {
  const lida = await lerImagem(o);
  return { ...lida, animacao: lerAnimacao(new Uint8Array(await lida.blob.arrayBuffer())) };
}
export const abrirImagem = (o) => comVaga(() => lerComAnimacao(o));

// Uma imagem de um <input type=file> ou de Ctrl+V. Lança um erro que se possa mostrar.
export async function abrirFicheiro(ficheiros) {
  const [f] = ficheiros;
  if (!f) return null;
  if (!/^image\/(png|jpeg|webp|gif|avif)$/.test(f.type)) throw new Error('Só dá para usar imagens PNG, JPEG, WebP, GIF ou AVIF.');
  if (f.size > MAX_FICHEIRO) throw new Error('Esse ficheiro tem mais de 20 MB. Usa um mais pequeno.');
  const aberta = await abrirImagem({ blob: f });
  if (!ladoServe(aberta)) {
    URL.revokeObjectURL(aberta.blobUrl);
    throw new Error('Essa imagem é pequena demais: tem de ter pelo menos 120 px de lado.');
  }
  const ficaParado = formatoQueFicaParado(new Uint8Array(await aberta.blob.arrayBuffer()));
  return { ...aberta, ficaParado, titulo: f.name || 'Imagem colada', fonteNome: 'Do teu PC' };
}

// pedido(): os parâmetros da procura; campos: o que aparece antes do botão Procurar
// aoAbrir(imagem): escolheu-se uma; dizer(texto, erro): a linha de estado
// tipos: para escolher entre «Fotos» e «GIFs» no mesmo sítio, em vez de fontes e textoFicheiro.
//   { id, nome, fontes, textoFicheiro, animados: só o que mexe, extra: elemento por baixo do formulário,
//     vazio: o que dizer sem resultados }
export function criarProcura({ caminho, pedido, campos, fontes, sugestoes = null, textoFicheiro, dizer, aoAbrir, larga = false, tipos }) {
  let corrida = null;
  let folha = 1;
  let vistas = new Set();
  let enderecos = []; // blob: a libertar quando os resultados mudam
  let vez = 0; // muda em parar(): o que chegar depois já não é para este sítio

  const caixas = (tipos ?? [{ id: '', fontes, textoFicheiro }]).map((t) => ({
    ...t,
    caixasFontes: t.fontes.map((f) => el('label', { class: 'escolha' }, el('input', { type: 'checkbox', value: f.id, checked: true }), el('span', {}, f.nome))),
  }));
  let [tipo] = caixas;
  const ligadas = () =>
    tipo.caixasFontes
      .map((c) => c.firstChild)
      .filter((i) => i.checked)
      .map((i) => i.value);
  const cartoes = el('div', { class: `cartoes${larga ? ' largos' : ''}` });
  const estadoFontes = el('div', { class: 'fontes-estado' });
  const conta = el('p', { class: 'conta', role: 'status' });
  const mais = el('button', { type: 'button', class: 'btn btn-secondary', hidden: true, onclick: () => procurar(folha + 1) }, 'Mostrar mais');
  const ficheiro = el('input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif',
    hidden: true,
    onchange: async (e) => {
      const { files } = e.target;
      await receberFicheiros(files);
      e.target.value = ''; // para se poder escolher o mesmo ficheiro outra vez
    },
  });
  const bProcurar = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Procurar');
  const bFicheiro = el('button', { type: 'button', class: 'btn btn-secondary', onclick: () => ficheiro.click() });
  const grupoFontes = el('div', { class: 'grupo' });
  const campoFontes = el('fieldset', { class: 'procura-fontes' }, el('legend', {}, 'Fontes'), grupoFontes);
  const extra = el('div', {});
  const seletor =
    caixas.length > 1 &&
    el(
      'fieldset',
      { class: 'procura-tipo' },
      el('legend', {}, 'O que queres procurar'),
      el(
        'div',
        { class: 'grupo' },
        ...caixas.map((t) =>
          el(
            'label',
            { class: 'escolha' },
            el('input', { type: 'radio', name: 'tipoDeProcura', value: t.id, checked: t === tipo, onchange: () => mudarTipo(t) }),
            el('span', {}, t.nome)
          )
        )
      )
    );

  function limpar() {
    for (const e of enderecos) URL.revokeObjectURL(e);
    enderecos = [];
    vistas = new Set();
    cartoes.replaceChildren();
    estadoFontes.replaceChildren();
    conta.textContent = '';
    mais.hidden = true;
  }

  function mostrarTipo() {
    grupoFontes.replaceChildren(...tipo.caixasFontes);
    campoFontes.hidden = tipo.fontes.length < 2 && caixas.length > 1; // com uma só não há o que escolher
    bFicheiro.textContent = tipo.textoFicheiro;
    extra.replaceChildren(...(tipo.extra ? [tipo.extra] : []));
  }

  function mudarTipo(novo) {
    tipo = novo;
    corrida?.abort();
    corrida = null;
    limpar();
    bProcurar.textContent = 'Procurar';
    mostrarTipo();
    dizer('');
  }
  const formulario = el(
    'form',
    {
      class: 'pesquisa',
      onsubmit: (e) => {
        e.preventDefault();
        procurar(1);
      },
    },
    ...campos,
    bProcurar,
    bFicheiro,
    ficheiro
  );
  mostrarTipo();

  // Entrega a imagem escolhida quando chegar. Se entretanto houve parar(), ignora-a e liberta-a: senão o
  // recorte abria noutro avatar.
  async function entregar(chegar) {
    const minha = vez;
    try {
      const aberta = await chegar();
      if (!aberta) return;
      if (minha === vez) aoAbrir(aberta);
      else URL.revokeObjectURL(aberta.blobUrl);
    } catch (erro) {
      if (minha === vez) dizer(erro.message, true);
    }
  }

  const receberFicheiros = (files) => entregar(() => abrirFicheiro(files));

  async function abrirOpcao(o, foto, blob) {
    foto.disabled = true;
    dizer('A carregar a imagem inteira…');
    await entregar(async () => ({ ...(await abrirImagem(blob ? { blob } : { url: o.url })), titulo: o.titulo, fonteNome: o.fonteNome, origem: origem(o) }));
    foto.disabled = false;
  }

  function cartao(o, lida) {
    const foto = el('button', { type: 'button', class: 'foto', 'aria-label': `Usar ${o.titulo}, ${o.fonteNome}`, disabled: !lida });
    foto.append(lida ? Object.assign(lida.imagem, { alt: '' }) : 'A carregar…');
    // Um GIF já veio inteiro para a grelha: não se pede outra vez
    foto.addEventListener('click', () => abrirOpcao(o, foto, lida?.animacao ? lida.blob : null));
    const lados = o.largura ? `${o.largura} × ${o.altura}` : lida ? `${lida.largura} × ${lida.altura}` : '';
    const medida = lida?.animacao ? `${lados}, ${emSegundos(lida.animacao.duracao)} s` : lados;
    return el('article', { class: 'cartao' }, foto, el('div', { class: 'linha' }, el('span', {}, o.fonteNome), el('span', {}, medida)), origem(o));
  }

  async function procurar(nova) {
    const ids = ligadas();
    // Sem fontes: a página é nova, mas a ferramenta ainda é a antiga
    if (!tipo.fontes.length) return dizer('Fecha a ferramenta e corre «npm run imagens» outra vez para poderes procurar GIFs aqui.', true);
    if (!ids.length) return dizer('Liga pelo menos uma fonte.', true);
    const { animados } = tipo;
    corrida?.abort();
    const minha = (corrida = new AbortController());
    const continua = () => corrida === minha;
    if (nova === 1) limpar();
    mais.hidden = true;
    bProcurar.textContent = 'A procurar…';
    dizer('A procurar nas fontes. Pode demorar uns segundos.');
    try {
      const q = new URLSearchParams({ ...pedido(), ...(tipo.id && { tipo: tipo.id }), fontes: ids.join(','), folha: nova });
      const r = await (await api(`${caminho}?${q}`, { signal: minha.signal })).json();
      if (!continua()) return;
      folha = nova;
      if (nova === 1) {
        estadoFontes.replaceChildren(
          ...r.fontes.map((f) => el('span', { class: f.erro ? 'erro' : '' }, f.erro ? `${f.nome}: ${f.erro}` : `${f.nome}: ${f.total}`))
        );
      }
      const feito = await selecionar({
        candidatas: r.opcoes,
        quantidade: r.opcoes.length,
        vistas,
        serve: (lida) => ladoServe(lida) && (!animados || Boolean(lida.animacao)),
        continua,
        // Nas fotos basta a miniatura: a imagem inteira só vem quando se escolhe. Um GIF vem inteiro, para mexer.
        carregar: (o) =>
          comVaga(() => {
            if (!continua()) throw new Error('Procura substituída.');
            return animados ? lerComAnimacao({ url: o.url }) : lerImagem({ url: o.miniatura ?? o.url });
          }),
        aoPedir(lote) {
          for (const o of lote) o.no = cartao(o);
          cartoes.append(...lote.map((o) => o.no));
        },
        aoDecidir(o, motivo, lida) {
          if (motivo) {
            if (lida) URL.revokeObjectURL(lida.blobUrl);
            o.no.remove();
            return;
          }
          enderecos.push(lida.blobUrl);
          const novo = cartao(o, lida);
          o.no.replaceWith(novo);
          o.no = novo;
        },
      });
      if (!feito) return;
      const n = cartoes.childElementCount;
      const quantos = animados
        ? `${n} ${n === 1 ? 'GIF' : 'GIFs'}. Carrega num para o recortar.`
        : `${n} ${n === 1 ? 'imagem' : 'imagens'}. Carrega numa para a recortar.`;
      const perdidos = feito.erros.length;
      const aviso = animados && perdidos ? ` ${perdidos} ${perdidos === 1 ? 'ficou' : 'ficaram'} de fora: mais de 20 MB, ou não carregou.` : '';
      conta.textContent = n ? quantos + aviso : (tipo.vazio ?? 'Não encontrei imagens. Muda o texto da procura ou liga mais fontes.');
      mais.hidden = !r.haMais;
      dizer('');
    } catch (erro) {
      if (erro.name !== 'AbortError') dizer(erro.message, true);
    } finally {
      if (continua()) {
        corrida = null;
        bProcurar.textContent = 'Procurar';
      }
    }
  }

  return {
    no: el('div', { class: 'procura' }, seletor, formulario, sugestoes, extra, campoFontes, estadoFontes, conta, cartoes, mais),
    procurar: () => procurar(1),
    receberFicheiros,
    parar() {
      vez++;
      corrida?.abort();
      corrida = null;
      for (const e of enderecos) URL.revokeObjectURL(e);
      enderecos = [];
    },
  };
}
