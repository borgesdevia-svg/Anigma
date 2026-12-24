// admin.js — dar diamantes a um utilizador.
// A guarda no cliente (auth.js) só esconde a página; quem protege é o servidor:
// anigma_admin_dar_diamantes verifica profiles."isAdmin".

import { anigmaRpc } from '../core/supabase.js';
import { textoComMoedas } from '../ui/moedas.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

function _adminMsg(texto, cor) {
  const msg = document.getElementById('adminMsg');
  textoComMoedas(msg, texto);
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
    // Função SECURITY DEFINER: verifica isAdmin, aplica o teto e regista em admin_log
    const rpc = await anigmaRpc('anigma_admin_dar_diamantes', { p_username: alvo, p_qtd: amount });
    if (rpc.ok) {
      _adminMsg(`💎 ${amount} diamantes dados a ${rpc.data?.username || alvo}! (total: ${rpc.data?.diamantes ?? '?'})`, '#4ade80');
      limpar();
      return;
    }
    throw rpc.error;

  } catch (e) {
    console.error('Erro ao dar diamantes:', e);
    _adminMsg('Erro: ' + (e?.message || e), '#f87171');
  }
}

function limpar() {
  document.getElementById('userEmail').value = '';
  document.getElementById('diamondAmount').value = '100';
}

document.getElementById('btnDarDiamantes').addEventListener('click', darDiamantes);
