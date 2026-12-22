// grupo.js — o estado de cada personagem na página (resultados e escolhas), sem DOM.
// Uma procura só substitui os resultados anteriores quando os novos chegam.

export const novoGrupo = (alvo, texto) => ({
  alvo,
  texto,
  estado: 'parado',
  antes: 'parado',
  opcoes: [],
  vistas: new Set(), // impressões das fotos no ecrã, para não haver repetidas
  fontes: [],
  wiki: null,
  erro: null,
  conta: null,
  vez: 0,
});

export const ocupado = (grupo) => grupo.estado === 'espera' || grupo.estado === 'a-procurar';

export function porNaFila(grupo) {
  grupo.antes = grupo.estado;
  grupo.estado = 'espera';
}

// Parou antes de haver resposta: fica como estava, com os resultados e as escolhas
export function reporAntes(grupo) {
  grupo.estado = grupo.antes;
}

export function falhar(grupo, mensagem) {
  Object.assign(grupo, { estado: 'erro', erro: mensagem });
}

// Entram resultados novos: ficam só as fotos juntadas do PC. Devolve as opções que saíram.
export function receber(grupo, { fontes, wiki }) {
  const saem = grupo.opcoes.filter((o) => !o.blob);
  const ficam = grupo.opcoes.filter((o) => o.blob);
  Object.assign(grupo, {
    estado: 'feito',
    erro: null,
    conta: null,
    fontes,
    wiki,
    vez: grupo.vez + 1,
    opcoes: ficam,
    vistas: new Set(ficam.map((o) => o.hash).filter(Boolean)),
  });
  return saem;
}

// As opções desenham-se em qualquer estado do grupo: só se guarda o que está no ecrã
export const temResultados = (grupo) => grupo.estado === 'feito' || grupo.opcoes.length > 0;
export const escolhidasDe = (grupos) => grupos.flatMap((grupo) => grupo.opcoes.filter((o) => o.escolhida && o.imagem).map((o) => ({ grupo, o })));

// O que a procura deu. «conta» é o resultado de selecionar(), ou null se ainda não acabou
export function textoConta(conta) {
  if (!conta) return '';
  const n = conta.fotos.length;
  const partes = [];
  if (n >= conta.pedidas) partes.push(`${n} fotos diferentes.`);
  else if (n) partes.push(`Só encontrei ${n} ${n === 1 ? 'foto diferente' : 'fotos diferentes'}, das ${conta.pedidas} que pediste. Não há mais nestas fontes.`);
  else if (!conta.erros.length)
    partes.push('Não encontrei fotos. Muda o texto da pesquisa (por exemplo, para o nome em inglês ou japonês) ou liga mais fontes.');
  if (conta.erros.length) partes.push(`${conta.erros.length} ${conta.erros.length === 1 ? 'não carregou' : 'não carregaram'}: ${conta.erros[0].mensagem}`);
  return partes.join(' ');
}
