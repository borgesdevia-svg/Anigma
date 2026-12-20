// login.js — entrar com email/palavra-passe ou Google, recuperar a palavra-passe e
// reenviar o email de confirmação.

import { supabaseClient } from '../core/supabase.js';
import { arrancarPagina } from './comum.js';

arrancarPagina();

async function handleGoogleAuth() {
  const { error } = await supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin + '/index.html'
    }
  });
  if (error) {
    if (error.message.includes('provider is not enabled')) {
      document.getElementById('loginMsg').textContent = 'O Login com Google não está ativado no teu Supabase Dashboard. Ativa-o em Authentication > Providers.';
    } else {
      document.getElementById('loginMsg').textContent = 'Erro ao autenticar com Google: ' + error.message;
    }
  }
}

document.getElementById('loginForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  const email    = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const msg      = document.getElementById('loginMsg');

  if (!email || !password) {
    msg.textContent = 'Preenche todos os campos.';
    msg.style.color = '#f87171';
    return;
  }

  msg.textContent = 'A entrar...';
  msg.style.color = 'rgba(255,255,255,0.60)';

  const { error } = await supabaseClient.auth.signInWithPassword({
    email: email,
    password: password,
  });

  if (error) {
    if (error.message.includes('Invalid login credentials')) {
      msg.textContent = 'Email ou password incorretos.';
    } else if (error.message.includes('Email not confirmed')) {
      msg.textContent = 'Confirma o teu email antes de fazer login.';
      msg.style.color = '#f87171';
      mostrarReenviarConfirmacao(email);
      return;
    } else {
      msg.textContent = 'Erro: ' + error.message;
    }
    msg.style.color = '#f87171';
    return;
  }

  // Login com sucesso
  msg.textContent = 'Login feito com sucesso!';
  msg.style.color = '#4ade80';

  // Redireciona para a página de perfil (configurações) após login bem-sucedido
  // (antes ia para index.html — muda para onde o utilizador espera)
  setTimeout(function () {
    window.location.href = 'index.html';
  }, 800);
});

document.getElementById('googleAuthBtn').addEventListener('click', handleGoogleAuth);

// ── Recuperar palavra-passe ─────────────────────────────────
// O link do email abre reset.html (tem de estar nos Redirect URLs do Auth, ver LEIA-ME).
const urlDaPagina = (pagina) => new URL(pagina, window.location.href).href;

document.getElementById('btnEsqueci').addEventListener('click', async function () {
  const msg = document.getElementById('loginMsg');
  const email = document.getElementById('loginEmail').value.trim();
  if (!email || !document.getElementById('loginEmail').checkValidity()) {
    msg.textContent = 'Escreve o teu email acima e carrega outra vez em «Esqueci-me da palavra-passe».';
    msg.style.color = '#fbbf24';
    document.getElementById('loginEmail').focus();
    return;
  }

  this.disabled = true;
  msg.textContent = 'A enviar...';
  msg.style.color = 'rgba(255,255,255,0.60)';
  const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
    redirectTo: urlDaPagina('reset.html'),
  });
  this.disabled = false;

  if (error && /rate limit|too many|seconds/i.test(error.message)) {
    msg.textContent = 'Pediste há pouco. Espera um minuto e tenta outra vez.';
    msg.style.color = '#f87171';
    return;
  }
  if (error) console.warn('[login] resetPasswordForEmail:', error.message);
  // Mensagem igual exista ou não a conta (não revela que emails estão registados)
  msg.textContent = 'Se existir uma conta com este email, enviámos um link para definires uma nova palavra-passe.';
  msg.style.color = '#4ade80';
});

// ── Reenviar o email de confirmação ─────────────────────────
function mostrarReenviarConfirmacao(email) {
  const msg = document.getElementById('loginMsg');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-link';
  btn.textContent = 'Reenviar email de confirmação';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'A enviar...';
    const { error } = await supabaseClient.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: urlDaPagina('login.html') },
    });
    if (error && /rate limit|too many|seconds/i.test(error.message)) {
      btn.textContent = 'Espera um minuto e tenta outra vez';
      setTimeout(() => { btn.disabled = false; btn.textContent = 'Reenviar email de confirmação'; }, 60000);
      return;
    }
    if (error) console.warn('[login] resend:', error.message);
    btn.textContent = 'Email reenviado. Vê também a pasta de spam.';
  });
  msg.appendChild(btn);
}