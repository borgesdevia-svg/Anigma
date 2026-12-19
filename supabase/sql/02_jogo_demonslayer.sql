-- 02_jogo_demonslayer.sql — estado diário do jogo Demon Slayer (ANIGMA)
--
-- NÃO aplicado automaticamente. Correr à mão no SQL editor do Supabase quando se quiser
-- guardar o progresso do Demon Slayer na conta. Até lá, Jogos/motor.js deteta que a tabela
-- não existe e guarda o estado em localStorage (as recompensas vão na mesma para profile_stats).
--
-- Formato copiado de game_state_db, tal como o código o usa (Jogos/motor.js, perfil.js, Db.js):
--   user_id, pontos_<s>, tentativas_<s>, jogo_terminado_<s>, claim_feito_<s>, ultimo_jogo_<s>, palpites_<s>
-- ultimo_jogo é a data UTC 'YYYY-MM-DD'; palpites é texto JSON
-- ({"v":2,"palpites":[{"nome":...}],"dicas":[...],"diamantesPendentes":n,...} ou, em gravações antigas, [{"nome":...}]).

create table if not exists public.game_state_ds (
  user_id            uuid primary key references auth.users (id) on delete cascade,
  pontos_ds          integer not null default 250,
  tentativas_ds      integer not null default 0,
  jogo_terminado_ds  boolean not null default false,
  claim_feito_ds     boolean not null default false,
  ultimo_jogo_ds     date,
  palpites_ds        text    not null default '[]'
);

alter table public.game_state_ds enable row level security;

drop policy if exists "game_state_ds: ler a própria linha" on public.game_state_ds;
create policy "game_state_ds: ler a própria linha"
  on public.game_state_ds for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "game_state_ds: criar a própria linha" on public.game_state_ds;
create policy "game_state_ds: criar a própria linha"
  on public.game_state_ds for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "game_state_ds: alterar a própria linha" on public.game_state_ds;
create policy "game_state_ds: alterar a própria linha"
  on public.game_state_ds for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Sem política de DELETE: a linha só desaparece com o utilizador (on delete cascade).
