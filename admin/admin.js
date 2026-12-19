// admin.js — dar diamantes a um utilizador.
// A guarda no cliente (auth.js) só esconde a página; quem protege é o servidor:
// anigma_admin_dar_diamantes verifica profiles."isAdmin".

function _adminMsg(texto, cor) {
  const msg = document.getElementById('adminMsg');
  msg.textContent = texto;
  msg.style.color = cor;
}

async function darDiamantes() {
  const alvo   = document.getElementById('userEmail').value.trim();
  const amount = parseInt(document.getElementById('diamondAmount').value, 10);

  if (!alvo || isNaN(amount) || amount <= 0) {
    _adminMsg('Indica um username e uma quantidade válida.', '#f87171');
    return;
  }

  _adminMsg('A processar...', 'rgba(255,255,255,0.6)');

  try {
    // 1. Servidor (função SECURITY DEFINER que verifica isAdmin)
    const rpc = await window.anigmaRpc('anigma_admin_dar_diamantes', { p_username: alvo, p_qtd: amount });
    if (rpc.ok) {
      _adminMsg(`💎 ${amount} diamantes dados a ${rpc.data?.username || alvo}! (total: ${rpc.data?.diamantes ?? '?'})`, '#4ade80');
      limpar();
      return;
    }
    if (!rpc.semFuncao) throw rpc.error;

    // 2. Fallback (SQL ainda não aplicado): procura em profiles e escreve em profile_stats
    const { data: profile, error: profileError } = await window.supabaseClient
      .from('profiles')
      .select('id, username')
      .eq('username', alvo)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile) throw new Error('Utilizador não encontrado.');

    const { data: stats, error: statsError } = await window.supabaseClient
      .from('profile_stats')
      .select('diamantes')
      .eq('user_id', profile.id)
      .maybeSingle();
    if (statsError) throw statsError;
    if (!stats) throw new Error('O utilizador não tem linha em profile_stats.');

    const { error: updateError } = await window.supabaseClient
      .from('profile_stats')
      .update({ diamantes: (stats.diamantes || 0) + amount })
      .eq('user_id', profile.id);
    if (updateError) throw updateError;

    _adminMsg(`💎 ${amount} diamantes dados a ${profile.username}!`, '#4ade80');
    limpar();

  } catch (e) {
    console.error('Erro ao dar diamantes:', e);
    _adminMsg('Erro: ' + (e?.message || e), '#f87171');
  }
}

function limpar() {
  document.getElementById('userEmail').value = '';
  document.getElementById('diamondAmount').value = '100';
}
