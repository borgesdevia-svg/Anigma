// motor.js — ANIGMA: motor partilhado dos jogos «adivinha o personagem do dia»
//
// Cada página de jogo (dragonball.html, jujutsukaisen.html, demonslayer.html) define:
//   window.ANIGMA_JOGO  = { id, nome, subtitulo, tabela, sufixo, chaveLocal, pontosIniciais, cores }
// e carrega o ficheiro de dados (dados/<jogo>.js), que define:
//   window.ANIGMA_DADOS = { personagens: [...], arcos: { n: 'Nome do arco' } }
// Este ficheiro tem de ser carregado dentro do <body>, antes de auth.js e Tema.js:
// desenha a página logo ao carregar e só arranca o jogo no DOMContentLoaded.

(function () {
  'use strict';

  const CFG   = window.ANIGMA_JOGO;
  const DADOS = window.ANIGMA_DADOS;
  if (!CFG || !DADOS) { console.error('[motor] Falta ANIGMA_JOGO ou ANIGMA_DADOS.'); return; }

  // Ícones SVG (traço, herdam a cor) — substituem emojis de interface
  const svg = (d, w) => '<svg class="ico" viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const IC = {
    estrela: svg('<polygon points="12 2 15 9 22 9.5 16.5 14.5 18 22 12 18 6 22 7.5 14.5 2 9.5 9 9 12 2"/>'),
    gema: svg('<path d="M6 3h12l4 6-10 12L2 9l4-6z"/><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12"/>'),
    tentativas: svg('<circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/>'),
    relogio: svg('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>'),
    lampada: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>', 16),
    cadeado: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 16),
    visto: svg('<polyline points="4 12 10 18 20 6"/>', 16),
  };

  const PERSONAGENS = DADOS.personagens;
  const ARCOS       = DADOS.arcos || {};

  // ── Regras ────────────────────────────────────────────────
  const PONTOS_INICIAIS  = CFG.pontosIniciais;
  const CUSTO_TENTATIVA  = 2;
  const DICAS_GRATIS     = 3;
  const TENTATIVAS_DICAS = 10;
  const MAX_TENTATIVAS   = 50;

  // ── Catálogo de jogos ─────────────────────────────────────
  const CAPAS = 'https://xxpmvxcjnqwzrsbnqdsg.supabase.co/storage/v1/object/public/Animes/';
  const JOGOS = {
    dragonball:    { nome: 'Dragon Ball',    pagina: 'dragonball.html',    tabela: 'game_state_db',  sufixo: 'db',  capa: 'Dragon_Ball.webp' },
    jujutsukaisen: { nome: 'Jujutsu Kaisen', pagina: 'jujutsukaisen.html', tabela: 'game_state_jjk', sufixo: 'jjk', capa: 'Jujutsu_Kaisen.webp' },
    demonslayer:   { nome: 'Demon Slayer',   pagina: 'demonslayer.html',   tabela: 'game_state_ds',  sufixo: 'ds',  capa: 'Demon_Slayer.webp' },
  };
  const EM_BREVE = [
    ['One Piece', 'One_Piece.webp'], ['Naruto', 'Naruto.webp'], ['JoJo', 'JoJos_Bizarre_Adventure.webp'],
    ['Hunter x Hunter', 'Hunter_x_Hunter.webp'], ['Attack on Titan', 'Attack_on_Titan.webp'],
    ['Chainsaw Man', 'Chainsaw_Man.webp'], ['Solo Leveling', 'Solo_Leveling.webp'],
    ['Sousou no Frieren', 'Sousou_no_Frieren.webp'], ['Fullmetal Alchemist', 'Fullmetal_Alchemist.webp'],
  ];

  const col = (nome, sufixo = CFG.sufixo) => `${nome}_${sufixo}`;

  // ── Datas: uma só referência, UTC ─────────────────────────
  const hojeUTC  = () => new Date().toISOString().slice(0, 10);
  const ontemUTC = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

  function indicePersonagemDoDia() {
    const d = new Date();
    const seed = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
    // Hash multiplicativo (Knuth) do dia: dias seguidos não dão personagens seguidos da lista
    return (Math.imul(seed, 2654435761) >>> 0) % PERSONAGENS.length;
  }

  // ── Utilitários ───────────────────────────────────────────
  const $ = (id) => document.getElementById(id);
  const escapar = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const porNome = (nome) => PERSONAGENS.find((p) => p.nome === nome);

  function normalizarEstado(v) {
    const s = String(v ?? '').trim().toLowerCase();
    if (s === 'viva') return 'vivo';
    if (s === 'morta') return 'morto';
    return s;
  }

  function tabelaEmFalta(err) {
    if (!err) return false;
    return err.code === '42P01' || err.code === 'PGRST205' ||
      /does not exist|could not find the table|relation .* does not exist/i.test(err.message || '');
  }

  function funcaoEmFalta(err) {
    if (!err) return false;
    return err.code === 'PGRST202' || err.code === '42883' ||
      /could not find the function|function .* does not exist/i.test(err.message || '');
  }

  // ── Avatar com iniciais e cor por personagem ──────────────
  function iniciais(nome) {
    const partes = String(nome).replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/[\s-]+/).filter(Boolean);
    if (!partes.length) return '?';
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
  }

  function corPersonagem(nome) {
    let h = 0;
    for (const c of String(nome)) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return `hsl(${h % 360}, 55%, 40%)`;
  }

  function criarAvatar(p, pequeno = false) {
    if (p.img) {
      const img = document.createElement('img');
      img.src = p.img; img.alt = p.nome;
      if (pequeno) img.className = 'suggestion-img';
      return img;
    }
    const el = document.createElement('div');
    el.className = 'avatar-iniciais' + (pequeno ? ' pequeno' : '');
    el.style.background = corPersonagem(p.nome);
    el.textContent = iniciais(p.nome);
    el.title = p.nome;
    return el;
  }

  // ── Estado ────────────────────────────────────────────────
  function estadoNovo(secretoIdx, pontos) {
    return {
      secretoIdx, pontos,
      diamantesPendentes: 0, tentativas: 0,
      jogoTerminado: false, claimFeito: false,
      dicasUsadas: [],            // números dos slots de dica já abertos (1..3)
      primeiroAmarelo: false, primeiroVerde: false,
      palpitesDados: [],
    };
  }

  let diario = estadoNovo(indicePersonagemDoDia(), PONTOS_INICIAIS);
  let estado = diario;
  let modo = 'diario';               // 'diario' | 'treino'
  let sessao = null;
  let armazenamento = 'local';       // 'local' | 'remoto'
  let aReclamar = false;
  const diaCarregado = hojeUTC();

  const secreto = () => PERSONAGENS[estado.secretoIdx];
  const ganhouEstado = (e) => e.palpitesDados.includes(PERSONAGENS[e.secretoIdx].nome);

  // ── Comparação ────────────────────────────────────────────
  function comparar(p, s) {
    const dAltura = p.altura - s.altura;
    const dArco = p.primeiroArco - s.primeiroArco;
    return {
      nome:      p.nome === s.nome ? 'correct' : 'wrong',
      genero:    p.genero === s.genero ? 'correct' : 'wrong',
      raca:      p.raca === s.raca ? 'correct' : 'wrong',
      afiliacao: p.afiliacao === s.afiliacao ? 'correct' : 'wrong',
      altura:    dAltura === 0 ? 'correct' : Math.abs(dAltura) <= 10 ? 'close' : 'wrong',
      arco:      dArco === 0 ? 'correct' : Math.abs(dArco) === 1 ? 'close' : 'wrong',
      estado:    normalizarEstado(p.estado) === normalizarEstado(s.estado) ? 'correct' : 'wrong',
      dAltura, dArco,
    };
  }

  // Bónus de diamantes de um palpite (o n.º do palpite é estado.tentativas já incrementado)
  function aplicarDiamantes(e, r, nTentativa) {
    let ganho = 0;
    const algumVerde = ['genero', 'raca', 'afiliacao', 'altura', 'arco', 'estado'].some((k) => r[k] === 'correct');
    if (!e.primeiroAmarelo && algumVerde) { e.primeiroAmarelo = true; ganho += 10; }
    if (r.nome === 'correct' && !e.primeiroVerde) { e.primeiroVerde = true; ganho += 25 + Math.max(0, 25 - nTentativa * 2); }
    e.diamantesPendentes += ganho;
  }

  // Para gravações antigas sem os campos novos: refaz os bónus a partir dos palpites
  function recalcularDiamantes(e) {
    e.diamantesPendentes = 0; e.primeiroAmarelo = false; e.primeiroVerde = false;
    const s = PERSONAGENS[e.secretoIdx];
    e.palpitesDados.forEach((nome, i) => { const p = porNome(nome); if (p) aplicarDiamantes(e, comparar(p, s), i + 1); });
  }

  function aplicarGravado(e, g) {
    e.pontos        = typeof g.pontos === 'number' ? g.pontos : PONTOS_INICIAIS;
    e.palpitesDados = (g.palpites || []).map((x) => (typeof x === 'string' ? x : x?.nome)).filter((n) => porNome(n));
    e.tentativas    = typeof g.tentativas === 'number' ? g.tentativas : e.palpitesDados.length;
    e.jogoTerminado = !!g.jogoTerminado;
    e.claimFeito    = !!g.claimFeito;
    e.dicasUsadas   = Array.isArray(g.dicas) ? g.dicas.filter((n) => n >= 1 && n <= 3) : [];
    if (typeof g.diamantesPendentes === 'number' && typeof g.primeiroAmarelo === 'boolean') {
      e.diamantesPendentes = g.diamantesPendentes;
      e.primeiroAmarelo    = g.primeiroAmarelo;
      e.primeiroVerde      = !!g.primeiroVerde;
    } else {
      recalcularDiamantes(e);
    }
  }

  // ── Armazenamento local (convidado, ou tabela em falta) ───
  const chaveLocal = () => CFG.chaveLocal + (sessao ? '_' + sessao.user.id : '');

  function carregarLocal() {
    let g = null;
    try { g = JSON.parse(localStorage.getItem(chaveLocal()) || 'null'); } catch (e) { g = null; }
    if (!g) return;
    if (g.data !== hojeUTC()) { localStorage.removeItem(chaveLocal()); return; }
    aplicarGravado(diario, g);
  }

  function guardarLocal() {
    const e = diario;
    localStorage.setItem(chaveLocal(), JSON.stringify({
      data: hojeUTC(), pontos: e.pontos, tentativas: e.tentativas,
      jogoTerminado: e.jogoTerminado, claimFeito: e.claimFeito,
      palpites: e.palpitesDados, dicas: e.dicasUsadas,
      diamantesPendentes: e.diamantesPendentes,
      primeiroAmarelo: e.primeiroAmarelo, primeiroVerde: e.primeiroVerde,
    }));
  }

  // ── Armazenamento remoto (game_state_*) ───────────────────
  // palpites_<sufixo> guarda um objeto JSON com palpites, dicas e bónus.
  // Gravações antigas (só a lista de palpites) continuam a ser lidas.
  function serializarRemoto(e) {
    return JSON.stringify({
      v: 2,
      palpites: e.palpitesDados.map((nome) => ({ nome })),
      dicas: e.dicasUsadas,
      diamantesPendentes: e.diamantesPendentes,
      primeiroAmarelo: e.primeiroAmarelo,
      primeiroVerde: e.primeiroVerde,
    });
  }

  function lerRemoto(linha) {
    let extra = {};
    try {
      const bruto = linha[col('palpites')];
      const parsed = typeof bruto === 'string' ? JSON.parse(bruto || '[]') : (bruto || []);
      extra = Array.isArray(parsed) ? { palpites: parsed } : parsed;
    } catch (e) { console.warn('[motor] Palpites guardados ilegíveis:', e); }
    return {
      ...extra,
      pontos:        linha[col('pontos')] ?? PONTOS_INICIAIS,
      tentativas:    linha[col('tentativas')] ?? undefined,
      jogoTerminado: linha[col('jogo_terminado')] ?? false,
      claimFeito:    linha[col('claim_feito')] ?? false,
    };
  }

  function linhaInicial() {
    return {
      [col('pontos')]: PONTOS_INICIAIS, [col('tentativas')]: 0,
      [col('jogo_terminado')]: false, [col('claim_feito')]: false,
      [col('ultimo_jogo')]: hojeUTC(), [col('palpites')]: '[]',
    };
  }

  function mostrarAviso(html) {
    const el = $('avisoJogo');
    if (!el) return;
    el.innerHTML = html;
    el.hidden = false;
  }

  async function carregarProgresso() {
    const cliente = window.supabaseClient;
    try {
      const { data } = await cliente.auth.getSession();
      sessao = data?.session || null;
    } catch (e) { sessao = null; }

    if (!sessao) { armazenamento = 'local'; carregarLocal(); return; }

    const uid = sessao.user.id;
    try {
      const jogoRes = await cliente.from(CFG.tabela).select('*').eq('user_id', uid).maybeSingle();

      if (jogoRes.error) {
        armazenamento = 'local';
        if (tabelaEmFalta(jogoRes.error)) {
          console.info(`[motor] Tabela ${CFG.tabela} ainda não existe: o progresso fica neste dispositivo.`);
          mostrarAviso('O progresso deste jogo fica guardado só neste dispositivo, por agora. As recompensas vão para a tua conta.');
        } else {
          console.warn('[motor] Erro a ler o estado do jogo:', jogoRes.error);
          mostrarAviso('Não foi possível ler o teu progresso na conta. Hoje fica guardado só neste dispositivo.');
        }
        carregarLocal();
        return;
      }

      let linha = jogoRes.data;
      if (!linha) {
        const nova = { user_id: uid, ...linhaInicial() };
        const ins = await cliente.from(CFG.tabela).insert(nova);
        if (ins.error) {
          console.warn('[motor] Não foi possível criar a linha de estado:', ins.error);
          armazenamento = 'local';
          mostrarAviso('Ainda não tens registo neste jogo e não foi possível criá-lo. O progresso de hoje fica guardado só neste dispositivo.');
          carregarLocal();
          return;
        }
        linha = nova;
      }

      armazenamento = 'remoto';
      if (linha[col('ultimo_jogo')] === hojeUTC()) {
        aplicarGravado(diario, lerRemoto(linha));
      } else {
        const { error } = await cliente.from(CFG.tabela).update(linhaInicial()).eq('user_id', uid);
        if (error) console.warn('[motor] Erro a reiniciar o dia:', error);
      }
    } catch (e) {
      console.warn('[motor] Erro ao carregar progresso:', e);
      armazenamento = 'local';
      carregarLocal();
    }

    if (typeof window.weeklyRewards?.mostrarPremiosSemanasPendentes === 'function') {
      try { window.weeklyRewards.mostrarPremiosSemanasPendentes(); } catch (e) { console.warn(e); }
    }
  }

  async function guardarProgresso() {
    if (modo !== 'diario') return;
    if (armazenamento === 'local') { guardarLocal(); return; }
    const e = diario;
    try {
      const { error } = await window.supabaseClient.from(CFG.tabela).update({
        [col('pontos')]: e.pontos, [col('tentativas')]: e.tentativas,
        [col('jogo_terminado')]: e.jogoTerminado, [col('claim_feito')]: e.claimFeito,
        [col('palpites')]: serializarRemoto(e),
      }).eq('user_id', sessao.user.id);
      if (error) {
        console.warn('[motor] Erro ao guardar:', error);
        if (tabelaEmFalta(error)) armazenamento = 'local';
        guardarLocal();
      }
    } catch (err) { console.warn('[motor] Erro ao guardar:', err); guardarLocal(); }
  }

  // ── Página ────────────────────────────────────────────────
  function desenharPagina() {
    if (CFG.cores?.titulo) document.documentElement.style.setProperty('--jogo-titulo', CFG.cores.titulo);
    document.title = `ANIGMA — ${CFG.nome}`;

    const outros = Object.entries(JOGOS).filter(([id]) => id !== CFG.id).map(([, j]) =>
      `<a class="anime-card" href="${j.pagina}"><div class="anime-thumb"><img src="${CAPAS + j.capa}" alt="${escapar(j.nome)}"></div><div class="anime-name">${escapar(j.nome)}</div></a>`);
    const breve = EM_BREVE.map(([nome, capa]) =>
      `<div class="anime-card em-breve" aria-disabled="true" title="Em breve"><div class="anime-thumb"><img src="${CAPAS + capa}" alt="${escapar(nome)}"><span class="badge-new">Em breve</span></div><div class="anime-name">${escapar(nome)}</div></div>`);

    const botaoDica = (n) =>
      `<button class="btn-hint locked" id="hint${n}" data-dica="${n}"><span class="hint-lock">${IC.cadeado}</span><span class="hint-text">Dica ${n}</span><span class="hint-cost">Grátis</span></button>`;

    document.body.insertAdjacentHTML('afterbegin', `
  <div class="page-transition" id="pageTransition"></div>
  <div class="sakura-container" id="sakuraContainer"></div>
  <canvas class="ocean-canvas" id="oceanCanvas"></canvas>
  <div class="bg-photo"></div>
  <div class="bg-overlay"></div>

  <main class="game-main">
    <div class="game-top">
      <div class="game-anime-title">${escapar(CFG.nome.toUpperCase())}</div>
      <div class="game-subtitle">${escapar(CFG.subtitulo || 'Adivinha o personagem secreto de hoje')}</div>
      <div class="game-stats">
        <div class="stat-box"><div class="stat-icon">${IC.estrela}</div><div class="stat-info"><div class="stat-value" id="pontos">${PONTOS_INICIAIS}</div><div class="stat-label">Pontos</div></div></div>
        <div class="stat-box"><div class="stat-icon">${IC.gema}</div><div class="stat-info"><div class="stat-value" id="diamantes">0</div><div class="stat-label">Diamantes</div></div></div>
        <div class="stat-box"><div class="stat-icon">${IC.tentativas}</div><div class="stat-info"><div class="stat-value" id="tentativas">0</div><div class="stat-label">Tentativas</div></div></div>
        <div class="stat-box timer-box"><div class="stat-icon">${IC.relogio}</div><div class="stat-info"><div class="stat-value" id="timer">00:00:00</div><div class="stat-label">Novo personagem em</div></div></div>
      </div>
      <div class="jogo-modo-badge" id="badgeTreino" hidden>Modo treino · sem pontos nem diamantes</div>
    </div>

    <div class="jogo-aviso" id="avisoJogo" hidden></div>

    <div class="game-search-wrap">
      <div class="game-search-box">
        <input type="text" id="searchInput" placeholder="Escreve o nome do personagem..." autocomplete="off">
        <button class="btn-submit-guess" id="btnSubmeter" aria-label="Submeter palpite">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        </button>
      </div>
      <div class="search-suggestions" id="searchSuggestions"></div>
    </div>

    <div class="jogo-acoes">
      <button class="btn-acao ico-treino" id="btnModo">Modo treino</button>
      <button class="btn-acao ico-novo" id="btnNovoTreino" hidden>Novo treino</button>
      <button class="btn-acao ico-partilhar" id="btnPartilhar" hidden>Partilhar resultado</button>
    </div>

    <div class="hints-section">
      <div class="hints-header">
        <div class="hints-title">${IC.lampada} Dicas <span class="hints-count" id="dicasRestantes">3 gratuitas</span></div>
        <div class="hints-info">Disponíveis a partir da ${TENTATIVAS_DICAS}.ª tentativa · ${DICAS_GRATIS} grátis por dia</div>
      </div>
      <div class="hints-buttons" id="hintsButtons">${[1, 2, 3].map(botaoDica).join('')}</div>
      <div id="hintResult" class="hint-result"></div>
    </div>

    <div class="guesses-section" id="guessesSection">
      <div class="guesses-header">
        <div class="col-img">Imagem</div><div class="col">Nome</div><div class="col">Género</div><div class="col">Raça</div>
        <div class="col">Afiliação</div><div class="col">Altura</div><div class="col">Primeiro Arco</div><div class="col">Estado</div>
      </div>
      <div id="guessesRows"></div>
    </div>

    <div class="game-result" id="gameResult" style="display:none;">
      <div class="result-icon" id="resultIcon">&#127881;</div>
      <div class="result-title" id="resultTitle">Acertaste!</div>
      <div class="result-text" id="resultText"></div>
      <div class="result-diamonds" id="resultDiamonds"></div>
      <div class="result-acoes" id="resultAcoes"></div>
    </div>

    <div class="divider"></div>
    <div class="section-label">Outros jogos</div>
    <div class="anime-grid">${outros.join('')}${breve.join('')}</div>
  </main>

  <footer>&copy; <span data-ano>${new Date().getFullYear()}</span> ANIGMA</footer>`);
  }

  // ── UI ────────────────────────────────────────────────────
  function atualizarUI() {
    const treino = modo === 'treino';
    $('pontos').textContent     = treino ? '—' : Math.max(0, estado.pontos);
    $('diamantes').textContent  = treino ? '—' : estado.diamantesPendentes;
    $('tentativas').textContent = estado.tentativas;
    $('badgeTreino').hidden     = !treino;
    $('btnModo').textContent    = treino ? 'Voltar ao desafio do dia' : 'Modo treino';
    $('btnModo').classList.toggle('ativo', treino);
    $('btnNovoTreino').hidden   = !treino;
    $('btnPartilhar').hidden    = estado.palpitesDados.length === 0;
  }

  function celula(texto, classe, html = false) {
    const c = document.createElement('div');
    c.classList.add('guess-cell');
    if (classe) c.classList.add(classe);
    if (html) c.innerHTML = texto; else c.textContent = texto;
    return c;
  }

  function renderizarLinha(p, animar) {
    const s = secreto();
    const r = comparar(p, s);
    const row = document.createElement('div');
    row.classList.add('guess-row');
    if (!animar) row.style.animation = 'none';

    const cAvatar = document.createElement('div');
    cAvatar.classList.add('guess-cell');
    cAvatar.appendChild(criarAvatar(p));
    row.appendChild(cAvatar);

    row.appendChild(celula(p.nome, r.nome));
    row.appendChild(celula(p.genero, r.genero));
    row.appendChild(celula(p.raca, r.raca));
    row.appendChild(celula(p.afiliacao, r.afiliacao));

    const setaAlt = r.dAltura === 0 ? '' : r.dAltura > 0 ? '<span class="arrow-down">▼</span>' : '<span class="arrow-up">▲</span>';
    row.appendChild(celula(`${escapar(p.altura)} cm ${setaAlt}`, r.altura, true));

    const setaArco = r.dArco === 0 ? '' : r.dArco > 0 ? '<span class="arrow-down">▼ mais cedo</span>' : '<span class="arrow-up">▲ mais tarde</span>';
    row.appendChild(celula(`${escapar(ARCOS[p.primeiroArco] || 'Arco ' + p.primeiroArco)} ${setaArco}`, r.arco, true));

    row.appendChild(celula(p.estado, r.estado));
    $('guessesRows').prepend(row);
  }

  function textosDicas(s) {
    return [
      '💡 O personagem é do género: ' + s.genero,
      '💡 A raça do personagem é: ' + s.raca,
      '💡 A afiliação é: ' + s.afiliacao,
    ];
  }

  const dicasDisponiveis = () => modo === 'treino' || estado.tentativas >= TENTATIVAS_DICAS;

  function atualizarDicas() {
    const ok = dicasDisponiveis();
    for (let i = 1; i <= 3; i++) {
      const btn = $('hint' + i);
      const usada = estado.dicasUsadas.includes(i);
      btn.classList.remove('locked', 'unlocked', 'used');
      btn.classList.add(usada ? 'used' : ok ? 'unlocked' : 'locked');
      btn.querySelector('.hint-lock').innerHTML = usada ? IC.visto : ok ? IC.lampada : IC.cadeado;
      btn.querySelector('.hint-cost').textContent = usada ? 'Ver' : 'Grátis';
    }
    const gratis = modo === 'treino' ? DICAS_GRATIS : Math.max(0, DICAS_GRATIS - estado.dicasUsadas.length);
    $('dicasRestantes').textContent = modo === 'treino' ? 'treino: grátis' : `${gratis} gratuitas restantes`;
  }

  async function usarDica(num) {
    const out = $('hintResult');
    const textos = textosDicas(secreto());
    if (estado.dicasUsadas.includes(num)) { out.textContent = textos[num - 1]; return; } // rever não cobra
    if (estado.jogoTerminado) return;
    if (!dicasDisponiveis()) { out.textContent = `⚠ Só podes usar dicas a partir da ${TENTATIVAS_DICAS}.ª tentativa!`; return; }
    estado.dicasUsadas.push(num);
    out.textContent = textos[num - 1];
    atualizarUI(); atualizarDicas();
    await guardarProgresso();
  }

  // ── Pesquisa ──────────────────────────────────────────────
  function ligarPesquisa() {
    const input = $('searchInput');
    const sug = $('searchSuggestions');
    input.addEventListener('input', function () {
      const q = this.value.trim().toLowerCase();
      sug.innerHTML = '';
      if (!q) { sug.classList.remove('open'); return; }
      const res = PERSONAGENS.filter((p) => p.nome.toLowerCase().includes(q) && !estado.palpitesDados.includes(p.nome)).slice(0, 6);
      if (!res.length) { sug.classList.remove('open'); return; }
      res.forEach((p) => {
        const item = document.createElement('div');
        item.classList.add('suggestion-item');
        item.appendChild(criarAvatar(p, true));
        const nome = document.createElement('div');
        nome.className = 'suggestion-name';
        nome.textContent = p.nome;
        item.appendChild(nome);
        item.addEventListener('click', () => { input.value = p.nome; sug.classList.remove('open'); submeterPalpite(); });
        sug.appendChild(item);
      });
      sug.classList.add('open');
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.game-search-wrap')) sug.classList.remove('open'); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submeterPalpite(); });
    $('btnSubmeter').addEventListener('click', submeterPalpite);
  }

  async function submeterPalpite() {
    if (estado.jogoTerminado) return;
    const input = $('searchInput');
    const nome = input.value.trim();
    if (!nome) return;
    const p = PERSONAGENS.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
    if (!p) { input.style.borderColor = '#f87171'; setTimeout(() => (input.style.borderColor = ''), 800); return; }
    if (estado.palpitesDados.includes(p.nome)) { input.value = ''; return; }

    estado.palpitesDados.push(p.nome);
    estado.tentativas++;
    const r = comparar(p, secreto());
    const correto = r.nome === 'correct';
    if (modo === 'diario') {
      if (!correto) estado.pontos = Math.max(0, estado.pontos - CUSTO_TENTATIVA);
      aplicarDiamantes(estado, r, estado.tentativas);
    }

    renderizarLinha(p, true);
    atualizarUI(); atualizarDicas();
    input.value = '';
    $('searchSuggestions').classList.remove('open');

    if (correto) await terminarJogo(true);
    else if (estado.tentativas >= MAX_TENTATIVAS) await terminarJogo(false);
    else await guardarProgresso();
  }

  // ── Fim do jogo ───────────────────────────────────────────
  function bloquearEntrada(bloquear) {
    $('searchInput').disabled = bloquear;
    if (bloquear) $('btnSubmeter').setAttribute('disabled', '');
    else $('btnSubmeter').removeAttribute('disabled');
  }

  function mostrarResultado(rolar = true) {
    const ganhou = ganhouEstado(estado);
    const treino = modo === 'treino';
    $('resultIcon').textContent  = ganhou ? '🎉' : '😔';
    $('resultTitle').textContent = ganhou ? 'Acertaste!' : 'Não foi desta...';
    $('resultText').textContent  = ganhou
      ? (treino ? `Encontraste em ${estado.tentativas} tentativa(s).` : `Encontraste em ${estado.tentativas} tentativa(s) com ${Math.max(0, estado.pontos)} pontos!`)
      : `O personagem era: ${secreto().nome}`;
    $('resultDiamonds').textContent = !treino && estado.diamantesPendentes > 0
      ? (estado.claimFeito ? `💎 ${estado.diamantesPendentes} diamantes recebidos` : `💎 +${estado.diamantesPendentes} diamantes para receber!`)
      : '';

    const acoes = $('resultAcoes');
    acoes.innerHTML = '';
    const bPart = document.createElement('button');
    bPart.className = 'btn-acao ico-partilhar'; bPart.textContent = 'Partilhar resultado';
    bPart.addEventListener('click', () => partilhar(bPart));
    acoes.appendChild(bPart);
    if (treino) {
      const bNovo = document.createElement('button');
      bNovo.className = 'btn-acao ico-novo'; bNovo.textContent = 'Novo treino';
      bNovo.addEventListener('click', novoTreino);
      acoes.appendChild(bNovo);
    }

    $('gameResult').style.display = 'block';
    if (rolar) $('gameResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
    bloquearEntrada(true);

    document.getElementById('btnClaim')?.remove();
    if (!treino && estado.diamantesPendentes > 0) mostrarBotaoClaim();
  }

  async function terminarJogo(ganhou) {
    estado.jogoTerminado = true;
    if (ganhou && modo === 'diario') registarVitoriaLocal();
    mostrarResultado(true);
    await guardarProgresso();
  }

  // ── Vitórias do dia (para a conquista «Maratonista») ──────
  const CHAVE_VITORIAS = 'anigma_vitorias_dia';
  function lerVitoriasLocais() {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_VITORIAS) || 'null');
      return v && v.data === hojeUTC() && Array.isArray(v.jogos) ? v.jogos : [];
    } catch (e) { return []; }
  }
  function registarVitoriaLocal() {
    const jogos = new Set(lerVitoriasLocais());
    jogos.add(CFG.id);
    localStorage.setItem(CHAVE_VITORIAS, JSON.stringify({ data: hojeUTC(), jogos: [...jogos] }));
  }

  async function contarJogosGanhosHoje(uid) {
    const ganhos = new Set(lerVitoriasLocais());
    if (ganhouEstado(diario)) ganhos.add(CFG.id);
    await Promise.all(Object.entries(JOGOS).filter(([id]) => id !== CFG.id && !ganhos.has(id)).map(async ([id, j]) => {
      try {
        const { data, error } = await window.supabaseClient.from(j.tabela)
          .select(`${col('jogo_terminado', j.sufixo)},${col('tentativas', j.sufixo)},${col('ultimo_jogo', j.sufixo)}`)
          .eq('user_id', uid).maybeSingle();
        if (error || !data) return;
        if (data[col('ultimo_jogo', j.sufixo)] === hojeUTC() && data[col('jogo_terminado', j.sufixo)] &&
            (data[col('tentativas', j.sufixo)] || 0) < MAX_TENTATIVAS) ganhos.add(id);
      } catch (e) { /* tabela em falta: ignora */ }
    }));
    return ganhos.size;
  }

  // ── Reclamar recompensas ──────────────────────────────────
  function mostrarBotaoClaim() {
    const resultEl = $('gameResult');
    const diamantes = estado.diamantesPendentes;
    const pontos = Math.max(0, estado.pontos);
    const btn = document.createElement('button');
    btn.id = 'btnClaim';
    btn.className = 'btn-claim';

    if (!sessao) {
      if (estado.claimFeito) {
        btn.textContent = 'Criar Conta para receber';
        btn.onclick = () => (typeof sairDaPagina === 'function' ? sairDaPagina('../register.html') : (location.href = '../register.html'));
        resultEl.appendChild(btn);
        return;
      }
      btn.innerHTML = `<div>💎 ${diamantes} Diamantes · ⭐ ${pontos} Pontos</div><div style="font-size:.65rem;font-weight:400;opacity:.9;margin-top:2px;">Só podes receber com uma conta</div>`;
      btn.style.flexDirection = 'column';
      btn.onclick = async () => {
        let pend = {};
        try { pend = JSON.parse(localStorage.getItem('anigma_pending_rewards') || '{}') || {}; } catch (e) { pend = {}; }
        localStorage.setItem('anigma_pending_rewards', JSON.stringify({
          diamantes: (pend.diamantes || 0) + diamantes, pontos: (pend.pontos || 0) + pontos,
        }));
        estado.claimFeito = true;
        await guardarProgresso();
        $('resultText').innerHTML = 'As tuas recompensas foram guardadas! <br><strong>Cria uma conta para as receber.</strong>';
        btn.textContent = 'Criar Conta';
        btn.onclick = () => (typeof sairDaPagina === 'function' ? sairDaPagina('../register.html') : (location.href = '../register.html'));
      };
      resultEl.appendChild(btn);
      return;
    }

    if (estado.claimFeito) return;
    btn.innerHTML = `💎 Receber ${diamantes} Diamantes · ⭐ +${pontos} Pontos`;
    btn.onclick = () => reclamar(btn, diamantes, pontos);
    resultEl.appendChild(btn);
  }

  async function reclamar(btn, diamantes, pontos) {
    if (estado.claimFeito || aReclamar) return;
    aReclamar = true;
    btn.disabled = true; btn.textContent = 'A guardar...';
    const cliente = window.supabaseClient;
    const uid = sessao.user.id;
    const hoje = hojeUTC();
    const ontem = ontemUTC();

    try {
      // 1) Recompensa: RPC do servidor; sem ela, UPDATE direto
      let viaRpc = false;
      const rpc = await cliente.rpc('anigma_reclamar_jogo', { p_jogo: CFG.id, p_pontos: pontos, p_diamantes: diamantes });
      if (!rpc.error) viaRpc = true;
      else if (rpc.error.code === 'AN001') {
        // O servidor já pagou este jogo hoje (outro separador ou dispositivo)
        estado.claimFeito = true;
        await guardarProgresso();
        btn.textContent = '✓ Já recebido hoje'; btn.style.opacity = '0.5';
        return;
      }
      else if (!funcaoEmFalta(rpc.error)) throw rpc.error;

      const statsRes = await cliente.from('profile_stats').select('*').eq('user_id', uid).maybeSingle();
      if (statsRes.error) throw statsRes.error;
      const stats = statsRes.data;
      if (!stats && !viaRpc) throw new Error('A tua conta não tem registo de estatísticas (profile_stats).');

      let pontosAntes, pontosDepois, diamantesDepois;
      if (viaRpc) {
        pontosDepois    = stats?.pontos_totais || 0;
        pontosAntes     = Math.max(0, pontosDepois - pontos);
        diamantesDepois = stats?.diamantes || 0;
      } else {
        pontosAntes     = stats.pontos_totais || 0;
        pontosDepois    = pontosAntes + pontos;
        diamantesDepois = (stats.diamantes || 0) + diamantes;
        const { error } = await cliente.from('profile_stats')
          .update({ diamantes: diamantesDepois, pontos_totais: pontosDepois }).eq('user_id', uid);
        if (error) throw error;
      }

      // 2) Marcar como recebido antes de tudo o resto, para não haver segunda vez
      estado.claimFeito = true;
      await guardarProgresso();
      btn.textContent = '✓ Recebido!'; btn.style.opacity = '0.5';
      $('resultDiamonds').textContent = `💎 ${diamantes} diamantes recebidos`;
      animarDiamantesParaHeader(diamantes, btn);
      if (typeof atualizarHeaderStats === 'function') atualizarHeaderStats(diamantesDepois, pontosDepois);

      // 3) Estatísticas para conquistas (falhas aqui não anulam a recompensa)
      let s = stats || {};
      try {
        const ganhou = ganhouEstado(diario);
        const upd = {};
        let streak = s.current_streak || 0;
        if (s.last_streak_date !== hoje) streak = s.last_streak_date === ontem ? streak + 1 : 1;
        upd.current_streak = streak; upd.last_streak_date = hoje;
        if (ganhou && diario.tentativas === 1) upd.acertos_primeira_tentativa = (s.acertos_primeira_tentativa || 0) + 1;
        const erros = ganhou ? diario.tentativas - 1 : diario.tentativas;
        if (erros > (s.maior_sequencia_erros || 0)) upd.maior_sequencia_erros = erros;
        if (ganhou && s.last_ambos_modos_date !== hoje && (await contarJogosGanhosHoje(uid)) >= 2) {
          upd.streak_ambos_modos = s.last_ambos_modos_date === ontem ? (s.streak_ambos_modos || 0) + 1 : 1;
          upd.last_ambos_modos_date = hoje;
        }
        if (stats) {
          const { error } = await cliente.from('profile_stats').update(upd).eq('user_id', uid);
          if (error) console.warn('[motor] Erro a atualizar estatísticas:', error);
          else s = { ...s, ...upd };
        }

        // Season Pass e semana (só se existirem)
        if (typeof window.spAddXp === 'function') {
          try {
            await window.spAddXp('jogar');
            if (ganhou) await window.spAddXp(diario.tentativas === 1 ? 'primeira_tent' : diario.tentativas <= 3 ? 'acertar_top3' : 'acertar');
            // XP de streak: 1× por dia (flag local); o teto diário do anigma_sp_add_xp protege no servidor
            const chaveStreakXp = `anigma_sp_streak_xp_${uid}_${hoje}`;
            let jaDado = false;
            try { jaDado = localStorage.getItem(chaveStreakXp) === '1'; } catch (e) { /* sem storage */ }
            if (streak > 0 && !jaDado) {
              const ganhoStreak = await window.spAddXp('streak');
              if (ganhoStreak !== undefined) { try { localStorage.setItem(chaveStreakXp, '1'); } catch (e) { /* sem storage */ } }
            }
          } catch (e) { console.warn('[motor] Season Pass:', e); }
        }
        if (typeof window.weeklyRewards?.registarPontosSemana === 'function') {
          try { await window.weeklyRewards.registarPontosSemana(uid, pontos); } catch (e) { console.warn('[motor] Semana:', e); }
        }

        if (typeof window.handleLevelUp === 'function') await window.handleLevelUp(uid, pontosAntes, pontosDepois);

        if (typeof window.verificarConquistas === 'function') {
          const perfil = await perfilParaConquistas(uid, s);
          await window.verificarConquistas(perfil);
        }
      } catch (e) { console.warn('[motor] Pós-recompensa:', e); }
    } catch (e) {
      console.error('[motor] Erro ao reclamar:', e);
      btn.textContent = 'Erro! Tenta de novo.';
      btn.disabled = false;
    } finally {
      aReclamar = false;
    }
  }

  // Perfil completo no formato que achievements.js espera (id + stats + cosméticos + jogos)
  async function perfilParaConquistas(uid, stats) {
    const c = window.supabaseClient;
    const umaLinha = async (q) => { try { const { data } = await q.maybeSingle(); return data || {}; } catch (e) { return {}; } };
    const [perfil, cosmeticos, sp, db, jjk] = await Promise.all([
      umaLinha(c.from('profiles').select('id,username').eq('id', uid)),
      umaLinha(c.from('profile_cosmetics').select('*').eq('user_id', uid)),
      umaLinha(c.from('season_pass').select('season_pass_level').eq('user_id', uid)),
      umaLinha(c.from('game_state_db').select('pontos_db,tentativas_db').eq('user_id', uid)),
      umaLinha(c.from('game_state_jjk').select('pontos_jjk,tentativas_jjk').eq('user_id', uid)),
    ]);
    return {
      ...stats, ...db, ...jjk, ...sp,
      unlocked_achievements: cosmeticos.unlocked_achievements || [],
      unlocked_titles:       cosmeticos.unlocked_titles || [],
      unlocked_avatars:      cosmeticos.unlocked_avatars || [],
      unlocked_name_styles:  cosmeticos.unlocked_name_styles || [],
      username: perfil.username,
      id: uid,
    };
  }

  function animarDiamantesParaHeader(quantidade, origemEl) {
    const headerEl = $('headerDiamantes');
    if (!headerEl || !quantidade) return;
    const destino = headerEl.getBoundingClientRect();
    const origem = origemEl.getBoundingClientRect();
    const total = Math.min(quantidade, 10);
    for (let i = 0; i < total; i++) {
      setTimeout(() => {
        const gem = document.createElement('div');
        gem.textContent = '💎';
        gem.style.cssText = `position:fixed;left:${origem.left + origem.width / 2}px;top:${origem.top + origem.height / 2}px;font-size:1.2rem;z-index:9999;pointer-events:none;transition:left .8s cubic-bezier(.2,.8,.4,1),top .8s cubic-bezier(.2,.8,.4,1),opacity .8s,transform .8s;`;
        document.body.appendChild(gem);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          gem.style.left = destino.left + destino.width / 2 + 'px';
          gem.style.top = destino.top + destino.height / 2 + 'px';
          gem.style.opacity = '0';
          gem.style.transform = 'scale(0.3)';
        }));
        setTimeout(() => {
          gem.remove();
          if (i === total - 1) { headerEl.style.color = '#ffd700'; setTimeout(() => (headerEl.style.color = ''), 500); }
        }, 900);
      }, i * 80);
    }
  }

  // ── Partilhar ─────────────────────────────────────────────
  function textoPartilha() {
    const s = secreto();
    const quadrado = (c) => (c === 'correct' ? '🟩' : c === 'close' ? '🟨' : '🟥');
    const linhas = estado.palpitesDados.map((nome) => {
      const r = comparar(porNome(nome), s);
      return ['genero', 'raca', 'afiliacao', 'altura', 'arco', 'estado'].map((k) => quadrado(r[k])).join('') + (r.nome === 'correct' ? ' ✅' : '');
    });
    const n = estado.tentativas;
    const resumo = estado.jogoTerminado
      ? (ganhouEstado(estado) ? `Acertei em ${n} tentativa${n === 1 ? '' : 's'}` : `Não acertei em ${n} tentativas`)
      : `Em curso · ${n} tentativa${n === 1 ? '' : 's'}`;
    const cabeca = `ANIGMA · ${CFG.nome} · ${modo === 'treino' ? 'treino' : hojeUTC()}`;
    const link = location.origin && location.origin !== 'null' ? location.origin + location.pathname : '';
    return [cabeca, resumo, ...linhas, link].filter(Boolean).join('\n');
  }

  async function copiarTexto(texto) {
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(texto); return true; }
    } catch (e) { /* cai no método antigo */ }
    const ta = document.createElement('textarea');
    ta.value = texto; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-1000px;opacity:0;';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  async function partilhar(btn) {
    if (!estado.palpitesDados.length) return;
    const original = btn.textContent;
    const ok = await copiarTexto(textoPartilha());
    btn.textContent = ok ? '✓ Copiado!' : '⚠ Não foi possível copiar';
    setTimeout(() => (btn.textContent = original), 2000);
  }

  // ── Modo treino ───────────────────────────────────────────
  function indiceAleatorio(excluir) {
    if (PERSONAGENS.length < 2) return 0;
    let i;
    do { i = Math.floor(Math.random() * PERSONAGENS.length); } while (i === excluir);
    return i;
  }

  function renderizarTudo() {
    $('guessesRows').innerHTML = '';
    $('hintResult').textContent = '';
    $('gameResult').style.display = 'none';
    $('resultAcoes').innerHTML = '';
    document.getElementById('btnClaim')?.remove();
    bloquearEntrada(false);
    estado.palpitesDados.forEach((nome) => { const p = porNome(nome); if (p) renderizarLinha(p, false); });
    atualizarUI(); atualizarDicas();
    if (estado.jogoTerminado) mostrarResultado(false);
  }

  function novoTreino() {
    const anterior = modo === 'treino' ? estado.secretoIdx : diario.secretoIdx;
    estado = estadoNovo(indiceAleatorio(anterior), 0);
    modo = 'treino';
    renderizarTudo();
    $('searchInput').focus();
  }

  function alternarModo() {
    if (modo === 'treino') { modo = 'diario'; estado = diario; renderizarTudo(); }
    else novoTreino();
  }

  // ── Contador até à meia-noite UTC ─────────────────────────
  function iniciarTimer() {
    function atualizar() {
      const agora = new Date();
      const proxima = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate() + 1);
      const diff = Math.max(0, proxima - agora.getTime());
      const h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
      $('timer').textContent = [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
      if (hojeUTC() !== diaCarregado && $('avisoJogo').dataset.novoDia !== '1') {
        $('avisoJogo').dataset.novoDia = '1';
        mostrarAviso('Já há um novo personagem do dia. <button class="btn-acao" onclick="location.reload()">Recarregar</button>');
      }
    }
    atualizar();
    setInterval(atualizar, 1000);
  }

  // ── Arranque ──────────────────────────────────────────────
  async function iniciarJogo() {
    ligarPesquisa();
    $('hintsButtons').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dica]');
      if (b) usarDica(Number(b.dataset.dica));
    });
    $('btnModo').addEventListener('click', alternarModo);
    $('btnNovoTreino').addEventListener('click', novoTreino);
    $('btnPartilhar').addEventListener('click', () => partilhar($('btnPartilhar')));
    iniciarTimer();
    atualizarUI(); atualizarDicas();
    await carregarProgresso();
    if (modo === 'diario') renderizarTudo();
  }

  desenharPagina();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarJogo);
  else iniciarJogo();

  // Compatibilidade com onclick antigos
  window.submeterPalpite = submeterPalpite;
  window.usarDica = usarDica;
})();
