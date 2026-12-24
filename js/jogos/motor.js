// motor.js — ANIGMA: motor partilhado dos jogos «adivinha o personagem do dia» (interface e gravação).
// As regras puras (comparação, diamantes, personagem do dia, partilha) estão em regras.js.
//
// Cada jogo tem uma entrada em js/paginas/jogo-<jogo>.js que chama:
//   iniciarMotor(JOGOS.<jogo>, DADOS)
//   CFG   = { id, nome, subtitulo, tabela, sufixo, chaveLocal, pontosIniciais, cores }  (jogos.js)
//   DADOS = { personagens: [...], arcos: { n: 'Nome do arco' } }  (js/jogos/dados/<jogo>.js)
// O HTML da página está em pagina.js e já vem no jogos/<jogo>.html; o motor só lhe dá vida.

import { supabaseClient, anigmaRpc } from '../core/supabase.js';
import { CHAVE_SESSAO } from '../core/config.js';
import { anigmaEscape as escapar } from '../core/util.js';
import { atualizarHeaderStats, showLevelUpModal } from '../core/auth.js';
import { spRegistarXp } from '../features/season-pass-nucleo.js';
import { verificarConquistas } from '../features/conquistas.js';
import { anigmaToast } from '../ui/layout.js';
import { comMoedas, textoComMoedas } from '../ui/moedas.js';
import { IC, htmlPaginaJogo } from './pagina.js';
import IMAGENS from './dados/imagens.js';
import {
  CUSTO_TENTATIVA, DICAS_GRATIS, TENTATIVAS_DICAS, MAX_TENTATIVAS, CARACTERISTICAS,
  hojeUTC, indicePersonagemDoDia, comparar, aplicarDiamantes, recalcularDiamantes, textoPartilha as textoPartilhaRegras,
} from './regras.js';
import {
  diaMudou, chaveDaCopia, copiaDoDia, uidGuardado, fundirProgresso, comPrazo, criarGravador,
  CHAVE_PENDENTES, lerPendentes, somarPendentes, textoGuardadas, situacaoDaLinha, juntarSeparadores, palpiteGemeo,
} from './progresso.js';

const PRAZO_REDE = 8000; // cada pedido do progresso; passado isto, segue-se sem ele
const PRAZO_RELER = 4000; // a releitura antes de gravar não pode atrasar muito a gravação
const FICOU_PARA_TRAS = 'A tua conta já está num desafio mais recente: este separador ficou para trás.';

export function iniciarMotor(CFG, DADOS) {
  if (!CFG || !DADOS) { console.error('[motor] Falta a configuração ou os dados do jogo.'); return; }

  const PERSONAGENS = DADOS.personagens;
  const ARCOS       = DADOS.arcos || {};

  // ── Regras (as constantes comuns estão em regras.js) ──────
  const PONTOS_INICIAIS  = CFG.pontosIniciais;

  const col = (nome, sufixo = CFG.sufixo) => `${nome}_${sufixo}`;

  // ── Utilitários ───────────────────────────────────────────
  const $ = (id) => document.getElementById(id);
  const porNome = (nome) => PERSONAGENS.find((p) => p.nome === nome);

  function tabelaEmFalta(err) {
    if (!err) return false;
    return err.code === '42P01' || err.code === 'PGRST205' ||
      /does not exist|could not find the table|relation .* does not exist/i.test(err.message || '');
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
    const foto = p.img || IMAGENS[CFG.id]?.[p.nome];
    if (foto) {
      const img = document.createElement('img');
      img.src = foto; img.alt = p.nome;
      img.width = img.height = pequeno ? 36 : 40;
      img.loading = 'lazy'; img.decoding = 'async';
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

  const inicio = new Date();         // o dia do jogo é o da carga da página, até ao fim
  let diario = estadoNovo(indicePersonagemDoDia(PERSONAGENS.length, inicio), PONTOS_INICIAIS);
  let estado = diario;
  let modo = 'diario';               // 'diario' | 'treino'
  let sessao = null;
  let armazenamento = 'local';       // 'local' | 'remoto'
  let linhaSemData = false;          // a linha da conta ainda não diz de que dia é
  let linhaNoFuturo = false;         // a data da conta parece futura: não se grava só por abrir
  let jogou = false;                 // há um palpite ou uma dica desta página ainda por entregar
  let aReclamar = false;
  const diaCarregado = hojeUTC(inicio);
  let pronto = false;                // o progresso já foi lido: antes disso não se joga o desafio
  let fechado = '';                  // '' | 'dia' (há um desafio novo) | 'conta' (mudou a sessão)

  const secreto = () => PERSONAGENS[estado.secretoIdx];
  const ganhouEstado = (e) => e.palpitesDados.includes(PERSONAGENS[e.secretoIdx].nome);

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
      recalcularDiamantes(e, PERSONAGENS); // gravações antigas sem os campos novos
    }
  }

  // ── Armazenamento local (convidado, tabela em falta, ou cópia do que vai para a conta) ───
  const chaveLocal = () => chaveDaCopia(CFG.chaveLocal, sessao?.user.id);

  function lerCopia() {
    try { return copiaDoDia(localStorage.getItem(chaveLocal()), diaCarregado); } catch (e) { return null; }
  }

  // O desafio do dia deste separador, no formato da cópia local
  function registo() {
    const e = diario;
    return {
      data: diaCarregado, pontos: e.pontos, tentativas: e.tentativas,
      jogoTerminado: e.jogoTerminado, claimFeito: e.claimFeito,
      palpites: e.palpitesDados, dicas: e.dicasUsadas,
      diamantesPendentes: e.diamantesPendentes,
      primeiroAmarelo: e.primeiroAmarelo, primeiroVerde: e.primeiroVerde,
    };
  }

  function guardarLocal() {
    try {
      localStorage.setItem(chaveLocal(), JSON.stringify(registo()));
      return true;
    } catch (err) { console.warn('[motor] O browser não deixou guardar:', err); return false; }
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
      [col('ultimo_jogo')]: diaCarregado, [col('palpites')]: '[]',
    };
  }

  // ── Avisos no topo do jogo ────────────────────────────────
  const avisos = { carga: '', gravacao: '', fim: '' };

  function definirAviso(tipo, html) {
    avisos[tipo] = html;
    const el = $('avisoJogo');
    if (!el) return;
    const lista = fechado ? [avisos.fim] : [avisos.gravacao, avisos.carga].filter(Boolean);
    el.innerHTML = lista.map((t) => `<p>${t}</p>`).join('');
    el.hidden = !lista.length;
  }

  // Este desafio já não se joga, não se grava e não se recebe: só se abre o de hoje
  function fecharDesafio(motivo, texto) {
    if (fechado) return;
    fechado = motivo;
    const botao = motivo === 'dia' ? 'Abrir o desafio de hoje' : 'Recarregar';
    definirAviso('fim', `${texto} <button type="button" class="btn-acao" data-recarregar>${botao}</button>`);
    $('searchSuggestions').classList.remove('open');
    atualizarEntrada(); atualizarDicas(); travarRecompensa();
  }

  const avisarContaMudou = () => fecharDesafio('conta', 'A conta deste browser mudou. Nada deste separador é guardado.');

  // true se já não se pode continuar neste desafio
  function verificarFecho() {
    if (!fechado && diaMudou(diaCarregado)) {
      fecharDesafio('dia', 'Há um desafio novo! O anterior fechou à meia-noite (UTC): o que fizeres nele já não é guardado nem recebido.');
    }
    return !!fechado;
  }

  // ── Ler o progresso ───────────────────────────────────────
  async function lerSessao() {
    try {
      const { data } = await comPrazo(() => supabaseClient.auth.getSession(), PRAZO_REDE);
      if (data?.session) return data.session;
    } catch (e) { console.warn('[motor] Sessão por confirmar:', e); }
    // Sem resposta mas com uma sessão guardada: o progresso é dessa conta, nunca de convidado
    let uid = null;
    try { uid = uidGuardado(localStorage.getItem(CHAVE_SESSAO)); } catch (e) { /* sem armazenamento */ }
    return uid ? { user: { id: uid }, porConfirmar: true } : null;
  }

  async function contaMudou() {
    try {
      const { data, error } = await comPrazo(() => supabaseClient.auth.getSession(), PRAZO_REDE);
      return !error && (data?.session?.user?.id || null) !== sessao.user.id;
    } catch (e) { return false; }
  }

  function usarSoLocal(aviso) {
    armazenamento = 'local';
    const copia = lerCopia();
    if (copia) aplicarGravado(diario, copia);
    if (aviso) definirAviso('carga', aviso);
  }

  const SEM_LEITURA = 'Não foi possível ler o teu progresso na conta. Por agora fica guardado só neste dispositivo: recarrega a página quando a ligação voltar.';

  // Devolve true se a conta tiver de ser atualizada com o que ficou no estado
  async function carregarProgresso() {
    const cliente = supabaseClient;
    sessao = await lerSessao();
    if (!sessao) { usarSoLocal(); return false; }
    if (sessao.porConfirmar) { usarSoLocal(SEM_LEITURA); return false; }

    const uid = sessao.user.id;
    try {
      const jogoRes = await comPrazo((sinal) => cliente.from(CFG.tabela).select('*').eq('user_id', uid).abortSignal(sinal).maybeSingle(), PRAZO_REDE);

      if (jogoRes.error) {
        if (tabelaEmFalta(jogoRes.error)) {
          console.info(`[motor] Tabela ${CFG.tabela} ainda não existe: o progresso fica neste dispositivo.`);
          usarSoLocal('O progresso deste jogo fica guardado só neste dispositivo, por agora. As recompensas vão para a tua conta.');
        } else {
          console.warn('[motor] Erro a ler o estado do jogo:', jogoRes.error);
          usarSoLocal(SEM_LEITURA);
        }
        return false;
      }

      let linha = jogoRes.data;
      if (!linha) {
        const nova = { user_id: uid, ...linhaInicial() };
        const ins = await comPrazo((sinal) => cliente.from(CFG.tabela).insert(nova).abortSignal(sinal), PRAZO_REDE);
        if (ins.error) {
          console.warn('[motor] Não foi possível criar a linha de estado:', ins.error);
          usarSoLocal('Ainda não tens registo neste jogo e não foi possível criá-lo. Por agora o progresso fica guardado só neste dispositivo.');
          return false;
        }
        linha = nova;
      }

      const situacao = situacaoDaLinha(linha[col('ultimo_jogo')], diaCarregado);
      if (situacao === 'adiante') {
        fecharDesafio('dia', 'A tua conta já está num desafio mais recente. Se o botão não resolver, confirma a data deste dispositivo.');
        return false;
      }
      armazenamento = 'remoto';
      verData(situacao);
      // linha de outro dia: começa-se do zero (ou da cópia de hoje, se uma gravação falhou)
      const { gravado, porGravar } = fundirProgresso(situacao === 'hoje' ? lerRemoto(linha) : null, lerCopia());
      if (gravado) aplicarGravado(diario, gravado);
      return porGravar;
    } catch (e) {
      console.warn('[motor] Erro ao carregar progresso:', e);
      usarSoLocal(SEM_LEITURA);
      return false;
    }
  }

  // Sem data, ou com uma no futuro, grava-se sem «lte»
  function verData(situacao) {
    linhaNoFuturo = situacao === 'futuro';
    linhaSemData = linhaNoFuturo || situacao === 'sem-data';
  }

  // ── Outros separadores ────────────────────────────────────
  // Junta o que outro separador ou aparelho guardou ao que este tem.
  function juntar(guardado) {
    const nada = { mudou: false, porGravar: true };
    if (!guardado || verificarFecho()) return nada;
    // Como na carga, nomes que já não estão na lista não contam (senão parecia sempre diferente)
    guardado = { ...guardado, palpites: (guardado.palpites || []).map((x) => (typeof x === 'string' ? x : x?.nome)).filter((n) => porNome(n)) };
    const junto = juntarSeparadores(guardado, registo(), { segredo: PERSONAGENS[diario.secretoIdx].nome, pontosIniciais: PONTOS_INICIAIS });
    if (junto.mudou) {
      aplicarGravado(diario, junto.gravado);
      if (modo === 'diario') {
        const dica = $('hintResult').textContent; // redesenhar não apaga a dica que se está a ler
        renderizarTudo();
        $('hintResult').textContent = dica;
      }
    }
    return junto;
  }

  // Relê a linha da conta. Se a leitura falhar, segue-se como se nada houvesse de novo.
  async function juntarAConta() {
    const nada = { mudou: false, porGravar: true };
    try {
      const { data: linha, error } = await comPrazo((sinal) => supabaseClient.from(CFG.tabela).select('*')
        .eq('user_id', sessao.user.id).abortSignal(sinal).maybeSingle(), PRAZO_RELER);
      if (error || !linha) return { ...nada, falhou: true };
      const situacao = situacaoDaLinha(linha[col('ultimo_jogo')], diaCarregado);
      if (situacao === 'adiante') { fecharDesafio('dia', FICOU_PARA_TRAS); return nada; }
      verData(situacao);
      return situacao === 'hoje' ? juntar(lerRemoto(linha)) : nada;
    } catch (e) { console.warn('[motor] Não foi possível reler o progresso:', e); return { ...nada, falhou: true }; }
  }

  // Primeiro a cópia deste browser; com conta, também a linha, que pode vir de outro aparelho
  async function juntarOGuardado() {
    const retrato = () => JSON.stringify([diario.palpitesDados, [...diario.dicasUsadas].sort(), diario.jogoTerminado, diario.claimFeito]);
    const antes = retrato();
    let { porGravar } = juntar(lerCopia());
    let lido = true;
    if (armazenamento !== 'local' && !verificarFecho()) {
      const conta = await juntarAConta();
      porGravar = conta.porGravar;
      lido = !conta.falhou;
    }
    // Conta o resultado: uma cópia velha que a conta desfaz a seguir não é novidade nenhuma
    return { porGravar, lido, mudou: retrato() !== antes };
  }

  // ── Gravar ────────────────────────────────────────────────
  // Uma tentativa de pôr o estado do desafio onde ele mora: 'ok', 'falhou' ou 'parar'
  async function gravar() {
    if (verificarFecho()) return 'parar';
    const { porGravar } = await juntarOGuardado(); // nunca se grava às cegas por cima de outro separador
    if (verificarFecho()) return 'parar';
    if (armazenamento === 'local') {
      const feito = guardarLocal();
      definirAviso('gravacao', feito ? '' : 'Este browser não deixou guardar o progresso: se recarregares a página, perde-se.');
      return feito ? 'ok' : 'parar';
    }

    guardarLocal(); // antes de enviar: se o pedido falhar ou a página fechar, não se perde
    if (!porGravar) { jogou = false; definirAviso('gravacao', ''); return 'ok'; } // a conta já tem tudo
    const enviado = JSON.stringify(registo()); // para saber se se jogou enquanto o pedido ia a caminho
    const e = diario;
    const ultimo = col('ultimo_jogo');
    const valores = {
      [col('pontos')]: e.pontos, [col('tentativas')]: e.tentativas,
      [col('jogo_terminado')]: e.jogoTerminado, [col('claim_feito')]: e.claimFeito,
      [col('palpites')]: serializarRemoto(e), [ultimo]: diaCarregado,
    };
    try {
      // Nunca por cima de um dia mais recente; o select diz se a linha foi mesmo escrita.
      // Sem «or()»: em updates há versões do PostgREST em que dá erro (coluna que não existe).
      const { data, error } = await comPrazo((sinal) => {
        let pedido = supabaseClient.from(CFG.tabela).update(valores).eq('user_id', sessao.user.id);
        if (!linhaSemData) pedido = pedido.lte(ultimo, diaCarregado);
        return pedido.select('user_id').abortSignal(sinal);
      }, PRAZO_REDE);
      if (error) {
        console.warn('[motor] Erro ao guardar:', error);
        if (tabelaEmFalta(error)) { armazenamento = 'local'; return 'ok'; }
      } else if (data?.length) {
        linhaSemData = linhaNoFuturo = false;
        // Tudo entregue: daqui em diante, uma data futura na conta volta a não se escrever por cima
        if (JSON.stringify(registo()) === enviado) jogou = false;
        definirAviso('gravacao', '');
        return 'ok';
      }
      if (await contaMudou()) { avisarContaMudou(); return 'parar'; }
      if (error) return 'falhou';
      fecharDesafio('dia', FICOU_PARA_TRAS);
      return 'parar';
    } catch (err) { console.warn('[motor] Erro ao guardar:', err); return 'falhou'; }
  }

  const gravador = criarGravador({
    gravar,
    aoFalhar: () => definirAviso('gravacao', lerCopia()
      ? 'Não foi possível guardar o teu progresso na conta. Está guardado neste dispositivo e vamos tentar outra vez.'
      : 'Não foi possível guardar o teu progresso. Vamos tentar outra vez: não feches nem recarregues a página.'),
    aoRecuperar: () => { if (armazenamento === 'remoto') anigmaToast('Progresso guardado na tua conta.', 'ok'); },
  });

  // Grava o desafio do dia. A cópia local faz-se já, mesmo com um pedido anterior a caminho.
  function gravarDiario() {
    if (!pronto || verificarFecho()) return Promise.resolve();
    // Junta antes de escrever: a cópia é de todos os separadores deste browser
    if (armazenamento === 'remoto') { juntar(lerCopia()); guardarLocal(); }
    // A data da conta parece futura (pode ser o relógio deste aparelho que está atrasado): a
    // conta só se escreve depois de um palpite ou de uma dica
    if (linhaNoFuturo && !jogou) return Promise.resolve();
    return gravador.guardar();
  }

  // As ações do treino não gravam nada
  function guardarProgresso() {
    if (modo !== 'diario') return Promise.resolve();
    jogou = true;
    return gravarDiario();
  }

  // ── Página ────────────────────────────────────────────────
  function desenharPagina() {
    if (CFG.cores?.titulo) document.documentElement.style.setProperty('--jogo-titulo', CFG.cores.titulo);
    document.title = `ANIGMA — ${CFG.nome}`;
    // A página já vem no HTML (plugin do vite.config.js); só se desenha aqui se faltar
    if (!document.querySelector('.game-main')) {
      const cabecalho = document.querySelector('header.site-header');
      if (cabecalho) cabecalho.insertAdjacentHTML('afterend', htmlPaginaJogo(CFG));
      else document.body.insertAdjacentHTML('afterbegin', htmlPaginaJogo(CFG));
    }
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
    const ultimo = porNome(estado.palpitesDados.at(-1));
    $('notaPalpite').textContent = ultimo && palpiteGemeo(comparar(ultimo, secreto()))
      ? 'Tem as mesmas características, mas não é esta personagem.' : '';
  }

  const ESTADO_CELULA = { correct: 'certo', close: 'quase', wrong: 'errado' };

  function celula(texto, classe, html = false) {
    const c = document.createElement('div');
    c.classList.add('guess-cell');
    c.setAttribute('role', 'cell');
    if (classe) c.classList.add(classe);
    if (html) c.innerHTML = texto; else c.textContent = texto;
    // A cor não chega: o resultado também fica em texto para leitores de ecrã
    if (ESTADO_CELULA[classe]) {
      const sr = document.createElement('span');
      sr.className = 'sr-only';
      sr.textContent = ` (${ESTADO_CELULA[classe]})`;
      c.appendChild(sr);
    }
    return c;
  }

  function renderizarLinha(p, animar) {
    const s = secreto();
    const r = comparar(p, s);
    const row = document.createElement('div');
    row.classList.add('guess-row');
    row.setAttribute('role', 'row');
    if (!animar) row.style.animation = 'none';

    const cAvatar = document.createElement('div');
    cAvatar.classList.add('guess-cell');
    cAvatar.setAttribute('role', 'cell');
    cAvatar.appendChild(criarAvatar(p));
    row.appendChild(cAvatar);

    row.appendChild(celula(p.nome, r.nome));
    row.appendChild(celula(p.genero, r.genero));
    row.appendChild(celula(p.raca, r.raca));
    row.appendChild(celula(p.afiliacao, r.afiliacao));

    const setaAlt = r.dAltura === 0 ? '' : r.dAltura > 0
      ? '<span class="arrow-down" aria-hidden="true">▼</span><span class="sr-only">, o secreto é mais baixo</span>'
      : '<span class="arrow-up" aria-hidden="true">▲</span><span class="sr-only">, o secreto é mais alto</span>';
    row.appendChild(celula(`${escapar(String(p.altura).replace('.', ','))} cm ${setaAlt}`, r.altura, true));

    const setaArco = r.dArco === 0 ? '' : r.dArco > 0 ? '<span class="arrow-down">▼ mais cedo</span>' : '<span class="arrow-up">▲ mais tarde</span>';
    row.appendChild(celula(`${escapar(ARCOS[p.primeiroArco] || 'Arco ' + p.primeiroArco)} ${setaArco}`, r.arco, true));

    row.appendChild(celula(p.estado, r.estado));
    $('guessesRows').prepend(row);
    if (animar) {
      const certos = CARACTERISTICAS.filter((k) => r[k] === 'correct').length;
      anunciar(r.nome === 'correct' ? `${p.nome}: certo!` : `${p.nome}: errado. ${certos} de 6 características certas.`);
    }
  }

  // Texto para leitores de ecrã (região aria-live escondida)
  function anunciar(texto) {
    const el = $('anuncioJogo');
    if (!el) return;
    el.textContent = '';
    setTimeout(() => { el.textContent = texto; }, 50);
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
      btn.disabled = modo === 'diario' && (!pronto || (!!fechado && !usada));
    }
    const gratis = modo === 'treino' ? DICAS_GRATIS : Math.max(0, DICAS_GRATIS - estado.dicasUsadas.length);
    $('dicasRestantes').textContent = modo === 'treino' ? 'treino: grátis' : `${gratis} gratuitas restantes`;
  }

  async function usarDica(num) {
    const out = $('hintResult');
    const textos = textosDicas(secreto());
    if (estado.dicasUsadas.includes(num)) { out.textContent = textos[num - 1]; return; } // rever não cobra
    if (estado.jogoTerminado || (modo === 'diario' && (!pronto || verificarFecho()))) return;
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
    let ativa = -1; // índice da opção destacada (setas)

    const opcoes = () => [...sug.querySelectorAll('[role="option"]')];
    function fechar() {
      sug.classList.remove('open');
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      ativa = -1;
    }
    function destacar(i) {
      const ops = opcoes();
      if (!ops.length) return;
      ativa = (i + ops.length) % ops.length;
      ops.forEach((o, k) => { o.setAttribute('aria-selected', k === ativa ? 'true' : 'false'); o.classList.toggle('ativa', k === ativa); });
      input.setAttribute('aria-activedescendant', ops[ativa].id);
      ops[ativa].scrollIntoView({ block: 'nearest' });
    }

    input.addEventListener('input', function () {
      limparErro();
      const q = this.value.trim().toLowerCase();
      sug.innerHTML = '';
      fechar();
      if (!q) return;
      const res = PERSONAGENS.filter((p) => p.nome.toLowerCase().includes(q) && !estado.palpitesDados.includes(p.nome)).slice(0, 6);
      if (!res.length) return;
      res.forEach((p, i) => {
        const item = document.createElement('div');
        item.classList.add('suggestion-item');
        item.id = 'sugestao-' + i;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', 'false');
        const av = criarAvatar(p, true);
        if (av.tagName === 'IMG') av.alt = ''; // o nome já está no texto da opção
        av.setAttribute('aria-hidden', 'true');
        item.appendChild(av);
        const nome = document.createElement('div');
        nome.className = 'suggestion-name';
        nome.textContent = p.nome;
        item.appendChild(nome);
        item.addEventListener('click', () => { input.value = p.nome; fechar(); submeterPalpite(); });
        sug.appendChild(item);
      });
      sug.classList.add('open');
      input.setAttribute('aria-expanded', 'true');
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.game-search-wrap')) fechar(); });
    input.addEventListener('keydown', (e) => {
      const aberta = sug.classList.contains('open');
      if (e.key === 'ArrowDown' && aberta) { e.preventDefault(); destacar(ativa + 1); }
      else if (e.key === 'ArrowUp' && aberta) { e.preventDefault(); destacar(ativa - 1); }
      else if (e.key === 'Escape' && aberta) { e.preventDefault(); fechar(); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        const op = aberta && ativa >= 0 ? opcoes()[ativa] : null;
        if (op) input.value = op.querySelector('.suggestion-name').textContent;
        fechar();
        submeterPalpite();
      }
    });
    $('btnSubmeter').addEventListener('click', submeterPalpite);
  }

  function mostrarErro(msg) {
    const input = $('searchInput');
    $('erroPalpite').textContent = msg;
    input.setAttribute('aria-invalid', 'true');
    input.style.borderColor = '#f87171';
  }
  function limparErro() {
    const input = $('searchInput');
    $('erroPalpite').textContent = '';
    input.removeAttribute('aria-invalid');
    input.style.borderColor = '';
  }

  async function submeterPalpite() {
    if (estado.jogoTerminado) return;
    if (modo === 'diario' && (!pronto || verificarFecho())) return;
    const input = $('searchInput');
    const nome = input.value.trim();
    if (!nome) return;
    const p = PERSONAGENS.find((x) => x.nome.toLowerCase() === nome.toLowerCase());
    if (!p) { mostrarErro('Esse personagem não está na lista. Escolhe uma das sugestões.'); return; }
    if (estado.palpitesDados.includes(p.nome)) { mostrarErro(`Já tentaste ${p.nome}.`); input.value = ''; return; }
    limparErro();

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
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');

    if (correto || estado.tentativas >= MAX_TENTATIVAS) await terminarJogo();
    else await guardarProgresso();
  }

  // ── Fim do jogo ───────────────────────────────────────────
  function bloquearEntrada(bloquear) {
    $('searchInput').disabled = bloquear;
    if (bloquear) $('btnSubmeter').setAttribute('disabled', '');
    else $('btnSubmeter').removeAttribute('disabled');
  }

  // O desafio do dia só se joga depois de o progresso ser lido e enquanto for o de hoje
  function atualizarEntrada() {
    bloquearEntrada(estado.jogoTerminado || (modo === 'diario' && (!pronto || !!fechado)));
  }

  function mostrarResultado(rolar = true) {
    const ganhou = ganhouEstado(estado);
    const treino = modo === 'treino';
    $('resultIcon').textContent  = ganhou ? '🎉' : '😔';
    $('resultTitle').textContent = ganhou ? 'Acertaste!' : 'Não foi desta...';
    const emTentativas = estado.tentativas === 1 ? '1 tentativa' : `${estado.tentativas} tentativas`;
    $('resultText').textContent  = ganhou
      ? (treino ? `Encontraste em ${emTentativas}.` : `Encontraste em ${emTentativas} com ${Math.max(0, estado.pontos)} pontos!`)
      : `O personagem era: ${secreto().nome}`;
    // Convidado que já guardou: o que ainda está à espera neste browser (null: já saiu)
    const guardouConvidado = !treino && !sessao && estado.claimFeito && estado.diamantesPendentes > 0;
    const porEntregar = guardouConvidado ? pendentes() : null;
    let diamantes = '';
    if (!treino && estado.diamantesPendentes > 0) {
      if (!estado.claimFeito) diamantes = `💎 +${estado.diamantesPendentes} diamantes para receber!`;
      else if (sessao) diamantes = `💎 ${estado.diamantesPendentes} diamantes recebidos`;
    }
    textoComMoedas($('resultDiamonds'), diamantes);
    if (guardouConvidado) {
      const nota = document.createElement('p');
      nota.className = 'result-nota';
      textoComMoedas(nota, porEntregar ? textoGuardadas(porEntregar) : 'Já não há recompensas à espera neste browser.');
      $('resultText').appendChild(nota);
    }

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
    atualizarEntrada();

    document.getElementById('btnClaim')?.remove();
    if (!treino && estado.diamantesPendentes > 0) mostrarBotaoClaim();
    if (fechado) travarRecompensa();
  }

  async function terminarJogo() {
    estado.jogoTerminado = true;
    mostrarResultado(true);
    await guardarProgresso();
  }

  // ── Reclamar recompensas ──────────────────────────────────
  function pendentes() {
    try { return lerPendentes(localStorage.getItem(CHAVE_PENDENTES)); } catch (e) { return null; }
  }

  // O botão de receber deixa de funcionar quando o desafio fecha (o de criar conta continua)
  function travarRecompensa() {
    const btn = document.querySelector('#btnClaim[data-receber]');
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = fechado === 'dia' ? 'Este desafio já fechou' : 'Recarrega a página';
  }

  function mostrarBotaoClaim() {
    const resultEl = $('gameResult');
    const diamantes = estado.diamantesPendentes;
    const pontos = Math.max(0, estado.pontos);
    const btn = document.createElement('button');
    btn.id = 'btnClaim';
    btn.className = 'btn-claim';

    if (!sessao) {
      if (estado.claimFeito) {
        if (!pendentes()) return;
        btn.textContent = 'Criar Conta para receber';
        btn.onclick = () => { location.href = '/register.html'; };
        resultEl.appendChild(btn);
        return;
      }
      btn.innerHTML = comMoedas(`<div>💎 ${diamantes} Diamantes · ⭐ ${pontos} Pontos</div><div style="font-size:.65rem;font-weight:400;opacity:.9;margin-top:2px;">Guardar para uma conta nova</div>`);
      btn.style.flexDirection = 'column';
      btn.dataset.receber = '';
      btn.onclick = () => guardarParaConta(diamantes, pontos);
      resultEl.appendChild(btn);
      return;
    }

    if (estado.claimFeito) return;
    btn.innerHTML = comMoedas(`<span>💎 Receber ${diamantes} Diamantes · ⭐ +${pontos} Pontos</span>`);
    btn.dataset.receber = '';
    btn.onclick = () => reclamar(btn, diamantes, pontos);
    resultEl.appendChild(btn);
  }

  // Convidado: as recompensas ficam neste browser até haver uma conta (auth.js entrega-as)
  function guardarParaConta(diamantes, pontos) {
    if (diario.claimFeito || verificarFecho()) return;
    try {
      // outro separador pode já as ter guardado
      if (!lerCopia()?.claimFeito) {
        const total = somarPendentes(localStorage.getItem(CHAVE_PENDENTES), diamantes, pontos);
        localStorage.setItem(CHAVE_PENDENTES, JSON.stringify(total));
      }
    } catch (e) {
      anigmaToast('Este browser não deixou guardar as recompensas.', 'erro', 7000);
      return;
    }
    diario.claimFeito = true;
    gravarDiario();
    mostrarResultado(false);
  }

  async function reclamar(btn, diamantes, pontos) {
    if (diario.claimFeito || aReclamar || verificarFecho()) return;
    aReclamar = true;
    btn.disabled = true; btn.textContent = 'A guardar...';
    const uid = sessao.user.id;

    try {
      // O servidor paga a quem tiver sessão agora e no dia de agora: confirma-se os dois
      if (await contaMudou()) { avisarContaMudou(); return; }
      if (verificarFecho()) return; // o fecho já travou o botão
      // outro separador pode já ter acabado ou recebido: mostra-se isso em vez de pagar este
      const { mudou } = await juntarOGuardado();
      if (verificarFecho()) return;
      if (mudou) {
        if (!diario.claimFeito) anigmaToast('O jogo mudou noutro separador. Carrega outra vez em «Receber».', 'aviso');
        return;
      }
      // a junção pode ter redesenhado o botão
      btn = document.getElementById('btnClaim') || btn;
      btn.disabled = true; btn.textContent = 'A guardar...';

      // O servidor aplica os tetos, dá o bónus de nível, avança o streak, grava as
      // estatísticas e dá o XP do Season Pass (anigma_reclamar_jogo, 04_batota.sql)
      const rpc = await anigmaRpc('anigma_reclamar_jogo', {
        p_jogo: CFG.id, p_pontos: pontos, p_diamantes: diamantes,
        p_tentativas: diario.tentativas, p_ganhou: ganhouEstado(diario),
      });
      if (!rpc.ok) {
        if (rpc.error?.code === 'AN001') {
          // O servidor já pagou este jogo hoje (outro separador ou dispositivo)
          diario.claimFeito = true;
          gravarDiario();
          btn.textContent = '✓ Já recebido hoje'; btn.style.opacity = '0.5';
          return;
        }
        throw rpc.error;
      }
      const r = rpc.data || {};
      const ganhos = r.diamantes_ganhos ?? 0;

      // Marcar como recebido antes de tudo o resto, para não haver segunda vez
      diario.claimFeito = true;
      gravarDiario();
      btn.textContent = '✓ Recebido!'; btn.style.opacity = '0.5';
      textoComMoedas($('resultDiamonds'), `💎 ${ganhos} diamantes recebidos`);
      animarDiamantesParaHeader(ganhos, btn);
      atualizarHeaderStats(r.diamantes, r.pontos_totais, uid);
      if (r.niveis_subidos > 0) {
        setTimeout(() => showLevelUpModal(r.level, r.bonus_nivel), 1500);
      }
      if (r.sp) spRegistarXp(r.sp);

      // Conquistas (falhas aqui não anulam a recompensa)
      try { await verificarConquistas(await perfilParaConquistas(uid, r)); }
      catch (e) { console.warn('[motor] Conquistas:', e); }
    } catch (e) {
      console.error('[motor] Erro ao reclamar:', e);
      // A mensagem do servidor diz o motivo (ex.: «O jogo ainda não terminou.»)
      anigmaToast('Não foi possível receber as recompensas: ' + (e?.message || 'erro desconhecido.'), 'erro', 7000);
      btn.textContent = 'Erro! Tenta de novo.';
      btn.disabled = false;
    } finally {
      aReclamar = false;
    }
  }

  // Perfil no formato que achievements.js espera (id + pontos/diamantes + cosméticos + passe).
  // Streak, jogos e afins vêm do servidor dentro de verificarConquistas.
  async function perfilParaConquistas(uid, r) {
    const c = supabaseClient;
    const umaLinha = async (q) => { try { const { data } = await q.maybeSingle(); return data || {}; } catch (e) { return {}; } };
    const [perfil, cosmeticos, sp] = await Promise.all([
      umaLinha(c.from('profiles').select('id,username').eq('id', uid)),
      umaLinha(c.from('profile_cosmetics').select('unlocked_achievements,unlocked_titles,unlocked_avatars,unlocked_name_styles').eq('user_id', uid)),
      umaLinha(c.from('season_pass').select('season_pass_level').eq('user_id', uid)),
    ]);
    return {
      pontos_totais: r.pontos_totais ?? 0,
      diamantes: r.diamantes ?? 0,
      season_pass_level: r.sp?.season_pass_level ?? sp.season_pass_level,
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
        textoComMoedas(gem, '💎');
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
    const link = location.origin && location.origin !== 'null' ? location.origin + location.pathname : '';
    return textoPartilhaRegras(estado, PERSONAGENS, { jogo: CFG.nome, treino: modo === 'treino', data: diaCarregado, link });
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
    let ok;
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
    atualizarEntrada();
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
      const diff = verificarFecho() ? 0 : Math.max(0, proxima - agora.getTime());
      const h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000), s = Math.floor((diff % 60000) / 1000);
      $('timer').textContent = [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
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
    $('avisoJogo').addEventListener('click', (e) => { if (e.target.closest('[data-recarregar]')) location.reload(); });
    window.addEventListener('online', () => { if (gravador.falhou()) gravador.guardar(); });
    document.addEventListener('visibilitychange', async () => {
      if (document.visibilityState !== 'visible' || !pronto || verificarFecho()) return;
      // o que outro separador deixou por gravar grava-se já
      const { porGravar, lido } = await juntarOGuardado();
      if (porGravar && lido && (diario.palpitesDados.length || diario.dicasUsadas.length)) gravarDiario();
    });
    atualizarUI(); atualizarDicas(); atualizarEntrada();
    iniciarTimer();
    const porGravar = await carregarProgresso();
    pronto = true;
    $('estadoCarga')?.remove();
    if (modo === 'diario') renderizarTudo();
    if (porGravar) gravarDiario();
  }

  desenharPagina();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarJogo);
  else iniciarJogo();
}
