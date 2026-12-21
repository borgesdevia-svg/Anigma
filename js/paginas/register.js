// register.js — criar conta (email/palavra-passe ou Google).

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
    document.getElementById('registerMsg').dataset.tipo = 'erro';
    if (error.message.includes('provider is not enabled')) {
      document.getElementById('registerMsg').textContent = 'O Login com Google não está ativado no teu Supabase Dashboard. Ativa-o em Authentication > Providers.';
    } else {
      document.getElementById('registerMsg').textContent = 'Erro ao autenticar com Google: ' + error.message;
    }
  }
}

document.getElementById('registerForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  const username = document.getElementById('regUsername').value.trim();
  const email    = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const confirm  = document.getElementById('regPasswordConfirm').value;
  const msg      = document.getElementById('registerMsg');

  if (username.length < 3) {
    return showError('O username deve ter pelo menos 3 caracteres.');
  }

  if (!/^[A-Za-z0-9_.-]{3,20}$/.test(username)) {
    return showError('O username só pode ter letras, números, "_", "." e "-" (3 a 20 caracteres).');
  }

  if (password !== confirm) {
    return showError('As palavras-passe não coincidem.');
  }

  if (password.length < 6) {
    return showError('A password deve ter pelo menos 6 caracteres.');
  }

  msg.textContent = 'A verificar username...';
  msg.dataset.tipo = 'info';

  // 🔎 Verificar se username já existe
  const { data: existingUser } = await supabaseClient
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();

  if (existingUser) {
    return showError('Este nome de utilizador já está em uso.');
  }

  msg.textContent = 'A criar conta...';

  // Envia o username nos metadados para o Trigger do Supabase capturar e criar o perfil
  const { error } = await supabaseClient.auth.signUp({ email, password, options: {
      data: {
        username: username
      }
    }
  });

  if (error) {
    return showError(error.message);
  }

  msg.textContent = 'Conta criada com sucesso! A redirecionar para o login...';
  msg.dataset.tipo = 'ok';

  setTimeout(() => {
    window.location.href = 'login.html';
  }, 1500);
});

function showError(text) {
  const msg = document.getElementById('registerMsg');
  msg.textContent = text;
  msg.dataset.tipo = 'erro';
}

document.getElementById('regUsername').addEventListener('blur', async function () {
  const username = this.value.trim();
  const msg = document.getElementById('registerMsg');

  if (username.length < 3) return;

  const { data } = await supabaseClient
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();

  if (data) {
    msg.textContent = 'Nome de utilizador indisponível.';
    msg.dataset.tipo = 'erro';
  } else {
    msg.textContent = 'Nome de utilizador disponível!';
    msg.dataset.tipo = 'ok';
  }
});

document.getElementById('googleAuthBtn').addEventListener('click', handleGoogleAuth);