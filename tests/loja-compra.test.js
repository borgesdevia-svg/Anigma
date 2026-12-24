// A compra na loja (js/paginas/loja.js, js/ui/layout.js): um clique, um pedido; nada se compra sem
// confirmar; cancelar ou um erro soltam o botão.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './auxiliares/pagina.js';
import { estado, repor } from './auxiliares/falsos.js';

beforeEach(repor);

const CATALOGO = {
  loja: [
    { item: 'caixa_avatar_1', tipo: 'caixa_avatar', preco: 300 },
    { item: 'caixa_nome_1', tipo: 'caixa_nome', preco: 200 },
    { item: 'xp_2x', tipo: 'booster', preco: 150, titulo: 'Booster 2×', dados: { mult: 2, horas: 1 } },
    { item: 'titulo_x', tipo: 'titulo', preco: 500, titulo: 'Caçador', dados: { valor: 'Caçador' } },
  ],
};

async function abrirLoja(t) {
  estado.catalogo = CATALOGO;
  const p = await abrirPagina(t, 'loja/loja.html', 'loja');
  const botao = (item) => p.document.querySelector(`button[data-comprar-item="${item}"]`);
  const compras = () => estado.pedidos.filter((x) => x.nome === 'anigma_comprar').map((x) => x.args.p_item);
  return { ...p, botao, compras };
}
const recusar = () => ({ ok: false, data: null, error: { message: 'Diamantes insuficientes' } });

test('a caixa só compra depois de confirmar, com o nome e o preço à vista', async (t) => {
  const { botao, compras, passar, texto, responder } = await abrirLoja(t);
  botao('caixa_avatar_1').click();
  await passar();
  assert.match(texto('.modal-texto'), /Caixa de Avatar.*300/);
  assert.deepEqual(compras(), [], 'ainda não respondeu');

  estado.rpc = recusar; // sem prémio, para não abrir a roleta
  await responder('pri');
  assert.deepEqual(compras(), ['caixa_avatar_1']);
});

test('cancelar não compra e solta o botão', async (t) => {
  const { botao, compras, passar, janelas, responder } = await abrirLoja(t);
  const b = botao('caixa_nome_1');
  b.click();
  await passar();
  await responder('sec');
  assert.deepEqual(compras(), []);
  assert.equal(b.disabled, false);
  assert.equal(b.textContent, 'Abrir caixa');

  b.click(); // o trinco ficou solto: volta a perguntar
  await passar();
  assert.equal(janelas().length, 1);
});

test('clique duplo, ou outra caixa logo a seguir: uma só janela e um só pedido', async (t) => {
  const { botao, compras, passar, janelas, responder } = await abrirLoja(t);
  botao('caixa_nome_1').click();
  botao('caixa_nome_1').click(2);
  botao('caixa_avatar_1').click();
  await passar();
  assert.equal(janelas().length, 1);

  estado.rpc = recusar;
  await responder('pri');
  await responder('pri'); // o aviso do erro
  assert.equal(janelas().length, 0, 'não ficou outra confirmação em fila');
  assert.deepEqual(compras(), ['caixa_nome_1']);
});

test('o segundo clique de um clique duplo não confirma a janela', async (t) => {
  const { botao, compras, passar, janelas, responder } = await abrirLoja(t);
  botao('caixa_nome_1').click();
  await passar();
  await responder('pri', 2);
  assert.deepEqual(compras(), []);
  assert.equal(janelas().length, 1);
});

test('um erro do servidor mostra-se e solta o botão para tentar outra vez', async (t) => {
  const { botao, compras, passar, texto, responder } = await abrirLoja(t);
  estado.rpc = recusar;
  const b = botao('caixa_nome_1');
  b.click();
  await passar();
  await responder('pri');
  assert.equal(texto('.modal-texto'), 'Diamantes insuficientes');
  await responder('pri');
  assert.equal(b.disabled, false);
  assert.equal(b.textContent, 'Abrir caixa');

  b.click();
  await passar();
  await responder('pri');
  assert.equal(compras().length, 2);
});

// O booster e a compra direta têm o seu próprio caminho até ao mesmo pedido
for (const [nome, seletor, item] of [
  ['booster', '.shop-booster .btn-buy', 'xp_2x'],
  ['compra direta', '[data-direto="titulo_x"]', 'titulo_x'],
]) {
  test(`${nome}: clique duplo faz um só pedido, e cancelar não compra`, async (t) => {
    const { document, botao, compras, passar, janelas, responder } = await abrirLoja(t);
    const b = document.querySelector(seletor);
    b.click();
    b.click(2);
    botao('caixa_nome_1').click(); // outro botão: aqui já não é o «desativado» que protege
    await passar();
    assert.equal(janelas().length, 1);
    await responder('sec');
    assert.equal(janelas().length, 0, 'não ficou outra em fila');
    assert.deepEqual(compras(), []);
    assert.equal(b.disabled, false);

    estado.rpc = recusar;
    b.click();
    await passar();
    await responder('pri');
    assert.deepEqual(compras(), [item]);
  });
}

test('sem sessão, a loja deixa cancelar ou entrar, e não compra', async (t) => {
  const { botao, compras, passar, location, responder } = await abrirLoja(t);
  estado.session = null;
  botao('caixa_nome_1').click();
  await passar();
  await responder('sec');
  assert.equal(location.href, '');

  botao('caixa_nome_1').click();
  await passar();
  await responder('pri');
  assert.equal(location.href, '/login.html');
  assert.deepEqual(compras(), []);
});

test('sem catálogo, a loja mostra «Tentar outra vez» em vez de preços vazios', async (t) => {
  const { texto, location, document } = await abrirPagina(t, 'loja/loja.html', 'loja');
  assert.equal(texto('.falha button'), 'Tentar outra vez');
  document.querySelector('.falha button').click();
  assert.equal(location.recargas, 1);
});
