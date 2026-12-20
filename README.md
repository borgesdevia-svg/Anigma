# Anigma

Site de jogos de adivinhar personagens de anime. Cada dia há uma personagem secreta por jogo; o jogador vai tentando e recebe pistas (género, raça, afiliação, altura, arco de estreia, estado). Disponíveis: **Dragon Ball**, **Jujutsu Kaisen** e **Demon Slayer**.

Além dos jogos, o site tem contas, ranking, loja (temas, avatares, estilos de nome), Season Pass, conquistas e um painel de administração.

## Stack

- HTML, CSS e JavaScript sem framework, em **ES modules** (`import`/`export`), juntos pelo [Vite](https://vite.dev) num build multi-página.
- [Supabase](https://supabase.com) para autenticação e base de dados (Postgres). O `@supabase/supabase-js` vem do npm (versão fixa `2.39.0`); o cliente está em `js/core/supabase.js` e as alterações às colunas económicas (pontos, diamantes, etc.) só se fazem por funções RPC `anigma_*`.
- Alojamento na [Vercel](https://vercel.com): <https://anigma-xi.vercel.app>.

## Estrutura das pastas

```
.
├── index.html, login.html, register.html, reset.html, perfil.html, season-pass.html, 404.html
├── jogos/<jogo>.html        uma página fina por jogo (o motor desenha o resto)
├── loja/loja.html, ranking/ranking.html, admin/admin.html
├── css/
│   ├── base.css             design system: variáveis, cabeçalho, modal, temas (todas as páginas)
│   ├── paginas/<página>.css CSS de cada página (login.css também serve register e reset)
│   ├── jogos/motor.css      CSS dos jogos
│   └── componentes/         estilos de nome e conquistas (o JS injeta-os depois do CSS da página)
├── js/
│   ├── core/                config, cliente Supabase, util, nível, auth (header e sessão)
│   ├── ui/                  layout (cabeçalho, modal, toasts), tema, temas/<tema>.js, banner premium
│   ├── features/            conquistas, estilos de nome, avatares, núcleo do Season Pass
│   ├── jogos/               motor.js (interface), regras.js (regras puras), dados/<jogo>.js
│   └── paginas/<página>.js  entrada de cada página (um <script type="module"> por HTML)
├── public/                  copiado tal como está: imagens/, manifest, robots.txt, sitemap.xml
├── supabase/sql/            scripts SQL numerados (ver abaixo)
├── tests/                   testes automáticos (node:test)
├── vite.config.js           lista das páginas (entradas do build)
└── vercel.json              build, redirects dos URLs antigos e página 404
```

Cada HTML carrega só `/js/paginas/<página>.js`, que importa o que precisa e chama `arrancarPagina()` (`js/paginas/comum.js`: cabeçalho, sessão e tema). Nada é posto em `window`; os botões ligam-se com `addEventListener` (sem `onclick` no HTML). Os efeitos de cada tema carregam-se com `import()` só quando o tema fica ativo.

Para mudar o visual, o CSS está todo em `css/`: `base.css` tem as variáveis e o que é comum; cada página tem o seu ficheiro em `css/paginas/`.

Para acrescentar um jogo: criar `js/jogos/dados/<jogo>.js` (`export default { personagens, arcos }`), a entrada `js/paginas/jogo-<jogo>.js` (copiar uma existente e mudar a configuração), a página `jogos/<jogo>.html`, e acrescentar a página ao `vite.config.js` e ao `public/sitemap.xml`. Atenção ao número de personagens: se dividir 2654435760 (ex.: 60, 80, 90, 120), dias seguidos dão personagens seguidos (o `tests/regras.test.js` avisa).

## Correr localmente

Requer Node 22.12 ou superior.

```sh
npm install        # dependências (Vite, supabase-js, ferramentas)
npm run dev        # servidor de desenvolvimento em http://127.0.0.1:5173
npm run build      # build de produção para dist/
npm run preview    # serve o dist/ em http://127.0.0.1:4173 (ver o build antes de publicar)
```

Os servidores só escutam em `127.0.0.1`. As páginas falam com o Supabase configurado em `js/core/config.js`, que é o de produção: o que fizeres com uma conta conta mesmo, por isso usa uma conta de teste. O `npm run preview` não aplica os redirects do `vercel.json` (só a Vercel os aplica).

## Testes e lint

```sh
npm test               # node:test: dados, regras dos jogos, nível, catálogo SQL, publicação
npm run lint           # ESLint (ES modules)
npm run format:check   # Prettier (só verifica)
```

Os testes importam diretamente os módulos sem DOM (`js/jogos/regras.js`, `js/jogos/dados/*.js`, `js/core/nivel.js`) e leem `vercel.json`, `vite.config.js`, o sitemap e os HTML.

A integração contínua (`.github/workflows/ci.yml`) corre `npm test`, `npm run lint` e `npm run build` em cada push e pull request.

## Publicar

O projeto `anigma` na Vercel publica a partir do GitHub (branch `main`). O `vercel.json` diz-lhe para correr `npm run build` e publicar a pasta `dist` (preset Vite); no painel o projeto está com «Framework Preset: Other» e sem comandos próprios, e o `vercel.json` tem prioridade.

1. **SQL primeiro:** aplica no Supabase os scripts que faltam, pela ordem do [`supabase/sql/LEIA-ME.md`](supabase/sql/LEIA-ME.md). O JS novo depende deles: sem o `05` e o `07`, o ranking, o perfil público e a loja mostram erro.
2. Confirma localmente: `npm test`, `npm run lint`, `npm run build` e `npm run preview`.
3. Publica (push para o `main`).
4. Depois de publicar, confirma os redirects 301 dos URLs antigos e a 404:

| Antigo | Novo |
| --- | --- |
| `/Seasonpass.html` | `/season-pass.html` |
| `/Jogos/dragonball.html`, `/Jogos/jujutsukaisen.html`, `/Jogos/demonslayer.html` | `/jogos/…` (mesmo nome) |
| `/Jogos/` | `/#animes` |
| `/Imagens/LogoSite/LogoSite.png`, `LogoPreta.png`, `Imagem Borges/Borges.jpg` | `/imagens/logo-site.png`, `logo-preta.png`, `borges.jpg` |
| qualquer caminho que não exista | `404.html`, com estado 404 |

Os redirects estão em `routes`, **depois** de `{ "handle": "filesystem" }`: a Vercel compara as rotas sem distinguir maiúsculas, e assim `/jogos/…` (que existe) é servido antes de poder casar com a regra de `/Jogos/…`.

O domínio (`https://anigma-xi.vercel.app`) está escrito no canonical e og:url das páginas, no `public/sitemap.xml` e no `public/robots.txt`. Se mudar de domínio, procura `anigma-xi.vercel.app` e troca em todos (e nos Redirect URLs do Supabase, ver LEIA-ME).

## Base de dados (SQL)

Os scripts estão em [`supabase/sql/`](supabase/sql/), numerados pela ordem de aplicação, e são idempotentes. O ficheiro [`supabase/sql/LEIA-ME.md`](supabase/sql/LEIA-ME.md) explica o que cada um faz, qual já foi aplicado e como aplicar os novos. O SQL aplica-se à mão no Supabase; nada o aplica automaticamente.
