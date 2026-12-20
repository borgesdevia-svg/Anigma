-- ════════════════════════════════════════════════════════════════════
-- ANIGMA · 00_copia_policies.sql
-- Lista as policies atuais do schema public. Só lê: não muda nada.
--
-- Corre ANTES do 01_seguranca.sql e guarda o resultado num ficheiro
-- (no SQL Editor: botão de exportar/copiar o resultado). O 01 apaga
-- todas as policies de profiles, profile_stats, profile_cosmetics,
-- season_pass, ranking_data, game_state_db e game_state_jjk; esta cópia
-- é o que precisas para as recriar se quiseres desfazer (ver LEIA-ME).
-- ════════════════════════════════════════════════════════════════════

select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename;
