// avatares.js — separador «Avatares»: os avatares das caixas da loja. Procurar ou trazer do PC,
// recortar, dar nome e raridade; mudar, retirar e repor os que já existem.
import { aceitarLargar, api, botao, comConfirmacao, el, encher, mandar } from './comum.js';
import { FALTA_RARIDADE } from './escolha.js';
import { criarProcura, emSegundos } from './procura.js';
import { criarRecorte, posicaoNaCaixa, recortarParaWebp } from './recorte.js';

const LADO_FOTO = 512;
const OUTRO = ''; // «Outro anime», no seletor
const FALTA = 'Falta publicar o site e só depois aplicar o SQL 16.';
const percentagem = (n) => n.toLocaleString('pt-PT', { maximumFractionDigits: 2 });

export async function iniciarAvatares(painel) {
  const dados = await (await api('/api/avatares')).json();
  let { avatares } = dados;
  let escolhido = null; // id do avatar aberto; null = juntar um novo
  let procura = null;
  let aberta = null;
  let raridadeNova = null; // a do avatar a juntar: escolhe-se no topo e fica para os seguintes
  let seletores = []; // os que mostram a raridadeNova: no topo e junto ao botão final

  const lista = el('div', { class: 'personagens' });
  const estado = el('p', { class: 'estado', role: 'status' });
  const trabalho = el('div', {});
  const principal = el(
    'main',
    { tabindex: '-1' },
    dados.pasta && el('p', { class: 'aviso' }, `Modo de teste: os avatares vão para ${dados.pasta}, não para o site.`),
    estado,
    trabalho
  );
  painel.replaceChildren(
    el(
      'aside',
      { class: 'lista-lado' },
      el('h1', {}, 'Avatares'),
      el('button', { type: 'button', class: 'btn btn-primary', onclick: () => abrir(null) }, 'Juntar um avatar'),
      lista
    ),
    principal
  );

  function dizer(texto, erro = false) {
    estado.textContent = texto;
    estado.classList.toggle('erro', erro);
    if (texto && erro) estado.scrollIntoView({ block: 'nearest' });
  }

  const ativos = (raridade) => avatares.filter((a) => a.raridade === raridade && !a.retirado);
  const raridadeDe = (id) => dados.raridades.find((r) => r.id === id);

  function linha(a) {
    return el(
      'li',
      {},
      el(
        'button',
        { type: 'button', 'data-id': a.id, 'aria-current': a.id === escolhido ? 'true' : null, onclick: () => abrir(a.id) },
        el('img', { class: 'mini', src: a.url, alt: '', loading: 'lazy' }),
        el('span', {}, a.nome),
        a.animado && el('span', { class: 'nota' }, 'GIF')
      )
    );
  }

  function desenharLista() {
    const retirados = avatares.filter((a) => a.retirado);
    lista.replaceChildren(
      ...dados.raridades.flatMap((r) => {
        const dela = ativos(r.id);
        const cada = dela.length > 1 ? `, ${percentagem(r.chance / dela.length)} % cada um` : '';
        return [el('h2', { class: 'lista-titulo' }, `${r.nome} (${r.chance} %${cada})`), el('ul', {}, ...dela.map(linha))];
      }),
      ...(retirados.length ? [el('h2', { class: 'lista-titulo' }, 'Retirados das caixas'), el('ul', {}, ...retirados.map(linha))] : [])
    );
  }

  function largarAberta() {
    if (aberta) URL.revokeObjectURL(aberta.blobUrl);
    aberta = null;
  }

  // ── Nome e raridade ─────────────────────────────────────
  function campoNome(nome) {
    const texto = el('input', { class: 'input', type: 'text', maxlength: 40, required: true, value: nome });
    return { no: el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Nome do avatar'), texto), ler: () => texto.value.trim() };
  }

  let grupo = 0;
  function seletorRaridade(raridade, aoMudar = () => {}) {
    const nomeGrupo = `raridade${++grupo}`;
    const opcoes = dados.raridades.map((r) =>
      el('input', { type: 'radio', name: nomeGrupo, value: r.id, checked: r.id === raridade, onchange: () => aoMudar(r.id) })
    );
    return {
      no: el(
        'fieldset',
        {},
        el('legend', {}, 'Raridade'),
        el(
          'div',
          { class: 'grupo' },
          ...dados.raridades.map((r, i) => el('label', { class: 'escolha' }, opcoes[i], el('span', {}, `${r.nome} (${r.chance} %)`)))
        )
      ),
      ler: () => opcoes.find((o) => o.checked)?.value ?? '',
      marcar: (id) => opcoes.forEach((o) => (o.checked = o.value === id)),
      focar: () => opcoes[0].focus(),
    };
  }

  // A raridade do avatar a juntar aparece em dois sítios, sempre iguais
  function seletorNovo(aoMudar) {
    const s = seletorRaridade(raridadeNova, (id) => {
      raridadeNova = id;
      for (const outro of seletores) {
        outro.marcar(id);
        outro.aoMudar?.();
      }
    });
    s.aoMudar = aoMudar;
    seletores.push(s);
    return s;
  }

  async function correr(b, texto, tarefa) {
    const antes = b.textContent;
    b.disabled = true;
    b.textContent = texto;
    try {
      const r = await tarefa();
      avatares = r.avatares;
      return r;
    } catch (erro) {
      dizer(erro.message, true);
      return null;
    } finally {
      b.disabled = false;
      b.textContent = antes;
    }
  }

  // ── Recorte ─────────────────────────────────────────────
  function abrirRecorte(imagem) {
    const avatar = avatares.find((a) => a.id === escolhido);
    if (avatar && avatar.animado !== Boolean(imagem.animacao)) {
      URL.revokeObjectURL(imagem.blobUrl);
      if (avatar.animado && imagem.ficaParado)
        return dizer(`Esse ${imagem.ficaParado} animado ia ficar parado. Para trocar a imagem deste avatar, usa um GIF ou um WebP animado.`, true);
      return dizer(
        avatar.animado ? 'Este avatar é animado: para uma foto, junta um avatar novo.' : 'Este avatar é uma foto: para um GIF, junta um avatar novo.',
        true
      );
    }
    largarAberta();
    aberta = imagem;
    const previa = (classe, legenda) =>
      el(
        'figure',
        { class: 'previa' },
        el('div', { class: `previa-caixa ${classe}` }, el('div', { class: 'previa-arte' }, el('img', { alt: '', src: imagem.blobUrl }))),
        el('figcaption', {}, legenda)
      );
    const caixas = [previa('previa-redonda', 'No perfil'), previa('previa-redonda previa-pequena', 'Na barra lateral'), previa('previa-loja', 'Na loja')];
    const nota = el('p', { class: 'dica' });
    const minimo = imagem.animacao ? 200 : 380;
    const recorte = criarRecorte({
      endereco: imagem.blobUrl,
      largura: imagem.largura,
      altura: imagem.altura,
      proporcao: 1,
      aoMudar(corte) {
        for (const c of caixas) Object.assign(c.querySelector('img').style, posicaoNaCaixa(corte, imagem));
        nota.textContent = corte.largura < minimo ? `Atenção: este recorte só tem ${corte.largura} px de lado. Pode ficar desfocado.` : '';
      },
    });
    const nome = avatar ? null : campoNome(imagem.sugestao ?? '');
    const resumo = el('p', { class: 'raridade-final', role: 'status' });
    const mostrarRaridade = (erro = false) => {
      const r = raridadeDe(raridadeNova);
      resumo.textContent = r ? `Vai para as caixas como ${r.nome} (${r.chance} %).` : FALTA_RARIDADE;
      resumo.classList.toggle('erro', erro && !r);
    };
    seletores = seletores.slice(0, 1); // fica o do topo; o de um recorte anterior já saiu da página
    const final = avatar ? null : seletorNovo(() => mostrarRaridade());
    mostrarRaridade();
    const texto = avatar ? 'Trocar a imagem' : 'Juntar às caixas';
    const b = el('button', { type: 'submit', class: 'btn btn-primary' }, texto);

    async function enviar() {
      const corte = recorte.corte();
      const q = new URLSearchParams(avatar ? { id: avatar.id } : { nome: nome.ler(), raridade: raridadeNova });
      let corpo;
      if (imagem.animacao) {
        // Vai o ficheiro inteiro: só o servidor consegue recortar sem perder a animação
        for (const [k, v] of Object.entries({ x: corte.x, y: corte.y, lado: Math.min(corte.largura, corte.altura) })) q.set(k, v);
        corpo = imagem.blob;
      } else corpo = await recortarParaWebp(imagem.imagem, corte, { largura: LADO_FOTO, altura: LADO_FOTO });
      return (
        await api(`/api/avatares/${avatar ? 'trocar' : 'juntar'}?${q}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: corpo,
        })
      ).json();
    }

    const no = trabalho.querySelector('.editor');
    no.replaceChildren(
      el(
        'form',
        {
          onsubmit: async (e) => {
            e.preventDefault();
            if (b.disabled) return;
            if (final && !raridadeNova) {
              mostrarRaridade(true);
              final.focar();
              return;
            }
            const r = await correr(b, imagem.animacao ? 'A converter o GIF…' : 'A guardar…', enviar);
            if (!r) return;
            const novo = avatares.find((a) => a.id === r.id);
            abrir(r.id);
            dizer(`«${novo.nome}» ${avatar ? 'tem a imagem nova' : `já está na lista, como ${raridadeDe(novo.raridade).nome}`}. ${FALTA}`);
          },
        },
        el('h3', { tabindex: '-1' }, 'Ajusta o recorte'),
        imagem.animacao
          ? el(
              'p',
              { class: 'dica' },
              `É animado: ${imagem.animacao.fotogramas} fotogramas, ${emSegundos(imagem.animacao.duracao)} s. Continua a mexer-se no site. ${imagem.animacao.duracao > 4000 ? 'Com mais de 4 segundos, pode perder qualidade ou não caber no limite (500 KB). ' : ''}Quem o ganhar pode usá-lo, com ou sem plano pago. `,
              imagem.origem
            )
          : el('p', { class: 'dica' }, 'Arrasta a imagem ou usa as barras. ', imagem.origem),
        imagem.ficaParado && el('p', { class: 'aviso' }, `Este ${imagem.ficaParado} animado vai ficar parado. Para se mexer no site, usa um GIF ou um WebP.`),
        recorte.no,
        nota,
        el('h3', {}, 'Como fica no site'),
        el('div', { class: 'previas' }, ...caixas),
        nome?.no,
        final?.no,
        final && resumo,
        el(
          'div',
          { class: 'botoes' },
          b,
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn-ghost',
              onclick: () => {
                largarAberta();
                no.replaceChildren();
              },
            },
            'Cancelar'
          )
        )
      )
    );
    dizer('');
    no.scrollIntoView({ block: 'start' });
    no.querySelector('h3').focus({ preventScroll: true });
  }

  // ── Procura por anime e personagem ──────────────────────
  // Noutro separador do browser, com a pesquisa já escrita: para quando aqui há poucos GIFs
  function outrosSites(escrito) {
    const sites = [
      ['Procurar no Tenor', (t) => `https://tenor.com/search/${encodeURIComponent(t.replace(/\s+/g, '-'))}-gifs`],
      [
        'Procurar no Google Imagens',
        (t) => `https://www.google.com/search?${new URLSearchParams({ tbm: 'isch', tbs: 'itp:animated', safe: 'active', q: `${t} gif` })}`,
      ],
    ].map(([nome, endereco]) => ({ endereco, no: el('a', { class: 'btn btn-secondary btn-sm', target: '_blank', rel: 'noopener noreferrer' }, `${nome} ↗`) }));
    const atualizar = () => {
      const t = escrito();
      for (const s of sites) s.no.href = s.endereco(t || 'anime');
    };
    return {
      atualizar,
      no: el(
        'div',
        { class: 'outros-sites' },
        el(
          'p',
          { class: 'dica' },
          'Não encontras o que queres? Procura noutro site, guarda o GIF no PC e arrasta-o para aqui. Colado com Ctrl+V costuma perder o movimento.'
        ),
        el('div', { class: 'botoes' }, ...sites.map((s) => s.no)),
        el('p', { class: 'aviso' }, 'Tenor: os termos não permitem uso comercial. Junta só GIF teus ou que tenhas autorização para usar.')
      ),
    };
  }

  // avatar: o que se está a trocar (uma foto só dá para trocar por outra foto, um GIF por outro GIF)
  function novaProcura(avatar) {
    const opcoes = el('datalist', { id: 'nomesDoJogo' });
    const anime = el(
      'select',
      { class: 'input' },
      ...dados.jogos.map((j) => el('option', { value: j.id }, j.nome)),
      el('option', { value: OUTRO }, 'Outro anime…')
    );
    const outro = el('input', { class: 'input', type: 'text', maxlength: 80 });
    const campoOutro = el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Nome do anime'), outro);
    const personagem = el('input', { class: 'input', type: 'text', maxlength: 80, required: true, list: 'nomesDoJogo', autocomplete: 'off' });
    const mudarAnime = () => {
      const jogo = dados.jogos.find((j) => j.id === anime.value);
      campoOutro.hidden = Boolean(jogo);
      outro.required = !jogo;
      opcoes.replaceChildren(...(jogo?.personagens ?? []).map((n) => el('option', { value: n })));
    };
    const fora = outrosSites(() =>
      [dados.jogos.find((j) => j.id === anime.value)?.nome ?? outro.value, personagem.value]
        .map((t) => t.trim())
        .filter(Boolean)
        .join(' ')
    );
    anime.addEventListener('change', () => {
      personagem.value = '';
      mudarAnime();
      fora.atualizar();
    });
    for (const campo of [outro, personagem]) campo.addEventListener('input', fora.atualizar);
    mudarAnime();
    fora.atualizar();
    const fotos = { id: 'fotos', nome: 'Fotos', fontes: dados.fontes, textoFicheiro: 'Juntar foto do PC' };
    const gifs = {
      id: 'gifs',
      nome: 'GIFs',
      fontes: dados.fontesGif ?? [],
      textoFicheiro: 'Juntar GIF do PC',
      animados: true,
      extra: fora.no,
      vazio: 'Não há aqui GIFs desta personagem. Usa os botões acima para procurar noutro site.',
    };
    return criarProcura({
      caminho: '/api/avatares/procurar',
      pedido: () => ({ jogo: anime.value, anime: anime.value ? '' : outro.value, texto: personagem.value }),
      campos: [
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Anime'), anime),
        campoOutro,
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Personagem'), personagem, opcoes),
      ],
      tipos: avatar ? [avatar.animado ? gifs : fotos] : [fotos, gifs],
      dizer,
      aoAbrir: (imagem) => abrirRecorte({ ...imagem, sugestao: imagem.fonteNome === 'Do teu PC' ? '' : personagem.value.trim().slice(0, 40) }),
    });
  }

  // ── Avatar aberto ───────────────────────────────────────
  function detalhe(a) {
    const nome = campoNome(a.nome);
    const raridade = seletorRaridade(a.raridade);
    const guardar = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Guardar nome e raridade');
    const mudarEstado = async (b, acao, texto) => {
      const r = await correr(b, 'Um momento…', () => mandar(`/api/avatares/${acao}`, { id: a.id }));
      if (!r) return;
      abrir(a.id);
      dizer(texto);
    };
    const retirar = comConfirmacao('Retirar das caixas', 'Deixa de sair nas caixas. Quem já o tem fica com ele. Retirar?', 'Retirar', (e) =>
      mudarEstado(e.target, 'retirar', `«${a.nome}» vai deixar de sair nas caixas. Quem já o tem fica com ele. ${FALTA}`)
    );
    const repor = botao('Voltar a pôr nas caixas', (e) => mudarEstado(e.target, 'repor', `«${a.nome}» vai voltar a sair nas caixas. ${FALTA}`));
    return el(
      'form',
      {
        class: 'agora',
        onsubmit: async (e) => {
          e.preventDefault();
          const r = await correr(guardar, 'A guardar…', () => mandar('/api/avatares/editar', { id: a.id, nome: nome.ler(), raridade: raridade.ler() }));
          if (!r) return;
          abrir(a.id);
          dizer(raridade.ler() === a.raridade ? 'Guardado.' : `Guardado. ${FALTA}`);
        },
      },
      el(
        'div',
        { class: 'agora-imagem' },
        el('img', { class: 'redonda', src: a.url, alt: a.nome }),
        el('p', {}, `${raridadeDe(a.raridade).nome}${a.animado ? ', animado' : ''}${a.retirado ? '. Retirado das caixas' : ''}.`)
      ),
      nome.no,
      raridade.no,
      el('div', { class: 'botoes' }, guardar, a.retirado ? repor : retirar)
    );
  }

  function abrir(id) {
    escolhido = id;
    procura?.parar();
    largarAberta();
    const a = avatares.find((x) => x.id === id);
    const troca = !a || !a.original;
    procura = troca ? novaProcura(a) : null;
    seletores = [];
    encher(
      trabalho,
      el('h2', { class: 'titulo-espaco', tabindex: '-1' }, a ? a.nome : 'Juntar um avatar'),
      a && detalhe(a),
      !a && el('div', { class: 'raridade-topo' }, seletorNovo().no),
      el('div', { class: 'editor' }),
      a && troca && el('h3', {}, 'Trocar a imagem'),
      troca &&
        el(
          'p',
          { class: 'largar' },
          `Procura a personagem ou arrasta para esta página ${a ? (a.animado ? 'um GIF' : 'uma foto') : 'uma foto ou um GIF'} do teu PC.`
        ),
      !troca &&
        el(
          'p',
          { class: 'dica' },
          'Este é um dos quatro primeiros avatares: a imagem dele não se troca aqui. Podes mudar-lhe o nome e a raridade, ou retirá-lo.'
        ),
      procura?.no
    );
    dizer('');
    desenharLista();
    principal.scrollTop = 0;
    trabalho.querySelector('h2').focus({ preventScroll: true });
  }

  function receber(ficheiros) {
    if (procura) procura.receberFicheiros(ficheiros);
    else dizer('Este avatar não troca de imagem. Carrega primeiro em «Juntar um avatar».', true);
  }
  document.addEventListener('paste', (e) => {
    if (painel.hidden || !e.clipboardData.files.length) return;
    e.preventDefault();
    receber(e.clipboardData.files);
  });

  aceitarLargar(painel, receber, dizer);
  abrir(null);
}
