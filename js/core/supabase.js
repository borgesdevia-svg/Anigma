// supabase.js — cliente Supabase e helpers de dados partilhados (sessão, catálogo, RPC, booster).
// O supabase-js vem do npm (versão fixa no package.json) e entra no bundle do Vite.

import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

// Cliente com sessão persistente — mantém login entre páginas
export const supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,      // guarda sessão no localStorage
    autoRefreshToken: true,    // renova o token automaticamente
    detectSessionInUrl: true,
  }
});

// Sessão partilhada: um só getSession + profile + stats + cosmetics + season_pass por
// página, reutilizado por auth.js, Season Pass e jogos. anigmaSessao(true) refaz.
// Os objetos devolvidos são partilhados: quem atualiza um valor (ex.: diamantes) atualiza
// para todos. Volta a carregar quando a sessão muda (entrar/sair).
// «falhou»: alguma leitura deu erro (rede ou servidor), por isso um null não quer dizer «não tem».
let _anigmaSessao = null;
export function anigmaSessao(forcar) {
  if (_anigmaSessao && !forcar) return _anigmaSessao;
  _anigmaSessao = (async () => {
    const c = supabaseClient;
    const vazia = { session: null, profile: null, stats: null, cosmetics: null, seasonPass: null, falhou: false };
    let session, falhou;
    try {
      const r = await c.auth.getSession();
      session = r.data?.session || null;
      falhou = !!r.error;
    } catch (e) { session = null; falhou = true; }
    if (!session) return { ...vazia, falhou };
    const uid = session.user.id;
    const linha = (q) => q.maybeSingle().then((r) => {
      if (r.error) { falhou = true; console.warn('[sessão]', r.error.message); }
      return r.data || null;
    }, () => { falhou = true; return null; });
    const [profile, stats, cosmetics, seasonPass] = await Promise.all([
      linha(c.from('profiles').select('id,username,avatar_url,equipped_title,equipped_name_style').eq('id', uid)),
      linha(c.from('profile_stats').select('diamantes,pontos_totais,current_streak,last_streak_date,plano_pago,xp_boost_active,xp_boost_multiplier,xp_boost_expires_at').eq('user_id', uid)),
      // «*»: pedir equipped_frame pelo nome dava erro na linha toda antes do 12_molduras.sql
      linha(c.from('profile_cosmetics').select('*').eq('user_id', uid)),
      linha(c.from('season_pass').select('season_pass_xp,season_pass_level,season_pass_premium,season_claimed_rewards').eq('user_id', uid)),
    ]);
    // Booster: a cache local acompanha sempre o servidor (único sítio que a escreve ao carregar)
    if (stats) anigmaGuardarBooster(stats.xp_boost_multiplier, stats.xp_boost_active ? stats.xp_boost_expires_at : null);
    return { session, profile, stats, cosmetics, seasonPass, falhou };
  })();
  return _anigmaSessao;
}
// Refaz só quando o utilizador muda (o supabase-js também emite SIGNED_IN ao voltar ao separador)
let _anigmaSessaoUid;
supabaseClient.auth.onAuthStateChange((evento, sessao) => {
  const uid = sessao?.user?.id || null;
  if (evento === 'SIGNED_OUT' || (_anigmaSessaoUid !== undefined && uid !== _anigmaSessaoUid)) _anigmaSessao = null;
  _anigmaSessaoUid = uid;
});

// Catálogo (07_catalogo.sql): época, loja, recompensas do passe, XP por fonte e conquistas.
// Uma só leitura (RPC anigma_catalogo), guardada na sessão do browser durante 1 hora.
// Devolve sempre a mesma Promise; sem catálogo (ex.: 07 por aplicar) resolve com null.
// Ao publicar uma época nova, sobe o número da chave: quem tem o site aberto lê logo o catálogo novo.
const ANIGMA_CATALOGO_CHAVE = 'anigma_catalogo_v2';
const ANIGMA_CATALOGO_TTL_MS = 60 * 60 * 1000;
let _anigmaCatalogo = null;
export function anigmaCatalogo() {
  if (_anigmaCatalogo) return _anigmaCatalogo;
  _anigmaCatalogo = (async () => {
    try {
      const guardado = JSON.parse(sessionStorage.getItem(ANIGMA_CATALOGO_CHAVE) || 'null');
      if (guardado && Date.now() - guardado.em < ANIGMA_CATALOGO_TTL_MS && guardado.dados?.epoca) return guardado.dados;
    } catch (e) { /* cache estragada: lê outra vez */ }
    const { data, error } = await supabaseClient.rpc('anigma_catalogo');
    if (error || !data) {
      console.error('[catálogo] Indisponível (falta aplicar o 07_catalogo.sql?):', error?.message || 'sem dados');
      _anigmaCatalogo = null; // deixa tentar outra vez mais tarde
      return null;
    }
    try { sessionStorage.setItem(ANIGMA_CATALOGO_CHAVE, JSON.stringify({ em: Date.now(), dados: data })); } catch (e) { /* sem espaço: segue */ }
    return data;
  })();
  return _anigmaCatalogo;
}
// Atalhos
export const anigmaEpoca = async () => (await anigmaCatalogo())?.epoca || null;
export const anigmaItemLoja = async (item) => (await anigmaCatalogo())?.loja?.find((l) => l.item === item) || null;

// Booster de XP do Season Pass (cache local; a fonte de verdade é profile_stats.xp_boost_*)
export function anigmaBoosterInfo() {
  try {
    const b = JSON.parse(localStorage.getItem('anigma_xp_booster') || '{}');
    const expira = b.expira ? new Date(b.expira) : null;
    if (expira && expira > new Date()) {
      const diff = expira - new Date();
      const h = Math.floor(diff / 3600000), m = Math.floor((diff % 3600000) / 60000);
      return { ativo: true, multiplicador: Number(b.multiplicador) || 1, restante: h > 0 ? `${h}h ${m}m` : `${m}m`, expiresAt: b.expira };
    }
  } catch (e) { /* cache inválida */ }
  return { ativo: false, multiplicador: 1, restante: null, expiresAt: null };
}
export function anigmaGuardarBooster(multiplicador, expira) {
  if (expira && new Date(expira) > new Date()) {
    localStorage.setItem('anigma_xp_booster', JSON.stringify({ multiplicador: Number(multiplicador) || 1, expira }));
  } else {
    localStorage.removeItem('anigma_xp_booster');
  }
}

// Chama uma função RPC. Devolve { ok, data, error }.
// Não há método antigo: se a função faltar no servidor (SQL por aplicar, cache de schema),
// devolve erro e quem chama mostra-o. Nunca se finge sucesso.
export async function anigmaRpc(nome, args) {
  try {
    const { data, error } = await supabaseClient.rpc(nome, args || {});
    if (error) {
      const code = error.code || '';
      const msg = (error.message || '') + ' ' + (error.details || '') + ' ' + (error.hint || '');
      if (code === 'PGRST202' || code === '42883' || /could not find the function/i.test(msg)) {
        console.error(`[anigmaRpc] A função ${nome} não existe no servidor (falta aplicar SQL?).`, error);
        return { ok: false, data: null, error: { ...error, message: 'O servidor ainda não tem esta funcionalidade. Tenta mais tarde.' } };
      }
      return { ok: false, data: null, error };
    }
    return { ok: true, data, error: null };
  } catch (e) {
    return { ok: false, data: null, error: e };
  }
}
