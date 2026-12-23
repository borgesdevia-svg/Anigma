// Testes dos dados dos jogos (js/jogos/dados/*.js, módulos com export default).
import test from 'node:test';
import assert from 'node:assert/strict';
import { carregarDados as carregarDadosAsync, JOGOS } from './auxiliares/carregar.js';

// Carregados uma vez (import dinâmico); cada teste recebe uma cópia
const DADOS = Object.fromEntries(await Promise.all(JOGOS.map(async (j) => [j, await carregarDadosAsync(j)])));
const carregarDados = (jogo) => structuredClone(DADOS[jogo]);

const CAMPOS_TEXTO = ['nome', 'genero', 'raca', 'afiliacao', 'estado'];

// Conjuntos fechados. Um valor novo (ou uma gralha) faz o teste falhar: se for intencional,
// acrescenta-se aqui.
const GENEROS = {
  dragonball: ['Masculino', 'Feminino'],
  jujutsukaisen: ['Masculino', 'Feminino', 'Indefinido'],
  demonslayer: ['Masculino', 'Feminino'],
  naruto: ['Masculino', 'Feminino'],
};

// TODO: o estado hoje vem flexionado em género (Vivo/Viva, Morto/Morta). Passar a um valor único
// (Vivo/Morto/Selado) e deixar o género tratar da concordância na interface; depois remover as
// variantes femininas daqui.
const ESTADOS = {
  dragonball: ['Vivo', 'Viva', 'Morto', 'Morta'],
  jujutsukaisen: ['Vivo', 'Viva', 'Morto', 'Morta', 'Selado'],
  demonslayer: ['Vivo', 'Viva', 'Morto', 'Morta'],
  naruto: ['Vivo', 'Viva', 'Morto', 'Morta'],
};
const ESTADOS_FEMININOS = ['Viva', 'Morta'];
const ESTADOS_MASCULINOS = ['Vivo', 'Morto'];

const RACAS = {
  dragonball: [
    'Saiyajin', 'Meio-Saiyajin', 'Quarto-Saiyajin', 'Namekuseijin', 'Humano', 'Frost Demon', 'Androide', 'Majin',
    'Extraterrestre', 'Deus', 'Anjo', 'Metamorfo', 'Deidade', 'Outro Mundo', 'Antropomorfo', 'Mago', 'Demónio',
    'Kaioshin', 'Tsufurujin', 'Dragão', 'Deus da Destruição', 'Rei de Tudo',
  ],
  jujutsukaisen: ['Humano', 'Maldição', 'Corpo Amaldiçoado', 'Pintura da Morte'],
  demonslayer: ['Humano', 'Demónio'],
  naruto: ['Humano', 'Uchiha', 'Hyuga', 'Uzumaki', 'Senju', 'Otsutsuki'],
};

for (const jogo of JOGOS) {
  test(`dados/${jogo}: estrutura geral`, () => {
    const dados = carregarDados(jogo);
    assert.ok(dados, 'o módulo de dados não tem export default');
    assert.ok(Array.isArray(dados.personagens), 'personagens tem de ser um array');
    assert.ok(dados.personagens.length >= 20, `poucas personagens (${dados.personagens.length})`);
    assert.equal(typeof dados.arcos, 'object');
    assert.ok(Object.keys(dados.arcos).length > 0, 'sem arcos');
    for (const [n, nome] of Object.entries(dados.arcos)) {
      assert.ok(Number.isInteger(Number(n)), `número de arco inválido: ${n}`);
      assert.ok(typeof nome === 'string' && nome.trim(), `arco ${n} sem nome`);
    }
  });

  test(`dados/${jogo}: nomes únicos (sem distinguir maiúsculas) e sem espaços nas pontas`, () => {
    const { personagens } = carregarDados(jogo);
    const vistos = new Map();
    for (const p of personagens) {
      assert.equal(p.nome, p.nome.trim(), `nome com espaços nas pontas: «${p.nome}»`);
      const chave = p.nome.toLowerCase();
      assert.ok(!vistos.has(chave), `nome repetido: «${p.nome}»`);
      vistos.set(chave, true);
    }
  });

  test(`dados/${jogo}: campos obrigatórios presentes e do tipo certo`, () => {
    const { personagens } = carregarDados(jogo);
    for (const p of personagens) {
      for (const campo of CAMPOS_TEXTO) {
        assert.ok(typeof p[campo] === 'string' && p[campo].trim() !== '', `${p.nome}: campo «${campo}» em falta ou vazio`);
      }
      assert.ok(Number.isFinite(p.primeiroArco), `${p.nome}: primeiroArco não é numérico`);
      // img é opcional, mas quando existe tem de ser texto (pode estar vazia)
      assert.ok(p.img === undefined || typeof p.img === 'string', `${p.nome}: img tem de ser texto`);
    }
  });

  test(`dados/${jogo}: altura numérica e plausível (cm)`, () => {
    const { personagens } = carregarDados(jogo);
    for (const p of personagens) {
      assert.equal(typeof p.altura, 'number', `${p.nome}: altura não é número`);
      assert.ok(Number.isFinite(p.altura), `${p.nome}: altura não finita`);
      assert.ok(p.altura >= 50 && p.altura <= 1000, `${p.nome}: altura implausível (${p.altura})`);
    }
  });

  test(`dados/${jogo}: género, raça e estado dentro do conjunto fechado`, () => {
    const { personagens } = carregarDados(jogo);
    for (const p of personagens) {
      assert.ok(GENEROS[jogo].includes(p.genero), `${p.nome}: género desconhecido «${p.genero}»`);
      assert.ok(RACAS[jogo].includes(p.raca), `${p.nome}: raça desconhecida «${p.raca}»`);
      assert.ok(ESTADOS[jogo].includes(p.estado), `${p.nome}: estado desconhecido «${p.estado}»`);
    }
  });

  test(`dados/${jogo}: o estado concorda com o género (Viva/Morta ↔ Feminino)`, () => {
    const { personagens } = carregarDados(jogo);
    for (const p of personagens) {
      if (p.genero === 'Feminino') {
        assert.ok(!ESTADOS_MASCULINOS.includes(p.estado), `${p.nome}: feminino com estado «${p.estado}»`);
      } else {
        assert.ok(!ESTADOS_FEMININOS.includes(p.estado), `${p.nome}: ${p.genero} com estado «${p.estado}»`);
      }
    }
  });

  test(`dados/${jogo}: primeiroArco existe nos arcos`, () => {
    const { personagens, arcos } = carregarDados(jogo);
    const emFalta = personagens.filter((p) => !(p.primeiroArco in arcos)).map((p) => `${p.nome} (${p.primeiroArco})`);
    assert.deepEqual(emFalta, [], `primeiroArco inexistente nos arcos: ${emFalta.join(', ')}`);
  });
}

test('dados: cada jogo tem o seu próprio conjunto de personagens (sem ficheiros copiados)', () => {
  const nomesPorJogo = JOGOS.map((j) => carregarDados(j).personagens.map((p) => p.nome));
  for (let i = 0; i < nomesPorJogo.length; i++) {
    for (let k = i + 1; k < nomesPorJogo.length; k++) {
      const comuns = nomesPorJogo[i].filter((n) => nomesPorJogo[k].includes(n));
      assert.ok(comuns.length < nomesPorJogo[i].length / 2, `${JOGOS[i]} e ${JOGOS[k]} partilham demasiados nomes: ${comuns.join(', ')}`);
    }
  }
});
