# SQL do Anigma

Estes ficheiros aplicam-se à mão, no **SQL Editor** do Supabase (projeto `xxpmvxcjnqwzrsbnqdsg`). Nada é aplicado automaticamente.

## Antes de aplicar

1. **Guarda as policies atuais.** O `01_seguranca.sql` apaga todas as policies de `profiles`, `profile_stats`, `profile_cosmetics`, `season_pass`, `ranking_data`, `game_state_db` e `game_state_jjk` e cria outras. Para teres cópia:
   ```sql
   select tablename, policyname, cmd, roles, qual, with_check
   from pg_policies where schemaname = 'public' order by tablename;
   ```
   Copia o resultado para um ficheiro.
2. **Confirma que o site já usa os RPC.** Depois do SQL, o site deixa de conseguir escrever diretamente as colunas protegidas (lista abaixo): a escrita é ignorada sem dar erro. O código atual já chama as funções; versões antigas do site deixam de dar pontos, diamantes, XP do passe e cosméticos.

## Ordem

1. `01_seguranca.sql`: corre o ficheiro inteiro de uma vez. É uma transação: se algo falhar, nada fica aplicado.
2. `02_jogo_demonslayer.sql` (opcional): cria `game_state_ds`, para o progresso do Demon Slayer ficar guardado na conta. Sem ele, o jogo guarda o progresso no browser (localStorage) e as recompensas chegam na mesma.

Os dois ficheiros podem ser corridos outra vez sem estragar nada (`create or replace`, `if not exists`, `drop ... if exists`).

O `01` não depende de `profiles.bio` nem de colunas `updated_at`: só dá permissões às colunas que existirem e os triggers só tocam nas colunas que a linha tiver.

## O que muda

- **RLS:** cada utilizador só escreve na sua própria linha. `profile_stats`, `profile_cosmetics` e `season_pass` continuam com leitura pública, porque o ranking e os perfis públicos precisam delas. `game_state_*` e `ranking_data` passam a ser privados.
- **`profiles`:** o `email` deixa de ser legível pelo site e o `isAdmin` deixa de poder ser alterado pelo site.
- **Colunas protegidas** (só mudam através das funções):
  - `profile_stats`: `diamantes`, `diamantes_pendentes`, `pontos_totais`, `level`, `plano_pago`, `xp_boost_*`.
  - `season_pass`: `season_pass_premium`, `season_claimed_rewards`, `season_pass_xp`, `season_pass_level`.
  - `profile_cosmetics`: `unlocked_themes`, `unlocked_avatars`, `unlocked_name_styles`, `unlocked_banners`.

  Continuam graváveis pelo próprio utilizador: o streak e as estatísticas de jogo (`current_streak`, `last_streak_date`, `acertos_primeira_tentativa`, `maior_sequencia_erros`, `streak_ambos_modos`, `last_ambos_modos_date`), `banner_url` (banner equipado), `unlocked_achievements`, `unlocked_titles` e `unlocked_frames`.
- **Funções novas:**
  - `anigma_reclamar_jogo(p_jogo, p_pontos, p_diamantes)`: `p_jogo` é `dragonball` (ou `db`), `jujutsukaisen` (ou `jjk`), `demonslayer` (ou `ds`) ou `convidado`. Pontos limitados a 300/250/250 (convidado: 300), diamantes a 80, 1 claim por jogo por dia (UTC) em `game_claims`. Dá também o bónus de nível.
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

Antes de o SQL ser aplicado, o site continua a funcionar: quando uma função ainda não existe (erro `PGRST202`/`42883`), o código cai no método antigo.

## Conquistas

- As recompensas (diamantes e títulos) estão copiadas de `ACHIEVEMENTS` (`achievements.js`) para dentro de `anigma_reclamar_conquista`. Se mudares uma, muda a outra.
- O servidor verifica as condições que dependem de colunas protegidas: nível, pontos, diamantes, nº de avatares, nº de estilos e nível do Season Pass. As que dependem de dados que o cliente ainda escreve (streak, tentativas por jogo, `sniper`, `noob`, `maratonista`) são aceites sem prova.
- As conquistas de ranking (`top_*`, `semanal_*`) ainda não existem no site e são recusadas.
- As conquistas pagas antes deste SQL não estão em `achievement_claims`: o cliente salta-as porque já estão em `unlocked_achievements`.

## Época do Season Pass

A data de fim está em dois sítios e **tem de ser a mesma**:
- `window.ANIGMA_EPOCA.fim` em `supabase.js`;
- a função `anigma_sp_terminou()` no `01_seguranca.sql` (fim desse dia em UTC).

O número da época nos nomes das recompensas («Banner Época 2», «Lenda da Época 2») está em `ANIGMA_EPOCA.numero` e em `anigma_sp_cosmeticos()`. Na próxima época, muda os dois e volta a correr o `01`.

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

E cria só as que faltam:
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

Depois, recria as policies antigas a partir da cópia que guardaste.

## Manutenção

- Se acrescentares avatares em `avatars.js` ou estilos em `nameStyles.js`, acrescenta-os também às listas da função `anigma_comprar`.
- Se mudares os preços em `loja.html`, muda-os também em `anigma_comprar`. O preço que conta é o do servidor.
- Se mudares as recompensas em `gerarRecompensas()` (`Seasonpass.js`), atualiza `anigma_sp_diamantes` e `anigma_sp_cosmeticos`.
- Se mudares o XP por ação (`SP_XP` no `Seasonpass.js`), atualiza `anigma_sp_add_xp`.
- Se mudares as conquistas (`achievements.js`), atualiza `anigma_reclamar_conquista`.
