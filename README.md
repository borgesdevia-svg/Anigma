# Anigma

Site de jogos de adivinhar personagens de anime. Cada dia há uma personagem secreta por jogo; o jogador vai tentando e recebe pistas (género, raça, afiliação, altura, arco de estreia, estado). Disponíveis: **Dragon Ball**, **Jujutsu Kaisen**, **Demon Slayer** e **Naruto**.

Além dos jogos, o site tem contas, ranking, loja (avatares, estilos de nome), Season Pass, conquistas e um painel de administração.

## Stack

- HTML, CSS e JavaScript sem framework, em **ES modules** (`import`/`export`), juntos pelo [Vite](https://vite.dev) num build multi-página.
- [Supabase](https://supabase.com) para autenticação e base de dados (Postgres). O `@supabase/supabase-js` vem do npm (versão fixa `2.39.0`); o cliente está em `js/core/supabase.js` e as alterações às colunas económicas (pontos, diamantes, etc.) só se fazem por funções RPC `anigma_*`.
- Alojamento na [Vercel](https://vercel.com): <https://anigma-xi.vercel.app>.

## Estrutura das pastas

```
.
├── index.html, login.html, register.html, reset.html, perfil.html, season-pass.html, 404.html
├── jogos/<jogo>.html        uma página fina por jogo (o corpo vem de js/jogos/pagina.js)
├── loja/loja.html, ranking/ranking.html, admin/admin.html
├── css/
│   ├── base.css             design system: variáveis, cabeçalho, modal, fundo preto/branco (todas as páginas)
│   ├── fontes.css, fontes/  DM Sans, Sora e Cinzel servidas pelo próprio site (licença OFL)
│   ├── paginas/<página>.css CSS de cada página (login.css também serve register e reset)
│   ├── jogos/motor.css      CSS dos jogos
│   └── componentes/         estilos de nome e conquistas (o JS injeta-os depois do CSS da página)
├── js/
│   ├── core/                config, cliente Supabase, util, nível, auth (header e sessão), conta-cache
│   ├── ui/                  cabecalho (HTML da sidebar), layout (gaveta, modal, toasts), tema (fundo preto ou branco),
│   │                        pre-pintura e pre-carregar (mudança de página), banner premium
│   ├── features/            conquistas, estilos de nome, avatares, núcleo do Season Pass
│   ├── jogos/               jogos.js (configurações), pagina.js (HTML), motor.js (interface), regras.js (regras puras), dados/<jogo>.js
│   └── paginas/<página>.js  entrada de cada página (um <script type="module"> por HTML)
├── public/                  copiado tal como está: imagens/, manifest, robots.txt, sitemap.xml
├── supabase/sql/            scripts SQL numerados (ver abaixo)
├── tests/                   testes automáticos (node:test)
├── ferramentas/imagens/     ferramenta local para as fotos das personagens, do passe e dos avatares (não vai para o site)
├── vite.config.js           lista das páginas (entradas do build) e plugin que desenha a sidebar no HTML
└── vercel.json              build, cache, redirects dos URLs antigos e página 404
```

Cada HTML carrega só `/js/paginas/<página>.js`, que importa o que precisa e chama `arrancarPagina()` (`js/paginas/comum.js`: cabeçalho, sessão e tema). Nada é posto em `window`; os botões ligam-se com `addEventListener` (sem `onclick` no HTML).

### Mudança de página

As páginas são ficheiros HTML separados, mas a sidebar não pode desaparecer entre elas. Por isso:

- O plugin `anigma-html` do `vite.config.js` põe em cada HTML (em dev e no build) a sidebar de `js/ui/cabecalho.js` e, nos jogos, a página de `js/jogos/pagina.js`. O JS só liga os eventos. Estes módulos correm em Node: não podem usar `window` nem `document`.
- `js/ui/pre-pintura.js` vai escrito no HTML e corre antes da primeira pintura: aplica o fundo preto ou branco e mostra nome, avatar, pontos e diamantes a partir da cache local `anigma_conta` (`js/core/conta-cache.js`). Essa cache não tem e-mail nem tokens, limpa-se ao sair e nunca decide acessos; o `auth.js` confirma tudo no servidor.
- `<link rel="expect" blocking="render">` impede o browser de pintar a página a meio: até a estrutura estar lida, fica no ecrã a página anterior.
- As páginas seguintes são **pré-carregadas, nunca pré-executadas** (`js/ui/pre-carregar.js` e as «speculation rules» do HTML). Não trocar `prefetch` por `prerender`: o `auth.js` atribui o streak diário e recompensas ao arrancar.
- O `vercel.json` manda guardar `/assets/` (nomes com hash) para sempre e `/imagens/` durante um dia. Ao trocar uma imagem de `public/imagens/`, muda-lhe o nome para aparecer logo a toda a gente.

Para mudar o visual, o CSS está todo em `css/`: `base.css` tem as variáveis e o que é comum; cada página tem o seu ficheiro em `css/paginas/`. A interface é preta e branca; só as pistas dos jogos, os estados de erro/sucesso e as raridades têm cor.

O site tem dois fundos: **preto** (o predefinido, nos tokens do `:root`) e **branco** (classe `light-mode` no `body`, secção FUNDO BRANCO de `css/base.css`). O botão «Fundo» da barra lateral troca-os (`js/ui/tema.js`) e a escolha fica no `localStorage`, em `anigma_tema` (`escuro` ou `claro`; qualquer outro valor passa a `escuro`). Os antigos temas de anime saíram do site: as imagens estão em `docs/temas/` e os itens `tema_*` continuam no catálogo da base de dados, sem uso no site.

A página do jogo usa toda a largura ao lado da sidebar (até 2400 px); as outras ficam em `--content-max`. As medidas que crescem com o ecrã estão no topo do `.game-main` e, na tabela, em `--cel` (`css/jogos/motor.css`), que segue a largura do painel.

Para acrescentar um jogo: criar `js/jogos/dados/<jogo>.js` (`export default { personagens, arcos }`), a configuração em `js/jogos/jogos.js`, a entrada `js/paginas/jogo-<jogo>.js` (copiar uma existente), a página `jogos/<jogo>.html`, e acrescentar a página ao `vite.config.js` e ao `public/sitemap.xml`. Atenção ao número de personagens: se dividir 2654435760 (ex.: 60, 80, 90, 120), dias seguidos dão personagens seguidos (o `tests/regras.test.js` avisa).

## Correr localmente

Requer Node 22.12 ou superior.

```sh
npm install        # dependências (Vite, supabase-js, ferramentas)
npm run dev        # servidor de desenvolvimento em http://127.0.0.1:5173
npm run build      # build de produção para dist/
npm run preview    # serve o dist/ em http://127.0.0.1:4173 (ver o build antes de publicar)
```

Os servidores só escutam em `127.0.0.1`. As páginas falam com o Supabase configurado em `js/core/config.js`, que é o de produção: o que fizeres com uma conta conta mesmo, por isso usa uma conta de teste. O `npm run preview` não aplica os redirects do `vercel.json` (só a Vercel os aplica).

## Imagens: personagens, passe e avatares

```sh
npm run imagens                    # abre a ferramenta no browser (http://127.0.0.1:5180)
npm run imagens:verificar curto    # experimenta as fontes com 3 personagens por jogo
npm run imagens:verificar          # todas; Ctrl+C pára e correr outra vez continua
```

A ferramenta corre só no teu computador e não entra no build. Tem três separadores: **Personagens**, **Passe** e **Avatares**.

### Personagens

Procura cada personagem no AniList, MyAnimeList (API Tenrai), Kitsu e, em Dragon Ball e Demon Slayer, numa API só desse anime, sem chaves de API; escolhes as fotos, ajustas o recorte e ela converte-as para WebP. As personagens vêm de `js/jogos/dados/<jogo>.js`, por isso um jogo novo aparece sozinho.

- As fotos ficam em `public/imagens/personagens/<jogo>/` e a escolhida de cada personagem em `js/jogos/dados/imagens.js` (gerado: não editar à mão). Sem foto, o jogo mostra as iniciais. Para as publicar, inclui os dois no commit.
- O Fandom não deixa programas descarregarem imagens: a ferramenta dá o link da página, e podes copiar lá uma foto e colá-la (Ctrl+V), ou usar «Juntar foto do PC».
- Se uma personagem não aparecer, muda o texto da pesquisa na página. Para ficar resolvido, acrescenta o nome a `ALTERNATIVOS`, em `ferramentas/imagens/series.js`; é também aí que se indica a wiki e o título de um anime novo.
- `imagens:verificar` não grava fotos: conta as fotos diferentes de cada personagem, com o critério da página, e escreve um relatório em `.cache/imagens/relatorio.md`.
- Só há uma ferramenta aberta por pasta: correr `npm run imagens` outra vez abre a que já está aberta.
- Para experimentar sem mexer no site, define `ANIGMA_IMAGENS_PASTA` e `ANIGMA_IMAGENS_MAPA` com outros caminhos. O passe e os avatares vão para dentro dessa pasta (`_passe`, `_avatares` e `_dados`).

### Passe

O cabeçalho do Season Pass, os 6 banners e os 9 avatares da época. Escolhe um à esquerda, procura uma imagem (Wallhaven, só conteúdo para todos, e as capas do Kitsu; nos avatares também o AniList, o MyAnimeList e o Kitsu), junta uma do PC ou cola-a, ajusta o recorte e carrega em «Guardar e pôr no site».

- O cabeçalho é a mesma arte do cartão do passe na página inicial e do banner Premium do perfil. É separado do banner «Ilhas Suspensas»: mudar um não muda o outro.
- «Voltar ao desenho original» repõe o SVG, que nunca se apaga. A foto fica guardada.
- **Nome dos banners:** cada banner tem o campo «Nome do banner». Escreve o nome e carrega em «Guardar nome»; «Voltar ao nome original» desfaz. Até 40 letras. O nome e a imagem são independentes: mudar um não mexe no outro. Quem já ganhou o banner passa a ver o nome novo.
- **GIF no banner final:** só o último banner do Premium («O Último Andar») aceita GIF ou WebP animado. Usa «Juntar foto ou GIF do PC», arrasta o ficheiro para a página ou cola-o com Ctrl+V, e ajusta o recorte. Nos outros banners, nos avatares e no cabeçalho, um GIF fica parado. Usa um GIF teu ou que tenhas autorização para usar: por isso não há aqui procura de GIFs na internet.
- O GIF passa a WebP animado, até 1280 × 400 e 2 MB. Se não couber, a ferramenta baixa a qualidade, os fotogramas e o tamanho; se mesmo assim não der, avisa. Pode demorar cerca de um minuto. O original pode ter até 20 MB e 300 fotogramas, e convém ter pelo menos 960 px de largura para não ficar desfocado.
- Com o GIF fica guardada uma imagem parada (o primeiro momento). É a que o site mostra a quem pediu menos movimento no computador ou no telemóvel, e enquanto a animação não chega.
- Quem ganha o banner animado pode usá-lo, com ou sem plano pago.
- As fotos ficam em `public/imagens/passe/fotos/` e as escolhas em `js/features/passe-imagens.js` (gerado). Os ids dos cosméticos não mudam: quem já os tem passa a ver a foto nova.
- Numa época nova, muda `EPOCA` em `ferramentas/imagens/series.js` (título e personagens por onde procurar).

### Avatares

Os avatares da Caixa de Avatar. Em «Juntar um avatar», escolhe a raridade no topo (podes mudá-la até ao fim, junto ao botão), escolhe «Fotos» ou «GIFs», procura por anime e personagem e ajusta o recorte e o nome. Também podes arrastar um ficheiro do PC para a página, ou usar «Juntar foto do PC» e «Juntar GIF do PC». Sem raridade escolhida, o avatar não se junta.

1. Junta, muda ou retira avatares na ferramenta.
2. Publica o site com `public/imagens/avatares/`, `js/features/avatares-caixas.js` e `supabase/sql/16_avatares_caixas.sql` (a ferramenta escreve os três).
3. Só **depois** aplica o `16_avatares_caixas.sql` no Supabase. Repete sempre que a lista mudar.

- A probabilidade de cada raridade não muda (60, 30, 9 e 1 %): os avatares da mesma raridade repartem-na por igual.
- Retirar um avatar só o tira das caixas: quem já o tem fica com ele. Uma raridade não pode ficar vazia.
- **Procura de GIFs:** usa o [Safebooru](https://safebooru.org/index.php?page=tos), sem conta nem chave. Os termos só aceitam uso pessoal e pedidos pela API sem a sobrecarregar, e proíbem anúncios e conteúdo pago a quem usa a API: lê-os antes de publicares um GIF de lá. Só aparecem GIFs com a classificação mais segura, sem etiquetas sugestivas e com a etiqueta da personagem; como são envios de utilizadores, vê sempre o GIF antes de o juntar. Há muitos de Dragon Ball e Naruto e poucos de animes recentes: os botões do Tenor e do Google Imagens abrem a pesquisa já escrita noutro separador. A fonte e os filtros estão em `ferramentas/imagens/gifs.js`.
- **Tenor:** os [termos do Tenor](https://tenor.com/legal-terms) não permitem uso comercial. Junta só GIF teus ou que tenhas autorização para usar.
- **Conversão dos GIFs:** passam a WebP animado (até 256 × 256 e 500 KB). Se não couberem, a ferramenta baixa a qualidade e o tamanho; se mesmo assim não der, avisa e não corta a animação. Limites do ficheiro original: 20 MB e 600 fotogramas.
- Quem ganha um avatar animado pode usá-lo, com ou sem plano pago. Os outros GIFs continuam só para o plano pago.
- A conversão usa o `sharp`, que é só da ferramenta (`devDependencies`): o site não o carrega.

As imagens são dos autores de cada anime: confirma se as podes usar antes de publicar.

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

Os redirects estão em `routes`, **depois** de `{ "handle": "filesystem" }` (antes só há cabeçalhos de cache, com `continue`): a Vercel compara as rotas sem distinguir maiúsculas, e assim `/jogos/…` (que existe) é servido antes de poder casar com a regra de `/Jogos/…`.

O domínio (`https://anigma-xi.vercel.app`) está escrito no canonical e og:url das páginas, no `public/sitemap.xml` e no `public/robots.txt`. Se mudar de domínio, procura `anigma-xi.vercel.app` e troca em todos (e nos Redirect URLs do Supabase, ver LEIA-ME).

## Base de dados (SQL)

Os scripts estão em [`supabase/sql/`](supabase/sql/), numerados, e são idempotentes. O número nem sempre é a ordem de aplicação: segue a do ficheiro [`supabase/sql/LEIA-ME.md`](supabase/sql/LEIA-ME.md), que explica também o que cada um faz, qual já foi aplicado e como aplicar os novos. O SQL aplica-se à mão no Supabase; nada o aplica automaticamente.
