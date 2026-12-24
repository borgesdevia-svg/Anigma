// passe-cosmeticos.js — como se desenha cada cosmético ganho no passe (avatares, banners, estilos
// de nome e molduras). Só dados: corre em Node e no browser.
// O que se ganha em cada nível está em catalogo_sp_recompensas (supabase/sql/14_epoca3_sao.sql; o
// 17_banner_final_nivel75.sql passa o banner final do nível 72 para o 75);
// na conta fica só o id (a chave de cada linha), e é aqui que o site sabe o que mostrar.
//
// TROCAR UMA IMAGEM: «npm run imagens», separador «Passe». As fotos escolhidas ficam em
// passe-imagens.js e entram por cima dos desenhos daqui, que são os originais e não se apagam.
// «foco» diz que parte do banner fica à vista quando é cortado. Os nomes dos banners também se mudam lá.
// aceitaAnimado: true = a ferramenta deixa pôr um GIF neste banner (os outros ficam sempre parados).
//
// passado: true = época que já acabou: só aparece no perfil de quem o tem (já não se pode ganhar).

import FOTOS from './passe-imagens.js';

const E3 = '/imagens/passe/epoca3/';
const E2 = '/imagens/passe/epoca2/';

const AVATARES_ORIGINAIS = {
  sp_sao_cristal: { nome: 'Cristal de Entrada', img: E3 + 'avatar-cristal.svg' },
  sp_sao_escudo: { nome: 'Escudo da Alvorada', img: E3 + 'avatar-escudo.svg' },
  sp_sao_luz: { nome: 'Pequena Luz', img: E3 + 'avatar-luz.svg' },
  sp_sao_folhas: { nome: 'Asas de Folha', img: E3 + 'avatar-folhas.svg' },
  sp_sao_alvo: { nome: 'Mira do Deserto', img: E3 + 'avatar-alvo.svg' },
  sp_sao_laminas: { nome: 'Lâminas Gémeas', img: E3 + 'avatar-laminas.svg' },
  sp_sao_estocada: { nome: 'Estocada Estelar', img: E3 + 'avatar-estocada.svg' },
  sp_sao_gelo: { nome: 'Flor de Gelo', img: E3 + 'avatar-gelo.svg' },
  sp_sao_guardiao: { nome: 'Guardião do Último Andar', img: E3 + 'avatar-guardiao.svg' },

  sp_frieren_young: { nome: 'Broto Mágico', img: E2 + 'avatar-broto.svg', passado: true },
  sp_frieren_adult: { nome: 'Lua Antiga', img: E2 + 'avatar-lua.svg', passado: true },
  sp_frieren_staff: { nome: 'Cajado', img: E2 + 'avatar-cajado.svg', passado: true },
  sp_frieren_final: { nome: 'Círculo Mágico', img: E2 + 'avatar-circulo.svg', passado: true },
};

const BANNERS_ORIGINAIS = {
  sp_sao_campo: { nome: 'Campo de Partida', img: E3 + 'banner-campo.svg', foco: '50% 60%' },
  sp_sao_ilhas: { nome: 'Ilhas Suspensas', img: E3 + 'banner-ilhas.svg', foco: '50% 35%' },
  sp_sao_bosque: { nome: 'Bosque das Lanternas', img: E3 + 'banner-bosque.svg', foco: '50% 60%' },
  sp_sao_deserto: { nome: 'Deserto do Crepúsculo', img: E3 + 'banner-deserto.svg', foco: '50% 45%' },
  sp_sao_lago: { nome: 'Lago Gelado', img: E3 + 'banner-gelo.svg', foco: '50% 75%' },
  sp_sao_final: { nome: 'O Último Andar', img: E3 + 'banner-final.svg', foco: '50% 35%', aceitaAnimado: true },
};

// O cabeçalho do Season Pass (também no cartão do início e no banner Premium do perfil) começa com
// o desenho das Ilhas Suspensas, mas é um espaço à parte: trocar um não troca o outro.
export const ORIGINAIS_PASSE = {
  cabecalho: { nome: 'Cabeçalho do Season Pass', img: E3 + 'banner-ilhas.svg', foco: '50% 35%' },
  avatares: AVATARES_ORIGINAIS,
  banners: BANNERS_ORIGINAIS,
};

// Uma foto já vem recortada pela ferramenta: o foco passa a ser o centro
const comFoto = (linha, foto) => (foto ? { ...linha, img: foto, ...(linha.foco && { foco: '50% 50%' }) } : linha);
const comFotos = (registo, fotos = {}) => Object.fromEntries(Object.entries(registo).map(([id, linha]) => [id, comFoto(linha, fotos[id])]));

export const CABECALHO_PASSE = comFoto(ORIGINAIS_PASSE.cabecalho, FOTOS.cabecalho);
export const AVATARES_PASSE = comFotos(AVATARES_ORIGINAIS, FOTOS.avatares);

// Os banners têm ainda o nome escolhido e, no que aceita GIF, a imagem animada (img é sempre a parada).
// fotos: o que está em passe-imagens.js; «nomes» e «animados» podem não existir.
export const juntarBanners = ({ banners, nomes = {}, animados = {} }) =>
  Object.fromEntries(
    Object.entries(comFotos(BANNERS_ORIGINAIS, banners)).map(([id, linha]) => [
      id,
      { ...linha, ...(nomes[id] && { nome: nomes[id] }), ...(linha.aceitaAnimado && animados[id] && { animado: animados[id] }) },
    ])
  );
export const BANNERS_PASSE = juntarBanners(FOTOS);

// className = classe em css/componentes/estilos-nome.css
export const ESTILOS_PASSE = {
  sp_sao_ligacao: { id: 'sp_sao_ligacao', name: 'Ligação Direta', className: 'ns-sao-ligacao' },
  sp_sao_vida: { id: 'sp_sao_vida', name: 'Vida Cheia', className: 'ns-sao-vida' },
  sp_sao_luz: { id: 'sp_sao_luz', name: 'Pequena Luz', className: 'ns-sao-luz' },
  sp_sao_folha: { id: 'sp_sao_folha', name: 'Asas de Folha', className: 'ns-sao-folha' },
  sp_sao_alvo: { id: 'sp_sao_alvo', name: 'Tiro ao Longe', className: 'ns-sao-alvo' },
  sp_sao_laminas: { id: 'sp_sao_laminas', name: 'Lâminas Gémeas', className: 'ns-sao-laminas' },
  sp_sao_estocada: { id: 'sp_sao_estocada', name: 'Estocada Estelar', className: 'ns-sao-estocada' },
  sp_sao_gelo: { id: 'sp_sao_gelo', name: 'Flor de Gelo', className: 'ns-sao-gelo' },
  sp_sao_final: { id: 'sp_sao_final', name: 'Último Andar', className: 'ns-sao-final' },

  sp_runico: { id: 'sp_runico', name: 'Rúnico', className: 'ns-sp-runico', passado: true },
  sp_glacial: { id: 'sp_glacial', name: 'Glacial', className: 'ns-sp-glacial', passado: true },
  sp_frieren_aurora: { id: 'sp_frieren_aurora', name: 'Aurora', className: 'ns-sp-aurora', passado: true },
  sp_transcendente: { id: 'sp_transcendente', name: 'Transcendente', className: 'ns-sp-transcendente', passado: true },
};

// O desenho de cada moldura está em public/imagens/molduras/<id>.svg (e <id>-anim.svg, a camada que
// se mexe), ligado por id em css/componentes/molduras.css.
export const MOLDURAS = {
  frame_sao_mira: { nome: 'Cursor Ativo' },
  frame_sao_vida: { nome: 'Barra de Vida' },
  frame_sao_luz: { nome: 'Pequena Luz' },
  frame_sao_folhas: { nome: 'Asas de Folha' },
  frame_sao_alvo: { nome: 'Mira Longa' },
  frame_sao_laminas: { nome: 'Lâminas Gémeas' },
  frame_sao_ilhas: { nome: 'Ilhas Suspensas' },
  frame_sao_gelo: { nome: 'Flor de Gelo' },
  frame_sao_final: { nome: 'Coroa do Último Andar' },

  frame_runico: { nome: 'Rúnica', passado: true },
  frame_glacial: { nome: 'Glacial', passado: true },
  frame_eterno: { nome: 'Eterna', passado: true },
  frame_divino_frieren: { nome: 'Divina', passado: true },
};

// Linha de um registo pelo id; null se não existir (hasOwn: «constructor» não é um id)
export const doPasse = (registo, id) => (typeof id === 'string' && Object.hasOwn(registo, id) ? registo[id] : null);

export const molduraValida = (id) => (doPasse(MOLDURAS, id) ? id : null);

const TIPOS = {
  avatar: { nome: 'Avatar', registo: AVATARES_PASSE },
  title: { nome: 'Título', registo: {} },
  style: { nome: 'Estilo de nome', registo: ESTILOS_PASSE },
  frame: { nome: 'Moldura', registo: MOLDURAS },
  banner: { nome: 'Banner', registo: BANNERS_PASSE },
};
export const nomeTipo = (tipo) => TIPOS[tipo]?.nome || String(tipo);

// Nome de um cosmético do catálogo ({ type, val, name }); nunca mostra o id
export function nomeCosmetico(c) {
  if (c.type === 'title') return c.val;
  const linha = doPasse(TIPOS[c.type]?.registo || {}, c.val);
  return linha?.nome || linha?.name || c.name || nomeTipo(c.type);
}
