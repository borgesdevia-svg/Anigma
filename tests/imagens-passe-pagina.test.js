// O separador «Passe» da ferramenta de imagens (ferramentas/imagens/pagina/passe.js): um nome de
// banner escrito e não guardado não se perde ao mudar de sítio sem avisar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Documento, Elemento } from './auxiliares/dom-falso.js';
import { iniciarPasse } from '../ferramentas/imagens/pagina/passe.js';

// O DOM falso não tem o «value» dos campos: começa no atributo, como no browser
Object.defineProperty(Elemento.prototype, 'value', {
  get() {
    return this.escrito ?? this.getAttribute('value') ?? '';
  },
  set(v) {
    this.escrito = String(v);
  },
});

const espaco = (id, tipo, nome) => ({ id, tipo, nome, nomeOriginal: nome, medidas: { largura: 1600, altura: 500 }, original: '/o.svg', escolhida: null, guardadas: [] });

test('passe: mudar com um nome por guardar avisa primeiro, e «Mudar sem guardar» muda', async () => {
  const espacos = [espaco('cabecalho', 'cabecalho', 'Cabeçalho'), espaco('a', 'banner', 'Campo'), espaco('b', 'banner', 'Bosque')];
  globalThis.document = new Documento();
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ espacos, serie: 'SAO', personagens: ['Kirito'], fontes: { fundo: [], avatar: [] } }) });
  const painel = document.createElement('div');
  await iniciarPasse(painel);

  const abrir = (id) => painel.querySelector(`[data-id="${id}"]`).click();
  const titulo = () => painel.querySelector('.titulo-espaco').textContent;
  const campo = () => painel.querySelector('.nome-banner input');
  const aviso = () => painel.querySelector('.por-guardar').textContent;
  const escrever = (texto) => {
    campo().value = texto;
    campo().dispatchEvent({ type: 'input' });
  };

  abrir('a');
  abrir('b'); // sem nada escrito, muda logo
  assert.equal(titulo(), 'Bosque');
  abrir('a');

  escrever('Castelo');
  for (const outro of ['b', 'cabecalho', 'a']) {
    abrir(outro);
    assert.deepEqual([titulo(), campo().value], ['Campo', 'Castelo'], outro);
  }
  assert.match(aviso(), /«Castelo» ainda não está guardado/);
  escrever('Castelos');
  assert.equal(aviso(), '', 'voltar a escrever tira o aviso');

  abrir('b');
  painel.querySelector('.por-guardar button').click();
  assert.equal(titulo(), 'Bosque');
  abrir('a');
  assert.equal(campo().value, 'Campo');

  escrever('  Campo  '); // igual ao guardado: não há nada a perder
  abrir('b');
  assert.equal(titulo(), 'Bosque');
});
