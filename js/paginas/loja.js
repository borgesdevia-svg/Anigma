// loja.js — compras pelo RPC anigma_comprar (o preço e o prémio são do servidor).
// Preços, probabilidades das caixas e boosters mostrados vêm do catálogo (anigmaCatalogo, 07_catalogo.sql).

import { supabaseClient, anigmaItemLoja, anigmaCatalogo, anigmaRpc, anigmaGuardarBooster, anigmaBoosterInfo, anigmaSessao } from '../core/supabase.js';
import { anigmaCriarMedia, anigmaPreCarregar } from '../core/util.js';
import { anigmaAlert, anigmaConfirm, anigmaIcone } from '../ui/layout.js';
import { textoComMoedas } from '../ui/moedas.js';
import { anigmaFalha } from '../ui/falha.js';
import { atualizarHeaderStats } from '../core/auth.js';
import { AVATARES, infoDoPremio } from '../features/avatares.js';
import { NAME_STYLES, NAME_STYLE_RARITY_CONFIG, anigmaAplicarEstiloNome } from '../features/estilos-nome.js';
import { BANNERS_LOJA, anigmaCriarBanner } from '../features/banners.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

let isPurchasing = false;

// Botões de compra do loja.html: data-comprar-item="<item>"
document.addEventListener('click', e => {
  const b = e.target.closest('button[data-comprar-item]');
  if (b) comprarItem(b.dataset.comprarItem, b);
});

function _botao(btnArg) {
  return btnArg instanceof HTMLElement ? btnArg : null;
}

// A conta que vai fazer o pedido: lê-se antes dele, porque outro separador pode entretanto trocá-la
const _contaDoPedido = async () => (await supabaseClient.auth.getSession()).data.session?.user?.id;

async function _sessaoOuLogin() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    const entrar = await anigmaConfirm('Precisas de fazer login para comprar na loja.', { titulo: 'Entrar na conta', ok: 'Entrar' });
    if (entrar) window.location.href = '/login.html';
    return null;
  }
  return session;
}

function _restaurar(btn, html) {
  if (btn) { btn.disabled = false; btn.innerHTML = html; btn.style.background = ''; btn.classList.remove('is-success'); }
  // Desativado, o botão perdeu o foco: a janela de confirmação não tinha para onde o devolver
  if (document.activeElement === document.body) btn?.focus({ preventScroll: true });
  isPurchasing = false;
}

// Saldo: marca os cartões que ainda não dá para comprar («bloqueado», com quanto falta).
// Só apresentação: o botão continua ativo e é o servidor que decide a compra.
let saldoDiamantes = null;
function marcarSaldo(diamantes) {
  if (diamantes != null && !Number.isNaN(Number(diamantes))) saldoDiamantes = Number(diamantes);
  if (saldoDiamantes == null) return;
  document.getElementById('shopSaldo').hidden = false;
  document.getElementById('shopSaldoValor').textContent = saldoDiamantes.toLocaleString('pt-PT');
  document.querySelectorAll('.shop-card').forEach((card) => {
    const precoEl = card.querySelector('[data-preco], [data-preco-booster]');
    const preco = Number(precoEl?.dataset.valor);
    const falta = Number.isFinite(preco) && preco > 0 ? preco - saldoDiamantes : 0;
    card.classList.toggle('is-short', falta > 0);
    let nota = card.querySelector('.shop-short');
    if (falta > 0) {
      if (!nota) {
        nota = document.createElement('span');
        nota.className = 'shop-short';
        card.querySelector('.shop-card-foot')?.prepend(nota);
      }
      nota.innerHTML = `${anigmaIcone('lock')} Faltam ${falta.toLocaleString('pt-PT')}`;
    } else nota?.remove();
  });
}

function _msgErro(e) {
  return (e && (e.message || e.error_description)) || 'Erro desconhecido';
}

// Preço do item no catálogo (o servidor cobra o mesmo valor); null se o catálogo faltar
async function _precoCatalogo(item) {
  const l = await anigmaItemLoja(item);
  if (!l) await anigmaAlert('A loja está indisponível de momento. Tenta mais tarde.');
  return l ? l.preco : null;
}

// Preenche no loja.html os preços ([data-preco]) e as probabilidades das caixas ([data-chance="caixa:raridade"])
async function preencherCatalogoLoja() {
  const cat = await anigmaCatalogo();
  const fmt = (n) => Number(n).toLocaleString('pt-PT');
  document.querySelectorAll('[data-preco]').forEach((el) => {
    const l = cat?.loja?.find((x) => x.item === el.dataset.preco);
    el.textContent = l ? fmt(l.preco) : '—';
    if (l) el.dataset.valor = String(l.preco);
    // o preço está fora do botão: o botão do mesmo cartão fica desativado se o item faltar
    const btn = el.closest('button') || el.closest('.shop-card')?.querySelector('.btn-buy');
    if (btn && !l) btn.disabled = true;
  });
  // «ate» é o limite acumulado (0–100): a probabilidade de cada raridade é a diferença
  const chances = {};
  const porCaixa = {};
  (cat?.caixas || []).forEach((c) => { (porCaixa[c.caixa] = porCaixa[c.caixa] || []).push(c); });
  Object.entries(porCaixa).forEach(([cx, linhas]) => {
    let antes = 0;
    linhas.sort((a, b) => a.ate - b.ate).forEach((c) => { chances[`${cx}:${c.raridade}`] = Number(c.ate) - antes; antes = Number(c.ate); });
  });
  document.querySelectorAll('[data-chance]').forEach((el) => {
    const v = chances[el.dataset.chance];
    el.textContent = v == null ? '—' : v.toLocaleString('pt-PT', { maximumFractionDigits: 2 });
  });
}
document.addEventListener('DOMContentLoaded', async () => {
  const cat = await anigmaCatalogo();
  // Sem catálogo ficavam preços «—» e secções escondidas, sem uma palavra
  if (!cat) { anigmaFalha(document.querySelector('main'), 'Não foi possível carregar a loja'); return; }
  montarCaixasNovas(cat);
  await preencherCatalogoLoja();
  const sessao = await anigmaSessao().catch(() => null);
  cosmeticos = sessao?.cosmetics || null;
  montarConteudoCaixas(cat);
  equipados = { titulo: sessao?.profile?.equipped_title, estilo: sessao?.profile?.equipped_name_style };
  montarDiretos('shopTitulos', 'shopCatTitulos', (cat?.loja || []).filter((l) => l.tipo === 'titulo'));
  montarDiretos('shopBanners', 'shopCatBanners', (cat?.loja || []).filter((l) => l.tipo === 'banner'));
  montarLojaDia(cat);
  const fim = cat?.epoca?.fim;
  if (sessao?.seasonPass?.season_pass_premium || (fim && new Date(`${fim}T23:59:59Z`) < new Date())) {
    document.getElementById('shopPasse').hidden = true;
    document.getElementById('shopCatPasse').hidden = true;
  }
  if (sessao?.stats) marcarSaldo(sessao.stats.diamantes ?? 0);
});

// ── CAIXAS: cartões do catálogo e «o que pode sair» ───────────
// As duas caixas de sempre estão no loja.html; as outras do catálogo ganham cartão aqui.
const RARIDADES = {
  easy: ['r-comum', 'Comum'], medium: ['r-raro', 'Raro'], hard: ['r-epico', 'Épico'], impossible: ['r-lendario', 'Lendário'],
  comum: ['r-comum', 'Comum'], raro: ['r-raro', 'Raro'], epico: ['r-epico', 'Épico'], lendario: ['r-lendario', 'Lendário'],
};
// Arte e cor por item; sem entrada própria, a do tipo
const ARTE_CAIXA = {
  caixa_nome_2: ['caixa-estilo-rara', '#d946b8'],
  caixa_nome_3: ['caixa-estilo-mitica', '#e0454e'],
  caixa_avatar: ['caixa-avatar', '#8b5cf6'],
  caixa_nome: ['caixa-estilo', '#2f8fef'],
};
let cosmeticos = null; // cosméticos do jogador com sessão (objeto partilhado por anigmaSessao)

const linhasCaixa = (cat, item) => (cat?.caixas || []).filter((c) => c.caixa === item).sort((a, b) => a.ate - b.ate);

function montarCaixasNovas(cat) {
  const grid = document.querySelector('.shop-grid-boxes');
  (cat?.loja || []).filter((l) => l.tipo === 'caixa_avatar' || l.tipo === 'caixa_nome').forEach((l) => {
    if ([...grid.querySelectorAll('[data-comprar-item]')].some((b) => b.dataset.comprarItem === l.item)) return;
    const linhas = linhasCaixa(cat, l.item);
    if (!linhas.length) return;
    const [arte, tom] = ARTE_CAIXA[l.item] || ARTE_CAIXA[l.tipo];
    const card = document.createElement('article');
    card.className = 'shop-card shop-box';
    card.style.setProperty('--tone', tom);
    card.innerHTML = `<div class="shop-box-media"><img src="/imagens/loja/${arte}.svg" alt="" width="150" height="150"></div>
      <div class="shop-box-body">
        <div class="shop-card-top"><h3 class="shop-card-title"></h3><span class="shop-card-badge badge badge-accent">Novo</span></div>
        <p class="shop-card-desc"></p>
        <ul class="shop-card-chances" aria-label="Probabilidades"></ul>
        <div class="shop-card-foot">
          <span class="shop-price"><img class="shop-gem" src="/imagens/loja/diamante.svg" alt="" width="22" height="22"><span data-preco>…</span><span class="sr-only"> diamantes</span></span>
          <button type="button" class="btn btn-primary btn-sm btn-buy">Abrir caixa</button>
        </div>
      </div>`;
    card.querySelector('.shop-card-title').textContent = l.titulo || l.item;
    card.querySelector('.shop-card-desc').textContent = l.descricao || '';
    card.querySelector('[data-preco]').dataset.preco = l.item;
    card.querySelector('.btn-buy').dataset.comprarItem = l.item;
    linhas.forEach((c) => {
      const [classe, nome] = RARIDADES[c.raridade] || ['r-comum', c.raridade];
      const li = document.createElement('li');
      li.className = `chance-tag ${classe}`;
      li.innerHTML = '<span class="chance-dot" aria-hidden="true"></span><span></span><strong><span data-chance>…</span>%</strong>';
      li.children[1].textContent = nome;
      li.querySelector('[data-chance]').dataset.chance = `${l.item}:${c.raridade}`;
      card.querySelector('.shop-card-chances').appendChild(li);
    });
    grid.appendChild(card);
  });
}

// Lista fechada em cada caixa; os itens só são criados ao abrir (os avatares só descarregam aí)
const atualizarListas = [];
function montarConteudoCaixas(cat) {
  document.querySelectorAll('.shop-box').forEach((card) => {
    const item = card.querySelector('[data-comprar-item]').dataset.comprarItem;
    const linhas = linhasCaixa(cat, item).reverse(); // melhores primeiro
    if (!linhas.length) return;
    const avatar = cat.loja?.find((l) => l.item === item)?.tipo === 'caixa_avatar';
    const todos = linhas.flatMap((c) => c.premios || []);
    const det = document.createElement('details');
    det.className = 'shop-preview';
    det.innerHTML = '<summary></summary><div class="shop-preview-lista"></div>';
    const atualizar = () => {
      const meus = cosmeticos?.[avatar ? 'unlocked_avatars' : 'unlocked_name_styles'];
      const tenho = new Set(Array.isArray(meus) ? meus : []);
      const conta = cosmeticos ? `tens ${todos.filter((p) => tenho.has(p)).length} de ${todos.length}` : `${todos.length} itens`;
      det.firstElementChild.textContent = `Ver o que pode sair (${conta})`;
      if (det.open) desenharPremios(det.lastElementChild, linhas, avatar, tenho);
    };
    det.addEventListener('toggle', atualizar);
    atualizarListas.push(atualizar);
    atualizar();
    card.querySelector('.shop-card-foot').before(det);
  });
}

function desenharPremios(lista, linhas, avatar, tenho) {
  lista.classList.toggle('is-avatares', avatar);
  lista.replaceChildren(...linhas.map((c) => {
    const [classe, nome] = RARIDADES[c.raridade] || ['r-comum', c.raridade];
    const grupo = document.createElement('div');
    grupo.className = `shop-preview-grupo ${classe}`;
    const titulo = document.createElement('p');
    titulo.className = 'shop-preview-raridade';
    titulo.textContent = nome;
    const ul = document.createElement('ul');
    (c.premios || []).forEach((p) => {
      const li = document.createElement('li');
      li.className = avatar ? 'shop-premio shop-premio-avatar' : 'shop-premio';
      if (avatar) {
        const info = infoDoPremio(p);
        li.title = info.name;
        if (info.porConhecer) {
          li.className = 'shop-premio';
          li.textContent = info.name;
        } else li.appendChild(anigmaCriarMedia(p, 'shop-premio-img', info.name));
        if (info.animado) li.insertAdjacentHTML('beforeend', '<span class="shop-premio-gif">GIF</span>');
      }
      else {
        const s = document.createElement('span');
        s.textContent = (NAME_STYLES[p]?.name || p).replace(/^[^\p{L}]+/u, ''); // sem o emoji do início
        anigmaAplicarEstiloNome(s, p, s.textContent);
        li.appendChild(s);
      }
      if (tenho.has(p)) li.insertAdjacentHTML('beforeend', `${anigmaIcone('check')}<span class="sr-only"> (já tens)</span>`);
      ul.appendChild(li);
    });
    grupo.append(titulo, ul);
    return grupo;
  }));
}

// Depois de uma compra: junta o prémio à coleção e refaz as contagens
function juntarAColecao(coluna, premio) {
  if (!cosmeticos || !premio) return;
  const lista = Array.isArray(cosmeticos[coluna]) ? cosmeticos[coluna] : [];
  if (!lista.includes(premio)) cosmeticos[coluna] = [...lista, premio];
  atualizarListas.forEach((f) => f());
}

// ── COMPRA DIRETA: loja do dia, títulos e banners (11_loja_direta.sql) ──
// dados.valor = o que se ganha. «existe»: o site sabe desenhá-lo (senão o item não aparece).
const DIRETA = {
  titulo: { coluna: 'unlocked_titles', existe: () => true },
  banner: { coluna: 'unlocked_banners', existe: (v) => Object.hasOwn(BANNERS_LOJA, v) },
  estilo: { coluna: 'unlocked_name_styles', existe: (v) => Object.hasOwn(NAME_STYLES, v) },
};
let equipados = {}; // tipo → valor equipado (o banner só se sabe depois de equipar aqui)

function tenhoDireto(l) {
  const meus = cosmeticos?.[DIRETA[l.tipo].coluna];
  return Array.isArray(meus) && meus.some((x) => (x?.url ?? x) === l.dados.valor);
}

// Mostra a secção com um cartão por item; sem itens, fica escondida. Devolve a função que a refaz.
function montarDiretos(seccaoId, atalhoId, itens) {
  const visiveis = itens.filter((l) => l.dados?.valor && DIRETA[l.tipo].existe(l.dados.valor));
  const seccao = document.getElementById(seccaoId);
  seccao.hidden = document.getElementById(atalhoId).hidden = !visiveis.length;
  const desenhar = () => {
    seccao.querySelector('.shop-grid').replaceChildren(...visiveis.map(cartaoDireto));
    marcarSaldo();
  };
  desenhar();
  atualizarListas.push(desenhar);
  return desenhar;
}

function cartaoDireto(l) {
  const { valor, raridade } = l.dados;
  const card = document.createElement('article');
  card.className = `shop-card shop-item shop-item-${l.tipo}`;
  const media = document.createElement('div');
  media.className = 'shop-item-media';
  if (l.tipo === 'banner') {
    const img = anigmaCriarBanner(valor);
    img.loading = 'lazy';
    media.appendChild(img);
  } else {
    const amostra = document.createElement('span');
    amostra.textContent = l.tipo === 'titulo' ? valor : document.getElementById('shopDia').dataset.nome || 'O teu nome';
    if (l.tipo === 'estilo') anigmaAplicarEstiloNome(amostra, valor, amostra.textContent);
    else amostra.className = 'shop-item-etiqueta';
    media.appendChild(amostra);
  }

  const corpo = document.createElement('div');
  corpo.className = 'shop-item-body';
  // Num título, a amostra já é o nome: o cartão só diz de que anime é
  const nome = document.createElement('h3');
  nome.className = 'shop-card-title';
  nome.textContent = l.titulo || valor;
  if (l.tipo === 'titulo') nome.classList.add('sr-only');
  corpo.appendChild(nome);
  const [classe, texto] = RARIDADES[raridade] || ['', l.descricao];
  if (texto) {
    const nota = document.createElement('p');
    nota.className = `shop-item-nota ${classe}`;
    nota.textContent = texto;
    corpo.appendChild(nota);
  }

  const pe = document.createElement('div');
  pe.className = 'shop-card-foot';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.direto = l.item;
  if (tenhoDireto(l)) {
    const equipado = equipados[l.tipo] === valor;
    pe.innerHTML = `<span class="shop-tenho">${anigmaIcone('check')} Já tens</span>`;
    btn.className = 'btn btn-secondary btn-sm btn-buy';
    btn.textContent = equipado ? 'Equipado' : 'Equipar';
    btn.disabled = equipado;
    btn.addEventListener('click', () => equiparDireto(l, btn));
  } else {
    pe.innerHTML = '<span class="shop-price"><img class="shop-gem" src="/imagens/loja/diamante.svg" alt="" width="22" height="22"><span data-preco></span><span class="sr-only"> diamantes</span></span>';
    const preco = pe.querySelector('[data-preco]');
    preco.dataset.preco = l.item;
    preco.dataset.valor = String(l.preco);
    preco.textContent = l.preco.toLocaleString('pt-PT');
    btn.className = 'btn btn-primary btn-sm btn-buy';
    btn.textContent = 'Comprar';
    btn.addEventListener('click', () => comprarDireto(l, btn));
  }
  btn.setAttribute('aria-label', `${btn.textContent} ${l.titulo || valor}`);
  pe.appendChild(btn);
  corpo.appendChild(pe);
  card.append(media, corpo);
  return card;
}

// Os cartões são refeitos depois de comprar ou equipar: o foco volta ao mesmo item
function focarDireto(l) {
  document.querySelector(`[data-direto="${CSS.escape(l.item)}"]`)?.focus({ preventScroll: true });
}

async function comprarDireto(l, btn) {
  if (isPurchasing) return;
  isPurchasing = true;
  const texto = btn.innerHTML;
  btn.disabled = true;
  try {
    if (!(await _sessaoOuLogin())) return;
    if (!(await anigmaConfirm(`Comprar «${l.titulo || l.dados.valor}» por ${l.preco.toLocaleString('pt-PT')} 💎?`))) return;
    btn.textContent = 'A comprar...';
    const uid = await _contaDoPedido();
    const rpc = await anigmaRpc('anigma_comprar', { p_item: l.item });
    if (!rpc.ok) {
      await anigmaAlert(_msgErro(rpc.error));
      if (rpc.error?.code === 'AN009') await carregarLojaDia();
      return;
    }
    atualizarHeaderStats(rpc.data?.diamantes, null, uid);
    marcarSaldo(rpc.data?.diamantes);
    cosmeticos = cosmeticos || {};
    juntarAColecao(DIRETA[l.tipo].coluna, l.dados.valor);
    focarDireto(l);
  } catch (e) {
    console.error('Erro na compra:', e);
    await anigmaAlert('Erro: ' + _msgErro(e));
  } finally {
    _restaurar(btn, texto);
  }
}

async function equiparDireto(l, btn) {
  btn.disabled = true;
  const rpc = await anigmaRpc('anigma_equipar', { p_tipo: l.tipo, p_valor: l.dados.valor });
  if (!rpc.ok) {
    btn.disabled = false;
    await anigmaAlert('Não foi possível equipar: ' + _msgErro(rpc.error));
    return;
  }
  equipados[l.tipo] = l.dados.valor;
  atualizarListas.forEach((f) => f());
}

// Loja do dia: o servidor diz que estilos estão à venda hoje e quanto falta para mudarem
let estilosCatalogo = [];
let diaAcaba = 0;
let desenharDia = null;

async function montarLojaDia(cat) {
  estilosCatalogo = (cat?.loja || []).filter((l) => l.tipo === 'estilo');
  if (!estilosCatalogo.length) return; // catálogo sem o 11: não pede uma função que não existe
  document.getElementById('shopDia').dataset.nome = (await anigmaSessao().catch(() => null))?.profile?.username || '';
  await carregarLojaDia();
  setInterval(tempoLojaDia, 1000);
}

async function carregarLojaDia() {
  const rpc = await anigmaRpc('anigma_loja_dia', {});
  if (!rpc.ok) { console.warn('[Loja do dia]', rpc.error?.message); diaAcaba = Date.now() + 60000; return; }
  const itens = (rpc.data?.itens || []).map((id) => estilosCatalogo.find((l) => l.item === id)).filter(Boolean);
  diaAcaba = Date.now() + Math.max(1, Number(rpc.data?.segundos) || 0) * 1000;
  if (desenharDia) atualizarListas.splice(atualizarListas.indexOf(desenharDia), 1);
  desenharDia = montarDiretos('shopDia', 'shopCatDia', itens);
  tempoLojaDia();
}

function tempoLojaDia() {
  const falta = Math.ceil((diaAcaba - Date.now()) / 1000);
  if (falta <= 0) { diaAcaba = Infinity; carregarLojaDia(); return; }
  if (!Number.isFinite(falta)) return;
  const p = (n) => String(n).padStart(2, '0');
  document.getElementById('shopDiaTempo').textContent = `Muda em ${p(Math.floor(falta / 3600))}:${p(Math.floor(falta / 60) % 60)}:${p(falta % 60)}`;
}

// ── COMPRAR ITEM (caixas avatar / estilos de nome) ────────────
async function comprarItem(itemId, btnArg) {
  if (isPurchasing) return;
  isPurchasing = true; // antes de qualquer espera: um clique duplo comprava duas vezes
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';
  let comprado = false;

  try {
    if (btn) btn.disabled = true;
    if (!(await _sessaoOuLogin())) return;
    const preco = await _precoCatalogo(itemId);
    if (preco == null) return;
    const nome = btn?.closest('.shop-card')?.querySelector('.shop-card-title')?.textContent || 'esta caixa';
    if (!(await anigmaConfirm(`Abrir «${nome}» por ${preco.toLocaleString('pt-PT')} 💎?`))) return;
    if (btn) btn.textContent = 'A processar...';

    let novosDiamantes, avatarGanhoUrl = null, estiloGanhoId = null, overlayMessage = '', successMessage = 'Comprado!';

    const uid = await _contaDoPedido();
    const rpc = await anigmaRpc('anigma_comprar', { p_item: itemId });
    if (rpc.ok) {
      const r = rpc.data || {};
      novosDiamantes = r.diamantes;
      if (itemId.startsWith('caixa_avatar_')) avatarGanhoUrl = r.premio;
      else estiloGanhoId = r.premio;
      if (r.repetido) {
        successMessage = `Repetido! +${r.reembolso} 💎`;
        overlayMessage = `${estiloGanhoId ? 'Estilo Repetido' : 'Repetido'}! Reembolso: ${r.reembolso} 💎`;
      } else {
        successMessage = avatarGanhoUrl ? 'Novo Avatar!' : 'Novo Estilo!';
      }
    } else {
      await anigmaAlert(_msgErro(rpc.error));
      return;
    }

    if (btn) { btn.classList.add('is-success'); textoComMoedas(btn, successMessage); }
    atualizarHeaderStats(novosDiamantes, null, uid);
    marcarSaldo(novosDiamantes);
    juntarAColecao(avatarGanhoUrl ? 'unlocked_avatars' : 'unlocked_name_styles', avatarGanhoUrl || estiloGanhoId);

    if (avatarGanhoUrl) iniciarRoleta(avatarGanhoUrl, overlayMessage, btn);
    if (estiloGanhoId) mostrarAnimacaoEstilo(estiloGanhoId, overlayMessage, btn);

    comprado = true;
    setTimeout(() => _restaurar(btn, textoOriginal), 2000);

  } catch (e) {
    console.error('Erro na compra:', e);
    await anigmaAlert('Erro: ' + _msgErro(e));
  } finally {
    if (!comprado) _restaurar(btn, textoOriginal); // erro ou cancelamento: solta já
  }
}

// ── Janela do prémio (o mesmo padrão do modal do layout.js) ────
// Foco preso lá dentro; «Fechar» e Esc só depois de o prémio aparecer (revelar()), e no fim o
// foco volta ao botão da caixa.
function abrirJanelaPremio(cartao, voltarA) {
  const overlay = document.createElement('div');
  overlay.className = 'gacha-overlay';
  overlay.innerHTML = `<div class="gacha-container" role="dialog" aria-modal="true" aria-label="Prémio da caixa" tabindex="-1">${cartao}<button type="button" class="btn-close-reward" aria-describedby="gachaPremio" style="display:none;margin-top:20px;">Fechar</button></div>`;
  const janela = overlay.firstElementChild;
  const btnFechar = overlay.querySelector('.btn-close-reward');
  let revelado = false;
  const fechar = () => {
    document.removeEventListener('keydown', teclas, true);
    overlay.remove();
    voltarA?.focus({ preventScroll: true });
  };
  function teclas(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (revelado) fechar(); }
    else if (e.key === 'Tab') { e.preventDefault(); (revelado ? btnFechar : janela).focus(); } // só há um botão
  }
  btnFechar.addEventListener('click', fechar);
  document.addEventListener('keydown', teclas, true);
  document.body.appendChild(overlay);
  janela.focus({ preventScroll: true });
  const revelar = () => {
    revelado = true;
    btnFechar.style.display = 'inline-block';
    btnFechar.focus({ preventScroll: true });
  };
  return { overlay, revelar, fechar };
}

// ── Animação caixa avatar (roleta) ────────────────────────────
function iniciarRoleta(finalUrl, overlayMessage, voltarA) {
  const allAvatars = []; Object.values(AVATARES).forEach(list => allAvatars.push(...list));
  const { overlay, revelar } = abrirJanelaPremio(`<div class="gacha-card"><div class="gacha-media-wrap"></div><div class="gacha-info" id="gachaPremio"><div class="gacha-name">Sorteando...</div><div class="gacha-rarity">...</div></div></div>`, voltarA);
  const mediaWrap = overlay.querySelector('.gacha-media-wrap'), nameEl = overlay.querySelector('.gacha-name'), rarityEl = overlay.querySelector('.gacha-rarity');
  let steps = 0, speed = 50;
  // Sorteados à partida, para as imagens já terem chegado quando a roleta passar por elas
  const voltas = Array.from({ length: 29 }, () => allAvatars[Math.floor(Math.random() * allAvatars.length)]);
  function updateDisplay(url) {
    const info = infoDoPremio(url);
    // Sem imagem nem raridade: a imagem por omissão passava por prémio
    mediaWrap.style.display = rarityEl.style.display = info.porConhecer ? 'none' : '';
    if (!info.porConhecer) mediaWrap.replaceChildren(anigmaCriarMedia(url, 'gacha-img', info.name));
    nameEl.textContent = info.name; rarityEl.textContent = info.rarityLabel; rarityEl.style.color = info.rarityColor; rarityEl.style.borderColor = info.rarityColor;
    const card = overlay.querySelector('.gacha-card'); card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse');
  }
  function cycle() {
    steps++;
    if (steps >= 30) {
      updateDisplay(finalUrl); overlay.querySelector('.gacha-card').classList.add('finished');
      if (overlayMessage) { const d = document.createElement('div'); d.style.cssText = 'color:#ffd700;font-weight:800;margin-top:10px;font-size:0.9rem;'; textoComMoedas(d, overlayMessage); overlay.querySelector('.gacha-info').appendChild(d); }
      revelar(); return;
    }
    updateDisplay(voltas[steps - 1]);
    speed += steps > 22 ? 60 : 5; setTimeout(cycle, speed);
  }
  anigmaPreCarregar([...voltas, finalUrl]).then(cycle);
}

function mostrarAnimacaoEstilo(finalStyleId, overlayMessage, voltarA) {
  const allStyles = Object.values(NAME_STYLES).filter(s => s.rarity); // os do passe não têm raridade nem saem em caixas
  const { overlay, revelar, fechar } = abrirJanelaPremio(`<div class="gacha-card" style="padding:40px 20px;"><div class="name-style-preview" style="font-size:2.5rem;margin-bottom:20px;">Sorteando...</div><div class="gacha-info" id="gachaPremio"><div class="gacha-name">...</div><div class="gacha-rarity">...</div></div></div>`, voltarA);
  const previewEl = overlay.querySelector('.name-style-preview'), nameEl = overlay.querySelector('.gacha-name'), rarityEl = overlay.querySelector('.gacha-rarity');
  function getRarityColor(label) { for (const k in NAME_STYLE_RARITY_CONFIG) { if (NAME_STYLE_RARITY_CONFIG[k].label.toLowerCase() === label.toLowerCase()) return NAME_STYLE_RARITY_CONFIG[k].color; } return '#ccc'; }
  function updateDisplay(s) {
    previewEl.style.cssText = 'font-size:2.5rem;margin-bottom:20px;'; previewEl.className = 'name-style-preview';
    if (s.style) previewEl.style.cssText += s.style;
    if (s.className) previewEl.classList.add(...s.className.split(' ').filter(Boolean));
    previewEl.textContent = 'Anigma'; if (s.dataText) previewEl.setAttribute('data-text', 'Anigma');
    nameEl.textContent = s.name; rarityEl.textContent = s.rarity; rarityEl.style.color = getRarityColor(s.rarity); rarityEl.style.borderColor = getRarityColor(s.rarity);
    const card = overlay.querySelector('.gacha-card'); card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse');
  }
  let steps = 0, speed = 50;
  function cycle() {
    steps++;
    if (steps >= 30) {
      const fs = NAME_STYLES[finalStyleId]; if (!fs) { fechar(); return; }
      updateDisplay(fs); overlay.querySelector('.gacha-card').classList.add('finished');
      if (overlayMessage) { const d = document.createElement('div'); d.style.cssText = 'color:#ffd700;font-weight:800;margin-top:10px;font-size:0.9rem;'; textoComMoedas(d, overlayMessage); overlay.querySelector('.gacha-info').appendChild(d); }
      revelar(); return;
    }
    updateDisplay(allStyles[Math.floor(Math.random() * allStyles.length)]);
    speed += steps > 22 ? 60 : 5; setTimeout(cycle, speed);
  }
  cycle();
}

// ════════════════════════════════════════════════════════════
// BOOSTER XP DO SEASON PASS
// O multiplicador é aplicado no servidor, no XP dado por anigma_reclamar_jogo.
// ════════════════════════════════════════════════════════════
// Boosters do catálogo (tipo 'booster'; dados = { mult, horas })
let BOOSTERS = [];
async function carregarBoosters() {
  const cat = await anigmaCatalogo();
  BOOSTERS = (cat?.loja || []).filter((l) => l.tipo === 'booster').map((l) => ({
    item: l.item, mult: Number(l.dados?.mult) || 1, horas: Number(l.dados?.horas) || 0,
    custo: l.preco, titulo: l.titulo || l.item, desc: l.descricao || '',
  }));
  return BOOSTERS;
}

async function comprarBoosterXP(itemId, btnArg) {
  if (isPurchasing) return;
  const b = BOOSTERS.find(x => x.item === itemId);
  if (!b) return;
  isPurchasing = true; // antes de qualquer espera: um clique duplo abria duas confirmações
  const btn = _botao(btnArg);
  const textoOriginal = btn ? btn.innerHTML : '';
  let comprado = false;

  try {
    if (btn) btn.disabled = true;
    if (!(await _sessaoOuLogin())) return;
    if (!(await anigmaConfirm(`Ativar ${b.titulo} por ${b.horas}h por ${b.custo} 💎?\n(Se já tiveres um booster ativo, o tempo soma-se e fica o maior multiplicador.)`))) return;
    if (btn) btn.textContent = 'A ativar...';

    let novosDiamantes;
    const uid = await _contaDoPedido();
    const rpc = await anigmaRpc('anigma_comprar', { p_item: b.item });
    if (rpc.ok) {
      novosDiamantes = rpc.data?.diamantes;
      anigmaGuardarBooster(rpc.data?.multiplicador ?? b.mult, rpc.data?.expira);
    } else {
      await anigmaAlert(_msgErro(rpc.error));
      return;
    }

    atualizarHeaderStats(novosDiamantes, null, uid);
    marcarSaldo(novosDiamantes);
    atualizarEstadoBooster();
    if (btn) { btn.classList.add('is-success'); btn.textContent = 'Ativo!'; }
    comprado = true;
    setTimeout(() => _restaurar(btn, textoOriginal), 2500);
  } catch (e) {
    console.error(e);
    await anigmaAlert('Erro: ' + _msgErro(e));
  } finally {
    if (!comprado) _restaurar(btn, textoOriginal);
  }
}

function atualizarEstadoBooster() {
  const el = document.getElementById('boosterEstado');
  if (!el) return;
  const info = anigmaBoosterInfo();
  el.textContent = info.ativo ? `Booster ${info.multiplicador}× ativo · faltam ${info.restante}` : 'Multiplicam o XP do passe durante algumas horas. Nenhum booster ativo.';
  el.classList.toggle('is-active', !!info.ativo);
}

// Secção do booster criada aqui (o loja.html não tem de mudar)
async function montarSecaoBooster() {
  const caixas = document.getElementById('shopCaixas');
  if (!caixas || document.getElementById('shopBoosters')) return;
  await carregarBoosters();
  if (!BOOSTERS.length || document.getElementById('shopBoosters')) return;

  const sec = document.createElement('section');
  sec.className = 'shop-section';
  sec.id = 'shopBoosters';
  sec.setAttribute('aria-labelledby', 'shopBoostersTitulo');

  const header = document.createElement('div');
  header.className = 'shop-section-header section-head';
  const txt = document.createElement('div');
  const t = document.createElement('h2'); t.className = 'shop-section-title section-title'; t.id = 'shopBoostersTitulo'; t.textContent = 'Boosters de XP';
  const sub = document.createElement('p'); sub.className = 'shop-section-sub section-sub booster-estado'; sub.id = 'boosterEstado';
  txt.append(t, sub);
  header.append(txt);

  const grid = document.createElement('div');
  grid.className = 'shop-grid shop-grid-boosters';
  BOOSTERS.forEach(b => {
    const card = document.createElement('article');
    card.className = 'shop-card shop-booster';
    const ic = document.createElement('div'); ic.className = 'shop-booster-ico'; ic.setAttribute('aria-hidden', 'true');
    ic.innerHTML = `<img src="/imagens/loja/booster.svg" alt="" width="60" height="60"><span class="shop-booster-mult">${b.mult.toLocaleString('pt-PT')}×</span>`;
    const body = document.createElement('div'); body.className = 'shop-booster-body';
    const ti = document.createElement('h3'); ti.className = 'shop-card-title'; ti.textContent = b.titulo;
    const de = document.createElement('p'); de.className = 'shop-card-desc'; de.textContent = b.desc || `${b.mult}× XP durante ${b.horas} h`;
    const foot = document.createElement('div'); foot.className = 'shop-card-foot';
    const preco = document.createElement('span'); preco.className = 'shop-price';
    preco.innerHTML = '<img class="shop-gem" src="/imagens/loja/diamante.svg" alt="" width="22" height="22">';
    const valor = document.createElement('span'); valor.dataset.precoBooster = b.item; valor.dataset.valor = String(b.custo); valor.textContent = b.custo.toLocaleString('pt-PT');
    const sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = ' diamantes';
    preco.append(valor, sr);
    const bt = document.createElement('button'); bt.className = 'btn btn-primary btn-sm btn-buy'; bt.type = 'button';
    bt.textContent = 'Ativar';
    bt.addEventListener('click', () => comprarBoosterXP(b.item, bt));
    foot.append(preco, bt);
    body.append(ti, de, foot);
    card.append(ic, body);
    grid.appendChild(card);
  });

  sec.append(header, grid);
  caixas.insertAdjacentElement('afterend', sec);
  const cat = document.getElementById('shopCatBoosters');
  if (cat) cat.hidden = false;
  atualizarEstadoBooster();
  marcarSaldo();
}

document.addEventListener('DOMContentLoaded', montarSecaoBooster);
