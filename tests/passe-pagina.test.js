// A página do Season Pass (js/paginas/season-pass.js): receber e comprar fazem um só pedido, uma
// falha de rede não se passa por conta vazia, e o cartão do nível 75 mostra todos os prémios.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './auxiliares/pagina.js';
import { estado, repor } from './auxiliares/falsos.js';
import { nomeCosmetico } from '../js/features/passe-cosmeticos.js';

beforeEach(repor);

const BANNER = { type: 'banner', val: 'sp_sao_final', name: 'O Último Andar' };
// Os três do nível 75 (14_epoca3_sao.sql), com o título no meio para se ver que vai para o fim
const TRES = [
  { type: 'avatar', val: 'sp_sao_guardiao' },
  { type: 'title', val: '💫 Lenda da Época 3' },
  { type: 'frame', val: 'frame_sao_final' },
];

function catalogo(recompensas) {
  return {
    epoca: { id: 'S3_sao', numero: 3, nome: 'Sword Art Online', fim: '2099-12-31' },
    loja: [{ item: 'sp_premium', preco: 1000 }],
    sp_xp: {},
    sp_recompensas: recompensas,
  };
}
const premio = (nivel, premium, cosmeticos = [], diamantes = 10) => ({ nivel, premium, cosmeticos, diamantes });

function comConta(recompensas, { premium = false, xp = 250 } = {}) {
  estado.catalogo = catalogo(recompensas);
  estado.sessao = {
    session: estado.session,
    falhou: false,
    profile: { id: 'u1', username: 'Ana', avatar_url: null },
    stats: { diamantes: 5000 },
    cosmetics: {},
    seasonPass: { season_pass_xp: xp, season_pass_premium: premium, season_claimed_rewards: [] },
  };
}
const abrirPasse = (t) => abrirPagina(t, 'season-pass.html', 'season-pass');
const pedidos = (nome) => estado.pedidos.filter((x) => x.nome === nome).map((x) => x.args);
// O servidor aceita tudo o que lhe pedem
const aceitar = (nome, args) => ({ ok: true, data: { aceites: args.p_chaves, diamantes: 5010, diamantes_ganhos: 10 }, error: null });

test('receber: clique duplo, ou dois prémios seguidos, fazem um só pedido', async (t) => {
  comConta([premio(1, false), premio(2, false)]);
  const { document, passar } = await abrirPasse(t);
  estado.rpc = aceitar;
  const um = document.querySelector('[data-sp-receber="f1"]');
  um.click();
  um.click(2);
  document.querySelector('[data-sp-receber="f2"]').click();
  await passar();
  assert.deepEqual(pedidos('anigma_sp_receber'), [{ p_chaves: ['f1'] }]);
  assert.equal(document.querySelector('[data-sp-receber="f1"]'), null);

  document.querySelector('[data-sp-receber="f2"]').click(); // depois da resposta, já recebe
  await passar();
  assert.equal(pedidos('anigma_sp_receber').length, 2);
});

test('receber tudo: clique duplo faz um só pedido, com todas as chaves por receber', async (t) => {
  comConta([premio(1, false), premio(2, false), premio(3, false)]);
  const { document, passar } = await abrirPasse(t);
  estado.rpc = aceitar;
  const b = document.getElementById('spBtnReceberTudo');
  b.click();
  b.click(2);
  document.querySelector('[data-sp-receber="f2"]').click(); // nem um a um, enquanto «tudo» não volta
  await passar();
  assert.deepEqual(pedidos('anigma_sp_receber'), [{ p_chaves: ['f1', 'f2'] }]); // o nível 3 ainda está fechado
});

test('receber recusado: avisa e deixa tentar outra vez', async (t) => {
  comConta([premio(1, false)]);
  const { document, passar, texto, responder } = await abrirPasse(t);
  estado.rpc = () => ({ ok: false, data: null, error: { message: 'sem rede' } });
  document.querySelector('[data-sp-receber="f1"]').click();
  await passar();
  assert.match(texto('.modal-texto'), /sem rede/);
  await responder('pri');
  document.querySelector('[data-sp-receber="f1"]').click();
  await passar();
  assert.equal(pedidos('anigma_sp_receber').length, 2);
});

test('comprar o Premium: clique duplo abre uma só confirmação, e cancelar não compra', async (t) => {
  comConta([premio(1, true)]);
  const { document, passar, janelas, responder } = await abrirPasse(t);
  const b = document.querySelector('[data-sp-acao="comprar-gemas"]');
  b.click();
  b.click(2);
  await passar();
  assert.equal(janelas().length, 1);
  await responder('sec');
  assert.equal(janelas().length, 0, 'não ficou outra em fila');
  assert.deepEqual(pedidos('anigma_comprar'), []);

  b.click();
  await passar();
  await responder('pri');
  assert.deepEqual(pedidos('anigma_comprar'), [{ p_item: 'sp_premium' }]);
});

// As três maneiras de os dados não chegarem
for (const [caso, sessao] of [
  ['sessão que falha sem se saber se há conta', { session: null, falhou: true }],
  ['perfil que não se lê', { session: { user: { id: 'u1' } }, falhou: true, profile: null }],
  ['catálogo que não chega', { session: { user: { id: 'u1' } }, falhou: false, profile: { id: 'u1' } }],
]) {
  test(`falha de rede (${caso}): «Tentar outra vez», e não uma conta a zeros`, async (t) => {
    estado.sessao = sessao;
    const { document, texto } = await abrirPasse(t);
    assert.equal(document.getElementById('spGuestWall')?.style.display, 'none');
    assert.equal(document.getElementById('spMain').style.display, 'block');
    assert.equal(texto('#spMain .falha button'), 'Tentar outra vez');
    assert.equal(document.querySelector('.sp-level-cell'), null);
  });
}

test('convidado: vê o convite a entrar, sem mensagem de falha', async (t) => {
  estado.sessao = { session: null, falhou: false };
  const { document } = await abrirPasse(t);
  assert.equal(document.getElementById('spGuestWall').style.display, 'flex');
  assert.equal(document.getElementById('spMain').style.display, 'none');
  assert.equal(document.querySelector('.falha'), null);
});

for (const [quantos, itens] of [['três', TRES], ['quatro', [...TRES, BANNER]]]) {
  test(`nível 75 com ${quantos} prémios: todos desenhados, o título em último e um só «Receber»`, async (t) => {
    comConta([premio(75, true, itens, 800)], { premium: true, xp: 75 * 200 });
    const { document } = await abrirPasse(t);
    const celula = document.querySelectorAll('.sp-level-cell')[74];
    const cartao = celula.querySelector('.sp-rew-prem');
    const desenhos = cartao.querySelector('.sp-rew-arte').children;
    assert.equal(desenhos.length, itens.length);
    assert.equal(desenhos.at(-1).textContent, '💫 Lenda da Época 3');
    assert.equal(cartao.querySelectorAll('[data-sp-receber="p75"]').length, 1);
    assert.match(cartao.textContent, /\+ 800 diamantes/);

    const nomes = cartao.querySelector('[data-sp-receber]').getAttribute('aria-label');
    for (const item of itens) assert.ok(nomes.includes(nomeCosmetico(item)), nomeCosmetico(item));

    if (itens.includes(BANNER)) {
      // O banner é o prémio maior: vem primeiro e é o único com o nome no cartão
      assert.equal(desenhos[0].classList.contains('sp-arte-banner'), true);
      assert.equal(cartao.querySelector('.sp-rew-nome').textContent, nomeCosmetico(BANNER)); // o nome muda-se na ferramenta
    }
  });
}
