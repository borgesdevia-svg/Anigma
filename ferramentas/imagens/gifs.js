// gifs.js — GIFs de personagens, para os avatares: Safebooru (safebooru.org), um arquivo com etiquetas
// por série e por personagem. Não precisa de conta nem chave. Termos: https://safebooru.org/index.php?page=tos
// (uso pessoal; programas só pela API e sem a sobrecarregar). O arquivo é feito de envios de
// utilizadores: além da classificação, saem os que tenham etiquetas sugestivas, e quem escolhe vê
// sempre o GIF antes.
import { classificarNome, mesmoNome, palavras } from './nomes.js';
import { ladoServe } from './pagina/escolha.js';
import { ErroFonte } from './pedidos.js';

const API = 'https://safebooru.org/index.php';
const MAXIMO = 1000; // o limite da API por pedido
export const GIFS_POR_FOLHA = 12; // na grelha vêm inteiros, para mexerem: poucos de cada vez

// «general» é a mais segura da escala nova; «safe», a mais segura da antiga, que a maioria ainda tem
const CLASSIFICACOES = new Set(['general', 'safe']);
const ANIMADO = new Set(['animated', 'animated_gif']);

// Basta uma destas palavras numa etiqueta (large_breasts, bikini_armor…) para o GIF sair
const SUGESTIVAS = new Set(
  `anus areola areolae ass bath bathing bdsm bikini bikinis bondage boobs bottomless bra bras breast breasts buruma butt buttocks cameltoe censored cleavage
  condom crotch cum downblouse ecchi erection erotic fanservice fellatio fetish fundoshi garter gore groping guro kabedon lactation leotard
  lingerie loli lolicon masturbation naked nipple nipples nsfw nude nudity orgasm paizuri panties panty pantyhose pantyshot penis pussy
  revealing seductive sex sexual sexually shota shotacon sideboob suggestive swimsuit swimwear thigh thighs thong topless underboob
  undressing underwear upshirt upshorts upskirt uncensored`.split(/\s+/)
);
const EXPRESSOES = /spread_legs|bent_over|see-through|wet_(?:shirt|clothes)|no_(?:bra|pants|panties)|(?:clothes|dress|shirt|skirt)_lift|open_fly|between_legs/;
// Estas só contam com a expressão inteira: «bar» ou «curtain» sozinhas são inocentes
const COMPOSTAS = /(?:^|_)(?:boob_grab|bar_censor|convenient_censoring|pelvic_curtain|wardrobe_malfunction)(?=_|$)/;
const NOMES_PROPRIOS = new Set(['bra_(dragon_ball)']); // a Bulla

export const eSugestiva = (etiqueta) =>
  !NOMES_PROPRIOS.has(etiqueta) && (EXPRESSOES.test(etiqueta) || COMPOSTAS.test(etiqueta) || etiqueta.split(/[^a-z0-9]+/).some((p) => SUGESTIVAS.has(p)));

const etiquetasDe = (x) =>
  String(x.tags ?? '')
    .toLowerCase()
    .replace(/&#0?39;/g, "'")
    .split(/\s+/)
    .filter(Boolean);

// Os pequenos saem antes de se cortar a folha, senão ela ficava incompleta e o «Mostrar mais» desaparecia.
// Sem medidas, fica: confirma-se depois de carregar.
const cabe = ({ width, height }) => !Number(width) || !Number(height) || ladoServe({ largura: Number(width), altura: Number(height) });

// Só o que é seguro, está ativo, mexe e é um GIF ou um WebP
function serveGif(x, etiquetas) {
  return (
    CLASSIFICACOES.has(x.rating) &&
    (x.status === undefined || x.status === 'active') &&
    etiquetas.some((e) => ANIMADO.has(e)) &&
    !etiquetas.some(eSugestiva) &&
    /^https:\/\/[^?#]+\.(?:gif|webp)$/i.test(x.file_url ?? '')
  );
}

const emEtiqueta = (texto) =>
  texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9.:!'()-]+/g, '_')
    .replace(/^_+|_+$/g, '');

// «asuna_(sao)» e «kirito_(sao-ggo)» são a Asuna e o Kirito
const nomeDaEtiqueta = (e) => e.replace(/_?\([^)]*\)/g, '').replaceAll('_', ' ');

// Quanto as etiquetas dizem ser a personagem: 2 = o nome inteiro; 1 = o nome dentro de outro («Luffy» em
// «monkey_d._luffy»); 0 = não é. Nomes curtos e cores só contam inteiros: «Red» não é «red_hair».
const COMUNS = new Set(['black', 'blue', 'gold', 'green', 'pink', 'purple', 'rose', 'silver', 'white', 'yellow', 'cold', 'baby', 'hand', 'demon', 'drum']);
export function criarNota(nomes, outros = []) {
  const compridos = nomes.filter((n) => palavras(n).some((p) => p.length >= 4 && !COMUNS.has(p)));
  const partes = compridos.map(palavras);
  const daEtiqueta = (e) => {
    const nome = nomeDaEtiqueta(e);
    if (nomes.some((n) => mesmoNome(nome, n))) return 2;
    const tem = new Set(palavras(nome));
    // Comparar com as outras personagens é o que demora: só se o nome estiver lá dentro
    return partes.some((p) => p.every((x) => tem.has(x))) ? classificarNome([nome], compridos, outros) : 0;
  };
  const vistas = new Map(); // as etiquetas repetem-se de GIF para GIF
  return (etiquetas) => {
    let nota = 0;
    for (const e of etiquetas) {
      if (!vistas.has(e)) vistas.set(e, daEtiqueta(e));
      nota = Math.max(nota, vistas.get(e));
    }
    return nota;
  };
}

async function safebooru({ serie, nomes, outros = [], pedir, folha = 1 }) {
  const pesquisar = async (etiqueta, pedido = { limit: String(MAXIMO), tags: `${etiqueta} animated` }) => {
    const q = new URLSearchParams({ page: 'dapi', s: 'post', q: 'index', json: '1', ...pedido });
    const r = await pedir('safebooru', `${API}?${q}`, { vazio: true }); // sem resultados, responde com um corpo vazio
    if (r === null) return [];
    if (!Array.isArray(r)) throw new ErroFonte(r?.message ? String(r.message) : 'a resposta não é a esperada');
    // Confirma-se aqui: a API podia ignorar uma etiqueta que não conhece
    return r.map((x) => ({ x, etiquetas: etiquetasDe(x) })).filter(({ etiquetas }) => etiquetas.includes(etiqueta));
  };
  const notaDe = criarNota(nomes, outros);
  let haEnvios = false; // se alguma das etiquetas pedidas existe, mesmo que nada do que traz sirva
  const juntar = async (etiquetas) => {
    const porId = new Map();
    for (const e of new Set(etiquetas.filter(Boolean))) {
      for (const p of await pesquisar(e)) {
        haEnvios = true;
        if (serveGif(p.x, p.etiquetas) && cabe(p.x)) porId.set(p.x.id, p);
      }
    }
    return [...porId.values()].map((p) => ({ ...p, nota: notaDe(p.etiquetas) })).filter((p) => p.nota > 0);
  };

  // Um pedido por série traz todos os GIFs dela (são poucas centenas): fica em memória para as outras
  // personagens. A mesma série pode ter duas etiquetas: naruto e naruto_(series).
  const series = serie.titulos.slice(0, 2).map(emEtiqueta);
  const daSerie = series.flatMap((s) => [s, `${s}_(series)`]);
  let achados = await juntar(daSerie);
  // A série pode existir sem ter nada animado: confirma-se com um envio qualquer
  for (const e of new Set(daSerie)) {
    if (haEnvios) break;
    haEnvios = (await pesquisar(e, { limit: '1', tags: e })).length > 0;
  }
  // Só quando o arquivo não conhece a série (anime escrito noutra língua, «Attack on Titan»): tenta a
  // etiqueta da personagem, se tiver nome e apelido. Se a conhece, os homónimos de outras séries não contam.
  if (!haEnvios) {
    const inteiro = nomes.find((n) => palavras(n).length > 1);
    if (inteiro) achados = await juntar([emEtiqueta(inteiro), emEtiqueta(inteiro.split(/\s+/).reverse().join(' '))]);
  }
  const maior = Math.max(0, ...achados.map((p) => p.nota));
  return achados
    .filter((p) => p.nota === maior)
    .sort((a, b) => b.x.id - a.x.id)
    .slice((folha - 1) * GIFS_POR_FOLHA, folha * GIFS_POR_FOLHA)
    .map(({ x }) => ({
      url: x.file_url,
      largura: Number(x.width) || undefined,
      altura: Number(x.height) || undefined,
      pagina: `${API}?${new URLSearchParams({ page: 'post', s: 'view', id: x.id })}`,
      titulo: nomes[0],
    }));
}

export const GIFS = { safebooru: { nome: 'Safebooru', procurar: safebooru } };
