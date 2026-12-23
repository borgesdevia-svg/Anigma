// pre-pintura.js — o que tem de acontecer antes da primeira pintura, para a página não piscar:
// fundo preto ou branco, logótipo, e nome/avatar/pontos/diamantes da conta (cache local).
//
// O vite.config.js escreve estas funções no HTML (com toString) como scripts pequenos: no início do
// <head>, logo a seguir ao <body> e a seguir ao cabeçalho. Por isso cada uma só pode usar os seus argumentos,
// o DOM e (a última) criarBotaoConta; nada de imports nem de variáveis do módulo.
// O auth.js também usa criarBotaoConta, para o botão ser sempre igual.

// No <head>, antes do CSS: a cor de fundo fica certa mesmo que o browser pinte a página ainda vazia
export function marcarFundo() {
  try {
    if (localStorage.getItem('anigma_tema') === 'claro') document.documentElement.classList.add('fundo-branco');
  } catch { /* sem armazenamento: preto */ }
}

// A seguir ao <body>: tema e largura da barra de scroll (usada pela arte da página inicial)
export function prepararFundo() {
  const raiz = document.documentElement;
  if (raiz.classList.contains('fundo-branco')) document.body.classList.add('light-mode');
  raiz.style.setProperty('--scrollbar-w', Math.max(0, window.innerWidth - raiz.clientWidth) + 'px');
}

// Botão da conta (avatar + nome). dados = { nome, avatar, estilo: { id, css, classe, efeito } | null, moldura: id | null }
// O menu e os cliques são do auth.js.
export function criarBotaoConta(dados, iconeSeta) {
  const wrap = document.createElement('div');
  wrap.id = 'userDropdownWrap';
  wrap.className = 'udrop';
  wrap.dataset.assinatura = JSON.stringify({ nome: dados.nome, avatar: dados.avatar, estilo: dados.estilo, moldura: dados.moldura || null });

  const btn = document.createElement('button');
  btn.id = 'userDropdownBtn';
  btn.type = 'button';
  btn.className = 'udrop-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');

  const seguro = /^(https:\/\/|\/imagens\/)/i.test(dados.avatar) ? dados.avatar : '';
  const media = document.createElement(/\.(webm|mp4)(\?|$)/i.test(seguro) ? 'video' : 'img');
  if (media.tagName === 'VIDEO') { media.autoplay = true; media.loop = true; media.muted = true; media.playsInline = true; }
  else { media.alt = 'avatar'; media.decoding = 'sync'; }
  media.id = 'headerUserAvatar';
  if (seguro) media.src = seguro;

  // Moldura: a mesma estrutura de js/features/molduras.js (um id sem CSS não mostra nada)
  let avatar = media;
  if (dados.moldura) {
    avatar = document.createElement('span');
    avatar.className = 'moldura-base';
    const moldura = document.createElement('span');
    moldura.className = 'moldura';
    moldura.dataset.moldura = dados.moldura;
    moldura.setAttribute('aria-hidden', 'true');
    avatar.append(media, moldura);
  }

  const nome = document.createElement('span');
  const e = dados.estilo;
  if (e) {
    nome.style.cssText = e.css;
    nome.className = e.classe;
    if (e.efeito) { nome.setAttribute('data-text-effect', ''); nome.setAttribute('data-text', dados.nome); }
    nome.dataset.estiloNome = e.id;
  }
  nome.id = 'headerUsername';
  nome.textContent = dados.nome;

  btn.append(avatar, nome);
  btn.insertAdjacentHTML('beforeend', iconeSeta);
  wrap.appendChild(btn);
  return wrap;
}

// A seguir ao cabeçalho: logótipo do fundo e conta. A sessão só é lida para saber se há uma e de
// quem é (nunca decide acessos: isso é do auth.js e do servidor).
export function prepararCabecalho(chaveSessao, chaveConta, logoClaro, iconeSeta) {
  if (document.body.classList.contains('light-mode')) {
    document.getElementById('logoImg').src = logoClaro;
    document.getElementById('themeLabel').textContent = 'Branco';
  }
  try {
    const sessao = JSON.parse(localStorage.getItem(chaveSessao) || 'null');
    const uid = sessao && sessao.user && sessao.user.id;
    if (!uid) return;
    document.documentElement.classList.add('com-sessao');
    const conta = JSON.parse(localStorage.getItem(chaveConta) || 'null');
    if (!conta || conta.uid !== uid) return;
    document.getElementById('headerPontos').textContent = conta.pontos;
    document.getElementById('headerDiamantes').textContent = conta.diamantes;
    document.getElementById('headerStats').style.display = 'flex';
    const login = document.getElementById('btnLogin');
    login.style.display = 'none';
    login.after(criarBotaoConta(conta, iconeSeta));
  } catch { /* cache ou sessão ilegível: o auth.js preenche o cabeçalho */ }
}
