// registo-nome.test.js — a verificação do nome ao criar conta (js/paginas/register.js): um nome
// inválido nunca aparece como disponível e uma resposta atrasada não conta. Sem browser nem rede:
// a página corre com um DOM e um Supabase inventados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './auxiliares/carregar.js';

const FONTE = fs.readFileSync(path.join(RAIZ, 'js/paginas/register.js'), 'utf8').replace(/^import .*$/gm, '');

function pagina() {
  const elementos = {};
  const elemento = (id) => (elementos[id] ??= {
    value: '', textContent: '', dataset: {}, ouvintes: {},
    addEventListener(tipo, fn) { this.ouvintes[tipo] = fn; },
  });
  const pedidos = []; // cada um fica à espera até o teste responder
  const supabaseClient = {
    from: () => ({ select: () => ({ eq: (_, nome) => ({ maybeSingle: () => new Promise((responder) => pedidos.push({ nome, responder })) }) }) }),
    auth: { signUp: async () => ({ error: null }) },
  };
  new Function('document', 'supabaseClient', 'arrancarPagina', 'window', 'setTimeout', FONTE)(
    { getElementById: elemento }, supabaseClient, () => {}, { location: {} }, () => {},
  );
  const nome = elemento('regUsername');
  const msg = elemento('registerMsg');
  return {
    pedidos,
    msg: () => msg.textContent,
    tipo: () => msg.dataset.tipo,
    escrever(v) { nome.value = v; nome.ouvintes.input.call(nome); },
    sair: () => nome.ouvintes.blur.call(nome),
    enviar(campos) {
      for (const [id, v] of Object.entries(campos)) elemento(id).value = v;
      return elemento('registerForm').ouvintes.submit({ preventDefault() {} });
    },
  };
}

const livre = { data: null, error: null };

test('nome válido e livre: disponível; ocupado: indisponível', async () => {
  for (const [resposta, texto, tipo] of [[livre, /disponível!$/, 'ok'], [{ data: { id: 1 }, error: null }, /indisponível\.$/, 'erro']]) {
    const p = pagina();
    p.escrever('Zoro_99');
    const fim = p.sair();
    p.pedidos[0].responder(resposta);
    await fim;
    assert.match(p.msg(), texto);
    assert.equal(p.tipo(), tipo);
  }
});

test('nome inválido: mostra o erro do formato e nem pergunta ao servidor', async () => {
  for (const mau of ['com espaço', 'olá!', 'x'.repeat(21), 'a@b']) {
    const p = pagina();
    p.escrever(mau);
    await p.sair();
    assert.equal(p.pedidos.length, 0, mau);
    assert.equal(p.tipo(), 'erro', mau);
    assert.match(p.msg(), /só pode ter letras/, mau);
  }
});

test('a resposta atrasada de um nome antigo é ignorada, chegue antes ou depois da nova', async () => {
  const p = pagina();
  p.escrever('antigo');
  const a = p.sair();
  p.escrever('com espaço');
  await p.sair();
  p.pedidos[0].responder(livre);
  await a;
  assert.match(p.msg(), /só pode ter letras/);

  p.escrever('primeiro');
  const b = p.sair();
  p.escrever('segundo');
  const c = p.sair();
  p.pedidos[2].responder({ data: { id: 1 }, error: null });
  p.pedidos[1].responder(livre);
  await Promise.all([b, c]);
  assert.match(p.msg(), /indisponível/);
});

test('mudar o nome apaga o que se disse do anterior, também quando a resposta ainda vinha a caminho', async () => {
  const p = pagina();
  p.escrever('livre');
  const a = p.sair();
  p.pedidos[0].responder(livre);
  await a;
  p.escrever('livre ');
  assert.equal(p.msg(), '');

  p.escrever('outro');
  const b = p.sair();
  p.escrever('outro!'); // voltou ao campo e escreveu antes de a resposta chegar
  p.pedidos[1].responder(livre);
  await b;
  assert.equal(p.msg(), '');
});

test('a verificação não passa por cima do erro do envio', async () => {
  const p = pagina();
  p.escrever('Nami');
  const a = p.sair(); // clicar em «Criar conta» tira primeiro o foco do campo
  await p.enviar({ regUsername: 'Nami', regEmail: 'n@exemplo.pt', regPassword: 'abcdef', regPasswordConfirm: 'outra1' });
  p.pedidos[0].responder(livre);
  await a;
  assert.match(p.msg(), /não coincidem/);
  p.escrever('Nami2');
  assert.match(p.msg(), /não coincidem/, 'o erro das palavras-passe não é do nome');
});

test('sem resposta do servidor não se diz que está disponível', async () => {
  const p = pagina();
  p.escrever('Robin');
  const a = p.sair();
  p.pedidos[0].responder({ data: null, error: { message: 'sem rede' } });
  await a;
  assert.equal(p.msg(), '');
});
