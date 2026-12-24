// season-pass.js — ANIGMA Season Pass: UI da página do passe (season-pass.html).
// Época, preço do Premium e recompensas vêm do catálogo (anigmaCatalogo, 07_catalogo.sql);
// o que os jogos precisam está em js/features/season-pass-nucleo.js.

import { supabaseClient, anigmaSessao, anigmaCatalogo, anigmaRpc } from '../core/supabase.js';
import { anigmaEscape, anigmaCriarMedia } from '../core/util.js';
import { anigmaCriarBanner } from '../features/banners.js';
import { anigmaAplicarEstiloNome } from '../features/estilos-nome.js';
import { anigmaAplicarMoldura } from '../features/molduras.js';
import { nomeCosmetico, nomeTipo } from '../features/passe-cosmeticos.js';
import { anigmaAlert, anigmaConfirm, anigmaIcone } from '../ui/layout.js';
import { anigmaFalha } from '../ui/falha.js';
import { ANIGMA_SP_NIVEIS, ANIGMA_SP_XP_POR_NIVEL, anigmaSpNivel } from '../features/season-pass-nucleo.js';
import { textoComMoedas } from '../ui/moedas.js';
import { JOGOS, CAPAS } from '../jogos/jogos.js';
import { atualizarHeaderStats } from '../core/auth.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

// ── Config (preenchida no arranque por usarCatalogoSP) ──
const SP = {
  id: null,
  numero: null,
  name: '',
  end: null,
  levels: ANIGMA_SP_NIVEIS,
  xp_per_lv: ANIGMA_SP_XP_POR_NIVEL,
  price_gems: null,
  price_eur: null,
  premium_xp_bonus: 0.15,   // +15% XP para quem tem Premium (aplicado no servidor, anigma_sp_xp_dar)
};
// Fim da época = fim do dia indicado (UTC); sem época conta como terminada
const spTerminou = () => !SP.end || new Date() > new Date(SP.end + 'T23:59:59Z');

// ── Recompensas ───────────────────────────────────────
// Formato da UI: { lv, free: { d, itens: [{ type, val, name }] }, prem: { ... } }
let REWARDS = [];

function montarRecompensas(lista) {
  const R = [];
  for (let lv = 1; lv <= SP.levels; lv++) R.push({ lv, free: { d: 0, itens: [] }, prem: { d: 0, itens: [] } });
  for (const r of lista || []) {
    const linha = R[r.nivel - 1];
    if (!linha) continue;
    linha[r.premium ? 'prem' : 'free'] = { d: r.diamantes || 0, itens: r.cosmeticos || [] };
  }
  return R;
}

function usarCatalogoSP(cat) {
  const ep = cat.epoca;
  SP.id = ep.id; SP.numero = ep.numero; SP.name = ep.nome; SP.end = ep.fim;
  const premium = (cat.loja || []).find(l => l.item === 'sp_premium');
  SP.price_gems = premium?.preco ?? null;
  SP.price_eur = premium?.dados?.preco_eur ?? null;
  REWARDS = montarRecompensas(cat.sp_recompensas);
}

const spLv = anigmaSpNivel;
const spXpInLv = xp => (xp || 0) % SP.xp_per_lv;
const daysLeft = d => Math.max(0, Math.ceil((new Date(d + 'T23:59:59Z') - new Date()) / 86400000));

let G = { session: null, profile: null, isPrem: false, xp: 0, level: 1 };

const naPaginaSP = () => !!document.getElementById('spMain');

// ── Boot: dados da sessão partilhada (anigmaSessao, supabase.js) ──
document.addEventListener('DOMContentLoaded', async () => {
  if (!naPaginaSP()) return;
  const main = document.getElementById('spMain');
  const wall = document.getElementById('spGuestWall');
  // Até aqui o CSS mostrou o bloco provável (html.com-sessao); agora decide a sessão verdadeira
  const sessao = await anigmaSessao();
  G.session = sessao.session;
  // Sem sessão por falha de rede não é o mesmo que ser convidado
  const comSessao = !!sessao.session || sessao.falhou;
  wall.style.display = comSessao ? 'none' : 'flex';
  main.style.display = comSessao ? 'block' : 'none';
  if (!comSessao) return;
  const cat = sessao.falhou ? null : await anigmaCatalogo();
  // Sem os dados da conta mostrava-se nível 1, 0 diamantes e nada recebido (ou a página em branco)
  if (!cat?.epoca || !sessao.profile) {
    main.classList.remove('a-carregar');
    anigmaFalha(main, 'Não foi possível carregar o Season Pass');
    return;
  }
  usarCatalogoSP(cat);

  const sp = sessao.seasonPass;
  const p = {
    ...sessao.profile,
    ...sessao.cosmetics,
    diamantes: sessao.stats?.diamantes ?? 0,
    season_pass_xp: sp?.season_pass_xp ?? 0,
    season_pass_level: sp?.season_pass_level ?? 1,
    season_pass_premium: sp?.season_pass_premium ?? false,
    season_claimed_rewards: sp?.season_claimed_rewards ?? [],
  };

  G.profile = p;
  G.isPrem = p.season_pass_premium;
  G.xp = p.season_pass_xp;
  G.level = spLv(G.xp);

  renderHero(); renderPremium(); renderProgress(); renderLevels(); initDrag(); renderMissoes(cat.sp_xp || {});
  main.classList.remove('a-carregar');
});

// ── Cabeçalho ─────────────────────────────────────────
function renderHero() {
  setText('spHeroSeason', `Época ${SP.numero} · ${SP.name}`);
  const dias = daysLeft(SP.end);
  setText('spDaysLeft', spTerminou() ? 'Época terminada' : dias === 1 ? 'Termina hoje ou amanhã' : `Termina em ${dias} dias`);
  const badge = document.getElementById('spPremBadge');
  badge.className = G.isPrem ? 'badge badge-gold' : 'badge';
  badge.innerHTML = G.isPrem ? `${anigmaIcone('crown')} Premium ativo` : 'Plano gratuito';
}

function renderProgress() {
  const maximo = G.level >= SP.levels;
  const xp = maximo ? SP.xp_per_lv : spXpInLv(G.xp);
  setText('spHeroLv', G.level);
  setText('spProgXp', maximo ? 'Nível máximo' : `${xp} / ${SP.xp_per_lv} XP`);
  document.getElementById('spBarInner').style.width = Math.round((xp / SP.xp_per_lv) * 100) + '%';
  document.getElementById('spBar').setAttribute('aria-valuenow', String(xp));
}

// ── Premium ───────────────────────────────────────────
// As vantagens são contadas das recompensas do catálogo, para nunca prometerem o que não está lá
function renderPremium() {
  const el = document.getElementById('spBuySection');
  const diamantes = REWARDS.reduce((s, r) => s + r.prem.d, 0);
  const itens = REWARDS.flatMap(r => r.prem.itens);
  const molduras = itens.filter(c => c.type === 'frame').length;
  const vantagens = [
    `${diamantes.toLocaleString('pt-PT')} diamantes ao longo dos ${SP.levels} níveis`,
    `${itens.length} cosméticos exclusivos, ${molduras} deles molduras de avatar`,
    `+${Math.round(SP.premium_xp_bonus * 100)}% de XP em todos os jogos`,
  ];
  const euros = SP.price_eur != null ? Number(SP.price_eur).toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' }) : null;
  const compra = G.isPrem || spTerminou() || SP.price_gems == null
    ? `<span class="badge badge-gold">${G.isPrem ? `${anigmaIcone('check')} Ativo nesta época` : 'Já não está à venda'}</span>`
    : `<span class="sp-premium-preco"><img src="/imagens/loja/diamante.svg" alt="" width="26" height="26">${SP.price_gems.toLocaleString('pt-PT')}<span class="sr-only"> diamantes</span></span>
       <button type="button" class="btn btn-primary" data-sp-acao="comprar-gemas">Comprar Premium</button>
       ${euros ? `<span class="sp-premium-nota">O pagamento em euros (${euros}) ainda não está disponível.</span>` : ''}`;
  el.innerHTML = `
    <div>
      <h2 class="sp-premium-title">${G.isPrem ? 'Tens o Passe Premium' : 'Passe Premium'}</h2>
      <p class="sp-premium-desc">${G.isPrem ? 'As recompensas douradas de cada nível são tuas. Não te esqueças de as receber.' : 'Desbloqueia a recompensa dourada de cada nível, incluindo os que já passaste.'}</p>
      <div class="sp-premium-compra">${compra}</div>
    </div>
    <img class="sp-premium-arte" src="/imagens/loja/premium.svg" alt="" width="176" height="176">
    <ul class="sp-premium-lista">${vantagens.map(v => `<li>${anigmaIcone('check')} ${v}</li>`).join('')}</ul>`;
}

// ── Recompensas ───────────────────────────────────────
const temAlgo = rew => rew.itens.length > 0 || rew.d > 0;
const recebidas = () => (Array.isArray(G.profile?.season_claimed_rewards) ? G.profile.season_claimed_rewards : []);

function renderLevels() {
  const scroll = document.getElementById('spLevelsScroll');
  // 1.ª vez: abre com o nível atual à vista; depois fica onde o jogador estava
  const primeira = !scroll.querySelector('.sp-levels-inner');
  const antes = scroll.scrollLeft;
  const claimed = recebidas();

  const pendentes = REWARDS.filter(r => G.level >= r.lv).reduce((n, r) => n
    + (temAlgo(r.free) && !claimed.includes(`f${r.lv}`) ? 1 : 0)
    + (G.isPrem && temAlgo(r.prem) && !claimed.includes(`p${r.lv}`) ? 1 : 0), 0);
  const btnTudo = document.getElementById('spBtnReceberTudo');
  btnTudo.hidden = !pendentes || spTerminou();
  btnTudo.disabled = false;
  btnTudo.textContent = `Receber tudo (${pendentes})`;

  const inner = document.createElement('div');
  inner.className = 'sp-levels-inner';
  REWARDS.forEach(r => {
    const unlocked = G.level >= r.lv;
    const current = G.level === r.lv;
    const cell = document.createElement('div');
    cell.className = `sp-level-cell${unlocked ? ' unlocked' : ''}${current ? ' current' : ''}`;
    cell.setAttribute('role', 'group');
    cell.setAttribute('aria-label', `Nível ${r.lv}${current ? ' (atual)' : ''}`);
    cell.innerHTML = `
      <div class="sp-cartao">
        <h3 class="sp-cartao-nivel">Nível ${r.lv}</h3>
        ${cartaoRecompensa(r.free, r.lv, false, unlocked, claimed.includes(`f${r.lv}`))}
        ${cartaoRecompensa(r.prem, r.lv, true, unlocked, claimed.includes(`p${r.lv}`))}
      </div>
      <div class="sp-ponto" aria-hidden="true"><span>${unlocked ? anigmaIcone('check') : ''}</span></div>`;
    cell.querySelectorAll('.sp-rew-arte').forEach(el => desenharArte(el, el.closest('.sp-rew-prem') ? r.prem : r.free));
    inner.appendChild(cell);
  });
  scroll.replaceChildren(inner);
  const atras = scroll.clientWidth < 700 ? 2 : 3; // no telemóvel só cabem 2 cartões: o atual fica em 2.º
  scroll.scrollLeft = primeira ? inner.children[Math.max(0, G.level - atras)].offsetLeft : antes;
  marcarSetas();
}

// Ordem em que se mostram vários itens: o banner é o prémio maior e vem primeiro; os títulos ocupam a
// linha toda e vão para o fim
const PESO = { banner: -1, title: 1 };
const porDestaque = itens => [...itens].sort((a, b) => (PESO[a.type] || 0) - (PESO[b.type] || 0));

function cartaoRecompensa(rew, lv, isPrem, unlocked, claimed) {
  const plano = `<span class="sp-rew-plano">${isPrem ? 'Premium' : 'Grátis'}</span>`;
  const classe = `sp-rew${isPrem ? ' sp-rew-prem' : ''}${claimed ? ' claimed' : ''}`;
  if (!temAlgo(rew)) return `<div class="${classe}">${plano}<span class="sp-rew-vazio">Sem recompensa</span></div>`;

  const itens = porDestaque(rew.itens);
  const comBanner = itens.length > 1 && itens[0].type === 'banner';
  const nome = itens.length ? itens.map(nomeCosmetico).join(', ') : `${rew.d} diamantes`;
  // Um item: nome e tipo (o título já se lê no desenho). Vários: só os tipos, que o cartão é estreito;
  // se houver um banner, também o nome dele
  const legenda = !itens.length ? `<span class="sp-rew-nome">${rew.d} diamantes</span>`
    : comBanner ? `<span class="sp-rew-nome">${anigmaEscape(nomeCosmetico(itens[0]))}</span><span class="sp-rew-extra">${anigmaEscape(itens.map(c => nomeTipo(c.type)).join(' + '))}</span>`
    : itens.length > 1 ? `<span class="sp-rew-nome">${anigmaEscape(itens.map(c => nomeTipo(c.type)).join(' + '))}</span>`
    : itens[0].type === 'title' ? '<span class="sp-rew-nome">Título</span>'
    : `<span class="sp-rew-nome">${anigmaEscape(nome)}</span><span class="sp-rew-extra">${anigmaEscape(nomeTipo(itens[0].type))}</span>`;

  let pe;
  if (claimed) pe = `<span class="sp-estado sp-estado-feito">${anigmaIcone('check')}<span class="sr-only">Recebido</span></span>`;
  else if (!unlocked) pe = `<span class="sp-estado sp-estado-fechado">${anigmaIcone('lock')}<span class="sr-only">Bloqueado</span></span>`;
  else if (isPrem && !G.isPrem) pe = `<button type="button" class="sp-estado sp-estado-fechado" style="border:0;background:none" data-sp-acao="ir-compra" title="Precisas do Premium" aria-label="Precisas do Premium para receber">${anigmaIcone('lock')}</button>`;
  else pe = `<button type="button" class="sp-rew-btn" data-sp-receber="${isPrem ? 'p' : 'f'}${lv}" data-lv="${lv}" aria-label="Receber ${anigmaEscape(nome)}">Receber</button>`;

  return `<div class="${classe}">${plano}
    <div class="sp-rew-arte"></div>
    ${legenda}
    ${itens.length && rew.d ? `<span class="sp-rew-extra">+ ${rew.d} diamantes</span>` : ''}
    <div class="sp-rew-pe">${pe}</div></div>`;
}

// O item verdadeiro, tal como vai ficar no perfil. Texto e URLs entram por DOM, nunca por innerHTML.
function desenharArte(el, rew) {
  if (!rew.itens.length) { el.appendChild(imagemDiamantes(rew.d)); return; }
  el.classList.toggle('sp-arte-varias', rew.itens.length > 1);
  el.append(...porDestaque(rew.itens).map(desenharItem));
}

function imagem(src) {
  const img = document.createElement('img');
  img.src = src; img.alt = ''; img.className = 'sp-arte-img'; img.draggable = false;
  return img;
}

// Quanto maior a recompensa, maior o monte. É só o desenho: a quantidade está escrita por baixo
function imagemDiamantes(n) {
  const img = imagem(`/imagens/loja/${n < 25 ? 'diamante' : n < 60 ? 'diamantes-alguns' : 'diamantes-monte'}.svg`);
  img.classList.add('sp-arte-diamantes');
  return img;
}

function desenharItem(c) {
  if (c.type === 'avatar' || c.type === 'frame') {
    // A moldura mostra-se à volta do avatar do próprio jogador
    const av = anigmaCriarMedia(c.type === 'avatar' ? c.val : G.profile.avatar_url, 'sp-arte-avatar', '');
    av.draggable = false;
    if (c.type === 'avatar') return av;
    const base = anigmaAplicarMoldura(av, c.val);
    base.classList.add('sp-arte-moldura');
    return base;
  }
  if (c.type === 'banner') {
    const banner = anigmaCriarBanner(c.val);
    if (!banner) return imagem('/imagens/passe/banner.svg'); // banner animado das épocas antigas
    banner.className = 'sp-arte-banner'; banner.draggable = false;
    return banner;
  }
  const texto = document.createElement('span');
  if (c.type === 'title') { texto.className = 'sp-arte-titulo'; texto.textContent = c.val; return texto; }
  texto.textContent = G.profile.username || 'Anigma';
  anigmaAplicarEstiloNome(texto, c.val, texto.textContent);
  const placa = document.createElement('span');
  placa.className = 'sp-arte-estilo';
  placa.appendChild(texto);
  return placa;
}

function marcarSetas() {
  const el = document.getElementById('spLevelsScroll');
  document.querySelector('.sp-seta-ant').disabled = el.scrollLeft < 8;
  document.querySelector('.sp-seta-seg').disabled = el.scrollLeft + el.clientWidth > el.scrollWidth - 8;
}

// ── Missões de hoje ───────────────────────────────────
// Não há missões no servidor: são os jogos do dia, que é de onde vem o XP. O estado lê-se de
// game_claims (só o servidor escreve lá; dia UTC) e o valor de cada fonte vem de catalogo_sp_xp.
async function renderMissoes(xp) {
  const v = f => Number(xp[f]) || 0;
  const { data, error } = await supabaseClient.from('game_claims').select('jogo,pontos,tentativas,ganhou')
    .eq('user_id', G.profile.id).eq('dia', new Date().toISOString().slice(0, 10));
  if (error) console.warn('[missões]', error.message);
  const hoje = Object.fromEntries((data || []).map(c => [c.jogo, c]));
  const jogos = Object.values(JOGOS);

  const missoes = jogos.map(j => {
    const c = hoje[j.sufixo];
    const tent = Number(c?.tentativas) || 0;
    const base = !c ? v('jogar') + v('primeira_tent')
      : v('jogar') + (!c.ganhou ? 0 : tent === 1 ? v('primeira_tent') : tent <= 3 ? v('acertar_top3') : v('acertar'));
    return {
      feito: !!c,
      media: `<img class="sp-missao-img" src="${CAPAS}${j.capa}" alt="" width="128" height="80" loading="lazy">`,
      nome: `Descobre o personagem de ${j.nome}`,
      texto: !c ? 'Quanto menos tentativas, mais XP.' : c.ganhou && tent ? `Acertaste à ${tent}.ª tentativa.` : 'Jogo de hoje terminado.',
      xp: !c ? `até ${base} XP` : tent ? `${base} XP` : '',
      acao: `<a class="btn btn-secondary btn-sm" href="/jogos/${j.pagina}" aria-label="Jogar ${j.nome}">Jogar</a>`,
    };
  });
  const jogou = missoes.some(m => m.feito);
  missoes.push({
    feito: jogou,
    media: `<span class="sp-missao-img sp-missao-ico">${anigmaIcone('flame')}</span>`,
    nome: 'Mantém o teu streak',
    texto: jogou ? 'O dia de hoje já conta.' : 'Termina pelo menos um jogo hoje.',
    xp: `${v('streak')} XP`,
    acao: '',
  });

  document.getElementById('spMissoesLista').innerHTML = missoes.map(m => `<li class="sp-missao">${m.media}
    <div class="sp-missao-txt"><h3>${m.nome}</h3><p>${m.texto}</p></div>
    <span class="sp-missao-xp">${m.xp}</span>
    <div class="sp-missao-fim">${m.feito ? `<span class="sp-estado sp-estado-feito">${anigmaIcone('check')}<span class="sr-only">Feita</span></span>` : m.acao}</div></li>`).join('');

  const conta = document.getElementById('spMissoesConta');
  conta.hidden = !!error;
  conta.textContent = `${missoes.filter(m => m.feito).length}/${missoes.length}`;
  const total = Number(hoje.sp_xp?.pontos) || 0;
  setText('spXpHoje', error ? '--' : total);
  document.getElementById('spXpHojeBarra').style.width = Math.min(100, Math.round((total / SP_XP_DIA) * 100)) + '%';
  document.getElementById('spXpTabela').innerHTML = [
    ['Terminar o jogo', 'jogar'], ['Acertar', 'acertar'], ['Acertar em 2 ou 3 tentativas', 'acertar_top3'],
    ['Acertar à primeira', 'primeira_tent'],
  ].map(([t, f]) => `<div><dt>${t}</dt><dd>+${v(f)} XP</dd></div>`).join('');
}
const SP_XP_DIA = 600; // teto diário (anigma_sp_xp_dar, 07_catalogo.sql)

function mudarSeparador(nome) {
  for (const [id, painel] of [['Recompensas', 'recompensas'], ['Missoes', 'missoes']]) {
    const ativo = painel === nome;
    const tab = document.getElementById(`spTab${id}`);
    tab.classList.toggle('active', ativo);
    tab.setAttribute('aria-selected', String(ativo));
    document.getElementById(`spPainel${id}`).hidden = !ativo;
  }
}

// ── Receber ───────────────────────────────────────────
// Diamantes e cosméticos: pelo RPC anigma_sp_receber (calculados e gravados no servidor).
async function _spCreditar(chaves) {
  const rpc = await anigmaRpc('anigma_sp_receber', { p_chaves: chaves });
  if (rpc.ok) {
    const d = rpc.data || {};
    return { ok: true, aceites: Array.isArray(d.aceites) ? d.aceites : [], diamantes: d.diamantes, ganhos: d.diamantes_ganhos || 0 };
  }
  return { ok: false, error: rpc.error };
}

function _spRecompensa(chave) {
  const lv = parseInt(chave.slice(1), 10);
  const r = REWARDS.find(x => x.lv === lv);
  return chave[0] === 'p' ? r?.prem : r?.free;
}

let _spAReceber = false;

// A conta que vai fazer o pedido: lê-se antes dele, porque outro separador pode entretanto trocá-la
const _contaDoPedido = async () => (await supabaseClient.auth.getSession()).data.session?.user?.id;

async function receber(key) {
  if (!G.session || !G.profile || _spAReceber) return;
  if (spTerminou()) { await anigmaAlert('A época já terminou: as recompensas já não podem ser recebidas.'); return; }
  const claimed = Array.isArray(G.profile.season_claimed_rewards) ? [...G.profile.season_claimed_rewards] : [];
  if (claimed.includes(key)) return;
  const rew = _spRecompensa(key);
  if (!rew) return;

  _spAReceber = true;
  try {
    const uid = await _contaDoPedido();
    const cred = await _spCreditar([key]);
    if (!cred.ok) { await anigmaAlert('Não foi possível receber: ' + (cred.error?.message || 'erro')); return; }
    if (!cred.aceites.includes(key)) { await anigmaAlert('Esta recompensa ainda não está disponível.'); return; }

    claimed.push(key);
    // O servidor já gravou diamantes e cosméticos: aqui só se atualiza a cópia local
    rew.itens.forEach(processarCosmetico);
    G.profile.diamantes = cred.diamantes ?? G.profile.diamantes;

    G.profile.season_claimed_rewards = claimed;
    atualizarHeaderStats(G.profile.diamantes, null, uid);
    mostrarToast(rew);
    const tinhaFoco = document.getElementById('spLevelsScroll').contains(document.activeElement);
    renderLevels();
    if (tinhaFoco) focarDepoisDeReceber(parseInt(key.slice(1), 10));
  } finally {
    _spAReceber = false;
  }
}

// Ao redesenhar, o botão «Receber» desaparece: o foco passa ao seguinte, senão ao cartão do nível
function focarDepoisDeReceber(lv) {
  const scroll = document.getElementById('spLevelsScroll');
  let alvo = [...scroll.querySelectorAll('[data-sp-receber]')].find((b) => Number(b.dataset.lv) >= lv);
  if (!alvo) {
    alvo = scroll.querySelectorAll('.sp-level-cell')[lv - 1];
    alvo.tabIndex = -1;
  }
  alvo.focus({ preventScroll: true });
  alvo.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// Atualiza a cópia local de G.profile com um cosmético recebido (o servidor já o gravou)
function processarCosmetico(special) {
  const profile = G.profile;
  const juntar = (campo, valor) => {
    const arr = Array.isArray(profile[campo]) ? [...profile[campo]] : [];
    if (!arr.includes(valor)) arr.push(valor);
    profile[campo] = arr;
  };
  if (special.type === 'title') juntar('unlocked_titles', special.val);
  else if (special.type === 'style') juntar('unlocked_name_styles', special.val);
  else if (special.type === 'frame') juntar('unlocked_frames', special.val);
  else if (special.type === 'avatar') juntar('unlocked_avatars', special.val);
  else if (special.type === 'banner') {
    const arr = Array.isArray(profile.unlocked_banners) ? [...profile.unlocked_banners] : [];
    if (!arr.find(b => (b && b.url) === special.val)) arr.push({ url: special.val, name: nomeCosmetico(special) });
    profile.unlocked_banners = arr;
  }
}

function _spToast(icon, title, sub, ms) {
  document.querySelectorAll('.sp-toast').forEach(t => t.remove());
  const t = document.createElement('div');
  t.className = 'sp-toast';
  t.setAttribute('role', 'status');
  [['sp-toast-icon', icon], ['sp-toast-title', title], ['sp-toast-sub', sub]].forEach(([cls, txt]) => {
    const d = document.createElement('div'); d.className = cls; textoComMoedas(d, txt); t.appendChild(d);
  });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), ms || 3200);
}

function mostrarToast(rew) {
  const icons = { avatar: '🖼️', title: '🏷️', style: '✨', frame: '🪟', banner: '🎴' };
  let icon = '💎', title = 'Recompensa Recebida!', sub = '';
  const [item, ...outros] = porDestaque(rew.itens);
  if (item) {
    icon = icons[item.type] || '🎁';
    title = nomeCosmetico(item);
    sub = [nomeTipo(item.type), ...outros.map(nomeCosmetico), rew.d ? `${rew.d} 💎` : ''].filter(Boolean).join(' + ') + '. Equipa no teu perfil.';
  } else if (rew.d) { icon = '💎'; title = `+${rew.d} Diamantes!`; sub = 'Adicionados à tua conta'; }
  _spToast(icon, title, sub, 3200);
}

// ── Receber Tudo ──────────────────────────────────────
async function receberTudo() {
  if (!G.session || !G.profile || _spAReceber) return;
  if (spTerminou()) { await anigmaAlert('A época já terminou: as recompensas já não podem ser recebidas.'); return; }
  const btn = document.getElementById('spBtnReceberTudo');
  if (btn) { btn.disabled = true; btn.textContent = 'A receber...'; }

  _spAReceber = true;
  try {
    const claimed = Array.isArray(G.profile.season_claimed_rewards) ? [...G.profile.season_claimed_rewards] : [];
    const candidatas = [];
    for (const r of REWARDS) {
      if (G.level < r.lv) continue;
      if (!claimed.includes(`f${r.lv}`)) candidatas.push(`f${r.lv}`);
      if (G.isPrem && !claimed.includes(`p${r.lv}`)) candidatas.push(`p${r.lv}`);
    }
    if (!candidatas.length) { renderLevels(); return; }

    const uid = await _contaDoPedido();
    const cred = await _spCreditar(candidatas);
    if (!cred.ok) {
      await anigmaAlert('Não foi possível receber: ' + (cred.error?.message || 'erro'));
      if (btn) { btn.disabled = false; renderLevels(); }
      return;
    }

    const itens = [];
    cred.aceites.forEach(chave => {
      const rew = _spRecompensa(chave);
      if (!rew) return;
      rew.itens.forEach(c => { processarCosmetico(c); itens.push(nomeCosmetico(c)); });
    });
    const novasClaimed = [...claimed, ...cred.aceites];
    const totalDiamantes = cred.ganhos;
    G.profile.diamantes = cred.diamantes ?? G.profile.diamantes;

    G.profile.season_claimed_rewards = novasClaimed;
    atualizarHeaderStats(G.profile.diamantes, null, uid);
    if (totalDiamantes > 0) animarDiamantes(totalDiamantes);

    const toastSub = itens.length > 0
      ? `+${totalDiamantes} 💎 · ${itens.slice(0, 2).join(' · ')}${itens.length > 2 ? ` +${itens.length - 2} mais` : ''}`
      : `+${totalDiamantes} 💎 adicionados`;
    _spToast('🎁', 'Tudo Recebido!', toastSub, 3500);
    renderLevels();
  } finally {
    _spAReceber = false;
  }
}


// ── Animação diamantes ────────────────────────────────
function animarDiamantes(total) {
  const count = Math.min(18, Math.max(6, Math.floor(total / 20)));
  for (let i = 0; i < count; i++) {
    setTimeout(() => {
      const d = document.createElement('div');
      textoComMoedas(d, '💎');
      d.style.cssText = `position:fixed;left:${20 + Math.random() * 60}vw;bottom:${10 + Math.random() * 20}vh;font-size:${1.2 + Math.random() * 1.2}rem;z-index:99999;pointer-events:none;animation:diamUp ${1.2 + Math.random() * 0.8}s ease-out forwards;`;
      document.body.appendChild(d);
      setTimeout(() => d.remove(), 2200);
    }, i * 80);
  }
  if (!document.getElementById('diamCss')) {
    const s = document.createElement('style');
    s.id = 'diamCss';
    s.textContent = `@keyframes diamUp { 0%{transform:translateY(0) scale(1) rotate(0deg);opacity:1;} 60%{opacity:1;} 100%{transform:translateY(-60vh) scale(0.4) rotate(180deg);opacity:0;} }`;
    document.head.appendChild(s);
  }
  const hd = document.getElementById('headerDiamantes');
  if (hd && G.profile?.diamantes) {
    const start = G.profile.diamantes - total, end = G.profile.diamantes;
    let cur = start; const step = Math.ceil((end - start) / 30);
    const iv = setInterval(() => { cur = Math.min(cur + step, end); hd.textContent = cur; if (cur >= end) clearInterval(iv); }, 40);
  }
}

// ── Botões gerados (delegação: os cartões e as células são redesenhados) ──
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-sp-acao], [data-sp-receber]');
  if (!b || !document.getElementById('spMain')?.contains(b)) return;
  if (b.dataset.spReceber) {
    const chave = b.dataset.spReceber;
    receber(chave);
  } else if (b.dataset.spAcao === 'comprar-gemas') comprarPremGemas();
  else if (b.dataset.spAcao === 'ir-compra') irParaCompra();
});

// Separadores, «Receber tudo» e setas do trilho (cada seta avança todos os cartões à vista)
document.querySelectorAll('[data-sp-tab]').forEach(b => b.addEventListener('click', () => mudarSeparador(b.dataset.spTab)));
document.getElementById('spBtnReceberTudo').addEventListener('click', receberTudo);
document.getElementById('spLevelsScroll').addEventListener('scroll', marcarSetas, { passive: true });
document.querySelectorAll('[data-sp-scroll]').forEach(b => b.addEventListener('click', () => {
  const el = document.getElementById('spLevelsScroll');
  const reduzir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollBy({ left: Number(b.dataset.spScroll) * el.clientWidth, behavior: reduzir ? 'auto' : 'smooth' });
}));

// ── Comprar Premium ───────────────────────────────────
// Pagamento em euros ainda não existe: o botão mostra «Em breve» e nada é ativado.

function irParaCompra() {
  document.getElementById('spBuySection')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

let _spAComprar = false;
async function comprarPremGemas() {
  if (_spAComprar || G.isPrem) return; // já comprado: a página ainda vai recarregar
  _spAComprar = true; // antes de qualquer espera: um clique duplo abria duas confirmações
  try {
    if (!G.session) { await anigmaAlert('Precisas de fazer login.'); return; }
    if (spTerminou()) { await anigmaAlert('A época já terminou: o Premium desta época já não está à venda.'); return; }
    const custo = SP.price_gems, atual = G.profile?.diamantes || 0;
    if (atual < custo) { await anigmaAlert(`Precisas de ${custo.toLocaleString()} 💎.\nTens ${atual.toLocaleString()} 💎.`); return; }
    const ok = await anigmaConfirm(`Comprar Premium por ${custo.toLocaleString()} 💎?\nFicarás com ${(atual - custo).toLocaleString()} 💎.`);
    if (!ok) return;

    const uid = await _contaDoPedido();
    const rpc = await anigmaRpc('anigma_comprar', { p_item: 'sp_premium' });
    if (rpc.ok) {
      G.profile.diamantes = rpc.data?.diamantes ?? (atual - custo);
      atualizarHeaderStats(G.profile.diamantes, null, uid);
      mostrarPremAtivado();
      return;
    }
    await anigmaAlert('Erro: ' + (rpc.error?.message || 'erro'));
  } finally {
    _spAComprar = false;
  }
}

function mostrarPremAtivado() {
  G.isPrem = true;
  _spToast('⭐', 'PREMIUM ATIVADO!', 'Todas as recompensas premium disponíveis', 2800);
  setTimeout(() => location.reload(), 2800);
}


// ── Drag scroll ───────────────────────────────────────
function initDrag() {
  const el = document.getElementById('spLevelsScroll');
  if (!el) return;
  let dragging = false, startX = 0, scrollL = 0;
  el.onmousedown = e => { dragging = true; startX = e.pageX - el.offsetLeft; scrollL = el.scrollLeft; el.style.scrollBehavior = 'auto'; };
  el.onmouseleave = el.onmouseup = () => dragging = false;
  el.onmousemove = e => { if (!dragging) return; e.preventDefault(); el.scrollLeft = scrollL - (e.pageX - el.offsetLeft - startX) * 1.5; };
}

function setText(id, val) { const e = document.getElementById(id); if (e) e.textContent = val; }

// O spRegistarXp (usado pelos jogos) está em js/features/season-pass-nucleo.js.
