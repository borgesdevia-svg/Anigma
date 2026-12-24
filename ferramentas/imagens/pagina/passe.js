// passe.js — separador «Passe»: o cabeçalho, os banners e os avatares da época.
import { aceitarLargar, api, botao, comConfirmacao, el, encher, mandar } from './comum.js';
import { bannerComNome, lerNomeBanner, MAX_NOME_BANNER } from './escolha.js';
import { criarProcura, emSegundos } from './procura.js';
import { criarRecorte, posicaoNaCaixa, recortarParaWebp } from './recorte.js';

const GRUPOS = [
  ['cabecalho', 'Cabeçalho'],
  ['banner', 'Banners'],
  ['avatar', 'Avatares'],
];
const escolhidaDe = (e) => e.guardadas.find((g) => g.ficheiro === e.escolhida);
const atual = (e) => escolhidaDe(e)?.url ?? e.original;
const REINICIAR = 'Fecha a ferramenta e corre «npm run imagens» outra vez para poderes mudar os nomes e pôr um GIF no banner final.';
// O banner aparece no perfil com 1140 px de largura; com menos do que isto nota-se
const LARGURA_NITIDA = 960;

// Como a imagem aparece no site. O cabeçalho repete as sombras de css/paginas/season-pass.css.
function previas(tipo, nome) {
  const quadro = (classe, legenda, ...dentro) =>
    el('figure', { class: 'previa' }, el('div', { class: `previa-caixa ${classe}` }, ...dentro), el('figcaption', {}, legenda));
  // Uma janela com a proporção exata do recorte, cortada pela caixa como o object-fit: cover faz no site
  const arte = () => el('div', { class: 'previa-arte' }, el('img', { alt: '' }));
  if (tipo === 'cabecalho') {
    const texto = () =>
      el('div', { class: 'previa-texto' }, el('strong', {}, 'Passe de Batalha'), el('span', {}, 'Joga todos os dias, ganha XP e sobe 75 níveis.'));
    return [quadro('previa-cabecalho', 'No computador', arte(), texto()), quadro('previa-cabecalho previa-telemovel', 'No telemóvel', arte(), texto())];
  }
  if (tipo === 'banner') return [quadro('previa-perfil', 'No perfil', arte()), quadro('previa-cartao', 'No cartão do passe', arte())];
  return [quadro('previa-redonda', 'No perfil', arte()), quadro('previa-redonda previa-pequena', 'Na barra lateral', arte(), el('span', {}, nome))];
}

export async function iniciarPasse(painel) {
  const dados = await (await api('/api/passe')).json();
  let { espacos } = dados;
  let escolhido = null;
  let procura = null;
  let aberta = null; // a imagem no recorte

  const lista = el('div', { class: 'personagens' });
  const estado = el('p', { class: 'estado', role: 'status' });
  const trabalho = el('div', {});
  const principal = el(
    'main',
    { tabindex: '-1' },
    dados.pasta && el('p', { class: 'aviso' }, `Modo de teste: as imagens vão para ${dados.pasta}, não para o site.`),
    estado,
    trabalho
  );
  const contagem = el('p', { class: 'contagem', 'aria-live': 'polite' });
  painel.replaceChildren(el('aside', { class: 'lista-lado' }, el('h1', {}, 'Passe'), contagem, lista), principal);

  function dizer(texto, erro = false) {
    estado.textContent = texto;
    estado.classList.toggle('erro', erro);
  }

  function desenharLista() {
    const n = espacos.filter((e) => e.escolhida).length;
    contagem.textContent = `${n} de ${espacos.length} com foto tua. As outras têm o desenho original.`;
    const focada = lista.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    lista.replaceChildren(
      ...GRUPOS.flatMap(([tipo, titulo]) => [
        el('h2', { class: 'lista-titulo' }, titulo),
        el(
          'ul',
          {},
          ...espacos
            .filter((e) => e.tipo === tipo)
            .map((e) =>
              el(
                'li',
                {},
                el(
                  'button',
                  { type: 'button', 'data-id': e.id, 'aria-current': e.id === escolhido ? 'true' : null, onclick: () => pedirParaAbrir(e.id) },
                  el('img', { class: `mini${tipo === 'avatar' ? '' : ' larga'}`, src: escolhidaDe(e)?.parada ?? atual(e), alt: '' }),
                  el('span', {}, tipo === 'cabecalho' ? 'Season Pass' : e.nome),
                  e.escolhida && el('span', { class: 'nota' }, escolhidaDe(e)?.animado ? 'GIF teu' : 'foto tua')
                )
              )
            )
        ),
      ])
    );
    if (focada) [...lista.querySelectorAll('button')].find((b) => b.dataset.id === focada)?.focus();
  }

  function largarAberta() {
    if (aberta) URL.revokeObjectURL(aberta.blobUrl);
    aberta = null;
  }

  function atualizar(espaco, texto) {
    espacos = espacos.map((e) => (e.id === espaco.id ? espaco : e));
    desenharLista();
    desenharAgora();
    trabalho.querySelector('h2').focus();
    dizer(texto);
  }

  async function mudar(acao, ficheiro, texto) {
    try {
      atualizar(await mandar(`/api/passe/${acao}`, { espaco: escolhido, ficheiro }), texto);
    } catch (erro) {
      dizer(erro.message, true);
    }
  }

  // Mudar de sítio perdia o nome escrito e não guardado: primeiro avisa, ali ao pé do campo
  function pedirParaAbrir(id) {
    const campo = trabalho.querySelector('.nome-banner input');
    const escrito = campo?.value.trim().normalize('NFC');
    if (!escrito || escrito === espacos.find((e) => e.id === escolhido).nome) return abrir(id);
    if (id === escolhido) return; // voltar a abrir o mesmo também o apagava
    const aviso = trabalho.querySelector('.por-guardar');
    encher(
      aviso,
      `O nome «${escrito}» ainda não está guardado. Carrega em «Guardar nome» ou `,
      botao('Mudar sem guardar', () => abrir(id), 'btn-ghost')
    );
    campo.focus({ preventScroll: true });
    aviso.scrollIntoView({ block: 'center' });
  }

  // O nome do banner: guarda-se à parte da imagem
  function desenharNome() {
    const e = espacos.find((x) => x.id === escolhido);
    const no = trabalho.querySelector('.nome-banner');
    if (e.tipo !== 'banner') return no.replaceChildren();
    if (e.nomeOriginal === undefined) return no.replaceChildren(el('p', { class: 'aviso' }, REINICIAR)); // a ferramenta aberta é a antiga
    const campo = el('input', { class: 'input', type: 'text', value: e.nome, maxlength: MAX_NOME_BANNER, autocomplete: 'off', 'aria-describedby': 'dicaNome' });
    const dica = el('p', { class: 'dica', id: 'dicaNome', role: 'status' });
    const porGuardar = el('p', { class: 'aviso por-guardar', role: 'alert' });
    const avisar = () => {
      const outro = bannerComNome(espacos, e.id, campo.value);
      dica.textContent = outro ? 'Já há outro banner com este nome. Podes guardar na mesma.' : `Até ${MAX_NOME_BANNER} letras. Mudar a imagem não muda o nome.`;
    };
    campo.addEventListener('input', () => {
      porGuardar.replaceChildren();
      avisar();
    });
    avisar();
    const guardar = async (nome, texto) => {
      try {
        const novo = await mandar('/api/passe/nome', { espaco: e.id, nome });
        espacos = espacos.map((x) => (x.id === novo.id ? novo : x));
        if (escolhido !== novo.id) return desenharLista();
        trabalho.querySelector('h2').textContent = novo.nome;
        desenharLista();
        desenharAgora();
        desenharNome();
        no.querySelector('input').focus();
        dizer(texto(novo.nome));
      } catch (erro) {
        dizer(erro.message, true);
      }
    };
    const depois = 'Para toda a gente, só depois de publicar.';
    encher(
      no,
      el(
        'form',
        {
          onsubmit: (ev) => {
            ev.preventDefault();
            const { nome, erro } = lerNomeBanner(campo.value);
            if (erro) dizer(erro, true);
            else guardar(nome, (n) => `Nome guardado: «${n}». ${depois}`);
          },
        },
        el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Nome do banner'), campo),
        el('button', { type: 'submit', class: 'btn btn-primary' }, 'Guardar nome'),
        e.nome !== e.nomeOriginal &&
          el(
            'button',
            { type: 'button', class: 'btn btn-secondary', onclick: () => guardar(null, (n) => `Voltou o nome original: «${n}». ${depois}`) },
            'Voltar ao nome original'
          )
      ),
      porGuardar,
      dica,
      e.nome !== e.nomeOriginal && el('p', { class: 'dica' }, `Nome original: «${e.nomeOriginal}».`)
    );
  }

  // A imagem que está no site e as outras já guardadas
  function desenharAgora() {
    const e = espacos.find((x) => x.id === escolhido);
    const no = trabalho.querySelector('.agora');
    const imagem = (src, nome) => el('img', { class: e.tipo === 'avatar' ? 'redonda' : '', src, alt: nome });
    no.replaceChildren(
      el(
        'div',
        { class: 'agora-imagem' },
        imagem(atual(e), `${e.nome}: imagem atual`),
        el('p', {}, !e.escolhida ? 'No site está o desenho original.' : `No site está ${escolhidaDe(e)?.animado ? 'o GIF' : 'a foto'} que escolheste.`),
        e.escolhida &&
          comConfirmacao('Voltar ao desenho original', 'Tirar a foto do site? Fica guardada aqui.', 'Voltar ao original', () =>
            mudar('escolher', null, 'Voltou o desenho original.')
          )
      ),
      ...(e.guardadas.some((g) => g.ficheiro !== e.escolhida) ? [el('h3', {}, 'Outras fotos guardadas')] : []),
      el(
        'div',
        { class: 'guardadas' },
        ...e.guardadas
          .filter((g) => g.ficheiro !== e.escolhida)
          .map((g) =>
            el(
              'div',
              { class: `guardada${e.tipo === 'avatar' ? '' : ' larga'}` },
              imagem(g.url, `Foto guardada para ${e.nome}`),
              botao('Usar esta', () => mudar('escolher', g.ficheiro, 'Trocada.')),
              comConfirmacao('Apagar', 'Apagar esta foto?', 'Apagar', () => mudar('apagar', g.ficheiro, 'Foto apagada.'))
            )
          )
      )
    );
  }

  function abrirRecorte(imagem) {
    const e = espacos.find((x) => x.id === escolhido);
    // Da internet só entram fotos: um GIF num passe pago tem de ser da própria pessoa ou autorizado
    const mexe = e.aceitaAnimado && imagem.animacao && !imagem.origem;
    largarAberta();
    aberta = imagem;
    const { largura, altura } = e.medidas;
    const caixas = previas(e.tipo, e.nome);
    const imagens = caixas.map((c) => c.querySelector('img'));
    for (const i of imagens) i.src = imagem.blobUrl;
    const parada = el('canvas', { width: 480, height: 150 });
    if (mexe) caixas.push(el('figure', { class: 'previa previa-parada' }, parada, el('figcaption', {}, 'Parada, para quem pede menos movimento')));
    const nota = el('p', { class: 'dica' });
    const recorte = criarRecorte({
      endereco: imagem.blobUrl,
      largura: imagem.largura,
      altura: imagem.altura,
      proporcao: largura / altura,
      aoMudar(corte) {
        for (const i of imagens) Object.assign(i.style, posicaoNaCaixa(corte, imagem));
        if (mexe) parada.getContext('2d').drawImage(imagem.imagem, corte.x, corte.y, corte.largura, corte.altura, 0, 0, 480, 150);
        if (mexe) {
          nota.textContent =
            corte.largura < LARGURA_NITIDA
              ? `Atenção: este GIF é pequeno. O recorte só tem ${corte.largura} px de largura e no perfil o banner chega a 1140: vai ficar desfocado. O ideal é ter ${LARGURA_NITIDA} ou mais.`
              : '';
          return;
        }
        nota.textContent =
          corte.largura < largura * 0.75 ? `Atenção: este recorte só tem ${corte.largura} px de largura e o ideal é ${largura}. Pode ficar desfocado.` : '';
      },
    });
    const guardar = el('button', { type: 'button', class: 'btn btn-primary' }, 'Guardar e pôr no site');
    guardar.addEventListener('click', async () => {
      guardar.disabled = true;
      guardar.textContent = mexe ? 'A converter o GIF… pode demorar um minuto' : 'A guardar…';
      try {
        // De um GIF vai o ficheiro inteiro: só o servidor consegue recortar sem perder a animação
        const corte = recorte.corte();
        const r = await api(`/api/passe/guardar?${new URLSearchParams({ espaco: e.id, ...(mexe && corte) })}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: mexe ? imagem.blob : await recortarParaWebp(imagem.imagem, corte, e.medidas),
        });
        const { feito, ...novo } = await r.json();
        if (escolhido !== novo.id) {
          // Entretanto abriu-se outro espaço: não se mexe no que está à vista
          espacos = espacos.map((x) => (x.id === novo.id ? novo : x));
          desenharLista();
          return dizer(`«${novo.nome}» ficou guardado neste PC. Os outros só veem depois de publicar.`);
        }
        largarAberta();
        no.replaceChildren();
        const mb = feito && (feito.bytes / 1024 / 1024).toLocaleString('pt-PT', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
        const oque = feito ? `GIF guardado (${feito.largura} × ${feito.altura}, ${feito.fotogramas} fotogramas, ${mb} MB).` : 'Guardada.';
        atualizar(novo, `${oque} Está só neste PC: os outros só veem depois de publicar.`);
      } catch (erro) {
        guardar.disabled = false;
        guardar.textContent = 'Guardar e pôr no site';
        dizer(erro.message, true);
      }
    });
    const no = trabalho.querySelector('.editor');
    encher(
      no,
      el('h3', { tabindex: '-1' }, 'Ajusta o recorte'),
      el('p', { class: 'dica' }, 'Arrasta a imagem ou usa as barras. ', imagem.origem),
      mexe &&
        el(
          'p',
          { class: 'dica' },
          `É animado: ${imagem.animacao.fotogramas} fotogramas, ${emSegundos(imagem.animacao.duracao)} s. Continua a mexer-se no site.`
        ),
      imagem.animacao && !mexe && el('p', { class: 'aviso' }, 'Isto é um GIF. Aqui as imagens ficam paradas: vai ser usado o primeiro momento.'),
      imagem.ficaParado && el('p', { class: 'aviso' }, `Este ${imagem.ficaParado} é animado. No passe as imagens ficam paradas: vai ser usado só um momento.`),
      recorte.no,
      nota,
      el('h3', {}, 'Como fica no site'),
      el('div', { class: 'previas' }, ...caixas),
      el(
        'div',
        { class: 'botoes' },
        guardar,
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
    );
    dizer('');
    no.scrollIntoView({ block: 'start' });
    no.querySelector('h3').focus({ preventScroll: true });
  }

  function abrir(id) {
    escolhido = id;
    procura?.parar();
    largarAberta();
    const e = espacos.find((x) => x.id === id);
    const avatar = e.tipo === 'avatar';
    const texto = el('input', { class: 'input', type: 'text', maxlength: 80, required: true, value: avatar ? dados.personagens[0] : dados.serie });
    const sugestoes = el(
      'div',
      { class: 'sugestoes', role: 'group', 'aria-label': 'Sugestões' },
      ...[...(avatar ? [] : [dados.serie]), ...dados.personagens].map((n) =>
        botao(
          n,
          () => {
            texto.value = n;
            procura.procurar();
          },
          'btn-ghost'
        )
      )
    );
    procura = criarProcura({
      caminho: '/api/passe/procurar',
      pedido: () => ({ espaco: id, texto: texto.value }),
      campos: [el('label', { class: 'field' }, el('span', { class: 'field-label' }, `Procurar em ${dados.serie}`), texto)],
      fontes: dados.fontes[avatar ? 'avatar' : 'fundo'],
      sugestoes,
      textoFicheiro: e.aceitaAnimado ? 'Juntar foto ou GIF do PC' : 'Juntar foto do PC',
      dizer,
      aoAbrir: abrirRecorte,
      larga: !avatar,
    });
    encher(
      trabalho,
      el('h2', { class: 'titulo-espaco', tabindex: '-1' }, e.nome),
      e.tipo === 'cabecalho' &&
        el(
          'p',
          { class: 'dica' },
          'Aparece no topo do Season Pass, no cartão do passe na página inicial e no banner Premium do perfil. Não muda o banner «Ilhas Suspensas».'
        ),
      el('div', { class: 'nome-banner' }),
      el('div', { class: 'agora' }),
      el('div', { class: 'editor' }),
      el('h3', {}, 'Procurar outra imagem'),
      el(
        'p',
        { class: 'largar' },
        e.aceitaAnimado
          ? 'Este banner aceita GIF: arrasta para aqui um GIF do teu PC, ou usa «Juntar foto ou GIF do PC». Usa um GIF teu ou que tenhas autorização para usar. Uma foto parada também serve.'
          : 'Também podes arrastar uma foto do teu PC para aqui, ou copiá-la e colá-la com Ctrl+V.'
      ),
      e.aceitaAnimado &&
        el('p', { class: 'dica' }, 'Com Ctrl+V, copia o ficheiro na pasta do PC. Copiado de uma página da internet, um GIF costuma perder o movimento.'),
      procura.no
    );
    dizer('');
    desenharLista();
    desenharNome();
    desenharAgora();
    principal.scrollTop = 0;
  }

  const receber = (ficheiros) => procura?.receberFicheiros(ficheiros);
  document.addEventListener('paste', (e) => {
    if (painel.hidden || !e.clipboardData.files.length) return;
    e.preventDefault();
    receber(e.clipboardData.files);
  });
  aceitarLargar(painel, receber, dizer);
  abrir('cabecalho');
}
