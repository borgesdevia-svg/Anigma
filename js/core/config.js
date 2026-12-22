// config.js — constantes do projeto (sem efeitos: pode ser importado nos testes em Node).

// Supabase: URL do projeto e chave pública (anon). A chave anon é pública por desenho:
// quem protege os dados são as policies e as funções anigma_* no servidor.
export const SUPABASE_URL = 'https://xxpmvxcjnqwzrsbnqdsg.supabase.co';
export const SUPABASE_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh4cG12eGNqbnF3enJzYm5xZHNnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5OTE4OTAsImV4cCI6MjA5NjU2Nzg5MH0.VN4lZV0Bnh_5c3JjrDFFcceTxkaUNzWLvDcJ_EKWzxA';

// Chaves do localStorage: a sessão (nome que o supabase-js usa por omissão) e o que o cabeçalho
// mostra da conta (conta-cache.js)
export const CHAVE_SESSAO = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
export const CHAVE_CONTA = 'anigma_conta';

// Storage público do projeto principal (único projeto Supabase usado)
export const ANIGMA_STORAGE_URL = SUPABASE_URL + '/storage/v1/object/public/';
export const ANIGMA_AVATAR_PADRAO = ANIGMA_STORAGE_URL + 'avatares/bulma.webp';
