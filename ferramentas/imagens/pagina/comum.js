// comum.js — o que os três separadores partilham: criar elementos, falar com o servidor e ler imagens.
import { comVagas, impressaoDe, ligacaoSegura } from './escolha.js';

// el('button', { class: 'btn', onclick }, 'texto', outroElemento): o texto entra sempre como texto
export function el(nome, atributos = {}, ...filhos) {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
  }
  e.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false));
  return e;
}

// Troca o que está dentro de «no», sem os null e false de «condição && elemento»
export const encher = (no, ...filhos) => no.replaceChildren(...filhos.filter((f) => f !== null && f !== undefined && f !== false));

export const botao = (texto, onclick, classe = 'btn-secondary') => el('button', { type: 'button', class: `btn btn-sm ${classe}`, onclick }, texto);

export async function api(caminho, opcoes) {
  let r;
  try {
    r = await fetch(caminho, opcoes);
  } catch (erro) {
    if (erro.name === 'AbortError') throw erro;
    throw new Error('A ferramenta não responde. Confirma se «npm run imagens» ainda está a correr.', { cause: erro });
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.erro ?? `Erro ${r.status}`);
  return r;
}

// A página de onde veio a imagem; sem ela, o endereço da própria imagem
export const origem = (o) => ligacao(o.pagina, 'Ver a página de origem') ?? ligacao(o.url, 'Ver a imagem na origem');

export const mandar = async (caminho, dados) =>
  (await api(caminho, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) })).json();

export function ligacao(endereco, texto) {
  const href = ligacaoSegura(endereco);
  return href && el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, texto);
}

// Um botão que pede confirmação no mesmo sítio, sem janelas do browser
export function comConfirmacao(texto, pergunta, sim, fazer) {
  const caixa = el('span', { class: 'botoes' });
  const inicio = (focar) => {
    const b = botao(texto, () => {
      const nao = botao('Não', () => inicio(true), 'btn-ghost');
      caixa.replaceChildren(el('span', { role: 'alert' }, pergunta), botao(sim, fazer, 'btn-primary'), nao);
      nao.focus();
    });
    caixa.replaceChildren(b);
    if (focar) b.focus();
  };
  inicio(false);
  return caixa;
}

export const comVaga = comVagas(4); // imagens a carregar ao mesmo tempo, nos três separadores

export async function lerImagem(o) {
  const blob = o.blob ?? (await (await api(`/api/imagem?${new URLSearchParams({ url: o.url })}`)).blob());
  const hash = await impressaoDe(await blob.arrayBuffer());
  const imagem = new Image();
  const blobUrl = URL.createObjectURL(blob);
  imagem.src = blobUrl;
  try {
    await imagem.decode();
  } catch {
    URL.revokeObjectURL(blobUrl);
    throw new Error('A imagem está estragada.');
  }
  return { hash, blob, imagem, blobUrl, largura: imagem.naturalWidth, altura: imagem.naturalHeight };
}

// Arrastar e largar um ficheiro em qualquer sítio do separador
export function aceitarLargar(painel, receber, dizer) {
  let daPagina = false; // arrastar um GIF dos resultados não é trazer um ficheiro
  const deFora = (e) => !painel.hidden && !daPagina && e.dataTransfer.types.some((t) => t === 'Files' || t === 'text/uri-list');
  const realcar = (sim) => painel.classList.toggle('a-largar', sim);
  document.addEventListener('dragstart', () => (daPagina = true));
  document.addEventListener('dragend', () => (daPagina = false));
  // Se o elemento arrastado sair da página, o dragend não chega cá: repõe-se também ao voltar a carregar
  document.addEventListener('pointerdown', () => (daPagina = false), true);
  document.addEventListener('dragover', (e) => {
    if (!deFora(e)) return;
    e.preventDefault(); // sem isto o browser abria o ficheiro no lugar da ferramenta
    e.dataTransfer.dropEffect = 'copy';
    realcar(true);
  });
  document.addEventListener('dragleave', (e) => !e.relatedTarget && realcar(false));
  document.addEventListener('drop', (e) => {
    realcar(false);
    const aceitar = deFora(e);
    daPagina = false; // e ao largar
    if (!aceitar) return;
    e.preventDefault();
    const { files } = e.dataTransfer;
    if (files.length > 1) dizer('Larga um ficheiro de cada vez.', true);
    else if (files.length) receber(files);
    else dizer('Isso é só um link. Guarda primeiro a imagem no PC e arrasta o ficheiro.', true);
  });
}
