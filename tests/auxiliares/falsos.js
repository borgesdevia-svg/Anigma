// Fazem de js/core/supabase.js, js/core/auth.js, js/paginas/comum.js e js/features/conquistas.js
// nos testes das páginas (ver pagina.js). Nada aqui fala com a rede.
// Cada teste prepara o «estado» e depois lê em «estado.pedidos» o que a página pediu ao servidor.

export const estado = {};

export function repor() {
  Object.assign(estado, {
    session: { user: { id: 'u1' } },
    sessao: null,      // o que anigmaSessao devolve
    catalogo: null,    // o que anigmaCatalogo devolve
    tabelas: {},       // tabela → { data, error }
    rpc: () => ({ ok: true, data: {}, error: null }),
    pedidos: [],       // [{ nome, args }] de cada anigmaRpc
    escritas: [],      // [{ tabela, tipo, valores }] de cada insert ou update
    avisosSessao: [],  // quem ouve onAuthStateChange
    conquistas: null,  // o perfil que a página deu a verificarConquistas
  });
}
repor();

// ── supabase.js ──
export const supabaseClient = {
  auth: {
    getSession: async () => ({ data: { session: estado.session } }),
    onAuthStateChange: (f) => { estado.avisosSessao.push(f); },
  },
  from(tabela) {
    const resposta = async () => estado.tabelas[tabela] || { data: null, error: null };
    const escrever = (tipo) => (valores) => { estado.escritas.push({ tabela, tipo, valores }); return q; };
    const q = { select: () => q, eq: () => q, lte: () => q, abortSignal: () => q, insert: escrever('insert'), update: escrever('update'), maybeSingle: resposta, then: (bem, mal) => resposta().then(bem, mal) };
    return q;
  },
};
export const anigmaSessao = async () => estado.sessao || { session: estado.session, falhou: false };
export const anigmaCatalogo = async () => estado.catalogo;
export const anigmaItemLoja = async (item) => estado.catalogo?.loja?.find((l) => l.item === item) || null;
export const anigmaEpoca = async () => estado.catalogo?.epoca || null;
export async function anigmaRpc(nome, args) {
  estado.pedidos.push({ nome, args });
  return estado.rpc(nome, args);
}
export const anigmaGuardarBooster = () => {};
export const anigmaBoosterInfo = () => ({ ativo: false });

// ── auth.js ──
export const EVENTO_BONUS = 'anigma:bonus-diario';
export const atualizarHeaderStats = () => {};
export const atualizarBotaoConta = async () => {};
export const showLevelUpModal = () => {};

// ── comum.js e conquistas.js ──
export const arrancarPagina = () => {};
export const renderAchievements = () => {};
export const verificarConquistas = async (perfil) => { estado.conquistas = perfil; };
