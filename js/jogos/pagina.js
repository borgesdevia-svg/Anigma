// pagina.js — HTML da página de um jogo, sem DOM: a única fonte do markup.
// O Vite (vite.config.js) põe-no já no HTML de jogos/<jogo>.html, para a página aparecer
// desenhada antes de o JS correr; o motor.js liga os eventos e os valores.
// Tem de poder correr em Node: nada de window nem document aqui.

import { anigmaEscape as escapar } from '../core/util.js';
import { anigmaIcone } from '../ui/cabecalho.js';
import { CAPAS, JOGOS, EM_BREVE } from './jogos.js';
import { CUSTO_TENTATIVA, DICAS_GRATIS, TENTATIVAS_DICAS, MAX_TENTATIVAS } from './regras.js';

// Ícones SVG (traço, herdam a cor) — substituem emojis de interface
const svg = (d, w) => '<svg class="ico" viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
export const IC = {
  estrela: anigmaIcone('star', 20),
  gema: anigmaIcone('gem', 20),
  tentativas: svg('<circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/>'),
  relogio: svg('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>'),
  lampada: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>', 16),
  cadeado: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 16),
  visto: svg('<polyline points="4 12 10 18 20 6"/>', 16),
};

export function htmlPaginaJogo(CFG) {
  const capaJogo = JOGOS[CFG.id] ? CAPAS + JOGOS[CFG.id].capa : '';
  const outros = Object.entries(JOGOS).filter(([id]) => id !== CFG.id).map(([, j]) =>
    `<div class="anime-card" data-cartao="${j.id}"><a class="anime-abrir" href="${j.pagina}"><div class="anime-thumb"><img src="${CAPAS + j.capa}" alt="${escapar(j.nome)}" width="400" height="500" loading="lazy" decoding="async"><span class="badge-estado on">Disponível</span></div><div class="anime-name">${escapar(j.nome)}</div></a></div>`);
  const breve = EM_BREVE.map(([nome, capa]) =>
    `<div class="anime-card em-breve" aria-disabled="true" title="Em breve"><div class="anime-thumb"><img src="${CAPAS + capa}" alt="${escapar(nome)}" width="400" height="500" loading="lazy" decoding="async"><span class="badge-estado soon">Em breve</span></div><div class="anime-name">${escapar(nome)}</div></div>`);

  const botaoDica = (n) =>
    `<button class="btn-hint locked" id="hint${n}" data-dica="${n}" disabled><span class="hint-lock">${IC.cadeado}</span><span class="hint-text">Dica ${n}</span><span class="hint-cost">Grátis</span></button>`;

  // Legenda das pistas: cor + símbolo + palavra (não depende só da cor)
  const legenda = `
        <li><span class="pista-mini correct" aria-hidden="true"></span><span><strong>Certo</strong> igual ao secreto</span></li>
        <li><span class="pista-mini close" aria-hidden="true"></span><span><strong>Perto</strong> altura a ±10 cm ou arco ao lado</span></li>
        <li><span class="pista-mini wrong" aria-hidden="true"></span><span><strong>Errado</strong> não coincide</span></li>`;

  return `  <main class="game-main" id="conteudo">
    <a class="btn-acao game-voltar" href="/index.html">${svg('<line x1="20" y1="12" x2="4" y2="12"/><polyline points="10 6 4 12 10 18"/>', 16)}Voltar ao início</a>

    <section class="game-hero" id="gameHero"${capaJogo ? ` style="--capa:url('${capaJogo}')"` : ''}>
      <div class="game-hero-bg" aria-hidden="true"></div>
      <div class="game-cover">
        ${capaJogo ? `<img src="${capaJogo}" alt="Arte de ${escapar(CFG.nome)}" width="400" height="500" fetchpriority="high" decoding="async">` : ''}
        <span class="badge-estado on">Disponível</span>
      </div>
      <div class="game-top">
        <p class="eyebrow">Desafio diário · adivinha o personagem</p>
        <h1 class="game-anime-title">${escapar(CFG.nome)}</h1>
        <div class="game-subtitle">${escapar(CFG.subtitulo || 'Adivinha o personagem secreto de hoje')}</div>
        <div class="jogo-modo-badge" id="badgeTreino" hidden>Modo treino · sem pontos nem diamantes</div>
      </div>
      <div class="game-stats">
        <div class="stat-box"><div class="stat-icon">${IC.estrela}</div><div class="stat-info"><div class="stat-value" id="pontos">${CFG.pontosIniciais}</div><div class="stat-label">Pontos</div></div></div>
        <div class="stat-box"><div class="stat-icon">${IC.gema}</div><div class="stat-info"><div class="stat-value" id="diamantes">0</div><div class="stat-label">Diamantes</div></div></div>
        <div class="stat-box"><div class="stat-icon">${IC.tentativas}</div><div class="stat-info"><div class="stat-value" id="tentativas">0</div><div class="stat-label">Tentativas</div></div></div>
        <div class="stat-box timer-box"><div class="stat-icon">${IC.relogio}</div><div class="stat-info"><div class="stat-value" id="timer">00:00:00</div><div class="stat-label">Novo personagem em</div></div></div>
      </div>
    </section>

    <div class="jogo-aviso" id="avisoJogo" role="status" aria-live="polite" hidden></div>

    <div class="game-layout">
      <div class="game-col">
        <section class="game-play" aria-labelledby="tituloPalpite">
          <h2 class="game-play-title" id="tituloPalpite">Quem é o personagem de hoje?</h2>
          <div class="game-search-wrap">
            <div class="game-search-box">
              <span class="game-search-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg></span>
              <label for="searchInput" class="sr-only">Nome do personagem</label>
              <input type="text" id="searchInput" placeholder="Escreve o nome do personagem..." autocomplete="off" disabled
                role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="searchSuggestions" aria-describedby="erroPalpite">
              <button class="btn-submit-guess" id="btnSubmeter" aria-label="Submeter palpite" disabled>
                <span class="btn-submit-txt" aria-hidden="true">Adivinhar</span>
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
              </button>
            </div>
            <div class="jogo-carregar" id="estadoCarga" role="status">A carregar o teu progresso…</div>
            <div class="search-suggestions" id="searchSuggestions" role="listbox" aria-label="Personagens sugeridos"></div>
            <div class="jogo-erro" id="erroPalpite" role="alert"></div>
            <div class="jogo-nota" id="notaPalpite" role="status"></div>
            <div class="sr-only" id="anuncioJogo" aria-live="polite"></div>
          </div>
          <div class="jogo-acoes">
            <button class="btn-acao ico-treino" id="btnModo">Modo treino</button>
            <button class="btn-acao ico-novo" id="btnNovoTreino" hidden>Novo treino</button>
            <button class="btn-acao ico-partilhar" id="btnPartilhar" hidden>Partilhar resultado</button>
          </div>
        </section>

        <section class="regras-jogo">
          <h2 class="regras-titulo">Como ler as pistas</h2>
          <ul class="regras-lista">${legenda}</ul>
          <p class="regras-setas"><span class="arrow-up" aria-hidden="true">▲</span> o secreto é mais alto ou de um arco mais tarde · <span class="arrow-down" aria-hidden="true">▼</span> mais baixo ou de um arco mais cedo.</p>
          <p class="regras-nota">Cada palpite errado custa ${CUSTO_TENTATIVA} pontos · máximo de ${MAX_TENTATIVAS} tentativas.</p>
        </section>
      </div>

      <aside class="game-side" aria-label="Dicas">
        <section class="hints-section">
          <div class="hints-header">
            <div class="hints-title">${IC.lampada} Dicas <span class="hints-count" id="dicasRestantes">3 gratuitas restantes</span></div>
            <div class="hints-info">Disponíveis a partir da ${TENTATIVAS_DICAS}.ª tentativa · ${DICAS_GRATIS} grátis por dia</div>
          </div>
          <div class="hints-buttons" id="hintsButtons">${[1, 2, 3].map(botaoDica).join('')}</div>
          <div id="hintResult" class="hint-result" aria-live="polite"></div>
        </section>
      </aside>
    </div>

    <div class="game-result" id="gameResult" style="display:none;" role="status" aria-live="polite">
      <div class="result-icon" id="resultIcon">&#127881;</div>
      <div class="result-title" id="resultTitle">Acertaste!</div>
      <div class="result-text" id="resultText"></div>
      <div class="result-diamonds" id="resultDiamonds"></div>
      <div class="result-acoes" id="resultAcoes"></div>
    </div>

    <section class="guesses-panel" aria-labelledby="tituloTentativas">
      <div class="guesses-head">
        <h2 class="section-title" id="tituloTentativas">Tentativas</h2>
        <ul class="pistas-legenda" aria-label="Legenda das pistas">${legenda}</ul>
      </div>
      <div class="guesses-vazio">
        <div class="guesses-vazio-tiles" aria-hidden="true">${'<span></span>'.repeat(8)}</div>
        <p>Ainda sem palpites. Escreve um nome acima: cada característica fica <strong>verde</strong> (certo), <strong>amarela</strong> (perto) ou <strong>vermelha</strong> (errado).</p>
      </div>
      <div class="guesses-section" id="guessesSection" role="table" aria-label="Palpites (o mais recente primeiro)">
        <div class="guesses-header" role="row">
          <div class="col-img" role="columnheader"><span class="sr-only">Imagem</span></div><div class="col" role="columnheader">Personagem</div><div class="col" role="columnheader">Género</div><div class="col" role="columnheader">Raça</div>
          <div class="col" role="columnheader">Afiliação</div><div class="col" role="columnheader">Altura</div><div class="col" role="columnheader">Primeiro arco</div><div class="col" role="columnheader">Estado</div>
        </div>
        <div id="guessesRows" role="rowgroup"></div>
      </div>
    </section>

    <section class="jogo-outros" aria-labelledby="tituloOutros">
      <div class="section-head"><h2 class="section-title" id="tituloOutros">Outros jogos</h2></div>
      <div class="anime-grid jogo-outros-grid">${outros.join('')}${breve.join('')}</div>
    </section>
  </main>

  <footer>&copy; <span data-ano>${new Date().getFullYear()}</span> ANIGMA</footer>`;
}
