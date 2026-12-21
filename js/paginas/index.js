// index.js — página inicial (só apresentação): jogo do dia no hero, contagem para o próximo
// personagem, carrossel de animes no fundo do hero, fila de animes com setas e pesquisa,
// top 5 do ranking (mesma RPC da página do ranking) e resumo do Passe.

import { arrancarPagina } from './comum.js';
import { supabaseClient, anigmaEpoca, anigmaSessao } from '../core/supabase.js';
import { anigmaCriarMedia } from '../core/util.js';
import { anigmaAplicarEstiloNome } from '../features/estilos-nome.js';
import { ANIGMA_SP_NIVEIS, anigmaSpNivel } from '../features/season-pass-nucleo.js';

arrancarPagina();

const $ = (id) => document.getElementById(id);
const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)');

// ── Jogo do dia e contagem ──────────────────────────────────
(function heroJogoDoDia() {
  const cartoes = [...document.querySelectorAll('a.anime-card[data-jogo]')];
  const btn = $('heroJogar');
  const txt = $('heroJogarTxt');
  if (btn && cartoes.length) {
    // Dia UTC (o personagem muda à meia-noite UTC) decide a sugestão
    const dia = Math.floor(Date.now() / 86400000);
    const c = cartoes[dia % cartoes.length];
    btn.href = c.getAttribute('data-jogo');
    txt.textContent = 'Jogar ' + c.getAttribute('data-nome');
  }

  const timer = $('heroTimer');
  if (!timer) return;
  const dois = (n) => String(n).padStart(2, '0');
  function tick() {
    const agora = new Date();
    const prox = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1);
    const s = Math.max(0, Math.floor((prox - agora.getTime()) / 1000));
    timer.textContent = `${dois(Math.floor(s / 3600))}:${dois(Math.floor((s % 3600) / 60))}:${dois(s % 60)}`;
  }
  tick();
  setInterval(tick, 1000);
})();

// ── Carrossel do hero ───────────────────────────────────────
// Avança sozinho a cada 6 s; pára com o rato por cima, com o foco lá dentro, com o separador
// escondido, com o botão de pausa e (sempre) com prefers-reduced-motion.
(function heroCarrossel() {
  const raiz = $('heroCarrossel');
  if (!raiz) return;
  const slides = [...raiz.querySelectorAll('.hero-slide')];
  const pontos = [...raiz.querySelectorAll('.hero-dot')];
  const legenda = $('heroLegenda');
  const nome = $('heroLegendaNome');
  const estado = $('heroLegendaEstado');
  const btnPausa = $('heroPausa');
  // O fundo do carrossel ocupa a área de conteúdo toda (100vw no CSS): desconta a barra de scroll
  // clássica (Windows) para não passar a margem direita.
  const medirScrollbar = () => {
    const sb = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.documentElement.style.setProperty('--scrollbar-w', `${sb}px`);
  };
  medirScrollbar();
  window.addEventListener('resize', medirScrollbar);
  if (slides.length < 2) return;

  const INTERVALO = 6000;
  let atual = 0;
  let relogio = null;
  let pausadoPeloUtilizador = false;
  let rato = false;
  let foco = false;

  // Brilho ambiente de cada slide (a própria imagem, desfocada no CSS)
  slides.forEach((s) => {
    const img = s.querySelector('img');
    if (img) s.style.setProperty('--slide-img', `url("${img.currentSrc || img.src}")`);
  });

  function mostrar(i) {
    atual = (i + slides.length) % slides.length;
    slides.forEach((s, k) => {
      const ativo = k === atual;
      s.classList.toggle('is-active', ativo);
      if (ativo) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
    });
    pontos.forEach((p, k) => { if (k === atual) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current'); });
    const s = slides[atual];
    if (nome) nome.textContent = s.dataset.nome || '';
    if (estado) estado.textContent = s.dataset.estado || '';
    legenda?.classList.toggle('em-breve', s.dataset.estado !== 'Disponível');
  }

  const podeAvancar = () => !pausadoPeloUtilizador && !rato && !foco && !document.hidden && !semMovimento.matches;
  function agendar() {
    clearInterval(relogio);
    relogio = null;
    if (podeAvancar()) relogio = setInterval(() => mostrar(atual + 1), INTERVALO);
    // Leitores de ecrã: calado enquanto avança sozinho; anuncia quando está parado
    // (pausa, rato/foco lá dentro, setas, pontos ou movimento reduzido).
    legenda?.setAttribute('aria-live', relogio ? 'off' : 'polite');
  }
  function atualizarBotaoPausa() {
    const parado = pausadoPeloUtilizador || semMovimento.matches;
    btnPausa.setAttribute('aria-pressed', String(parado));
    btnPausa.setAttribute('aria-label', parado ? 'Retomar a passagem automática' : 'Pausar a passagem automática');
    btnPausa.innerHTML = parado
      ? '<svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="7 4 20 12 7 20 7 4"/></svg>'
      : '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/></svg>';
  }

  $('heroAnterior')?.addEventListener('click', () => { mostrar(atual - 1); agendar(); });
  $('heroSeguinte')?.addEventListener('click', () => { mostrar(atual + 1); agendar(); });
  pontos.forEach((p, k) => p.addEventListener('click', () => { mostrar(k); agendar(); }));
  btnPausa?.addEventListener('click', () => {
    // Com movimento reduzido não há passagem automática: o botão fica só como indicação
    if (semMovimento.matches) return;
    pausadoPeloUtilizador = !pausadoPeloUtilizador;
    atualizarBotaoPausa();
    agendar();
  });

  // O hero inteiro (texto incluído) conta como "rato por cima" e "foco lá dentro"
  const hero = raiz.closest('.hero') || raiz;
  hero.addEventListener('mouseenter', () => { rato = true; agendar(); });
  hero.addEventListener('mouseleave', () => { rato = false; agendar(); });
  hero.addEventListener('focusin', () => { foco = true; agendar(); });
  hero.addEventListener('focusout', (e) => { if (!hero.contains(e.relatedTarget)) { foco = false; agendar(); } });
  document.addEventListener('visibilitychange', agendar);
  semMovimento.addEventListener('change', () => { atualizarBotaoPausa(); agendar(); });

  // Setas do teclado quando o foco está nos controlos
  raiz.querySelector('.hero-controls')?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); mostrar(atual - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); mostrar(atual + 1); }
  });

  mostrar(0);
  if (btnPausa) atualizarBotaoPausa();
  agendar();
})();

// ── Fila de animes: setas e pesquisa ────────────────────────
(function filaAnimes() {
  const fila = $('animeRail');
  if (!fila) return;
  const ant = $('railAnterior');
  const seg = $('railSeguinte');
  const passo = () => Math.max(160, fila.clientWidth * 0.8);
  const comportamento = () => (semMovimento.matches ? 'auto' : 'smooth');
  function atualizarSetas() {
    const max = fila.scrollWidth - fila.clientWidth - 2;
    if (ant) ant.disabled = fila.scrollLeft <= 2;
    if (seg) seg.disabled = fila.scrollLeft >= max;
  }
  ant?.addEventListener('click', () => fila.scrollBy({ left: -passo(), behavior: comportamento() }));
  seg?.addEventListener('click', () => fila.scrollBy({ left: passo(), behavior: comportamento() }));
  fila.addEventListener('scroll', atualizarSetas, { passive: true });
  window.addEventListener('resize', atualizarSetas);
  atualizarSetas();

  // Pesquisa: filtra os cartões pelo nome (sem acentos nem maiúsculas)
  const campo = $('procurarAnime');
  const vazio = $('animeVazio');
  if (!campo) return;
  const normal = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const cartoes = [...fila.querySelectorAll('.anime-card')];
  campo.addEventListener('input', () => {
    const q = normal(campo.value);
    let visiveis = 0;
    cartoes.forEach((c) => {
      const ok = !q || normal(c.dataset.nome || c.textContent).includes(q);
      c.hidden = !ok;
      if (ok) visiveis++;
    });
    if (vazio) vazio.hidden = visiveis > 0;
    fila.hidden = visiveis === 0;
    fila.scrollLeft = 0;
    atualizarSetas();
  });
  // Enter com um só jogo disponível encontrado: abre-o
  campo.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const jogos = cartoes.filter((c) => !c.hidden && c.matches('a[href]'));
    if (jogos.length === 1) { e.preventDefault(); location.href = jogos[0].href; }
  });
})();

// ── Top 5 do ranking (RPC anigma_ranking, a mesma da página do ranking) ──
async function carregarRanking() {
  const lista = $('homeRanking');
  if (!lista) return;
  const vazio = (msg) => {
    lista.innerHTML = '';
    const li = document.createElement('li');
    li.className = 'rank-vazio';
    li.textContent = msg;
    lista.appendChild(li);
  };
  try {
    const { data, error } = await supabaseClient.rpc('anigma_ranking', { p_tab: 'pontos' });
    if (error) throw error;
    const top = (Array.isArray(data) ? data : []).slice(0, 5);
    if (!top.length) { vazio('Ainda não há jogadores no ranking. Sê o primeiro!'); return; }
    const frag = document.createDocumentFragment();
    top.forEach((p, i) => {
      const li = document.createElement('li');
      li.className = 'list-row rank-row';
      const pos = document.createElement('span');
      pos.className = 'rank-pos';
      pos.textContent = String(i + 1);
      pos.setAttribute('aria-label', `${i + 1}.º lugar`);
      const av = anigmaCriarMedia(p.avatar_url, 'avatar', '');
      av.setAttribute('aria-hidden', 'true');
      if (av.tagName === 'IMG') { av.loading = 'lazy'; av.decoding = 'async'; }
      const nome = document.createElement('span');
      nome.className = 'rank-nome';
      nome.textContent = p.username || 'Jogador';
      anigmaAplicarEstiloNome(nome, p.equipped_name_style, p.username);
      const pts = document.createElement('span');
      pts.className = 'rank-pts';
      pts.textContent = (Number(p.pontos_totais) || 0).toLocaleString('pt-PT') + ' pts';
      li.append(pos, av, nome, pts);
      frag.appendChild(li);
    });
    lista.innerHTML = '';
    lista.appendChild(frag);
  } catch (e) {
    console.error('[home] ranking:', e);
    vazio('Não foi possível carregar o ranking agora.');
  } finally {
    lista.removeAttribute('aria-busy');
  }
}

// ── Passe: época atual e, com sessão, o nível do jogador ────
async function carregarPasse() {
  const niveis = $('passeNiveis');
  if (niveis) niveis.textContent = `${ANIGMA_SP_NIVEIS} níveis`;
  try {
    const [ep, sessao] = await Promise.all([anigmaEpoca(), anigmaSessao()]);
    const etiqueta = $('passeEpoca');
    if (ep && etiqueta) {
      etiqueta.textContent = `Época ${ep.numero}${ep.nome ? ' · ' + ep.nome : ''}`;
      etiqueta.hidden = false;
    }
    const xp = sessao?.session ? sessao.seasonPass?.season_pass_xp : undefined;
    if (typeof xp === 'number') {
      const nivel = anigmaSpNivel(xp);
      const texto = document.querySelector('.home-pass-text');
      if (texto) {
        const prog = document.createElement('div');
        prog.className = 'home-pass-prog';
        prog.innerHTML = '<p class="bar-legend"></p><div class="bar" role="progressbar" aria-valuemin="1"><div class="bar-fill"></div></div>';
        prog.querySelector('.bar-legend').textContent = `O teu nível: ${nivel} de ${ANIGMA_SP_NIVEIS}`;
        const barra = prog.querySelector('.bar');
        barra.setAttribute('aria-valuemax', String(ANIGMA_SP_NIVEIS));
        barra.setAttribute('aria-valuenow', String(nivel));
        barra.setAttribute('aria-label', 'Nível no passe');
        prog.querySelector('.bar-fill').style.width = `${Math.round((nivel / ANIGMA_SP_NIVEIS) * 100)}%`;
        texto.after(prog);
      }
    }
  } catch (e) {
    console.warn('[home] passe:', e);
  }
}

carregarRanking();
carregarPasse();
