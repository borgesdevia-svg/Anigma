// auth.js — header (botão de perfil, pontos e diamantes), guarda das páginas privadas,
// recompensas pendentes de convidado e streak diário. O botão da conta e os valores já podem ter
// sido desenhados antes da pintura, a partir da cache (pre-pintura.js): aqui confirmam-se.
// A fórmula de nível está em nivel.js.

import { supabaseClient, anigmaSessao, anigmaRpc } from './supabase.js';
import { anigmaAvatarUrl } from './util.js';
import { guardarConta, atualizarConta, limparConta } from './conta-cache.js';
import { anigmaIcone, anigmaToast } from '../ui/layout.js';
import { textoComMoedas } from '../ui/moedas.js';
import { criarBotaoConta } from '../ui/pre-pintura.js';
import { NAME_STYLES } from '../features/estilos-nome.js';
import { molduraValida } from '../features/passe-cosmeticos.js';
import { CHAVE_PENDENTES, lerPendentes, desfechoPendentes, saldoDoCabecalho, uidGuardado } from '../jogos/progresso.js';
import { CHAVE_CONTA, CHAVE_SESSAO } from './config.js';

// Caminhos absolutos: o site é servido na raiz do domínio
const anigmaPrefixo = () => '/';

// Avisa quem já desenhou a conta (o perfil) de que o bónus diário mudou o streak e os diamantes
export const EVENTO_BONUS = 'anigma:bonus-diario';

// A conta com sessão neste browser agora (null: não se sabe)
function uidAtual() {
  try { return uidGuardado(localStorage.getItem(CHAVE_SESSAO)); } catch (e) { return null; }
}

// uid: a conta que fez o pedido. Se entretanto entrou outra, os números não são dela.
export function atualizarHeaderStats(diamantes, pontos, uid) {
  const atual = uidAtual();
  if (uid && atual && uid !== atual) return;
  const dono = uid || atual;
  const hPontos = document.getElementById('headerPontos');
  const hDiamantes = document.getElementById('headerDiamantes');
  const hStats = document.getElementById('headerStats');
  if (hStats) hStats.style.display = 'flex';
  if (hPontos && pontos !== null && pontos !== undefined) hPontos.textContent = Math.max(0, Number(pontos) || 0);
  if (hDiamantes && diamantes !== null && diamantes !== undefined) hDiamantes.textContent = Number(diamantes) || 0;
  atualizarConta({ pontos, diamantes }); // a página seguinte abre já com estes valores
  // e a cópia partilhada da sessão: é dela que o cabeçalho se redesenha ao voltar ao separador
  anigmaSessao().then(({ session, stats }) => {
    if (!stats || (dono && session?.user?.id !== dono)) return;
    if (pontos !== null && pontos !== undefined) stats.pontos_totais = pontos;
    if (diamantes !== null && diamantes !== undefined) stats.diamantes = diamantes;
  });
}

function contaGuardada() {
  try { return JSON.parse(localStorage.getItem(CHAVE_CONTA) || 'null'); } catch (e) { return null; }
}

// Pontos e diamantes do que se leu da conta. Numa leitura falhada só se desenha: nada vai para a cache.
function mostrarSaldo(uid, stats, falhou) {
  const saldo = saldoDoCabecalho({ stats, falhou, conta: contaGuardada(), uid });
  if (saldo.gravar) { atualizarHeaderStats(saldo.diamantes, saldo.pontos, uid); return; }
  const hStats = document.getElementById('headerStats');
  const hPontos = document.getElementById('headerPontos');
  const hDiamantes = document.getElementById('headerDiamantes');
  if (hStats) hStats.style.display = 'flex';
  if (hPontos) hPontos.textContent = saldo.pontos;
  if (hDiamantes) hDiamantes.textContent = saldo.diamantes;
}

// A subida de nível e o bónus (10 💎 por nível) são do servidor (anigma_reclamar_jogo);
// o cliente só mostra o modal com o que o servidor devolveu.
// Teclado como na janela do layout.js: foco preso, Esc fecha e o foco volta para onde estava.
let _largarLevelUp = null; // tira a janela aberta e devolve quem tinha o foco antes dela
export function showLevelUpModal(newLevel, diamondsWon) {
  const anterior = _largarLevelUp ? _largarLevelUp() : document.activeElement;
  const overlay = document.createElement('div');
  overlay.className = 'levelup-overlay';
  overlay.innerHTML = `
    <div class="levelup-modal" role="dialog" aria-modal="true" aria-labelledby="levelupTitulo" aria-describedby="levelupNivel levelupPremio">
      <div class="levelup-icon" aria-hidden="true">🎉</div>
      <h2 class="levelup-title" id="levelupTitulo">Subiste de Nível!</h2>
      <div class="levelup-level" id="levelupNivel"></div>
      <p class="levelup-reward" id="levelupPremio"></p>
      <button type="button" class="btn-levelup-close">Continuar</button>
    </div>`;
  overlay.querySelector('.levelup-level').textContent = Number(newLevel) || 1;
  textoComMoedas(overlay.querySelector('.levelup-reward'), `💎 +${Number(diamondsWon) || 0} Diamantes Ganhos!`);
  document.body.appendChild(overlay);
  const botao = overlay.querySelector('.btn-levelup-close');
  const teclas = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); botao.focus(); } // só há um botão
  };
  const largar = () => {
    document.removeEventListener('keydown', teclas, true);
    _largarLevelUp = null;
    overlay.remove();
    return anterior;
  };
  const close = () => {
    if (_largarLevelUp !== largar) return;
    document.removeEventListener('keydown', teclas, true);
    overlay.style.animation = 'fadeOut 0.3s ease forwards';
    setTimeout(() => { if (_largarLevelUp === largar) { largar(); devolverFoco(anterior); } }, 300);
  };
  _largarLevelUp = largar;
  document.addEventListener('keydown', teclas, true);
  botao.addEventListener('click', close);
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  botao.focus();
}

// Se o botão que abriu a janela entretanto ficou desativado, o foco vai para o conteúdo
function devolverFoco(anterior) {
  if (anterior?.isConnected && anterior !== document.body && !anterior.disabled) { anterior.focus(); return; }
  const main = document.querySelector('main');
  if (!main) return;
  main.setAttribute('tabindex', '-1');
  main.focus({ preventScroll: true });
}

let _dropdownCloseLigado = false;

// O que o cabeçalho mostra da conta. É também o que fica na cache local (conta-cache.js):
// nome, avatar, moldura e estilo do nome, sem e-mail nem tokens.
function dadosDoBotao(profile, cosmetics) {
  const nome = profile.username || 'Perfil';
  const s = NAME_STYLES[profile.equipped_name_style];
  return {
    nome,
    avatar: anigmaAvatarUrl(profile.avatar_url),
    estilo: s ? { id: profile.equipped_name_style, css: s.style || '', classe: s.className || '', efeito: !!s.dataText } : null,
    moldura: molduraValida(cosmetics?.equipped_frame),
  };
}

function criarBotaoPerfil(dados, prefix) {
  const btnLogin = document.getElementById('btnLogin');
  if (!btnLogin) return;

  // Já lá está, igual (veio da cache antes da pintura, ou de uma atualização anterior): não se
  // redesenha, para o avatar não piscar; só se liga o menu se ainda não estiver ligado.
  let wrap = document.getElementById('userDropdownWrap');
  const estavaAberto = !!wrap?.querySelector('.udrop-menu.open');
  if (wrap?.dataset.assinatura !== JSON.stringify(dados)) {
    wrap?.remove();
    wrap = criarBotaoConta(dados, anigmaIcone('chevron'));
    btnLogin.parentNode.insertBefore(wrap, btnLogin.nextSibling);
  }
  btnLogin.style.display = 'none';
  ligarMenuConta(wrap, prefix, estavaAberto);
}

// Depois de equipar no perfil: acerta a cópia partilhada da sessão (é dela que o cabeçalho se
// redesenha ao voltar ao separador), o botão da conta e a cache que abre a página seguinte.
export async function atualizarBotaoConta({ perfil = {}, cosmeticos = {} }) {
  const sessao = await anigmaSessao();
  const { profile, stats } = sessao;
  if (!profile) return;
  Object.assign(profile, perfil);
  if (Object.keys(cosmeticos).length) sessao.cosmetics = Object.assign(sessao.cosmetics || {}, cosmeticos);
  const dados = dadosDoBotao(profile, sessao.cosmetics);
  criarBotaoPerfil(dados, anigmaPrefixo());
  if (stats) guardarConta({ uid: profile.id, ...dados, pontos: Math.max(0, Number(stats.pontos_totais) || 0), diamantes: Number(stats.diamantes) || 0 });
  else atualizarConta({ ...dados, estilo: dados.estilo || '', moldura: dados.moldura || '' }); // '' tira; null não mexia
}

// Menu «O meu perfil / Sair» do botão da conta. Liga-se uma só vez a cada botão.
function ligarMenuConta(wrap, prefix, aberto = false) {
  if (wrap.querySelector('#userDropdownMenu')) return;
  const btn = wrap.querySelector('#userDropdownBtn');

  const ic = (n) => anigmaIcone(n);
  const menu = document.createElement('div');
  menu.id = 'userDropdownMenu';
  menu.className = 'udrop-menu';

  const linkPerfil = document.createElement('a');
  linkPerfil.href = prefix + 'perfil.html';
  linkPerfil.className = 'udrop-item';
  linkPerfil.innerHTML = ic('user') + '<span>O meu perfil</span>';
  const sep = document.createElement('div');
  sep.className = 'udrop-sep';
  const btnLogout = document.createElement('button');
  btnLogout.id = 'btnLogout';
  btnLogout.type = 'button';
  btnLogout.className = 'udrop-item danger';
  btnLogout.innerHTML = ic('logout') + '<span>Sair</span>';
  menu.append(linkPerfil, sep, btnLogout);

  const definirAberto = (aberto) => { menu.classList.toggle('open', aberto); btn.setAttribute('aria-expanded', String(aberto)); };
  btn.addEventListener('click', e => { e.stopPropagation(); definirAberto(!menu.classList.contains('open')); });
  menu.addEventListener('keydown', e => { if (e.key === 'Escape') { definirAberto(false); btn.focus(); } });
  if (!_dropdownCloseLigado) {
    _dropdownCloseLigado = true;
    document.addEventListener('click', () => {
      const m = document.getElementById('userDropdownMenu');
      if (m) { m.classList.remove('open'); document.getElementById('userDropdownBtn')?.setAttribute('aria-expanded', 'false'); }
    });
  }
  btnLogout.addEventListener('click', async () => {
    limparConta();
    await supabaseClient.auth.signOut();
    window.location.href = prefix + 'login.html';
  });

  wrap.appendChild(menu);
  if (aberto) definirAberto(true); // o botão foi redesenhado com o menu aberto
}

// Páginas que convidados podem ver sem conta
function isPublicPage() {
  const path = window.location.pathname.toLowerCase();
  if (path.endsWith('/') || path.endsWith('/index.html')) return true;
  if (path.includes('/jogos/')) return true;               // todos os jogos
  if (path.includes('ranking.html')) return true;
  if (path.includes('/loja/')) return true;                // ver loja; comprar pede login
  if (path.includes('season-pass.html')) return true;      // tem o seu próprio aviso de convidado
  if (path.includes('perfil.html') && new URLSearchParams(window.location.search).get('username')) return true;
  return false;
}

// ── Recompensas pendentes de convidado (guardadas pelos jogos) ──
let _avisouPendentes = false; // uma falha passageira só se diz uma vez por página
async function aplicarRecompensasPendentes(userId, stats) {
  const pendingJSON = localStorage.getItem(CHAVE_PENDENTES);
  if (!pendingJSON || !stats) return;
  const largar = () => localStorage.removeItem(CHAVE_PENDENTES);
  const pedidas = lerPendentes(pendingJSON);
  if (!pedidas) { largar(); return; }

  try {
    const rpc = await anigmaRpc('anigma_reclamar_jogo', { p_jogo: 'convidado', p_pontos: pedidas.pontos, p_diamantes: pedidas.diamantes });
    // Só sai do localStorage quando o servidor responde de vez: recebido, ou recusado
    // para sempre (AN001 = já recebidas; AN008 = fora das primeiras 24 h da conta, 08_reparos.sql).
    // Numa falha de rede ou do servidor, fica para a próxima carga.
    const fim = desfechoPendentes(rpc, pedidas);
    if (fim.apagar) largar();
    if (rpc.ok) {
      const r = rpc.data || {};
      stats.diamantes = r.diamantes ?? stats.diamantes;
      stats.pontos_totais = r.pontos_totais ?? stats.pontos_totais;
      if (r.niveis_subidos > 0) setTimeout(() => showLevelUpModal(r.level, r.bonus_nivel), 1500);
    } else {
      console.warn('Recompensas pendentes por entregar:', rpc.error?.message);
      if (!fim.apagar) {
        if (_avisouPendentes) return;
        _avisouPendentes = true;
      }
    }
    setTimeout(() => anigmaToast(fim.aviso, fim.tipo, fim.tipo === 'ok' ? 5000 : 12000), 500);
  } catch (e) { console.error('Erro ao atribuir recompensas pendentes:', e); }
}

// ── Streak diário (com trinco: nunca corre duas vezes) ──
let _streakEmCurso = null;
function aplicarStreakDiario(userId, stats) {
  if (!stats) return Promise.resolve();
  const hoje = new Date().toISOString().split('T')[0];
  // Nota: não sair cedo por last_streak_date === hoje — o anigma_reclamar_jogo também
  // avança o streak; é o RPC (via game_claims) que garante 1 bónus por dia.
  const chave = `anigma_streak_${userId}`;
  if (localStorage.getItem(chave) === hoje) return Promise.resolve(); // já tratado noutra aba/carga
  if (_streakEmCurso) return _streakEmCurso;

  _streakEmCurso = (async () => {
    localStorage.setItem(chave, hoje);
    try {
      const rpc = await anigmaRpc('anigma_streak_diario', {});
      if (rpc.ok) {
        const r = rpc.data || {};
        if (r.ja_recebido) return;
        stats.diamantes = r.diamantes ?? stats.diamantes;
        stats.current_streak = r.streak; stats.last_streak_date = hoje;
        document.dispatchEvent(new CustomEvent(EVENTO_BONUS, { detail: { uid: userId, streak: r.streak, diamantes: stats.diamantes } }));
        const msg = r.streak % 7 === 0
          ? `🎉 Bónus Semanal! (Dia ${r.streak})\n💎 Total: ${r.recompensa} Diamantes!`
          : `🔥 Daily Streak: Dia ${r.streak}!\n💎 Recebeste ${r.recompensa} Diamantes!`;
        setTimeout(() => anigmaToast(msg), 1500);
        return;
      }
      localStorage.removeItem(chave);
      console.warn('Streak recusado:', rpc.error?.message);
    } catch (e) {
      console.error('Erro no streak diário:', e);
    } finally {
      _streakEmCurso = null;
    }
  })();
  return _streakEmCurso;
}

// ── Header (serializado: nunca corre duas vezes ao mesmo tempo) ──
let _headerEmCurso = null;
let _headerUltimoUser;
function atualizarHeader(session) {
  const uid = session?.user?.id || null;
  if (_headerEmCurso && _headerUltimoUser === uid) return _headerEmCurso;
  const anterior = _headerEmCurso || Promise.resolve();
  _headerUltimoUser = uid;
  const atual = anterior.catch(() => {}).then(() => _atualizarHeader(session));
  _headerEmCurso = atual;
  atual.finally(() => { if (_headerEmCurso === atual) _headerEmCurso = null; });
  return atual;
}

async function _atualizarHeader(session) {
  const btnLogin = document.getElementById('btnLogin');
  const btnLoja = document.getElementById('btnLoja');
  const btnSeasonPass = document.getElementById('btnSeasonPass');
  const hStats = document.getElementById('headerStats');
  const prefix = anigmaPrefixo();
  const path = window.location.pathname.toLowerCase();

  if (!session) {
    limparConta();
    const isAuthPage = path.includes('login.html') || path.includes('register.html') || path.includes('reset.html');
    if (path.includes('/admin/')) { window.location.href = prefix + 'index.html'; return; }
    if (!isAuthPage && !isPublicPage()) {
      window.location.href = prefix + 'register.html';
      return;
    }

    document.getElementById('userDropdownWrap')?.remove();
    if (btnLogin) {
      btnLogin.style.display = 'inline-flex';
    }
    if (hStats) hStats.style.display = 'none';
    return;
  }

  // O botão que veio da cache já abre o menu, sem esperar pela resposta do servidor
  const wrapDaCache = document.getElementById('userDropdownWrap');
  if (wrapDaCache) ligarMenuConta(wrapDaCache, prefix);

  try {
    // Sessão partilhada (supabase.js): os mesmos dados servem o Season Pass e os jogos
    const { profile, stats, cosmetics, falhou } = await anigmaSessao();

    if (!profile) {
      // Com uma falha de leitura, o que veio da cache desta conta continua a valer
      if (!falhou || contaGuardada()?.uid !== session.user.id) {
        const tempProfile = {
          username: session.user.user_metadata?.username || session.user.email?.split('@')[0] || 'Utilizador',
          avatar_url: session.user.user_metadata?.avatar_url || null,
          equipped_name_style: null,
        };
        limparConta(); // o nome provisório pode vir do e-mail: não se guarda
        criarBotaoPerfil(dadosDoBotao(tempProfile), prefix);
      }
      mostrarSaldo(session.user.id, stats, falhou);
      return;
    }

    // Admin: a guarda no cliente é só cosmética; o SQL protege no servidor.
    // O isAdmin não é legível pelo site: pergunta-se ao servidor (anigma_is_admin).
    if (path.includes('/admin/')) {
      const adm = await anigmaRpc('anigma_is_admin', {});
      if (!adm.ok || adm.data !== true) {
        window.location.href = prefix + 'index.html';
        return;
      }
    }

    await aplicarRecompensasPendentes(session.user.id, stats);
    await aplicarStreakDiario(session.user.id, stats);

    mostrarSaldo(profile.id, stats, falhou);
    if (btnLoja) btnLoja.style.display = 'inline-flex';
    if (btnSeasonPass) btnSeasonPass.style.display = 'inline-flex';
    if (hStats) hStats.style.display = 'flex';

    const dados = dadosDoBotao(profile, cosmetics);
    criarBotaoPerfil(dados, prefix);
    if (stats) guardarConta({ uid: profile.id, ...dados, pontos: Math.max(0, Number(stats.pontos_totais) || 0), diamantes: Number(stats.diamantes) || 0 });

  } catch (e) {
    console.error('Erro ao atualizar header:', e);
    document.documentElement.classList.remove('com-sessao'); // volta a mostrar o botão Login
  }
}

// Chamado pela entrada de cada página (js/paginas/comum.js), depois de montarLayout()
export async function iniciarAuth() {
  const { data: { session } } = await supabaseClient.auth.getSession();
  await atualizarHeader(session);
  supabaseClient.auth.onAuthStateChange((event, novaSessao) => {
    // INITIAL_SESSION e TOKEN_REFRESHED não mudam o utilizador: evita refazer o header
    if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;
    atualizarHeader(novaSessao);
  });
}
