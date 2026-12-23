// Auxiliares dos testes: o código da app são ES modules, importados diretamente pelo Node.
// Só se importam módulos sem DOM nem rede (dados, regras, nível, configuração).
import path from 'node:path';

export const RAIZ = path.resolve(import.meta.dirname, '..', '..');

export const JOGOS = ['dragonball', 'jujutsukaisen', 'demonslayer', 'naruto'];

// Dados de um jogo (js/jogos/dados/<jogo>.js). Devolve uma cópia: os testes podem alterá-la.
export async function carregarDados(jogo) {
  const m = await import(`../../js/jogos/dados/${jogo}.js`);
  return structuredClone(m.default);
}
