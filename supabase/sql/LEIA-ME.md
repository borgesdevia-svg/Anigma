# SQL do Anigma

Estes ficheiros aplicam-se à mão, no **SQL Editor** do Supabase (projeto `xxpmvxcjnqwzrsbnqdsg`). Nada é aplicado automaticamente.

## O que falta aplicar

Faltam o `16` e o `19`; não dependem um do outro.

O **`19_so_banners_anigma.sql`** faz o servidor aceitar só banners do Anigma no perfil (ver «19: só banners do Anigma»). Aplica-o só **DEPOIS** de publicar o site sem os botões «Alterar banner» e «Link externo».

O **`16_avatares_caixas.sql`**, que põe nas caixas os avatares escolhidos na ferramenta de imagens (ver «16: avatares das caixas»). Aplica-o só **DEPOIS** de publicar o site com esses avatares. Enquanto não juntares nenhum avatar novo, não é preciso: corrê-lo não muda nada.

Do `01` ao `15`, está tudo aplicado em produção (visto a 2026-12-23), e também o `18` e o `17` (a 2026-12-24). **Não os voltes a correr.** As cinco conquistas de ranking continuam fechadas (ver «Abrir as conquistas de ranking»).

Como se aplica um ficheiro novo: no Supabase, abre **SQL Editor** → **New query**, cola o ficheiro **inteiro**, carrega em **Run** e espera por «Success». Se der erro, não mudou nada: pára aí e não passes ao seguinte.

## O que já está aplicado

> **Do `01` ao `09`, tudo aplicado em produção.** `01`, `02` e `03` (a 2026-12-19) e `04`, `05`, `07`, `08`, `09` e `06` (a 2026-12-20, o `06` por último) estão em produção, como migrações `anigma_01_seguranca`, `anigma_02_jogo_demonslayer`, `anigma_03_fks_ranking`, `anigma_04_batota`, `anigma_05_ranking`, `anigma_07_catalogo`, `anigma_08_reparos`, `anigma_09_epoca1` e `anigma_06_leitura_privada`. O `03` não criou nada, porque as FKs já existiam (`*_user_id_fkey`). O `06` só foi aplicado depois de o site novo estar publicado (commit `6c2d6fa`, `https://anigma-xi.vercel.app`); desde então, sem sessão, `profile_stats`, `profile_cosmetics` e `season_pass` devolvem `[]`, e o ranking e o perfil público continuam a responder pelas RPC do `05`. A cópia das policies de antes do `01` está em `backup/policies_antes_01_2026-12-19.json`. A cópia dos dados de antes do `04`–`08` está no schema `backup` do Supabase (sem acesso para `anon`/`authenticated`): `backup.profiles_20261220`, `backup.profile_stats_20261220` e `backup.profile_cosmetics_20261220` (6 linhas cada). O `08` tirou 3 títulos da Época 1 (`🏁 Sobrevivente da Época 1`, `💫 Lenda da Época 1`) a duas contas; o `09` registou a Época 1 no catálogo e repôs-os a partir de `backup.profile_cosmetics_20261220` (ver «09: Época 1 e avisos do advisor»). Quando já não fizerem falta, apaga só estas três tabelas: `drop table backup.profiles_20261220, backup.profile_stats_20261220, backup.profile_cosmetics_20261220;`. **Nunca apagues o schema `backup` inteiro:** o `14` guarda lá as cópias que servem para o desfazer e para não se repetir.

> **`12` e `13` aplicados em produção a 2026-12-22**, como migrações `anigma_12_molduras` e `anigma_13_passe_chaves`.

> **`10`, `11`, `15` e `14` aplicados em produção a 2026-12-23**, por esta ordem, como migrações `anigma_10_loja_novidades`, `anigma_11_loja_direta`, `anigma_15_naruto_ranking` e `anigma_14_epoca3_sao`. As cinco conquistas de ranking continuam fechadas (`disponivel = false`).

> **`18` e `17` aplicados em produção a 2026-12-24**, por esta ordem.

## Antes de aplicar

1. **Guarda as policies atuais.** O `01_seguranca.sql` apaga todas as policies de `profiles`, `profile_stats`, `profile_cosmetics`, `season_pass`, `ranking_data`, `game_state_db` e `game_state_jjk` e cria outras. Para teres cópia, corre o `00_copia_policies.sql` (só lê):
   ```sql
   select tablename, policyname, cmd, roles, qual, with_check
   from pg_policies where schemaname = 'public' order by tablename;
   ```
   Copia o resultado para um ficheiro.
2. **Confirma que o site já usa os RPC.** Depois do SQL, o site deixa de conseguir escrever diretamente as colunas protegidas (lista abaixo): a escrita é ignorada sem dar erro. O código atual já chama as funções; versões antigas do site deixam de dar pontos, diamantes, XP do passe e cosméticos.

## Ordem

0. `00_copia_policies.sql`: lista as policies atuais. Só lê. Guarda o resultado antes de passares ao `01`.
1. `01_seguranca.sql`: corre o ficheiro inteiro de uma vez. É uma transação: se algo falhar, nada fica aplicado.
2. `02_jogo_demonslayer.sql` (opcional): cria `game_state_ds`, para o progresso do Demon Slayer ficar guardado na conta. Sem ele, o jogo guarda o progresso no browser (localStorage) e as recompensas chegam na mesma.
3. `03_fks_ranking.sql`: cria as FKs do ranking que faltarem (ver «Ranking e chaves estrangeiras»). Corre primeiro as três queries de órfãs que estão no topo do ficheiro.
4. `04_batota.sql`: fecha a batota fácil que o `01` ainda deixava (ver «04: batota»). **Aplica-o ANTES de publicar o JS novo.** Se voltares a correr o `01`, corre o `04` logo a seguir.
5. `05_ranking.sql`: RPC `anigma_ranking` e `anigma_perfil_publico` (ver «05 e 06: ranking e leitura privada»). Só cria funções. **Aplica-o ANTES de publicar o JS do ranking/perfil novo** (sem ele, o ranking e o perfil público dão erro).
6. `06_leitura_privada.sql`: tira a leitura pública de `profile_stats`, `profile_cosmetics` e `season_pass`. **Aplica-o só DEPOIS de o JS novo estar publicado** (o antigo lia essas tabelas de outros jogadores). Se voltares a correr o `01`, corre o `04` e depois o `06` (o `01` volta a pôr a leitura pública).

7. `07_catalogo.sql`: cria o catálogo (época, loja, recompensas do passe, XP por fonte, conquistas) com os valores de hoje e põe as funções a ler dele (ver «Catálogo»). **Aplica-o ANTES de publicar o JS novo** (sem ele, a loja, o Season Pass e as conquistas do site novo ficam sem dados). Se voltares a correr o `01` ou o `04`, corre o `07` a seguir (eles repõem as funções com os valores escritos no código; as linhas do catálogo não são tocadas).

8. `08_reparos.sql`: convidado só uma vez e nas primeiras 24 h da conta, conquistas antigas não pagam outra vez, limpeza de títulos e frames (ver «08: reparos»). **Aplica-o depois do `07` e ANTES de publicar o site.** Se voltares a correr o `01`, o `04` ou o `07`, corre o `08` a seguir (eles repõem as versões antigas de `anigma_reclamar_jogo` e `anigma_reclamar_conquista`).

9. `09_epoca1.sql`: regista a Época 1 no catálogo (inativa) e repõe os títulos e frames da Época 1 que o `08` tirou, e arruma dois avisos do advisor (ver «09: Época 1 e avisos do advisor»). **Aplica-o depois do `08`.** Se o aplicares sem ter corrido o `08`, não faz mal (só regista a Época 1 e arruma os avisos). Se voltares a correr o `01`, o `04`, o `07` ou o `08`, corre o `09` a seguir (o `01` repõe as policies com `auth.uid()`).

10. `10_loja_novidades.sql` (aplicado em produção a 2026-12-23): produtos novos na loja (Caixa de Estilo Rara e Mítica, boosters 3× 1 h e 2× 24 h). Só insere linhas em `catalogo_loja` e `catalogo_caixas`; a loja mostra-os sozinha. Para tirar um produto: `update public.catalogo_loja set ativo = false where item = '<item>';`

11. `11_loja_direta.sql` (aplicado em produção a 2026-12-23): compra direta de títulos e banners e «loja do dia» (ver «11: compra direta e loja do dia»). Não depende do `10`. Se voltares a correr o `01`, o `04` ou o `07`, corre o `11` no fim (eles repõem o `anigma_comprar` antigo).

12. `12_molduras.sql` (aplicado em produção a 2026-12-22): molduras de avatar: coluna `equipped_frame` e o campo novo no ranking e no perfil público (ver «12 a 14: molduras, chaves do passe e Época 3»). Só precisa do `04` e do `05`; não depende do `10` nem do `11`. **Aplica-o ANTES de publicar o site novo.** Se voltares a correr o `05`, corre o `12` logo a seguir.

13. `13_passe_chaves.sql` (aplicado em produção a 2026-12-22): as chaves do passe com zero à esquerda (`f01`) deixam de contar como outra recompensa (ver «12 a 14: molduras, chaves do passe e Época 3»). Só recria `anigma_sp_receber`. Aplica-o **ANTES do `14`**. Se voltares a correr o `01` ou o `04`, corre o `13` a seguir (eles repõem a função antiga).

14. `14_epoca3_sao.sql` (aplicado em produção a 2026-12-23): Época 3 «Sword Art Online», com a passagem dos jogadores (ver «12 a 14: molduras, chaves do passe e Época 3»). Aplica-o depois do `12` e do `13` e **logo antes** de publicar o site novo. **Paga recompensas e põe o passe de todos a zero, uma única vez.**

15. `15_naruto_ranking.sql` (aplicado em produção a 2026-12-23): jogo do Naruto e o cálculo das cinco conquistas de ranking, que ficam fechadas (ver «15: Naruto e conquistas de ranking»). Aplica-o depois do `08` e do `09` e **ANTES de publicar o site com o Naruto**. Não depende do `10`, do `11` nem do `14`. Se voltares a correr o `01`, o `04`, o `07` ou o `08`, corre o `15` no fim.

16. `16_avatares_caixas.sql` (**por aplicar**): a lista de avatares da Caixa de Avatar, gerada por `npm run imagens` (ver «16: avatares das caixas»). Só precisa do `07`. **Aplica-o DEPOIS de publicar o site com os avatares novos**, e outra vez sempre que a lista mudar na ferramenta.

17. `17_banner_final_nivel75.sql` (aplicado em produção a 2026-12-24): o banner «O Último Andar» passa do nível 72 para o 75 do passe Premium (ver «17: o banner final no nível 75»). Precisa do `14`; não depende do `16`.

18. `18_textos_e_streak.sql` (aplicado em produção a 2026-12-24, antes do `17`): dois textos do catálogo de conquistas e o streak parado no ranking e no perfil público (ver «18: textos das conquistas e streak parado»). Precisa do `12`; não depende do `16` nem do `17`.

19. `19_so_banners_anigma.sql` (**por aplicar**): o `anigma_equipar` passa a aceitar só o padrão ou um banner desbloqueado (ver «19: só banners do Anigma»). Precisa do `04`. **Aplica-o DEPOIS de publicar o site.** Se voltares a correr o `04`, corre o `19` a seguir.

Resumo da ordem para esta versão do site: `04` → `05` → `07` → `08` → `09` → publicar o site → `06`. (Em produção já está tudo isto aplicado, incluindo o `06`, e também do `10` ao `15`.)

Todos podem ser corridos outra vez sem estragar nada (`create or replace`, `if not exists`, `drop ... if exists`; o `03` salta as FKs que já existem).

O `01` não depende de `profiles.bio` nem de colunas `updated_at`: só dá permissões às colunas que existirem e os triggers só tocam nas colunas que a linha tiver.

## O que muda

- **RLS:** cada utilizador só escreve na sua própria linha. Com o `01`, `profile_stats`, `profile_cosmetics` e `season_pass` ainda ficavam com leitura pública (o ranking e os perfis públicos liam-nas). **O `06` fecha-a:** cada um lê só a sua linha, e os dados de outros jogadores chegam só pelas RPC do `05` (o `plano_pago` continua à vista no perfil público: é a coroa). `game_state_*` e `ranking_data` passam a ser privados.
- **`profiles`:** o `email` deixa de ser legível pelo site e o `isAdmin` deixa de poder ser alterado pelo site.
- **Colunas protegidas** (só mudam através das funções):
  - `profile_stats`: `diamantes`, `diamantes_pendentes`, `pontos_totais`, `level`, `plano_pago`, `xp_boost_*`.
  - `season_pass`: `season_pass_premium`, `season_claimed_rewards`, `season_pass_xp`, `season_pass_level`.
  - `profile_cosmetics`: `unlocked_themes`, `unlocked_avatars`, `unlocked_name_styles`, `unlocked_banners`.

  Só com o `01`, ainda ficavam graváveis pelo próprio utilizador: o streak e as estatísticas de jogo (`current_streak`, `last_streak_date`, `acertos_primeira_tentativa`, `maior_sequencia_erros`, `streak_ambos_modos`, `last_ambos_modos_date`), `banner_url` (banner equipado), `unlocked_achievements`, `unlocked_titles` e `unlocked_frames`. **Com o `04`, já não são:** tudo isto só muda pelas funções, e em `profiles` o site só escreve `username` e `bio`. O `08` limpa os títulos e frames que entraram por esta via (ver «08: reparos»).
- **Funções novas:**
  - `anigma_reclamar_jogo(p_jogo, p_pontos, p_diamantes)`: `p_jogo` é `dragonball` (ou `db`), `jujutsukaisen` (ou `jjk`), `demonslayer` (ou `ds`), `naruto` (ou `nar`, com o `15`) ou `convidado`. Pontos limitados a 300/250/250/250 (convidado: 300), diamantes a 80, 1 claim por jogo por dia (UTC) em `game_claims`. Dá também o bónus de nível.
  - `anigma_streak_diario()`: bónus diário, 1 vez por dia, no máximo 450 💎.
  - `anigma_comprar(p_item)`: temas, caixas, boosters e Premium do Season Pass. Booster: o tempo soma-se e fica o maior multiplicador (comprar 1,5× com 2× ativo mantém 2×). O Premium deixa de estar à venda depois do fim da época.
  - `anigma_sp_receber(p_chaves)`: diamantes **e cosméticos** (títulos, estilos, frames, avatares, banners) das recompensas do Season Pass. Recusa depois do fim da época.
  - `anigma_sp_add_xp(p_fonte, p_qtd)`: XP do Season Pass. Teto por ação = XP base da fonte × booster ativo × 1,15 se Premium; teto diário de 600 XP (dia UTC, contado em `game_claims` com `jogo = 'sp_xp'`). Recusa depois do fim da época.
  - `anigma_reclamar_conquista(p_id)`: paga cada conquista uma só vez (ver «Conquistas»).
  - `anigma_admin_dar_diamantes(p_username, p_qtd)`: só funciona para admins.
- **Tabelas novas:** `game_claims` (claims diários por jogo, streak e XP do passe) e `achievement_claims` (conquistas já pagas).
- **Erros próprios** (campo `code` do erro do Supabase):

  | Código | Significado |
  |---|---|
  | `AN001` | Já recebido (jogo hoje, ou conquista) |
  | `AN002` | Diamantes insuficientes |
  | `AN003` | Já tens este item |
  | `AN004` | Utilizador não encontrado (admin) |
  | `AN005` | A época do Season Pass já terminou |
  | `AN006` | Conquista desconhecida, indisponível ou ainda não cumprida |
  | `AN007` | Não tens este item (ou GIF sem plano pago); do `04` |
  | `AN008` | Recompensas de convidado fora do prazo (primeiras 24 h da conta); do `08` |
  | `AN009` | O estilo já não está na loja do dia; do `11` |

O site deixou de ter o «método antigo»: se uma função faltar no servidor (erro `PGRST202`/`42883`), o site mostra erro em vez de fingir que gravou.

## Conquistas

- Com o `07`, as conquistas (textos, recompensa, título e condição) estão só em `catalogo_conquistas`: o site e `anigma_reclamar_conquista` leem dali.
- O servidor verifica as condições que dependem de colunas protegidas: nível, pontos, diamantes, nº de avatares, nº de estilos e nível do Season Pass. As que dependem de dados que o cliente ainda escreve (streak, tentativas por jogo, `sniper`, `noob`, `maratonista`) são aceites sem prova. **Com o `04`, todas passam a ter prova no servidor (ver «04: batota»).**
- As conquistas de ranking (`top_*`, `semanal_*`) são recusadas: o `15` traz o cálculo, mas ficam fechadas até o servidor validar cada palpite (ver «15: Naruto e conquistas de ranking»).
- As conquistas pagas antes do `01` não estavam em `achievement_claims`: só o cliente as saltava. **Com o `08`, o servidor também as recusa** (`AN001` se o id já estiver em `unlocked_achievements`) e ficam copiadas para `achievement_claims` com 0 💎.

## Época do Season Pass

Com o `07`, a época está só em `catalogo_epocas` (número, nome e data de fim; a época termina no fim desse dia em UTC). O site e o servidor (`anigma_sp_terminou()`) leem a linha com `ativa = true`. Para mudar de época, ver «Catálogo → Mudar de época».

## Ranking e chaves estrangeiras (FKs)

O ranking pede tudo num só pedido (`profiles!inner(...)`), o que precisa das FKs `profile_stats.user_id`, `season_pass.user_id` e `profile_cosmetics.user_id` para `profiles.id`. Sem elas, o Supabase responde `PGRST200` e o `ranking.js` faz 4 pedidos separados (funciona, só é mais lento).

Para ver que FKs existem:
```sql
select conrelid::regclass as tabela, conname, pg_get_constraintdef(oid) as definicao
from pg_constraint
where contype = 'f'
  and conrelid in ('public.profile_stats'::regclass, 'public.season_pass'::regclass, 'public.profile_cosmetics'::regclass);
```

Se faltar alguma, confirma primeiro que não há linhas órfãs (tem de dar 0 em cada):
```sql
select count(*) from public.profile_stats     s where not exists (select 1 from public.profiles p where p.id = s.user_id);
select count(*) from public.season_pass       s where not exists (select 1 from public.profiles p where p.id = s.user_id);
select count(*) from public.profile_cosmetics s where not exists (select 1 from public.profiles p where p.id = s.user_id);
```

E cria só as que faltam: é isso que o `03_fks_ranking.sql` faz. Para cada tabela, salta a FK se já existir uma com este nome ou outra FK qualquer para `profiles` (duas relações para a mesma tabela dariam `PGRST201` e o embed do ranking falhava), e pára com erro se encontrar linhas órfãs. No fim faz `notify pgrst, 'reload schema'`. O equivalente à mão, para referência:
```sql
alter table public.profile_stats
  add constraint profile_stats_user_id_profiles_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.season_pass
  add constraint season_pass_user_id_profiles_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
alter table public.profile_cosmetics
  add constraint profile_cosmetics_user_id_profiles_fkey foreign key (user_id) references public.profiles(id) on delete cascade;
notify pgrst, 'reload schema';
```

## Como testar (com uma conta de teste, não com a tua conta principal)

No site, com sessão iniciada:

1. **Loja:** compra uma caixa de nome. Os diamantes descem no header e o estilo aparece no perfil.
2. **Streak:** na primeira visita do dia aparece o alerta do streak. Se recarregares a página, não volta a aparecer.
3. **Escrita bloqueada:** abre a consola do browser (F12) e corre:
   ```js
   const uid = (await supabaseClient.auth.getUser()).data.user.id;
   await supabaseClient.from('profile_stats').update({ diamantes: 999999 }).eq('user_id', uid);
   await supabaseClient.from('season_pass').update({ season_pass_xp: 15000 }).eq('user_id', uid);
   await supabaseClient.from('profile_cosmetics').update({ unlocked_themes: ['bleach', 'aot'] }).eq('user_id', uid);
   ```
   Recarrega a página: nada mudou.
4. **Teto do jogo:** `await supabaseClient.rpc('anigma_reclamar_jogo', { p_jogo: 'db', p_pontos: 5000, p_diamantes: 5000 })` mostra `pontos_ganhos: 300` e `diamantes_ganhos: 80`. Repetido, dá o erro `AN001`.
5. **Teto do XP:** `await supabaseClient.rpc('anigma_sp_add_xp', { p_fonte: 'primeira_tent', p_qtd: 99999 })` dá no máximo 80 (×booster ×1,15). Repetido, para nos 600 por dia.
6. **Conquistas:** `await supabaseClient.rpc('anigma_reclamar_conquista', { p_id: 'nivel_100' })` numa conta de nível baixo dá `AN006`.
7. **Admin:** com uma conta sem `isAdmin`, `supabaseClient.rpc('anigma_admin_dar_diamantes', { p_username: 'x', p_qtd: 10 })` responde «Sem permissão.».
8. **Email privado:** `await supabaseClient.from('profiles').select('email')` dá erro de permissão.

## Desfazer

Para voltar atrás nas proteções (as funções e as tabelas `game_claims` e `achievement_claims` podem ficar):

```sql
drop trigger if exists anigma_proteger_stats on public.profile_stats;
drop trigger if exists anigma_proteger_season_pass on public.season_pass;
drop trigger if exists anigma_proteger_cosmetics on public.profile_cosmetics;
grant select, insert, update on public.profiles to anon, authenticated;
```

Depois, recria as policies antigas a partir da cópia que guardaste (`backup/policies_antes_01_2026-12-19.json`).

## 04: batota (`04_batota.sql`)

> **Aplica o `04` ANTES de publicar o JS novo.** O JS novo chama `anigma_equipar`, `anigma_conquistas_progresso` e o `anigma_reclamar_jogo` com 5 argumentos, que só existem depois do `04`. O site antigo continua a funcionar com o `04` aplicado (recebe as recompensas do jogo; só deixa de gravar streak, XP do passe e cosméticos equipados), por isso a ordem segura é: `04` primeiro, JS a seguir.
>
> Se voltares a correr o `01` (ex.: mudança de época), corre o `04` logo a seguir e depois o `13`.

### O que muda

- **Streak e estatísticas passam a ser do servidor.** Os triggers protegem também `current_streak`, `last_streak_date`, `acertos_primeira_tentativa`, `maior_sequencia_erros`, `streak_ambos_modos`, `last_ambos_modos_date` (`profile_stats`) e `unlocked_titles`, `unlocked_frames`, `unlocked_achievements`, `banner_url` (`profile_cosmetics`). Novo trigger em `profiles`: `avatar_url`, `equipped_title`, `equipped_name_style` (e `isAdmin`) só mudam pelas funções.
- **`anigma_reclamar_jogo(p_jogo, p_pontos, p_diamantes, p_tentativas, p_ganhou)`** substitui a versão de 3 argumentos (apagada, para não haver duas). Com `p_tentativas`:
  - tetos mais apertados: pontos ≤ pontos iniciais − 2 × erros; diamantes ≤ 10 + (25 + máx(0, 25 − 2 × tentativas) se ganhou). Uma derrota só é aceite com 50 tentativas;
  - avança o streak (a mesma regra do `anigma_streak_diario`), grava as estatísticas e o resultado em `game_claims` (colunas novas `tentativas` e `ganhou`);
  - dá o XP do Season Pass (jogar, acertar/top 3/primeira tentativa, e streak no primeiro jogo do dia), com o teto diário de 600 XP;
  - devolve tudo o que o site precisa: `pontos_ganhos`, `diamantes_ganhos`, `pontos_totais`, `diamantes`, `level`, `niveis_subidos`, `bonus_nivel`, `streak`, estatísticas e `sp` (`ganho`, `season_pass_xp`, `season_pass_level`, `restante_hoje`).
  - Sem `p_tentativas` (site antigo): tetos do `01` com diamantes ≤ 58 (o máximo real de um jogo), sem estatísticas nem XP. `convidado` fica como no `01` (o `08` limita-o: ver «08: reparos»).
- **`anigma_sp_add_xp` deixa de poder ser chamado pelo site** (dá erro `42501`). O XP é dado por dentro (`anigma_sp_xp_dar`, sem execute para o site).
- **`anigma_reclamar_conquista` acabou com o «else true».** Provas, todas em dados que o site não escreve:

  | Conquistas | Prova |
  |---|---|
  | `nivel_*`, `pontos_*`, `diamantes_*`, `avatar_*`, `estilos_*`, `sp_*` | colunas protegidas (como no `01`) |
  | `streak_*` | dias seguidos com bónus diário ou jogo recebido (`game_claims`) |
  | `db_*`, `jjk_*` | nº de dias com a recompensa desse jogo recebida (`game_claims`) |
  | `db_pontos_50k` | soma dos pontos recebidos no DB (`game_claims`) |
  | `sniper`, `noob` | `tentativas`/`ganhou` gravados pelo `anigma_reclamar_jogo` |
  | `maratonista` | 7 dias seguidos com vitória em 2+ jogos (`game_claims`) |
  | `top_*`, `semanal_*` | **recusadas** (`AN006`): o `15` calcula a posição no servidor, mas deixa-as fechadas |

  Limites que ficam: o `game_claims` só existe desde o `01` (19/12/2026), por isso streaks e contagens de antes disso não contam (um streak real de 40 dias só dá `streak_30` daqui a 30 dias). E o resultado do jogo (`p_tentativas`, `p_ganhou`) ainda é declarado pelo site: validar palpite a palpite é o pacote B.
- **`anigma_conquistas_progresso()`**: devolve ao próprio as provas acima (`dias_seguidos`, `jogos_db`, `jogos_jjk`, `jogos_ds`, `pontos_db_total`, `acertos_1a`, `max_erros`, `dias_maratona`). O site usa-o para só pedir as conquistas que já cumpre.
- **`anigma_equipar(p_tipo, p_valor)`**: `p_tipo` = `avatar`, `titulo`, `estilo`, `frame` ou `banner`; `p_valor` null = tirar. Confirma a posse em `profile_cosmetics` (avatar padrão sempre permitido; banner: desbloqueado; até ao `19`, também upload próprio em `profiles_assets/banners/<uid>_…` ou link `https://`). GIF (avatar ou banner) só com `plano_pago`. `frame` só funciona se existir a coluna `equipped_frame`. O site deixa de ter grant de `insert`/`update` em `avatar_url`, `equipped_title`, `equipped_name_style` (e `banner_url`, `equipped_frame`, `equipped_banner`, se existirem em `profiles`).
- **`isAdmin`** deixa de ser legível por `anon`. O site pergunta `anigma_is_admin()` para a guarda da página de admin. (Quando o JS novo estiver publicado, podes tirar também a `authenticated`: `revoke select ("isAdmin") on public.profiles from authenticated;`.)
- **`admin_log`** (só admins leem) regista cada `anigma_admin_dar_diamantes`. Teto: 10 000 💎 por chamada e 50 000 💎 por admin por dia (UTC).
- **`anigma_sp_receber`**: no máximo 200 chaves por pedido.
- **`search_path = public, pg_temp`** em todas as funções SECURITY DEFINER.
- **Limpeza única** (só baixa o impossível): `current_streak` maior do que os dias de vida da conta, `maior_sequencia_erros` > 50 e datas de streak no futuro.
- **Erro novo:** `AN007` = não tens este item (ou GIF sem plano pago).

### Como testar (conta de teste, não a tua conta principal)

Na consola do browser (F12), com sessão iniciada no site já com o JS novo:

1. **Escrita bloqueada:**
   ```js
   const uid = (await supabaseClient.auth.getUser()).data.user.id;
   await supabaseClient.from('profile_stats').update({ current_streak: 999 }).eq('user_id', uid);
   await supabaseClient.from('profile_cosmetics').update({ unlocked_titles: ['Imortal'], banner_url: 'https://exemplo.pt/x.png' }).eq('user_id', uid);
   await supabaseClient.from('profiles').update({ equipped_title: 'Imortal' }).eq('id', uid);
   ```
   Os dois primeiros não mudam nada (recarrega e confirma); o terceiro dá erro de permissão.
2. **Equipar:** `await supabaseClient.rpc('anigma_equipar', { p_tipo: 'titulo', p_valor: 'Imortal' })` dá `AN007`. No perfil, equipar um avatar/título/estilo/banner que tens funciona.
3. **Conquistas:** `await supabaseClient.rpc('anigma_reclamar_conquista', { p_id: 'streak_365' })` dá `AN006`. `await supabaseClient.rpc('anigma_conquistas_progresso')` mostra as provas.
4. **XP direto:** `await supabaseClient.rpc('anigma_sp_add_xp', { p_fonte: 'primeira_tent', p_qtd: 80 })` dá erro de permissão.
5. **Jogo:** joga um jogo e recebe. Na resposta (separador Rede, pedido `anigma_reclamar_jogo`) vêm `streak` e `sp.ganho`; em `game_claims` a linha de hoje tem `tentativas` e `ganhou`.
6. **Tetos:** num jogo ainda não recebido hoje, `await supabaseClient.rpc('anigma_reclamar_jogo', { p_jogo: 'db', p_pontos: 300, p_diamantes: 80, p_tentativas: 5, p_ganhou: true })` dá `pontos_ganhos: 292` e `diamantes_ganhos: 50`. Com `p_tentativas: 10, p_ganhou: false` dá erro «O jogo ainda não terminou».
7. **Admin** (conta admin): dar 20 000 dá «Quantidade inválida»; dar 100 cria uma linha em `admin_log`.
8. **isAdmin:** sem sessão, `await supabaseClient.from('profiles').select('isAdmin').limit(1)` dá erro de permissão.

### Desfazer

O JS novo depende do `04`: se desfizeres, volta também a publicar o JS antigo.

```sql
drop trigger if exists anigma_proteger_profiles on public.profiles;
drop function if exists public.anigma_reclamar_jogo(text, integer, integer, integer, boolean);
```

Depois corre o `01_seguranca.sql` inteiro e depois o `13` (sem ele, volta a falha das chaves `f01`). O `01` repõe a versão antiga de `anigma_reclamar_jogo` (3 argumentos), dos triggers, de `anigma_reclamar_conquista`, `anigma_sp_add_xp`, `anigma_sp_receber`, `anigma_admin_dar_diamantes` e os grants de `profiles` (incluindo `isAdmin` para `anon`). Podem ficar: `admin_log`, as colunas novas de `game_claims`, `anigma_equipar`, `anigma_conquistas_progresso` e os helpers.

### Auth: recuperar palavra-passe e reenviar confirmação

O login tem agora «Esqueci-me da palavra-passe» (envia o email com `resetPasswordForEmail`), a página `reset.html` (define a nova palavra-passe com `updateUser`) e o botão «Reenviar email de confirmação» quando o erro é email não confirmado. No dashboard do Supabase:

1. **Authentication → URL Configuration → Site URL:** o endereço público do site: `https://anigma-xi.vercel.app`.
2. **Redirect URLs:** acrescenta `https://anigma-xi.vercel.app/reset.html`, `https://anigma-xi.vercel.app/login.html` (o reenvio da confirmação volta ao login) e `https://anigma-xi.vercel.app/index.html` (login com Google). Se testares em local, acrescenta também os endereços do Vite: `http://127.0.0.1:5173/reset.html` (`npm run dev`) e `http://127.0.0.1:4173/reset.html` (`npm run preview`). Sem isto, o Supabase manda o link para a Site URL e a página de reset não abre.
3. **Authentication → Emails → Reset Password:** o modelo por omissão serve (usa `{{ .ConfirmationURL }}`).
4. **SMTP:** o servidor de email incluído no Supabase só envia para membros da equipa do projeto e com um limite baixo por hora. Para utilizadores reais, configura um SMTP próprio em **Authentication → Emails → SMTP Settings**.

Para testar: no login, escreve o email da conta de teste e carrega em «Esqueci-me»; abre o link do email; define a palavra-passe nova; entra com ela.

## 05 e 06: ranking e leitura privada (`05_ranking.sql`, `06_leitura_privada.sql`)

### O que muda

- **`anigma_ranking(p_tab)`** (`p_tab` = `pontos`, `nivel` ou `streak`): devolve o top 100 já montado, só com `id`, `username`, `avatar_url`, `equipped_name_style`, `pontos_totais`, `current_streak`, `level`, `season_pass_premium` e `banner_url`. A aba **Nível** passa a ordenar pelo nível (fórmula `anigma_nivel`) e, no mesmo nível, pelos pontos; a última coluna mostra o progresso para o nível seguinte. Executável por `anon` (o ranking é público).
- **`anigma_perfil_publico(p_username)`**: o que a página `perfil.html?username=X` mostra (avatar, título, estilo, banner, pontos, streak, plano pago, premium e nível do passe). Devolve `null` se o username não existir.
- **O ranking deixa de usar Realtime:** recarrega a cada 60 s, só com o separador visível. O `06` tira `profile_stats` da publicação `supabase_realtime` (cada jogo deixava de ser enviado a todos os clientes ligados).
- **`06`:** `profile_stats`, `profile_cosmetics` e `season_pass` passam a ser lidas só pelo dono (`user_id = (select auth.uid())`). Deixam de estar à vista de todos: diamantes, boosters, datas do streak, cosméticos desbloqueados, recompensas do passe recebidas e XP do passe. As escritas não mudam.

### Como testar (conta de teste)

1. **Depois do `05`:** sem sessão, `await supabaseClient.rpc('anigma_ranking', { p_tab: 'nivel' })` devolve uma lista ordenada por `level`; `await supabaseClient.rpc('anigma_perfil_publico', { p_username: '<um username>' })` devolve o objeto. No site, o ranking (3 abas) e o perfil público de outro jogador abrem.
2. **Depois do `06`:** sem sessão, `await supabaseClient.from('profile_stats').select('diamantes')` devolve `[]`. Com sessão, a mesma query só devolve a tua linha. O header, a loja, o Season Pass e o teu perfil continuam a mostrar os teus diamantes e cosméticos; o ranking e o perfil público de outros continuam a abrir.

### Desfazer

- `06`: corre o bloco das policies públicas do `01_seguranca.sql` (secção `profile_stats / profile_cosmetics / season_pass: leitura pública`) e apaga as `*_select_proprio`. Para voltar ao Realtime: `alter publication supabase_realtime add table public.profile_stats;` (e o JS antigo do ranking).
- `05`: `drop function if exists public.anigma_ranking(text); drop function if exists public.anigma_perfil_publico(text);` (só depois de voltares a publicar o JS antigo).

## Catálogo (`07_catalogo.sql`)

Uma só fonte de verdade para preços e recompensas. Seis tabelas, com leitura pública e **sem escrita pelo site** (mudam-se no SQL Editor ou no Table Editor do Supabase):

| Tabela | O que tem |
|---|---|
| `catalogo_epocas` | época do Season Pass: `id`, `numero`, `nome`, `fim` (data; acaba no fim desse dia, UTC), `ativa` (só uma pode estar ativa). As inativas (como a `S1_frieren`, do `09`) só servem de registo: o site e as funções só leem a ativa, mas o `08` aceita os títulos e frames de todas |
| `catalogo_loja` | itens da loja: `item` (o id que o site manda a `anigma_comprar`), `tipo` (`tema`, `caixa_avatar`, `caixa_nome`, `booster`, `sp_premium`), `preco` em 💎, `titulo`, `descricao`, `dados` (tema: `{"tema": "bleach"}`; booster: `{"mult": 2, "horas": 1}`; Premium: `{"preco_eur": 1.99}`, só para mostrar), `ordem`, `ativo` |
| `catalogo_caixas` | prémios das caixas por raridade: `ate` (limite acumulado de 0 a 100: 60, 90, 99, 100 = 60 %, 30 %, 9 %, 1 %), `reembolso` (💎 se o prémio for repetido), `premios` (lista jsonb: URLs de avatares ou ids de estilos) |
| `catalogo_sp_recompensas` | recompensas do passe por `epoca`, `nivel` (1–75) e `premium`: `diamantes` e `cosmeticos` (lista de `{"type": "title|style|frame|avatar|banner", "val": ..., "name": ...}`; `name` só nos banners) |
| `catalogo_sp_xp` | XP base do passe por `fonte` (`jogar`, `acertar`, `acertar_top3`, `primeira_tent`, `streak`, `conquista`) |
| `catalogo_conquistas` | conquistas: textos, `raridade`, `diamantes`, `titulo`, `condicao` + `alvo` (o que o servidor confirma; ver os comentários no `07`), `disponivel`, `oculta`, `ordem` |

O site lê tudo num só pedido (`anigma_catalogo()`) e guarda-o na sessão do browser durante 1 hora: **uma mudança no catálogo chega aos jogadores no máximo uma hora depois** (ou logo, num separador novo).

Funções que passam a ler do catálogo: `anigma_comprar`, `anigma_sp_receber` (através de `anigma_sp_diamantes` e `anigma_sp_cosmeticos`), `anigma_sp_xp_dar` (XP dado por `anigma_reclamar_jogo`), `anigma_reclamar_conquista` e `anigma_sp_terminou`. Ficam no código, por serem regras e não catálogo: 75 níveis × 200 XP por nível, o teto de 600 XP por dia, o bónus de +15 % do Premium e a fórmula de nível.

### Como testar (conta de teste)

1. `await supabaseClient.rpc('anigma_catalogo')` (sem sessão) devolve `epoca`, `loja`, `caixas`, `sp_recompensas` (150), `sp_xp` e `conquistas`.
2. A loja mostra os mesmos preços e probabilidades de antes; comprar uma caixa de nome desconta 650 💎.
3. `update public.catalogo_loja set preco = 700 where item = 'caixa_nome_1';` → num separador novo a loja mostra 700 e a compra desconta 700. Volta a pôr 650.
4. Sem sessão, `await supabaseClient.from('catalogo_loja').update({ preco: 1 }).eq('item', 'caixa_nome_1')` dá erro de permissão.
5. Season Pass e conquistas no perfil mostram o mesmo de antes; `anigma_reclamar_conquista` continua a dar `AN006` para `top_1`.
6. `npm test` confirma que o `07` insere os mesmos valores que existiam (`tests/catalogo.test.js`).

### Mudar de época

1. Insere a época nova e as recompensas dela (a época antiga pode ficar, inativa):
   ```sql
   insert into public.catalogo_epocas (id, numero, nome, fim) values ('S3_<nome>', 3, '<Nome>', '<aaaa-mm-dd>');
   insert into public.catalogo_sp_recompensas (epoca, nivel, premium, diamantes, cosmeticos)
   select 'S3_<nome>', nivel, premium, diamantes, cosmeticos from public.catalogo_sp_recompensas where epoca = 'S2_frieren';
   -- e depois muda as linhas que forem diferentes (títulos «Época 3», banners, avatares, ...)
   ```
2. Ativa-a (numa só transação, para nunca haver duas ativas):
   ```sql
   begin;
   update public.catalogo_epocas set ativa = false where ativa;
   update public.catalogo_epocas set ativa = true where id = 'S3_<nome>';
   commit;
   ```
3. O que **não** está no catálogo e ainda é da época: a arte e os textos do `season-pass.html` e do `index.html`, o desenho dos avatares, banners, estilos e molduras novos (`js/features/passe-cosmeticos.js`, mais `css/componentes/estilos-nome.css` e `css/componentes/molduras.css`) e a passagem dos jogadores. As chaves recebidas (`f1`, `p1`, …) não dizem de que época são: sem as limpar, quem já recebeu um nível não recebe o da época nova. O `14_epoca3_sao.sql` faz isto tudo numa transação e serve de modelo.

### Desfazer

Corre o `01`, o `04` e depois o `13` (sem ele, volta a falha das chaves `f01`): repõem as funções com os valores escritos no código (os do teste). As tabelas `catalogo_*` podem ficar (ou `drop table` das seis). O JS novo precisa do `07`: se desfizeres, publica também o JS antigo.

## Manutenção

- **Preços, recompensas do passe, XP por fonte, conquistas e época: muda a linha na tabela `catalogo_*`** (ver «Catálogo»). Não há outro sítio para mudar: o site e o servidor leem dali.
- Itens novos na loja: uma linha em `catalogo_loja` (e, se for uma caixa, as raridades em `catalogo_caixas`); o cartão no `loja/loja.html` é só apresentação, com o preço em `<span data-preco="<item>">`.
- Avatares novos nas caixas: `npm run imagens`, separador «Avatares», e depois o `16` (ver «16: avatares das caixas»).
- Estilos novos nas caixas: acrescenta-os à lista `premios` em `catalogo_caixas` **e** a `js/features/estilos-nome.js` (que diz como se desenham).
- Se o ranking ou o perfil público passarem a mostrar um campo novo de outro jogador, acrescenta-o a `anigma_ranking` / `anigma_perfil_publico` (`05`): com o `06`, o site já não lê essas tabelas de outros diretamente.
- Se mudares o número de níveis ou o XP por nível do passe, muda `js/features/season-pass-nucleo.js` e o SQL (`anigma_sp_*`).

## Publicar o site (Vercel)

O site passou a ter um passo de build (Vite): a Vercel corre `npm run build` e publica a pasta `dist` (está no `vercel.json`). A ordem continua a ser **SQL primeiro, JS depois**: aplica os scripts por publicar (ver «Ordem») e só então publica o site. Como publicar está no `README.md` da raiz («Publicar»).

## 08: reparos (`08_reparos.sql`)

Aplica-o depois do `07` e antes de publicar o site. Substitui `anigma_reclamar_jogo` (do `04`) e `anigma_reclamar_conquista` (do `07`), mudando só o que está abaixo.

### O que muda

- **Convidado** (`anigma_reclamar_jogo` com `p_jogo = 'convidado'`, as recompensas ganhas a jogar sem conta): aceite **uma só vez na vida da conta** (outra vez → `AN001`) e **só nas primeiras 24 h** depois de `profiles.created_at` (ou de `auth.users.created_at`, se a coluna faltar; fora do prazo → `AN008`). Tetos: 300 pontos e **58 💎** (antes 80). O site só tira as recompensas do browser quando o servidor as aceita ou as recusa de vez (`AN001`/`AN008`); numa falha de rede, tenta outra vez na próxima página.
- **Conquistas antigas:** `anigma_reclamar_conquista` dá `AN001` se o id já estiver em `unlocked_achievements`. Cópia única: os ids que já lá estão passam para `achievement_claims` com 0 💎.
- **Limpeza única de `unlocked_titles` e `unlocked_frames`:** fica só o que tem origem legítima: títulos de `catalogo_conquistas` e dos cosméticos `title` de `catalogo_sp_recompensas` (todas as épocas), frames dos cosméticos `frame` de `catalogo_sp_recompensas`, mais os títulos e frames escritos no código do `01`/`04` (os mesmos de hoje). Um título ou frame equipado que já não esteja na lista do dono é desequipado. **Títulos de épocas antigas que não estejam no catálogo desaparecem:** se houver algum legítimo, acrescenta a época antiga a `catalogo_sp_recompensas` antes de correr o `08`. (Foi o que aconteceu com a Época 1, em produção: o `09` regista-a e repõe o que foi tirado.)
- Erro novo: `AN008`.

### Como testar (conta de teste)

1. **Convidado numa conta com mais de 24 h:** `await supabaseClient.rpc('anigma_reclamar_jogo', { p_jogo: 'convidado', p_pontos: 300, p_diamantes: 80 })` dá `AN008`.
2. **Convidado numa conta nova:** a mesma chamada dá `diamantes_ganhos: 58`; repetida, dá `AN001`.
3. **Conquista antiga:** com um id que já esteja em `unlocked_achievements`, `await supabaseClient.rpc('anigma_reclamar_conquista', { p_id: '<id>' })` dá `AN001`.
4. **Limpeza:** `select unlocked_titles, unlocked_frames from public.profile_cosmetics where user_id = '<uid>';` só mostra títulos e frames do catálogo.

### Desfazer

Corre o `04`, o `07` e depois o `13` (sem ele, volta a falha das chaves `f01`): repõem as versões anteriores das duas funções. A cópia para `achievement_claims` e a limpeza de títulos e frames não se desfazem (as linhas tiradas não ficam guardadas): se precisares de as recuperar, faz uma cópia de `profile_cosmetics` antes de correr o `08`.

## 09: Época 1 e avisos do advisor (`09_epoca1.sql`)

Aplica-o depois do `08`. Não muda nenhuma regra do jogo: repara o que o `08` tirou e arruma dois avisos do advisor do Supabase.

### O que muda

- **Época 1 no catálogo:** `catalogo_epocas` ganha `S1_frieren` (`numero` 1, `fim` 2025-08-31, **`ativa = false`**) e `catalogo_sp_recompensas` ganha as 23 recompensas dela que tinham cosméticos (os mesmos níveis e diamantes da Época 2, com «🏁 Sobrevivente da Época 1», «💫 Lenda da Época 1» e o «Banner Época 1»). Os valores vêm do `Seasonpass.js` da Época 1 (commit `c6b2a0d`). Como a época está inativa, **não aparece na loja nem no Season Pass atual**: `anigma_catalogo()`, `anigma_sp_diamantes()`, `anigma_sp_cosmeticos()` e `anigma_sp_receber()` só leem a época com `ativa = true`. O `08` aceita títulos e frames de todas as épocas, por isso os da Época 1 deixam de ser limpos.
- **Reposição:** `profile_cosmetics.unlocked_titles` e `unlocked_frames` recebem de volta o que está em `backup.profile_cosmetics_20261220`, falta agora e tem origem legítima no catálogo (mesmo critério do `08`). Não duplica, mantém a ordem da cópia e o que se ganhou depois dela, e só escreve onde falta algo. Sem a cópia (outra base de dados), salta o passo com um aviso. Em produção repôs 2 títulos a uma conta (`278401d2…`) e 1 à outra (`c98268bb…`); nenhum frame, porque o `08` não tirou nenhum.
- **Advisor `function_search_path_mutable`:** `search_path = public, pg_temp` em `set_updated_at()` e `create_profile_stats(uuid)`. O corpo das funções não muda.
- **Advisor `auth_rls_initplan`:** 16 policies passam de `auth.uid()` a `(select auth.uid())` (`alter policy`; o comando, os papéis e a condição são os mesmos). São as de `achievement_claims`, `game_claims`, `game_state_db`, `game_state_ds` (3), `game_state_jjk`, `profile_cosmetics` (2), `profile_stats` (2), `profiles` (2), `ranking_data` e `season_pass` (2).
### Como testar (conta de teste)

1. `select unlocked_titles from public.profile_cosmetics where user_id = '<uid>';` mostra os títulos da Época 1 de quem os tinha. No perfil, equipar «🏁 Sobrevivente da Época 1» funciona (`anigma_equipar('titulo', …)`).
2. `await supabaseClient.rpc('anigma_catalogo')` continua a devolver a época `S2_frieren` e 150 `sp_recompensas`; a loja e o Season Pass não mudam.
3. O advisor já não mostra `auth_rls_initplan` nem `function_search_path_mutable`.
4. `npm test` (`tests/epoca1.test.js`) confirma que as 16 policies mantêm a mesma lógica e que a Época 1 fica inativa.

### Desfazer

A Época 1 no catálogo pode ficar: `delete from public.catalogo_epocas where id = 'S1_frieren';` apaga-a e as recompensas dela (cascata), mas o `08`, se for corrido outra vez, voltaria a limpar os títulos da Época 1. Os títulos repostos não precisam de ser desfeitos. As policies voltam à forma antiga com o bloco das policies do `01_seguranca.sql`; o `search_path` das duas funções tira-se com `alter function public.set_updated_at() reset search_path;` (idem `create_profile_stats(uuid)`).

## 11: compra direta e loja do dia (`11_loja_direta.sql`)

### O que muda

- `catalogo_loja` aceita os tipos `titulo`, `banner` e `estilo`, com `dados = {"valor": "..."}` (o texto do título, o id do banner em `js/features/banners.js` ou o id do estilo).
- `anigma_loja_dia()`: devolve os 4 estilos de hoje (`itens`) e os `segundos` até mudarem (meia-noite UTC). Rodam pela coluna `ordem`: os 27 passam todos antes de repetir. Ligar, desligar ou reordenar estilos muda logo a seleção do dia.
- `anigma_comprar`: igual à do `07`, mais o ramo da compra direta. Item que já é teu → `AN003`; estilo fora da loja do dia → `AN009` (nunca cobra).
- O `08` passou a aceitar os títulos vendidos (se o correres outra vez, não os limpa). Para tirar um título de venda, usa `ativo = false`; **não apagues a linha**.
- Banner novo: imagem em `public/imagens/`, linha em `BANNERS_LOJA` (`js/features/banners.js`) e linha em `catalogo_loja`.

### Como testar (conta de teste)

1. `await supabaseClient.rpc('anigma_loja_dia')` (sem sessão) devolve 4 itens; a loja mostra os mesmos.
2. Compra um título: os diamantes descem e aparece em Perfil → Títulos, onde se equipa. Outra vez, `anigma_comprar` dá `AN003` e não desconta.
3. `await supabaseClient.rpc('anigma_comprar', { p_item: '<estilo fora de hoje>' })` dá `AN009` e não desconta (com diamantes suficientes; senão, `AN002`).
4. Compra e equipa um banner: aparece no perfil e no ranking.
5. Uma caixa e um booster continuam a comprar-se como antes.

### Desfazer

`update public.catalogo_loja set ativo = false where tipo in ('titulo', 'banner', 'estilo');` tira tudo da loja (as compras ficam com os jogadores). Não é preciso repor a função.

## 12 a 14: molduras, chaves do passe e Época 3 (`12_molduras.sql`, `13_passe_chaves.sql`, `14_epoca3_sao.sql`)

### O que muda

- **`12`:** `profile_cosmetics.equipped_frame` (o id da moldura equipada). Só muda por `anigma_equipar('frame', …)`; a escrita direta do site é ignorada pelo trigger do `04` (se ele faltar, o `12` pára com erro). `anigma_ranking` e `anigma_perfil_publico` devolvem o mesmo de antes, mais `equipped_frame`.
- **`13`:** `anigma_sp_receber` só aceita `f1` a `f75` e `p1` a `p75`, sem zeros à esquerda. Antes, `f1` e `f01` pagavam os dois os diamantes do nível 1 (e assim até ao 9). Quem já tenha `f01` registado conta como tendo recebido `f1`. Não tira diamantes a ninguém.
- **`14`:** regista a `S3_sao` e as 150 linhas de recompensas (os diamantes por nível são os da Época 2; 45 cosméticos). A data de fim está no campo `fim` da secção [1]; depois de aplicado, muda-se com `update public.catalogo_epocas set fim = '<aaaa-mm-dd>' where id = 'S3_sao';`.
- **A passagem dos jogadores**, na mesma transação e por esta ordem:
  1. cópia de `season_pass`, `profile_stats` e `profile_cosmetics` para `backup.*_antes_s3` (sem acesso para `anon`/`authenticated`);
  2. com a Época 2 ainda ativa, cada jogador recebe os diamantes e cosméticos dos níveis que já alcançou e não recebeu (a pista Premium só para quem tem Premium; um `f01` antigo conta como `f1`). Quem já cumpria `sp_nivel_10` ou `sp_completo` e não as tinha reclamado recebe-as também, porque leem o XP que vai a zero. O que foi entregue a cada um fica em `backup.entregas_s3`;
  3. todos no nível 1, com 0 XP e sem recompensas recebidas; o Premium mantém-se;
  4. a `S2_frieren` fica inativa e a `S3_sao` ativa.
- **Só acontece uma vez.** Correr o `14` outra vez não copia, não paga e não apaga nada. Se a Época 2 for reativada à mão, o `14` pára com erro enquanto a cópia existir.
- **Quem tiver o site aberto durante a mudança** pode ver as recompensas da Época 2 até mudar de página ou recarregar com o site novo já publicado; o servidor já entrega as da Época 3. O site novo não espera a hora habitual do catálogo, porque a chave da cache mudou (`anigma_catalogo_v2`, em `js/core/supabase.js`).
- **Se o `14` der `deadlock detected`,** um pedido de um jogador cruzou-se com ele. Nada mudou: corre-o outra vez.

### Como confirmar o resultado

No SQL Editor, logo a seguir (só lê):

```sql
-- Só a S3_sao ativa
select id, ativa from public.catalogo_epocas order by numero;
-- 150 linhas
select count(*) from public.catalogo_sp_recompensas where epoca = 'S3_sao';
-- As duas primeiras colunas têm de dar 0 (a primeira só até alguém voltar a jogar)
select count(*) filter (where s.season_pass_xp <> 0 or s.season_pass_level <> 1 or s.season_claimed_rewards <> '[]'::jsonb) as por_reiniciar,
       count(*) filter (where s.season_pass_premium is distinct from a.season_pass_premium) as premium_mudado,
       count(*) as jogadores
  from public.season_pass s join backup.season_pass_antes_s3 a using (user_id);
-- O que cada um recebeu; «certo» tem de ser true (até alguém ganhar ou gastar diamantes)
select e.user_id, cardinality(e.chaves) as niveis, e.conquistas, e.diamantes,
       p.diamantes = coalesce(a.diamantes, 0) + e.diamantes as certo
  from backup.entregas_s3 e
  join public.profile_stats p using (user_id)
  left join backup.profile_stats_antes_s3 a using (user_id);
```

No site (conta de teste): o passe abre na Época 3, nível 1; uma moldura ganha equipa-se em Perfil → Molduras e aparece no menu, no ranking e no perfil público. `await supabaseClient.from('profile_cosmetics').update({ equipped_frame: 'frame_sao_final' }).eq('user_id', '<uid>')` não muda nada.

### Ver se alguém usou a falha das chaves

Só lê; não muda nada nem tira diamantes. Sem linhas = ninguém a usou. `diamantes_a_mais` é o que foi pago em dobro, pelos valores da Época 2; vazio quer dizer que só recebeu com a chave com zero, sem repetir.

Antes do `14`:

```sql
select u.username, array_agg(k.chave order by k.chave) as chaves_com_zero,
       sum(r.diamantes) filter (where s.season_claimed_rewards ? (left(k.chave, 1) || right(k.chave, 1))) as diamantes_a_mais
  from public.season_pass s
  join public.profiles u on u.id = s.user_id
  cross join lateral jsonb_array_elements_text(s.season_claimed_rewards) as k(chave)
  left join public.catalogo_sp_recompensas r
    on r.epoca = 'S2_frieren' and r.nivel = right(k.chave, 1)::integer and r.premium = (left(k.chave, 1) = 'p')
 where k.chave ~ '^[fp]0[1-9]$'
 group by u.username
 order by diamantes_a_mais desc nulls last;
```

Depois do `14` (as recompensas recebidas já foram limpas; lê-se a cópia):

```sql
select u.username, array_agg(k.chave order by k.chave) as chaves_com_zero,
       sum(r.diamantes) filter (where s.season_claimed_rewards ? (left(k.chave, 1) || right(k.chave, 1))) as diamantes_a_mais
  from backup.season_pass_antes_s3 s
  join public.profiles u on u.id = s.user_id
  cross join lateral jsonb_array_elements_text(s.season_claimed_rewards) as k(chave)
  left join public.catalogo_sp_recompensas r
    on r.epoca = 'S2_frieren' and r.nivel = right(k.chave, 1)::integer and r.premium = (left(k.chave, 1) = 'p')
 where k.chave ~ '^[fp]0[1-9]$'
 group by u.username
 order by diamantes_a_mais desc nulls last;
```

### Desfazer o `14`

Volta à Época 2 com o progresso de antes. Aos diamantes só se tira o que o `14` entregou (nunca abaixo de 0). Os itens da Época 3 de quem deixa de os ter são desequipados. Quem não está nas cópias (conta criada depois do `14`, por exemplo) fica com o passe a zero e sem os itens da Época 3; o Premium não muda. Publica também o site antigo. Depois disto, o `14` pode voltar a correr.

> **Atenção: usa-o só logo a seguir ao `14`.** Os cosméticos voltam todos à cópia, por isso cada jogador perde o que ganhou **ou comprou** depois do `14`:
> - o XP do passe e as recompensas da Época 3;
> - os avatares, estilos de nome, títulos e banners **comprados na loja** (caixas incluídas). **Os diamantes gastos não são devolvidos**;
> - as conquistas ganhas depois do `14` deixam de aparecer e o título delas não volta. Como continuam registadas em `achievement_claims`, também não se podem reclamar outra vez.
>
> Um item de fora da Época 3 que se perca assim (um avatar comprado, por exemplo) pode continuar equipado, mesmo já não estando na lista do jogador.
>
> Se já passou tempo e há jogadores a usar o site, não o corras sem tratar primeiro destes casos.

```sql
begin;
update public.season_pass s
   set season_pass_xp = a.season_pass_xp, season_pass_level = a.season_pass_level,
       season_claimed_rewards = a.season_claimed_rewards
  from backup.season_pass_antes_s3 a where a.user_id = s.user_id;
-- Quem não está na cópia (conta nova ou sem linha antes do 14) começa a Época 2 do zero; o Premium não muda
update public.season_pass s set season_pass_xp = 0, season_pass_level = 1, season_claimed_rewards = '[]'::jsonb
 where not exists (select 1 from backup.season_pass_antes_s3 a where a.user_id = s.user_id);
update public.profile_stats p set diamantes = greatest(0, p.diamantes - e.diamantes)
  from backup.entregas_s3 e where e.user_id = p.user_id;
update public.profile_cosmetics c
   set unlocked_avatars = a.unlocked_avatars, unlocked_titles = a.unlocked_titles,
       unlocked_name_styles = a.unlocked_name_styles, unlocked_frames = a.unlocked_frames,
       unlocked_banners = a.unlocked_banners, unlocked_achievements = a.unlocked_achievements
  from backup.profile_cosmetics_antes_s3 a where a.user_id = c.user_id;
create temp table s3 on commit drop as
  select x ->> 'val' as val from public.catalogo_sp_recompensas r
   cross join lateral jsonb_array_elements(r.cosmeticos) as x where r.epoca = 'S3_sao';
-- Quem não está na cópia dos cosméticos fica sem os itens da Época 3 e sem as conquistas que o 14 entregou
update public.profile_cosmetics c
   set unlocked_avatars = coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(c.unlocked_avatars) with ordinality as t(v, n)
                                   where v #>> '{}' not in (select val from s3)), '[]'::jsonb),
       unlocked_titles = coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(c.unlocked_titles) with ordinality as t(v, n)
                                   where v #>> '{}' not in (select val from s3)), '[]'::jsonb),
       unlocked_name_styles = coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(c.unlocked_name_styles) with ordinality as t(v, n)
                                   where v #>> '{}' not in (select val from s3)), '[]'::jsonb),
       unlocked_frames = coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(c.unlocked_frames) with ordinality as t(v, n)
                                   where v #>> '{}' not in (select val from s3)), '[]'::jsonb),
       unlocked_banners = coalesce((select jsonb_agg(v order by n) from jsonb_array_elements(c.unlocked_banners) with ordinality as t(v, n)
                                   where coalesce(v ->> 'url', v #>> '{}') not in (select val from s3)), '[]'::jsonb),
       unlocked_achievements = coalesce(c.unlocked_achievements, '[]'::jsonb)
         - coalesce((select e.conquistas from backup.entregas_s3 e where e.user_id = c.user_id), '{}')
 where not exists (select 1 from backup.profile_cosmetics_antes_s3 a where a.user_id = c.user_id);
-- Desequipa o que é da Época 3 e já não está na lista do jogador
update public.profiles p set avatar_url = null from public.profile_cosmetics c
 where c.user_id = p.id and p.avatar_url in (select val from s3) and not coalesce(c.unlocked_avatars, '[]'::jsonb) ? p.avatar_url;
update public.profiles p set equipped_title = null from public.profile_cosmetics c
 where c.user_id = p.id and p.equipped_title in (select val from s3) and not coalesce(c.unlocked_titles, '[]'::jsonb) ? p.equipped_title;
update public.profiles p set equipped_name_style = null from public.profile_cosmetics c
 where c.user_id = p.id and p.equipped_name_style in (select val from s3) and not coalesce(c.unlocked_name_styles, '[]'::jsonb) ? p.equipped_name_style;
update public.profile_cosmetics c set equipped_frame = null
 where c.equipped_frame in (select val from s3) and not coalesce(c.unlocked_frames, '[]'::jsonb) ? c.equipped_frame;
update public.profile_cosmetics c set banner_url = null
 where c.banner_url in (select val from s3)
   and not coalesce(c.unlocked_banners, '[]'::jsonb) @> jsonb_build_array(jsonb_build_object('url', c.banner_url));
delete from public.achievement_claims q using backup.entregas_s3 e
 where q.user_id = e.user_id and q.conquista = any(e.conquistas);
update public.catalogo_epocas set ativa = false where id = 'S3_sao';
update public.catalogo_epocas set ativa = true  where id = 'S2_frieren';
drop table backup.season_pass_antes_s3, backup.profile_stats_antes_s3, backup.profile_cosmetics_antes_s3, backup.entregas_s3;
commit;
```

Se correu tudo bem, não apagues as cópias: além de servirem para desfazer, são a segunda proteção contra repetir a passagem.

### Desfazer o `13`

Não há razão para isso: reabria a falha. Se for mesmo preciso, corre só a função `anigma_sp_receber` do `04_batota.sql` (secção [7]), não o ficheiro inteiro.

### Desfazer o `12`

Corre o `05_ranking.sql`: repõe as duas funções sem o campo. A coluna pode ficar; o site funciona com ou sem ela.

## 15: Naruto e conquistas de ranking (`15_naruto_ranking.sql`)

> **Aplicado em produção a 2026-12-23**, como migração `anigma_15_naruto_ranking`. Antes disso, foi testado a 2026-12-23 num Postgres local temporário (PGlite, Postgres 19; a produção é 17.6), com dados inventados e as tabelas base simuladas: aplica duas vezes seguidas sem mudar nada, antes e depois do `14`, e com ou sem o `10` e o `11`. Pedidos ao mesmo tempo não foram testados, só analisados no código. É uma transação: se der erro ao aplicar, nada muda.

### O que muda

- **Naruto:** tabela `game_state_nar` (igual à `game_state_ds`, cada um só lê e escreve a sua linha). `anigma_reclamar_jogo` aceita `naruto` ou `nar`, com teto de 250 pontos, e grava `nar` em `game_claims`. O Naruto conta para os dias seguidos, o `sniper`, o `noob`, o `maratonista` e o XP de streak do passe (que continua a ser dado só no primeiro jogo do dia).
- **Conquistas de ranking: preparadas, mas fechadas** (`disponivel = false`, «Em breve» no site). O resultado do jogo ainda é declarado pelo browser, por isso os pontos que fazem o ranking não estão provados; abrem quando o servidor validar cada palpite. O `15` só lhes muda a descrição e não mexe em `disponivel`. Depois de abertas (ver «Abrir as conquistas de ranking»), cada uma paga uma só vez, com os diamantes e títulos do catálogo, e não se perde se a posição descer:

  | Conquista | O que conta | Mínimo |
  |---|---|---|
  | `top_100` | posição no ranking geral de pontos, no momento do pedido | mais de 100 jogadores com pontos |
  | `top_10`, `top_1` | o mesmo | 20 jogadores com pontos |
  | `semanal_top3`, `semanal_1` | melhor posição numa semana já fechada | 10 jogadores com pontos nessa semana |

  - A posição geral é a que o separador «Pontos» mostra: a mesma ordem, com empates desfeitos pelo username. **Se mudares a ordem em `anigma_ranking` (`12`), muda também `anigma_conquistas_posicoes` (`15`).**
  - A semana vai de segunda a domingo (UTC). Só contam pontos ganhos nos quatro jogos (`game_claims` com `db`, `jjk`, `ds` ou `nar`): nem convidado, nem streak, nem XP do passe. Empatados ficam no mesmo lugar. Contam todas as semanas fechadas desde que existe `game_claims` (19/12/2026).
- `anigma_conquistas_progresso()` devolve também `ranking_position`, `ranking_faltam` (por conquista), `best_weekly_position` e `semanal_faltam`. De outros jogadores só saem contagens.
- **O site publicado hoje aguenta o `15`:** as cinco continuam fechadas, por isso não as pede. O contrário não: o site novo sem o `15` também as mostra como «Em breve», mas o Naruto não paga.

### Abrir as conquistas de ranking

Só depois de o servidor validar cada palpite. No SQL Editor:

```sql
update public.catalogo_conquistas set disponivel = true
 where id in ('top_100', 'top_10', 'top_1', 'semanal_top3', 'semanal_1');
```

O «Em breve» pode demorar até 1 hora a desaparecer (cache do catálogo), ou logo num separador novo. Atenção: as contas usam também os pontos e as semanas de antes da validação (`game_claims` desde 19/12/2026); se não os quiseres premiar, muda primeiro `anigma_conquistas_posicoes`.

### Como testar (conta de teste)

1. No SQL Editor (só lê), as cinco dão `false`:
   ```sql
   select id, disponivel, diamantes, titulo, oculta from public.catalogo_conquistas
    where condicao in ('ranking', 'semanal') order by ordem;
   ```
2. `await supabaseClient.rpc('anigma_conquistas_progresso')` traz os quatro campos novos. `ranking_position` é o lugar que o separador «Pontos» do ranking mostra (`null` com 0 pontos).
3. `await supabaseClient.rpc('anigma_reclamar_conquista', { p_id: 'top_1' })` dá `AN006`, mesmo ao 1.º: está fechada.
4. No perfil, os cinco cartões mostram «Em breve», sem posição nem jogadores em falta, e abrir o perfil não as pede.
5. Só depois de as abrires: os cartões `top_*` mostram a posição ou quantos jogadores faltam (as semanais são ocultas: até as ganhares, só «???»); com menos de 20 jogadores com pontos, `top_1` continua a dar `AN006`; quando uma se cumprir, abrir o perfil paga-a, e pedi-la outra vez dá `AN001`.
6. Joga o Naruto e recebe: `game_claims` fica com uma linha `nar`. Receber outra vez no mesmo dia dá `AN001`.
7. `await supabaseClient.rpc('anigma_conquistas_posicoes', { p_uid: '<uid>' })` dá erro de permissão.

### Se correres outra vez um ficheiro antigo

Corre a seguir, por esta ordem, e só os que já estiverem aplicados em produção:

| Correste | Corre a seguir |
|---|---|
| `04` | `07` → `08` → `09` → `11` → `13` → `15` |
| `07` | `08` → `09` → `11` → `15` |
| `08` | `09` → `15` |

O `04` e o `08` repõem `anigma_reclamar_jogo` sem o Naruto (o jogo deixa de pagar) e, tal como o `07`, `anigma_reclamar_conquista` sem as posições (as cinco, se as tiveres aberto, passam a dar `AN006`). Nem o `07` nem o `15` mexem no `disponivel` das conquistas que já existem: não abrem as fechadas nem fecham as que abrires à mão.

### Desfazer

Para fechar só as conquistas (o site volta a mostrar «Em breve» e o servidor recusa-as); quem já as ganhou fica com elas:

```sql
update public.catalogo_conquistas set disponivel = false where condicao in ('ranking', 'semanal');
```

Para tirar também o resto, publica primeiro o site sem o Naruto. Depois corre a linha de cima, a função `anigma_conquistas_dados` do `04` (secção [4]), a `anigma_conquistas_progresso` do `04` (secção [8]), e as secções [1] e [2] do `08` **sem a [2b]** (só as funções, não os ficheiros inteiros). No fim: `drop function if exists public.anigma_conquistas_posicoes(uuid);`. A `game_state_nar` pode ficar: apagá-la perde o progresso do dia.

## 16: avatares das caixas (`16_avatares_caixas.sql`)

> **Por aplicar.** O ficheiro é escrito pela ferramenta (`npm run imagens`, separador «Avatares»): não o edites à mão.

### O que muda

- Só a coluna `premios` das quatro linhas da `caixa_avatar_1`, em `catalogo_caixas`. A probabilidade de cada raridade (`ate`: 60, 30, 9 e 1 %), o preço e o reembolso ficam iguais; se mudassem, o ficheiro dava erro e não gravava nada.
- Dentro de uma raridade, os avatares saem todos com a mesma probabilidade. Com 2 avatares lendários, cada um tem 0,5 %.
- Um avatar retirado deixa de sair. Não se mexe em `unlocked_avatars`: quem já o tem fica com ele.
- Prémios que lá tenhas posto à mão e que a ferramenta não conhece ficam onde estão.
- **Avatares animados:** quem os ganha pode usá-los, com ou sem plano pago. A `anigma_equipar` (`04`) não muda: só recusa valores que acabem em `.gif`, e estes são guardados como `av_<nome>_<código>`. Os outros GIFs, em avatares e (até ao `19`) em banners, continuam só para o plano pago.
- Pode ser corrido mais de uma vez. O catálogo fica guardado no browser até 1 hora: a loja pode demorar esse tempo a mostrar os novos.

### Como confirmar

A última query do ficheiro (só lê) mostra a probabilidade total de cada raridade, que tem de ser 60, 30, 9 e 1, e quantos avatares a repartem.

### Desfazer

Retira os avatares na ferramenta e corre o `16` novo. **Não apagues** as imagens nem as linhas de `js/features/avatares-caixas.js`: quem já ganhou um avatar ficava com o padrão.

## 17: o banner final no nível 75 (`17_banner_final_nivel75.sql`)

> **Aplicado em produção a 2026-12-24.** Antes disso foi testado num Postgres local temporário (PGlite), com jogadores inventados.

### O que muda

- O nível 72 Premium da Época 3 fica só com os 56 diamantes.
- O nível 75 Premium dá o avatar, o título, a moldura, o banner «O Último Andar» e os 800 diamantes.
- Quem já recebeu o 75 Premium e não tem o banner recebe-o ao correr o ficheiro. Quem já o tinha do 72 fica com ele e, ao receber o 75, não o ganha repetido.
- Quem está entre o nível 72 e o 74 e ainda não recebeu o banner passa a ter de chegar ao 75.
- Se os níveis não estiverem como se espera, ou se a Época 3 já não estiver ativa, pára com erro e não muda nada. Pode ser corrido mais de uma vez.
- O site lê os prémios do servidor (`anigma_catalogo()`) e guarda-os até 1 hora: nesse tempo, um separador já aberto pode mostrar o banner ainda no 72.

### Como confirmar

A última query do ficheiro (só lê) mostra os dois níveis: o banner só pode aparecer no 75.

### Desfazer

As linhas estão no topo do ficheiro: voltam a pôr o banner no 72. Quem o recebeu entretanto fica com ele.

## 18: textos das conquistas e streak parado (`18_textos_e_streak.sql`)

> **Aplicado em produção a 2026-12-24.** Antes disso foi testado num Postgres local temporário (PGlite), com jogadores inventados.

### O que muda

- `streak_30` passa a chamar-se «Modo de Treino Duro» (antes, «Modo de Treinamento Duro»).
- `sp_completo` («Mestre da Época») passa a dizer «Alcança o nível 50 no Season Pass.» (antes, «Completa o Season Pass inteiro.», mas ganha-se no 50 de 75). Alvo, recompensa, título e id ficam iguais; quem já a ganhou fica com ela.
- Um texto que tenhas mudado à mão não é tocado.
- `anigma_ranking` e `anigma_perfil_publico`: o streak aparece como 0 quando o último dia contado é anterior a ontem (UTC) ou está vazio, e o separador «Streak» ordena por esse valor. As linhas dos jogadores não mudam. Assinaturas, permissões, `security definer` e `search_path` são os do `12`.
- O site guarda o catálogo até 1 hora: os textos novos podem demorar esse tempo a aparecer.
- Se voltares a correr o `05` ou o `12`, corre o `18` a seguir.

### Como confirmar

No SQL Editor (só lê):

```sql
-- Os textos novos, com o alvo e a recompensa de sempre (30 e 350; 50 e 1000)
select id, nome, descricao, alvo, diamantes, titulo
  from public.catalogo_conquistas where id in ('sp_completo', 'streak_30') order by id;
-- Jogadores com o streak parado: o ranking e o perfil público têm de mostrar 0
select u.username, s.current_streak as guardado, s.last_streak_date,
       public.anigma_perfil_publico(u.username) ->> 'current_streak' as mostrado
  from public.profile_stats s join public.profiles u on u.id = s.user_id
 where s.current_streak > 0 and (s.last_streak_date is null or s.last_streak_date < public.anigma_hoje_utc() - 1)
 order by s.current_streak desc limit 10;
-- Linhas do separador «Streak» com um valor que não devia lá estar: tem de dar 0
select count(*)
  from jsonb_array_elements(public.anigma_ranking('streak')) as r
  join public.profile_stats s on s.user_id = (r ->> 'id')::uuid
 where (r ->> 'current_streak')::integer > 0
   and (s.last_streak_date is null or s.last_streak_date < public.anigma_hoje_utc() - 1);
```

### Desfazer

Corre o `12_molduras.sql` (repõe as duas funções). As linhas que repõem os textos estão no topo do `18`.

## 19: só banners do Anigma (`19_so_banners_anigma.sql`)

> **Por aplicar.** A função foi testada num Postgres local temporário (PGlite), com jogadores inventados; a consulta de contagem do fim do ficheiro ainda não. Não foi corrido no Supabase.

### O que muda

- `anigma_equipar('banner', …)` só aceita o padrão (`null`) ou um banner que esteja em `unlocked_banners`. Um upload próprio ou um link `https://` passam a dar `AN007`. O resto da função é o do `04`.
- Ninguém perde o que tem posto: o `banner_url` não muda, e quem tem uma imagem própria vê-a até trocar (depois já não a consegue voltar a pôr). Não apaga ficheiros nem mexe nas políticas de armazenamento.
- Aplica-se **depois** de publicar o site; se voltares a correr o `04`, corre o `19` a seguir.

### Como confirmar

No perfil, equipar um banner desbloqueado e o padrão funciona. O ficheiro tem no fim, em comentário, uma consulta só de leitura que conta as contas com um banner de fora.

### Desfazer

Corre outra vez a função `anigma_equipar` do `04` (secção [9]).

## Testar à mão

Com uma conta de teste, depois de `04` → `05` → `07` → `08` → `09` e de publicar o site:

1. Jogar e receber um jogo: header, streak e toast do Season Pass. Receber outra vez noutro separador tem de dar «Já recebido hoje».
2. Primeira visita do dia: aparece o toast do streak. Ao recarregar, não aparece.
3. Loja: caixa de nome (−650 💎) e um booster (o estado mostra o tempo).
4. Season Pass: «Receber» de um nível e depois «Receber Tudo». Os diamantes sobem.
5. Perfil: equipar avatar, estilo, título de uma conquista, banner desbloqueado e o padrão (banner por link https e por upload: só o servidor os aceita, e até ao `19`; o site já não tem esses botões).
6. Admin (conta admin): dar 100 💎 a um username de teste.
7. Ranking: as 3 abas e o perfil público de outro jogador. Depois do `06`, repetir sem sessão.
8. «Esqueci-me da palavra-passe» → link do email → `reset.html` → entrar com a palavra-passe nova (antes, configurar as Redirect URLs como está em «Auth: recuperar palavra-passe»).
9. Registar como convidado: jogar sem conta, guardar, criar conta e confirmar que as recompensas entram (com o `08`: no máximo 58 💎, e só nas primeiras 24 h da conta).
