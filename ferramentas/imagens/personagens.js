// personagens.js — lê os jogos e as personagens do próprio site (jogos.js e dados/<jogo>.js).
import { stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { nomesDaPersonagem, serieDoJogo } from './series.js';

// O «?v=» faz o Node reler o ficheiro quando ele muda, sem reiniciar o servidor
export async function importar(ficheiro) {
  const { mtimeMs } = await stat(ficheiro);
  return import(`${pathToFileURL(ficheiro).href}?v=${mtimeMs}`);
}

export const base = (nome) =>
  nome
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// nome → slug. Os que ficariam iguais (ou vazios) levam um hash do nome, que não depende da ordem.
export function criarSlugs(nomes) {
  const vezes = new Map();
  for (const n of nomes) vezes.set(base(n), (vezes.get(base(n)) ?? 0) + 1);
  return new Map(
    nomes.map((n) => {
      const s = base(n);
      if (s && vezes.get(s) === 1) return [n, s];
      return [n, `${s || 'personagem'}-${createHash('sha256').update(n).digest('hex').slice(0, 6)}`];
    })
  );
}

export function montarPersonagens(jogo, nomes) {
  const slugs = criarSlugs(nomes);
  const alternativos = nomes.map((n) => nomesDaPersonagem(jogo, n));
  return nomes.map((nome, i) => ({ nome, slug: slugs.get(nome), nomes: alternativos[i], outros: alternativos.filter((_, j) => j !== i) }));
}

// [{ id, nome, serie, personagens: [{ nome, slug, nomes, outros }], erro }]
export async function carregarCatalogo(raiz) {
  const pasta = path.join(raiz, 'js', 'jogos');
  const { JOGOS } = await importar(path.join(pasta, 'jogos.js'));
  return Promise.all(
    Object.entries(JOGOS).map(async ([id, { nome }]) => {
      const jogo = { id, nome, serie: serieDoJogo(id, nome), personagens: [], erro: null };
      try {
        const dados = (await importar(path.join(pasta, 'dados', `${id}.js`))).default;
        jogo.personagens = montarPersonagens(
          id,
          dados.personagens.map((p) => p.nome)
        );
      } catch (erro) {
        jogo.erro = `Não consegui ler js/jogos/dados/${id}.js: ${erro.message}`;
      }
      return jogo;
    })
  );
}

export function encontrar(catalogo, idJogo, nome) {
  const jogo = catalogo.find((j) => j.id === idJogo);
  const personagem = jogo?.personagens.find((p) => p.nome === nome);
  return personagem ? { jogo, personagem } : null;
}
