// verificar.js — «npm run imagens:verificar»: prova com rede real, sem gravar fotos.
// Conta as fotos diferentes de cada personagem, com o critério da página. Passa por todas, algumas ao
// mesmo tempo (com uma só fila por API), e escreve em .cache/imagens/ (ignorado pelo git)
// o relatorio.json e um relatorio.md para ler. Ctrl+C pára; correr outra vez continua.
//
//   npm run imagens:verificar                    todas as que faltam (e as que tiveram erros)
//   npm run imagens:verificar curto              3 personagens por jogo (curto=5 para 5)
//   npm run imagens:verificar jogo=dragonball    só um jogo
//   npm run imagens:verificar recomecar          esquece o relatório anterior
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { carregarCatalogo } from './personagens.js';
import { escreverAtomico } from './armazem.js';
import { criarPedidor } from './pedidos.js';
import { FONTES } from './fontes.js';
import { procurarImagens, repartir, semRepetidosEntre } from './procurar.js';
import { obterImagem } from './proxy.js';
import { medir } from './medir.js';
import { comVagas, impressaoDe, selecionar } from './pagina/escolha.js';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const MINIMO = 3;
const QUANTIDADE = 24; // conta as fotos que a página mostraria com «Muitas»
const FALHAS_SEGUIDAS = 6; // depois disto a fonte fica de fora até ao fim desta corrida
const EM_PARALELO = 4; // personagens ao mesmo tempo: enquanto uma espera pelo AniList, outra usa o Kitsu

export function lerOpcoes(argumentos) {
  const opcoes = { curto: 0, jogo: null, recomecar: false };
  for (const bruto of argumentos) {
    const [nome, valor] = bruto.replace(/^--/, '').split('=');
    if (nome === 'curto' && (valor === undefined || /^[1-9]\d*$/.test(valor))) opcoes.curto = Number(valor ?? 3);
    else if (nome === 'jogo' && valor) opcoes.jogo = valor;
    else if (nome === 'recomecar' && valor === undefined) opcoes.recomecar = true;
    else throw new Error(`Não conheço a opção «${bruto}». Usa: curto, curto=5, jogo=<id>, recomecar.`);
  }
  return opcoes;
}

// Espalhadas pela lista, para não serem só as mais conhecidas (que estão no princípio)
export function amostra(lista, n) {
  if (!n || n >= lista.length) return lista;
  if (n === 1) return [lista[0]];
  return Array.from({ length: n }, (_, i) => lista[Math.round((i * (lista.length - 1)) / (n - 1))]);
}

const chaveDe = (jogo, p) => `${jogo.id}/${p.nome}`;

// As fontes por fazer: as que nunca se fizeram ou falharam; todas, se os nomes alternativos mudaram
export function porVerificar(registo, personagem, idsFontes) {
  if (!registo || registo.nomes.join('|') !== personagem.nomes.join('|')) return idsFontes;
  return idsFontes.filter((id) => !registo.fontes[id]?.opcoes || registo.fontes[id].erro);
}

// Faltam contar as fotos, ou houve imagens que não carregaram
export const porContar = (registo) => !registo?.fotos || registo.imagensMas.length > 0;

export function resumir(catalogo, registos, fontes) {
  const linhas = catalogo.flatMap((jogo) => jogo.personagens.map((p) => ({ jogo: jogo.nome, nome: p.nome, r: registos[chaveDe(jogo, p)] })));
  const feitas = linhas.filter((l) => l.r?.fotos);
  return {
    personagens: linhas.length,
    feitas: feitas.length,
    comMinimo: feitas.filter((l) => l.r.fotos.length >= MINIMO).length,
    abaixo: feitas.filter((l) => l.r.fotos.length < MINIMO).map((l) => ({ jogo: l.jogo, nome: l.nome, fotos: l.r.fotos.length, nomes: l.r.nomes })),
    fontes: Object.fromEntries(
      fontes.map(({ id, nome }) => {
        const dela = feitas.map((l) => l.r.fontes[id]).filter(Boolean);
        const erros = {};
        for (const f of dela) if (f.erro) erros[f.erro] = (erros[f.erro] ?? 0) + 1;
        const daFonte = (lista) => feitas.flatMap((l) => l.r[lista].filter((x) => x.fonte === id));
        return [
          id,
          {
            nome,
            respondeu: dela.filter((f) => !f.erro).length,
            comOpcoes: dela.filter((f) => f.total > 0).length,
            opcoes: dela.reduce((s, f) => s + f.total, 0),
            erros,
            fotos: daFonte('fotos').length,
            imagensMas: daFonte('imagensMas').map((i) => i.mensagem),
          },
        ];
      })
    ),
  };
}

export function relatorioMd(resumo, catalogo, registos, fontes) {
  const celula = (f) => (!f ? '—' : `${f.total}${f.erro ? ` (erro: ${f.erro})` : ''}`).replace(/\|/g, '/');
  const saida = [
    '# Prova das fontes de imagens',
    '',
    `Verificadas: ${resumo.feitas} de ${resumo.personagens}. Com ${MINIMO} ou mais fotos diferentes: ${resumo.comMinimo}.`,
    '',
    `Uma foto só conta uma vez, mesmo que venha de várias fontes, e só se tiver tamanho para um retrato: é o critério da página. Conta-se até ${QUANTIDADE} por personagem.`,
    '',
    '| Fonte | Respondeu | Personagens com candidatas | Candidatas | Fotos diferentes | Erros |',
    '| --- | --- | --- | --- | --- | --- |',
    ...Object.values(resumo.fontes).map((f) => {
      const erros = [...Object.entries(f.erros).map(([e, n]) => `${e} ×${n}`), ...f.imagensMas.map((e) => `imagem: ${e}`)].join('; ').replace(/\|/g, '/');
      return `| ${f.nome} | ${f.respondeu} | ${f.comOpcoes} | ${f.opcoes} | ${f.fotos} | ${erros || '—'} |`;
    }),
    '',
    `## Abaixo de ${MINIMO} fotos diferentes (${resumo.abaixo.length})`,
    '',
    ...(resumo.abaixo.length ? resumo.abaixo.map((a) => `- ${a.jogo} · ${a.nome}: ${a.fotos} (procurei: ${a.nomes.join(', ')})`) : ['Nenhuma.']),
  ];
  for (const jogo of catalogo) {
    saida.push(
      '',
      `## ${jogo.nome}`,
      '',
      `| Personagem | Fotos diferentes | ${fontes.map((f) => f.nome).join(' | ')} |`,
      `| --- | --- |${' --- |'.repeat(fontes.length)}`
    );
    for (const p of jogo.personagens) {
      const r = registos[chaveDe(jogo, p)];
      if (r?.fotos) saida.push(`| ${p.nome} | ${r.fotos.length} | ${fontes.map((f) => celula(r.fontes[f.id])).join(' | ')} |`);
    }
  }
  return `${saida.join('\n')}\n`;
}

export async function verificar({
  raiz = RAIZ,
  destino = path.join(raiz, '.cache', 'imagens'),
  opcoes,
  fetch = globalThis.fetch,
  pedir = criarPedidor({ fetch }),
  fontes = FONTES,
  sinal,
  dizer = console.log,
  emParalelo = EM_PARALELO,
}) {
  const listaFontes = Object.entries(fontes).map(([id, f]) => ({ id, nome: f.nome }));
  const catalogo = await carregarCatalogo(raiz);
  for (const j of catalogo) if (j.erro) dizer(j.erro);
  const jogos = opcoes.jogo ? catalogo.filter((j) => j.id === opcoes.jogo) : catalogo;
  if (!jogos.length) throw new Error(`Não há o jogo «${opcoes.jogo}». Há: ${catalogo.map((j) => j.id).join(', ')}.`);

  const ficheiro = path.join(destino, 'relatorio.json');
  let registos = {};
  if (!opcoes.recomecar) {
    try {
      registos = JSON.parse(await readFile(ficheiro, 'utf8')).registos;
    } catch (erro) {
      if (erro.code !== 'ENOENT') throw new Error(`Não consigo ler ${ficheiro}. Corre com «recomecar».`, { cause: erro });
    }
  }

  let escrita = Promise.resolve(); // uma gravação de cada vez
  const gravar = () => (escrita = escrita.then(escrever));
  const escrever = async () => {
    const resumo = resumir(catalogo, registos, listaFontes);
    await escreverAtomico(ficheiro, `${JSON.stringify({ quando: new Date().toISOString(), resumo, registos }, null, 2)}\n`);
    await escreverAtomico(path.join(destino, 'relatorio.md'), relatorioMd(resumo, catalogo, registos, listaFontes));
    return resumo;
  };

  const pedidas = jogos.flatMap((jogo) => amostra(jogo.personagens, opcoes.curto).map((p) => ({ jogo, p })));
  const ids = listaFontes.map((f) => f.id);
  const porFazer = pedidas.filter(({ jogo, p }) => {
    const registo = registos[chaveDe(jogo, p)];
    return porVerificar(registo, p, ids).length || porContar(registo);
  });

  const comVaga = comVagas(4); // imagens ao mesmo tempo, como na página
  const carregar = (o) =>
    comVaga(async () => {
      const { bytes } = await obterImagem(o.url, { fetch });
      const medida = medir(bytes);
      if (!medida) throw new Error('A imagem está estragada.');
      return { hash: await impressaoDe(bytes), ...medida };
    });
  dizer(`${pedidas.length} personagens; ${porFazer.length} por verificar. Ctrl+C pára e guarda o que já está feito.`);

  const seguidas = {};
  const fila = [...porFazer];
  let feitas = 0;
  async function trabalhar() {
    while (fila.length) {
      if (sinal?.aborted) return;
      const ativas = listaFontes.filter((f) => (seguidas[f.id] ?? 0) < FALHAS_SEGUIDAS).map((f) => f.id);
      if (!ativas.length) {
        if (fila.length) dizer('Nenhuma fonte responde. Vê a ligação à internet e corre outra vez.');
        fila.length = 0;
        return;
      }
      const { jogo, p } = fila.shift();
      const faltam = porVerificar(registos[chaveDe(jogo, p)], p, ids);
      const r = await procurarImagens({
        serie: jogo.serie,
        nomes: p.nomes,
        outros: p.outros,
        ids: ativas.filter((id) => faltam.includes(id)),
        pedir,
        fontes,
        sinal,
        prazo: 180_000,
      });
      if (sinal?.aborted) return; // ficou a meio: não conta, repete-se na próxima corrida

      const registo = { nomes: p.nomes, fontes: {} };
      for (const { id, nome } of listaFontes) {
        if (!faltam.includes(id)) {
          registo.fontes[id] = registos[chaveDe(jogo, p)].fontes[id];
          continue;
        }
        const f = r.fontes.find((x) => x.id === id);
        if (!f) {
          registo.fontes[id] = { total: 0, erro: `saltada: falhou ${FALHAS_SEGUIDAS} vezes seguidas` };
          continue;
        }
        seguidas[id] = f.erro ? (seguidas[id] ?? 0) + 1 : 0;
        if (seguidas[id] === FALHAS_SEGUIDAS) dizer(`  ${nome} falhou ${FALHAS_SEGUIDAS} vezes seguidas: fica de fora nesta corrida.`);
        const opcoes = r.opcoes.filter((o) => o.fonte === id).map(({ fonte, titulo, url, pagina }) => ({ fonte, titulo, url, pagina }));
        registo.fontes[id] = { total: f.total, erro: f.erro, opcoes };
      }

      // A mesma escolha que a página faz: diferentes, com tamanho válido e repartidas pelas fontes
      const conta = await selecionar({
        candidatas: repartir(semRepetidosEntre(listaFontes.map(({ id }) => registo.fontes[id].opcoes ?? []))),
        quantidade: QUANTIDADE,
        carregar,
        continua: () => !sinal?.aborted,
      });
      if (!conta) return;
      registo.fotos = conta.fotos.map(({ fonte, url }) => ({ fonte, url }));
      registo.repetidas = conta.repetidas;
      registo.pequenas = conta.pequenas;
      registo.imagensMas = conta.erros.map(({ candidata, mensagem }) => ({ fonte: candidata.fonte, url: candidata.url, mensagem }));
      registos[chaveDe(jogo, p)] = registo;
      await gravar();
      const detalhe = listaFontes.map(({ id, nome }) => `${nome} ${registo.fontes[id].erro ? 'erro' : registo.fontes[id].total}`).join(' · ');
      dizer(`[${++feitas}/${porFazer.length}] ${jogo.nome} · ${p.nome}: ${registo.fotos.length} fotos diferentes (candidatas: ${detalhe})`);
    }
  }
  await Promise.all(Array.from({ length: emParalelo }, trabalhar));

  const resumo = await gravar();
  dizer(
    `\nVerificadas ${resumo.feitas} de ${resumo.personagens}. Com ${MINIMO} ou mais fotos diferentes: ${resumo.comMinimo}. Abaixo: ${resumo.abaixo.length}.`
  );
  for (const f of Object.values(resumo.fontes)) {
    const erros = Object.values(f.erros).reduce((a, b) => a + b, f.imagensMas.length);
    dizer(`  ${f.nome}: respondeu ${f.respondeu}, com candidatas ${f.comOpcoes}, fotos diferentes ${f.fotos}, erros ${erros}`);
  }
  dizer(`Relatório: ${path.join(destino, 'relatorio.md')}`);
  return resumo;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const parar = new AbortController();
  process.on('SIGINT', () => {
    if (parar.signal.aborted) process.exit(130);
    console.log('\nA parar… (Ctrl+C outra vez para sair já)');
    parar.abort();
  });
  try {
    await verificar({ opcoes: lerOpcoes(process.argv.slice(2)), sinal: parar.signal });
  } catch (erro) {
    console.error(erro.message);
    process.exitCode = 1;
  }
}
