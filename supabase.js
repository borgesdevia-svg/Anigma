const SUPABASE_URL = 'https://xxpmvxcjnqwzrsbnqdsg.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh4cG12eGNqbnF3enJzYm5xZHNnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA5OTE4OTAsImV4cCI6MjA5NjU2Nzg5MH0.VN4lZV0Bnh_5c3JjrDFFcceTxkaUNzWLvDcJ_EKWzxA';

const { createClient } = window.supabase;

// Criar cliente com sessão persistente — mantém login entre páginas
window.supabaseClient = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,      // guarda sessão no localStorage
    autoRefreshToken: true,    // renova o token automaticamente
    detectSessionInUrl: true,
  }
});

// ════════════════════════════════════════════════════════════
// Helpers partilhados (todas as páginas carregam este ficheiro)
// ════════════════════════════════════════════════════════════

// Storage público do projeto principal (único projeto Supabase usado)
window.ANIGMA_STORAGE_URL = SUPABASE_URL + '/storage/v1/object/public/';
window.ANIGMA_AVATAR_PADRAO = window.ANIGMA_STORAGE_URL + 'avatares/bulma.webp';

// Época atual do Season Pass — muda só aqui (Seasonpass.js, ranking e banner leem daqui)
window.ANIGMA_EPOCA = {
  id: 'S2_frieren',
  numero: 2,
  nome: 'Frieren',
  fim: '2027-03-31',
};

// Escapa texto para interpolar em HTML (preferir textContent sempre que possível)
window.anigmaEscape = function (valor) {
  return String(valor ?? '').replace(/[&<>"'`]/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;',
  }[c]));
};

// Devolve o URL se for seguro para usar em src (https: ou caminho do storage do projeto); senão null
window.anigmaUrlSegura = function (valor) {
  if (typeof valor !== 'string') return null;
  const v = valor.trim();
  if (!v) return null;
  // caminho relativo a um bucket do próprio projeto (ex.: "avatares/x.webp")
  if (/^[A-Za-z0-9_-]+\/[A-Za-z0-9_./-]+$/.test(v) && !v.includes('..')) {
    return window.ANIGMA_STORAGE_URL + v;
  }
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u.href : null;
  } catch (e) { return null; }
};

// Avatar seguro (cai no avatar padrão se o URL for inválido)
window.anigmaAvatarUrl = function (valor) {
  return window.anigmaUrlSegura(valor) || window.ANIGMA_AVATAR_PADRAO;
};

// Cria <img> ou <video> para um avatar, sem innerHTML
window.anigmaCriarMedia = function (url, className, alt) {
  const seguro = window.anigmaAvatarUrl(url);
  const isVideo = /\.(webm|mp4)(\?|$)/i.test(seguro);
  const el = document.createElement(isVideo ? 'video' : 'img');
  if (isVideo) { el.autoplay = true; el.loop = true; el.muted = true; el.playsInline = true; }
  else el.alt = alt || 'Avatar';
  if (className) el.className = className;
  el.src = seguro;
  return el;
};

// Diálogos centralizados: por agora usam os nativos; o pane de visual troca só aqui.
window.anigmaAlert = function (mensagem) {
  window.alert(mensagem);
  return Promise.resolve();
};
window.anigmaConfirm = function (mensagem) {
  return Promise.resolve(window.confirm(mensagem));
};

// Booster de XP do Season Pass (cache local; a fonte de verdade é profile_stats.xp_boost_*)
window.anigmaBoosterInfo = function () {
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
};
window.anigmaGuardarBooster = function (multiplicador, expira) {
  if (expira && new Date(expira) > new Date()) {
    localStorage.setItem('anigma_xp_booster', JSON.stringify({ multiplicador: Number(multiplicador) || 1, expira }));
  } else {
    localStorage.removeItem('anigma_xp_booster');
  }
};

// Chama uma função RPC. Devolve { ok, data, error, semFuncao }.
// semFuncao = true quando a função ainda não existe no servidor (SQL não aplicado):
// quem chama deve então cair no código antigo.
window.anigmaRpc = async function (nome, args) {
  try {
    const { data, error } = await window.supabaseClient.rpc(nome, args || {});
    if (error) {
      const code = error.code || '';
      const msg = (error.message || '') + ' ' + (error.details || '') + ' ' + (error.hint || '');
      const semFuncao = code === 'PGRST202' || code === '42883' || /could not find the function/i.test(msg);
      return { ok: false, data: null, error, semFuncao };
    }
    return { ok: true, data, error: null, semFuncao: false };
  } catch (e) {
    return { ok: false, data: null, error: e, semFuncao: false };
  }
};
