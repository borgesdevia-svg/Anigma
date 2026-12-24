// O perfil (js/paginas/perfil.js): «não existe» não é o mesmo que «não foi possível carregar», e o
// perfil de outro jogador não mostra o que é privado.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { abrirPagina } from './auxiliares/pagina.js';
import { estado, repor } from './auxiliares/falsos.js';
import { JOGOS } from '../js/jogos/jogos.js';

beforeEach(repor);

const abrirPerfil = (t, search) => abrirPagina(t, 'perfil.html', 'perfil', { search });
const deOutro = (t) => abrirPerfil(t, '?username=Rui');

test('perfil de outro que não existe: diz que não existe, sem «Tentar outra vez»', async (t) => {
  estado.session = null;
  estado.rpc = () => ({ ok: true, data: null, error: null });
  const { document, texto } = await deOutro(t);
  assert.equal(texto('.perfil-main h1'), 'Utilizador não encontrado');
  assert.equal(document.querySelector('.falha'), null);
});

test('perfil de outro que não se consegue ler: falha, e não «não existe»', async (t) => {
  estado.session = null;
  estado.rpc = () => ({ ok: false, data: null, error: { message: 'sem rede' } });
  t.mock.method(console, 'error', () => {});
  const { texto } = await deOutro(t);
  assert.equal(texto('.falha h1'), 'Não foi possível carregar o perfil');
  assert.equal(texto('.falha button'), 'Tentar outra vez');
  assert.doesNotMatch(texto('.perfil-main'), /não existe|não encontrado/);
});

test('perfil de outro: sem cartão de diamantes, sem jogos de hoje e com o passe dele', async (t) => {
  estado.session = null;
  const cartoes = () => [...globalThis.document.querySelectorAll('#jogosHoje .stat-item-value')];
  const valores = () => cartoes().map((el) => el.textContent);
  const oito = (valor) => Array(Object.keys(JOGOS).length * 2).fill(valor); // pontos e tentativas de cada jogo
  let antes;
  estado.rpc = () => {
    // Os cartões nascem com «—»: põe-se outro valor antes de o perfil chegar, para se ver quem o repõe
    for (const el of cartoes()) el.textContent = '99';
    antes = valores();
    return {
      ok: true,
      error: null,
      data: { username: 'Rui', pontos_totais: 1200, current_streak: 1, season_pass_level: 12, diamantes: 999 },
    };
  };
  const { document, texto } = await deOutro(t);
  assert.deepEqual(antes, oito('99'));
  assert.equal(texto('#pUsername'), 'Rui');
  assert.equal(document.querySelector('.stat-gems'), null);
  assert.equal(document.getElementById('pDiamonds'), null);
  assert.equal(texto('#pSpLevel'), '12');
  assert.equal(texto('#pStreakUnidade'), 'dia');
  assert.deepEqual(valores(), oito('—'));
  assert.equal(estado.conquistas, null); // no perfil de outro não se ganham conquistas
});

function contaPropria() {
  estado.tabelas = {
    profiles: { data: { id: 'u1', username: 'Ana' }, error: null },
    profile_stats: { data: { diamantes: 4321, current_streak: 9, last_streak_date: '2000-01-01' }, error: null },
    profile_cosmetics: { data: {}, error: null },
    season_pass: { data: { season_pass_level: 3 }, error: null },
  };
}

test('o meu perfil mostra os meus diamantes, e um streak parado a 0', async (t) => {
  contaPropria();
  const { texto } = await abrirPerfil(t);
  assert.equal(texto('#pDiamonds'), (4321).toLocaleString());
  assert.equal(texto('#pStreak'), '0');
});

// As conquistas pagam à conta de «profile.id»: tem de ser a dela, e não a linha de outra tabela
test('o meu perfil: o «id» das estatísticas e dos cosméticos não passa por cima do da conta', async (t) => {
  contaPropria();
  estado.tabelas.profile_stats.data.id = 'linha-stats';
  estado.tabelas.profile_cosmetics.data.id = 'linha-cosmeticos';
  await abrirPerfil(t);
  assert.equal(estado.conquistas.id, 'u1');
});

// O banner só se muda no separador «Banners», com os do Anigma (sem envio de imagem nem link externo)
test('o meu perfil: sem envio nem link de banner; equipar um desbloqueado e o padrão vai ao servidor', async (t) => {
  contaPropria();
  estado.tabelas.profile_cosmetics.data = { unlocked_banners: [{ url: 'loja_naruto', name: 'Naruto' }] };
  const { document, passar } = await abrirPerfil(t);
  assert.equal(document.getElementById('bannerInput'), null);
  assert.equal(document.getElementById('btnExternalBanner'), null);

  const [padrao, naruto] = document.querySelectorAll('#bannersGrid .banner-item');
  naruto.click();
  await passar();
  padrao.click();
  await passar();
  assert.deepEqual(
    estado.pedidos.filter((p) => p.nome === 'anigma_equipar').map((p) => p.args),
    [
      { p_tipo: 'banner', p_valor: 'loja_naruto' },
      { p_tipo: 'banner', p_valor: null },
    ],
  );
});

for (const tabela of ['profiles', 'profile_stats', 'profile_cosmetics', 'season_pass']) {
  test(`o meu perfil com a leitura de ${tabela} a falhar: falha, e não uma conta a zeros`, async (t) => {
    contaPropria();
    estado.tabelas[tabela] = { data: null, error: { message: 'sem rede' } };
    const { document, texto } = await abrirPerfil(t);
    assert.equal(texto('.falha button'), 'Tentar outra vez');
    assert.equal(document.getElementById('pDiamonds'), null);
  });
}
