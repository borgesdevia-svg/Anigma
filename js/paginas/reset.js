// reset.js — definir uma nova palavra-passe a partir do link do email
// (login.js → resetPasswordForEmail com redirectTo = reset.html).
// O supabase-js lê o token do URL (detectSessionInUrl), cria uma sessão de
// recuperação e emite PASSWORD_RECOVERY. O listener liga-se aqui, logo a seguir a criar
// o cliente (import de supabase.js), para já estar ligado quando o evento chegar.

import { supabaseClient } from '../core/supabase.js';
import { arrancarPagina } from './comum.js';

(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const form = $('resetForm');
  const intro = $('resetIntro');
  const msg = $('resetMsg');
  const campos = [$('resetPassword'), $('resetPasswordConfirm'), $('btnReset')];
  let pronto = false;

  function mostrar(texto, cor) {
    msg.textContent = texto;
    msg.style.color = cor;
  }

  function ativar() {
    if (pronto) return;
    pronto = true;
    intro.textContent = 'Escolhe a tua nova palavra-passe (mínimo 6 caracteres).';
    campos.forEach((el) => { el.disabled = false; });
    mostrar('', '');
    $('resetPassword').focus();
  }

  // Erros que o Supabase devolve no URL (link expirado ou já usado)
  const paramsHash = new URLSearchParams(window.location.hash.slice(1));
  const paramsQuery = new URLSearchParams(window.location.search);
  const erroLink = paramsHash.get('error_description') || paramsQuery.get('error_description');
  if (erroLink) {
    intro.textContent = 'Este link expirou ou já foi usado.';
    mostrar('Volta ao login e pede outro em «Esqueci-me da palavra-passe».', '#f87171');
  }

  supabaseClient.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY' || (sessao && evento === 'SIGNED_IN')) ativar();
  });

  // Se o evento já tiver passado, ou se a pessoa já tem sessão iniciada
  supabaseClient.auth.getSession().then(({ data }) => {
    if (data?.session) { ativar(); return; }
    if (erroLink) return;
    setTimeout(() => {
      if (pronto) return;
      intro.textContent = 'Abre esta página a partir do link que recebeste por email.';
      mostrar('Sem link válido não é possível mudar a palavra-passe.', '#fbbf24');
    }, 2000);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!pronto) return;
    const password = $('resetPassword').value;
    const confirmar = $('resetPasswordConfirm').value;

    if (password.length < 6) { mostrar('A palavra-passe deve ter pelo menos 6 caracteres.', '#f87171'); return; }
    if (password !== confirmar) { mostrar('As palavras-passe não coincidem.', '#f87171'); return; }

    $('btnReset').disabled = true;
    mostrar('A guardar...', 'rgba(255,255,255,0.60)');
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) {
      $('btnReset').disabled = false;
      const igual = /different from the old|same password/i.test(error.message);
      mostrar(igual ? 'A nova palavra-passe tem de ser diferente da antiga.' : 'Erro: ' + error.message, '#f87171');
      return;
    }

    form.reset();
    campos.forEach((el) => { el.disabled = true; });
    mostrar('Palavra-passe alterada! A entrar...', '#4ade80');
    setTimeout(() => { window.location.href = 'index.html'; }, 1500);
  });
})();

arrancarPagina();
