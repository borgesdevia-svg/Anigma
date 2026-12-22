// app.js — página de «npm run imagens»: lista, procura, escolha e gravação das fotos.
import { converterParaWebp } from './webp.js';
import { comVagas, impressaoDe, ladoServe, ligacaoSegura, selecionar } from './escolha.js';
import { escolhidasDe, falhar, novoGrupo, ocupado, porNaFila, receber, reporAntes, temResultados, textoConta } from './grupo.js';

const $ = (id) => document.getElementById(id);

let jogos = [];
let jogoAtual = null;
const marcados = new Map(); // chave → alvo { jogo, nome }
const grupos = new Map(); // chave → resultados e escolhas de uma personagem
let visiveis = []; // chaves dos grupos no ecrã
let fila = []; // alvos da última procura de várias, para se poder voltar a ela
let corrida = null; // AbortController da procura a decorrer
let aGravar = false;

const chaveDe = (alvo) => `${alvo.jogo}/${alvo.nome}`;
const personagemDe = (alvo) => jogos.find((j) => j.id === alvo.jogo).personagens.find((p) => p.nome === alvo.nome);

// el('button', { class: 'btn', onclick }, 'texto', outroElemento): o texto entra sempre como texto
function el(nome, atributos = {}, ...filhos) {
  const e = document.createElement(nome);
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v);
  }
  e.append(...filhos.filter((f) => f !== null && f !== undefined && f !== false));
  return e;
}

const botao = (texto, onclick, classe = 'btn-secondary') => el('button', { type: 'button', class: `btn btn-sm ${classe}`, onclick }, texto);

async function api(caminho, opcoes) {
  let r;
  try {
    r = await fetch(caminho, opcoes);
  } catch (erro) {
    if (erro.name === 'AbortError') throw erro;
    throw new Error('A ferramenta não responde. Confirma se «npm run imagens» ainda está a correr.', { cause: erro });
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.erro ?? `Erro ${r.status}`);
  return r;
}

function dizer(texto, erro = false) {
  $('estadoGeral').textContent = texto;
  $('estadoGeral').classList.toggle('erro', erro);
}

// ── Lista ───────────────────────────────────────────────────
function desenharJogos() {
  $('jogos').replaceChildren(
    ...jogos.map((j) => el('button', { type: 'button', 'aria-pressed': String(j === jogoAtual), onclick: () => mudarJogo(j) }, j.nome))
  );
}

function mudarJogo(jogo) {
  jogoAtual = jogo;
  for (const [i, b] of [...$('jogos').children].entries()) b.setAttribute('aria-pressed', String(jogos[i] === jogo));
  desenharLista();
}

const simples = (t) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function visiveisNaLista() {
  const filtro = simples($('filtro').value.trim());
  return jogoAtual.personagens.filter((p) => simples(`${p.nome} ${p.pesquisa}`).includes(filtro));
}

function linhaPersonagem(p) {
  const alvo = { jogo: jogoAtual.id, nome: p.nome };
  const chave = chaveDe(alvo);
  const foto = p.guardadas.find((g) => g.ficheiro === p.escolhida);
  const nota = p.escolhida ? 'no jogo' : p.guardadas.length ? `${p.guardadas.length} por escolher` : 'sem foto';
  return el(
    'li',
    {},
    el('input', {
      type: 'checkbox',
      checked: marcados.has(chave),
      'aria-label': `Marcar ${p.nome}`,
      onchange: (e) => {
        if (e.target.checked) marcados.set(chave, alvo);
        else marcados.delete(chave);
        desenharFila();
      },
    }),
    el(
      'button',
      { type: 'button', 'aria-current': visiveis.includes(chave) ? 'true' : null, 'data-chave': chave, onclick: () => abrir(alvo) },
      foto ? el('img', { class: 'mini', src: foto.url, alt: '' }) : el('span', { class: 'mini sem' }),
      el('span', {}, p.nome),
      el('span', { class: 'nota' }, nota)
    )
  );
}

function desenharLista() {
  // A lista refaz-se depois de guardar ou escolher: o foco e a posição ficam onde estavam
  const lista = $('personagens');
  const focada = lista.contains(document.activeElement) ? document.activeElement.dataset.chave : null;
  const topo = lista.scrollTop;
  const mostradas = visiveisNaLista();
  lista.replaceChildren(...mostradas.map(linhaPersonagem));
  lista.scrollTop = topo;
  if (focada) [...lista.querySelectorAll('button')].find((b) => b.dataset.chave === focada)?.focus();

  const total = jogoAtual.personagens.length;
  const com = jogoAtual.personagens.filter((p) => p.escolhida).length;
  $('contagem').textContent =
    jogoAtual.erro ??
    `${com} de ${total} com foto no jogo. ${total - com ? `Faltam ${total - com}.` : 'Estão todas.'}${mostradas.length ? '' : ' Nenhum nome com esse filtro.'}`;
}

// Um botão que se esconde ou desativa com o foco em cima perdia-o: passa para o primeiro destino que sirva
const serve = (e) => Boolean(e) && !e.disabled && !e.closest('[hidden]');
function passarFoco(focado, ...destinos) {
  if (focado && !serve(focado)) [...destinos, $('grupos').querySelector('h2'), $('trabalho')].find(serve).focus();
}

function desenharFila() {
  const focado = [$('procurarMarcados'), $('parar'), $('voltarFila')].find((b) => b === document.activeElement);
  $('voltarFila').hidden = fila.length < 2 || fila.map(chaveDe).join() === visiveis.join();
  $('voltarFila').textContent = `Voltar às ${fila.length} da procura`;
  $('fila').hidden = !marcados.size && !corrida && $('voltarFila').hidden;
  $('procurarMarcados').textContent = `Procurar ${marcados.size === 1 ? 'a marcada' : `as ${marcados.size} marcadas`}`;
  $('procurarMarcados').hidden = !marcados.size;
  $('procurarMarcados').disabled = Boolean(corrida);
  $('parar').hidden = !corrida;
  $('limparMarcados').hidden = !marcados.size;
  passarFoco(focado, ...(focado === $('voltarFila') ? [] : [$('parar'), $('procurarMarcados')]));
}

// ── Procura ─────────────────────────────────────────────────
function grupoDe(alvo) {
  const chave = chaveDe(alvo);
  if (!grupos.has(chave)) {
    grupos.set(chave, { ...novoGrupo(alvo, personagemDe(alvo).pesquisa), no: el('section', { class: 'grupo-personagem' }) });
  }
  return grupos.get(chave);
}

function mostrar(alvos) {
  visiveis = alvos.map(chaveDe);
  $('grupos').replaceChildren(...alvos.map((a) => grupoDe(a).no));
  for (const a of alvos) desenharGrupo(grupoDe(a));
  desenharLista();
  desenharFila();
  desenharGuardar();
}

function abrir(alvo) {
  mostrar([alvo]);
  $('trabalho').scrollTop = 0;
}

async function procurar(alvos) {
  if (corrida) return;
  const fontes = [...document.querySelectorAll('#fontes input:checked')].map((i) => i.value);
  if (!fontes.length) return dizer('Liga pelo menos uma fonte.', true);
  const quantidade = Number(document.querySelector('input[name=quantidade]:checked').value);
  corrida = new AbortController();
  const { signal } = corrida;
  for (const a of alvos) porNaFila(grupoDe(a));
  for (const a of alvos) desenharGrupo(grupoDe(a));
  desenharFila();
  desenharGuardar();

  for (const [i, alvo] of alvos.entries()) {
    const g = grupoDe(alvo);
    if (signal.aborted) {
      reporAntes(g);
      desenharGrupo(g);
      continue;
    }
    g.estado = 'a-procurar';
    desenharGrupo(g);
    dizer(alvos.length > 1 ? `A procurar ${alvo.nome} (${i + 1} de ${alvos.length})…` : `A procurar ${alvo.nome}…`);
    try {
      const q = new URLSearchParams({ jogo: alvo.jogo, personagem: alvo.nome, texto: g.texto, fontes: fontes.join(',') });
      const r = await (await api(`/api/procurar?${q}`, { signal })).json();
      for (const o of receber(g, r)) if (o.blobUrl) URL.revokeObjectURL(o.blobUrl);
      desenharGrupo(g);
      desenharGuardar();
      carregarResultados(g, r.opcoes, quantidade);
    } catch (erro) {
      if (erro.name === 'AbortError') reporAntes(g);
      else falhar(g, erro.message);
      desenharGrupo(g);
    }
  }
  const parada = signal.aborted;
  corrida = null;
  desenharFila();
  for (const c of visiveis) grupos.get(c).no.querySelector('.pesquisa button')?.removeAttribute('disabled');
  dizer(parada ? 'Procura parada.' : 'Procura terminada.');
}

// ── Imagens (4 de cada vez) ─────────────────────────────────
const comVaga = comVagas(4);

async function lerImagem(o) {
  const blob = o.blob ?? (await (await api(`/api/imagem?${new URLSearchParams({ url: o.url })}`)).blob());
  const hash = await impressaoDe(await blob.arrayBuffer());
  const imagem = new Image();
  const blobUrl = URL.createObjectURL(blob);
  imagem.src = blobUrl;
  try {
    await imagem.decode();
  } catch {
    URL.revokeObjectURL(blobUrl);
    throw new Error('A imagem está estragada.');
  }
  return { hash, imagem, blobUrl, largura: imagem.naturalWidth, altura: imagem.naturalHeight };
}

// Uma opção que já tem lugar no ecrã: recebe a imagem ou, se não contar como foto, sai
function decidir(grupo, o, motivo, lida) {
  if (motivo) {
    if (lida) URL.revokeObjectURL(lida.blobUrl);
    grupo.opcoes = grupo.opcoes.filter((x) => x !== o);
    o.no.remove();
    return;
  }
  // Nos retratos altos, a cara costuma estar em cima
  Object.assign(o, lida, { posicao: lida.altura > lida.largura ? 0.08 : 0.5 });
  const novo = cartao(o);
  o.no.replaceWith(novo);
  o.no = novo;
  desenharGuardar(); // as do PC já vêm escolhidas
}

async function carregarResultados(grupo, candidatas, quantidade) {
  const { vez } = grupo;
  const continua = () => grupo.vez === vez; // senão, entretanto fez-se outra procura
  const conta = await selecionar({
    candidatas: candidatas.map((o) => ({ ...o, escolhida: false, posicao: null })),
    quantidade,
    vistas: grupo.vistas,
    continua,
    carregar: (o) => comVaga(() => (continua() ? lerImagem(o) : Promise.reject(new Error('Procura substituída.')))),
    aoPedir(lote) {
      grupo.opcoes.push(...lote);
      for (const o of lote) o.no = cartao(o);
      grupo.noCartoes.append(...lote.map((o) => o.no));
    },
    aoDecidir: (o, motivo, lida) => decidir(grupo, o, motivo, lida),
  });
  if (!conta) return;
  grupo.conta = conta;
  grupo.noConta.textContent = textoConta(conta);
}

// Junta fotos do computador (escolhidas ou coladas) às opções da personagem
async function juntarFicheiros(grupo, ficheiros) {
  const imagens = [...ficheiros].filter((f) => /^image\/(png|jpeg|webp|gif|avif)$/.test(f.type) && f.size <= 20 * 1024 * 1024);
  if (!imagens.length) return dizer('Só dá para juntar imagens PNG, JPEG, WebP, GIF ou AVIF até 20 MB.', true);
  if (ocupado(grupo)) return dizer('Espera que a procura acabe para juntar fotos.', true);
  const novas = imagens.map((f) => ({ blob: f, titulo: f.name || 'Foto colada', fonteNome: 'Do teu PC', escolhida: true, posicao: null }));
  grupo.opcoes = [...novas, ...grupo.opcoes];
  desenharGrupo(grupo);
  const { fotos, erros } = await selecionar({
    candidatas: novas,
    quantidade: novas.length,
    vistas: { has: (h) => grupo.vistas.has(h), add: (h) => grupo.vistas.add(h) }, // as do momento: pode acabar uma procura entretanto
    serve: ladoServe, // foi a pessoa que a escolheu: a proporção não conta
    carregar: (o) => comVaga(() => lerImagem(o)),
    aoDecidir: (o, motivo, lida) => decidir(grupo, o, motivo, lida),
  });
  if (!grupo.opcoes.length) desenharGrupo(grupo);
  const fora = novas.length - fotos.length;
  if (!fora) dizer(`${fotos.length === 1 ? 'Foto juntada' : `${fotos.length} fotos juntadas`}. Ajusta o recorte e guarda.`);
  else if (erros.length) dizer(erros[0].mensagem, true);
  else
    dizer(novas.length === 1 ? 'Essa foto é pequena demais ou repetida.' : `Ficaram de fora ${fora} de ${novas.length}: pequenas demais ou repetidas.`, true);
}

// ── Desenho de um grupo ─────────────────────────────────────
function ligacao(endereco, texto) {
  const href = ligacaoSegura(endereco);
  return href && el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, texto);
}

function cartao(o) {
  const imagem = o.imagem;
  if (imagem) {
    imagem.alt = o.titulo;
    imagem.style.objectPosition = `${o.posicao * 100}% ${o.posicao * 100}%`;
  }
  const foto = el(
    'button',
    {
      type: 'button',
      class: 'foto',
      'aria-pressed': String(o.escolhida),
      'aria-label': `Escolher ${o.titulo}, ${o.fonteNome}`,
      disabled: !imagem,
      onclick: () => {
        o.escolhida = !o.escolhida;
        foto.setAttribute('aria-pressed', String(o.escolhida));
        desenharGuardar();
      },
    },
    imagem ?? 'A carregar…'
  );
  const alta = o.altura > o.largura;
  return el(
    'article',
    { class: 'cartao' },
    foto,
    el('div', { class: 'linha' }, el('span', {}, o.fonteNome), el('span', {}, imagem ? `${o.largura} × ${o.altura}` : '')),
    imagem && ligacao(o.pagina, 'Ver a página de origem'),
    imagem &&
      o.altura !== o.largura &&
      el(
        'label',
        { class: 'ajuste' },
        alta ? 'Recorte: cima ↔ baixo' : 'Recorte: esquerda ↔ direita',
        el('input', {
          type: 'range',
          min: 0,
          max: 100,
          value: Math.round(o.posicao * 100),
          oninput: (e) => {
            o.posicao = e.target.value / 100;
            imagem.style.objectPosition = `${e.target.value}% ${e.target.value}%`;
          },
        })
      )
  );
}

// Um botão que pede confirmação no mesmo sítio, sem janelas do browser
function comConfirmacao(texto, pergunta, sim, fazer) {
  const caixa = el('span', { class: 'botoes' });
  const inicio = (focar) => {
    const b = botao(texto, () => {
      const nao = botao('Não', () => inicio(true), 'btn-ghost');
      caixa.replaceChildren(el('span', { role: 'alert' }, pergunta), botao(sim, fazer, 'btn-primary'), nao);
      nao.focus();
    });
    caixa.replaceChildren(b);
    if (focar) b.focus();
  };
  inicio(false);
  return caixa;
}

function desenharGuardadas(grupo) {
  const p = personagemDe(grupo.alvo);
  if (!p.guardadas.length) return null;
  return el(
    'div',
    {},
    el('h3', {}, 'Guardadas'),
    el(
      'div',
      { class: 'guardadas' },
      ...p.guardadas.map(({ ficheiro, url }) => {
        const usada = ficheiro === p.escolhida;
        const usar = (f) => mudarGuardada(grupo, 'escolher', f, f ? 'passou a ser a foto no jogo' : 'saiu do jogo');
        return el(
          'div',
          { class: `guardada${usada ? ' no-jogo' : ''}` },
          el('img', { src: url, alt: `Foto guardada de ${p.nome}` }),
          usada && el('strong', {}, 'Foto no jogo'),
          usada
            ? botao('Tirar do jogo', () => usar(null))
            : p.escolhida
              ? comConfirmacao('Usar no jogo', 'Trocar a foto atual?', 'Trocar', () => usar(ficheiro))
              : botao('Usar no jogo', () => usar(ficheiro)),
          comConfirmacao('Apagar', usada ? 'É a foto no jogo. Apagar?' : 'Apagar esta foto?', 'Apagar', () =>
            mudarGuardada(grupo, 'apagar', ficheiro, 'foi apagada')
          )
        );
      })
    )
  );
}

async function mudarGuardada(grupo, acao, ficheiro, feito) {
  const { jogo, nome } = grupo.alvo;
  try {
    const r = await api(`/api/${acao}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jogo, personagem: nome, ficheiro }),
    });
    Object.assign(personagemDe(grupo.alvo), await r.json());
    desenharGrupo(grupo);
    desenharLista();
    grupo.no.querySelector('h2').focus();
    dizer(`${nome}: a foto ${feito}.`);
  } catch (erro) {
    dizer(erro.message, true);
  }
}

function desenharResultados(grupo) {
  const { estado, opcoes, fontes, erro } = grupo;
  for (const o of opcoes) o.no = cartao(o);
  grupo.noCartoes = el('div', { class: 'cartoes' }, ...opcoes.map((o) => o.no));
  grupo.noConta = el('p', { class: 'conta', role: 'status' }, textoConta(grupo.conta));
  const avisos = {
    espera: 'Na fila…',
    'a-procurar': 'A procurar nas fontes. Pode demorar uns segundos, por causa dos limites de cada uma.',
    erro,
  };
  const aviso = avisos[estado] && el('p', { class: estado === 'erro' ? 'vazio erro' : 'vazio' }, avisos[estado]);
  if (!temResultados(grupo)) return aviso;
  return el(
    'div',
    {},
    aviso,
    el(
      'div',
      { class: 'fontes-estado' },
      ...fontes.map((f) => el('span', { class: f.erro ? 'erro' : '' }, f.erro ? `${f.nome}: ${f.erro}` : `${f.nome}: ${f.total}`))
    ),
    ligacaoSegura(grupo.wiki) &&
      el('p', { class: 'dica' }, 'Queres mais? ', ligacao(grupo.wiki, 'Abre a página no Fandom'), ', copia a imagem e cola-a aqui com Ctrl+V.'),
    el('h3', {}, 'Resultados'),
    grupo.noConta,
    grupo.noCartoes
  );
}

function desenharGrupo(grupo) {
  const { alvo } = grupo;
  const campo = el('input', { class: 'input', type: 'text', maxlength: 80, value: grupo.texto, oninput: (e) => (grupo.texto = e.target.value) });
  const ficheiro = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => juntarFicheiros(grupo, e.target.files) });
  const partes = [
    el('h2', { tabindex: '-1' }, alvo.nome),
    el(
      'form',
      {
        class: 'pesquisa',
        onsubmit: (e) => {
          e.preventDefault();
          procurar([alvo]);
        },
      },
      el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Procurar por'), campo),
      el('button', { type: 'submit', class: 'btn btn-primary', disabled: Boolean(corrida) }, 'Procurar'),
      botao('Juntar foto do PC', () => ficheiro.click()),
      ficheiro
    ),
    desenharGuardadas(grupo),
    desenharResultados(grupo),
  ];
  // Quem está a escrever continua no campo; se o foco estava noutro botão deste grupo, vai para o título
  const foco = grupo.no.contains(document.activeElement) ? document.activeElement : null;
  const cursor = foco?.type === 'text' ? foco.selectionStart : null;
  grupo.no.replaceChildren(...partes.filter(Boolean));
  if (cursor !== null) {
    campo.focus();
    campo.setSelectionRange(cursor, cursor);
  } else if (foco) {
    partes[0].focus();
  }
}

// ── Guardar ─────────────────────────────────────────────────
const escolhidas = () => escolhidasDe(visiveis.map((c) => grupos.get(c)));

function desenharGuardar(grupo) {
  const focado = document.activeElement === $('guardar') ? $('guardar') : null;
  const n = escolhidas().length;
  $('guardar').disabled = !n || aGravar;
  $('guardar').textContent = aGravar ? 'A guardar…' : n ? `Guardar ${n} ${n === 1 ? 'foto' : 'fotos'}` : 'Guardar';
  passarFoco(focado, grupo?.no.querySelector('h2'));
}

async function guardar() {
  const lista = escolhidas();
  if (!lista.length || aGravar) return;
  aGravar = true;
  desenharGuardar(lista[0].grupo);
  const opcoes = { quadrado: $('recorte').value === 'quadrado', maximo: Number($('maximo').value), qualidade: $('qualidade').value / 100 };
  const usar = $('usar').checked ? '1' : '0';
  const mudados = new Set();
  let feitas = 0;
  let falha = null;
  for (const { grupo, o } of lista) {
    try {
      const blob = await converterParaWebp(o.imagem, { ...opcoes, posicao: o.posicao });
      const q = new URLSearchParams({ jogo: grupo.alvo.jogo, personagem: grupo.alvo.nome, usar });
      const r = await api(`/api/guardar?${q}`, { method: 'POST', headers: { 'Content-Type': 'image/webp' }, body: blob });
      Object.assign(personagemDe(grupo.alvo), await r.json());
      o.escolhida = false;
      mudados.add(grupo);
      feitas++;
    } catch (erro) {
      falha = `${grupo.alvo.nome}: ${erro.message}`;
      break;
    }
  }
  aGravar = false;
  for (const g of mudados) desenharGrupo(g);
  desenharLista();
  desenharGuardar();
  const resumo = `${feitas} ${feitas === 1 ? 'foto guardada' : 'fotos guardadas'}.`;
  dizer(falha ? `${feitas ? `${resumo} ` : ''}${falha}` : resumo, Boolean(falha));
}

// ── Arranque ────────────────────────────────────────────────
$('filtro').addEventListener('input', () => jogoAtual && desenharLista());
$('marcarSemFoto').addEventListener('click', () => {
  if (!jogoAtual) return;
  for (const p of visiveisNaLista()) {
    const alvo = { jogo: jogoAtual.id, nome: p.nome };
    if (!p.escolhida) marcados.set(chaveDe(alvo), alvo);
  }
  desenharLista();
  desenharFila();
});
$('limparMarcados').addEventListener('click', () => {
  marcados.clear();
  desenharLista();
  desenharFila();
  $('marcarSemFoto').focus();
});
$('opcoes').addEventListener('submit', (e) => e.preventDefault());
$('procurarMarcados').addEventListener('click', () => {
  if (corrida) return;
  const alvos = [...marcados.values()];
  fila = alvos;
  mostrar(alvos);
  procurar(alvos);
});
$('voltarFila').addEventListener('click', () => {
  mostrar(fila);
  $('trabalho').scrollTop = 0;
});
document.addEventListener('paste', (e) => {
  if (!e.clipboardData.files.length) return; // colar texto num campo continua normal
  e.preventDefault();
  if (visiveis.length !== 1) return dizer('Abre uma só personagem para colar a foto nela.', true);
  juntarFicheiros(grupos.get(visiveis[0]), e.clipboardData.files);
});
$('parar').addEventListener('click', () => corrida?.abort());
$('recorte').addEventListener('change', () => $('grupos').classList.toggle('recorte-original', $('recorte').value === 'original'));
$('qualidade').addEventListener('input', () => ($('qualidadeTexto').value = $('qualidade').value));
$('gravar').addEventListener('submit', (e) => {
  e.preventDefault();
  guardar();
});
// Alguns browsers repõem os campos ao recarregar a página
$('grupos').classList.toggle('recorte-original', $('recorte').value === 'original');
$('qualidadeTexto').value = $('qualidade').value;

try {
  const dados = await (await api('/api/personagens')).json();
  jogos = dados.jogos;
  if (dados.pasta) {
    $('avisoPasta').textContent = `Modo de teste: as fotos vão para ${dados.pasta}, não para o site.`;
    $('avisoPasta').hidden = false;
  }
  $('fontes').replaceChildren(
    ...dados.fontes.map((f) => el('label', { class: 'escolha' }, el('input', { type: 'checkbox', value: f.id, checked: true }), el('span', {}, f.nome)))
  );
  jogoAtual = jogos[0];
  desenharJogos();
  desenharLista();
  desenharFila();
} catch (erro) {
  dizer(erro.message, true);
}
