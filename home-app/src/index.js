const express = require('express');
const app = express();
const PORT = process.env.PORT || 4000;

const pages = {
  home: {
    title: 'Bem-vindo à Plataforma',
    body: 'Esta é a página inicial. Navegue pelo menu para explorar outras seções.',
  },
  dashboard: {
    title: 'Dashboard',
    body: 'Aqui ficam métricas, gráficos e relatórios da plataforma.',
  },
  profile: {
    title: 'Perfil',
    body: 'Gerencie suas informações pessoais e preferências de conta.',
  },
  settings: {
    title: 'Configurações',
    body: 'Ajuste as configurações gerais da plataforma.',
  },
};

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Platform</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, -apple-system, sans-serif; background: #f4f6f9; min-height: 100vh; color: #1a1a2e; }

    header {
      background: #1a1a2e;
      color: white;
      padding: 0 2rem;
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 10;
      box-shadow: 0 2px 8px rgba(0,0,0,.3);
    }
    .logo { font-size: 1.1rem; font-weight: 600; letter-spacing: .5px; }

    nav { display: flex; gap: .25rem; align-items: center; }
    nav button {
      background: none;
      border: none;
      color: #9ca3c8;
      padding: .4rem .8rem;
      border-radius: 4px;
      cursor: pointer;
      font-size: .875rem;
      transition: all .15s;
    }
    nav button:hover, nav button.active { color: white; background: rgba(255,255,255,.1); }
    nav .divider { width: 1px; height: 20px; background: rgba(255,255,255,.15); margin: 0 .25rem; }
    nav button.logout { color: #f87171; }
    nav button.logout:hover { background: rgba(248,113,113,.15); }

    main { max-width: 900px; margin: 2rem auto; padding: 0 1.5rem; }

    .card {
      background: white;
      border-radius: 10px;
      padding: 1.75rem;
      margin-bottom: 1.25rem;
      box-shadow: 0 1px 4px rgba(0,0,0,.07);
      border: 1px solid #e5e7eb;
    }
    .card h1 { font-size: 1.5rem; margin-bottom: .5rem; }
    .card p { color: #6b7280; line-height: 1.6; }

    .status-bar {
      display: flex;
      align-items: center;
      gap: 1rem;
      font-size: .85rem;
    }
    .user-badge {
      display: inline-flex;
      align-items: center;
      gap: .4rem;
      background: #eff6ff;
      color: #1d4ed8;
      padding: .3rem .75rem;
      border-radius: 20px;
      font-weight: 500;
    }
    .dot {
      width: 8px; height: 8px;
      border-radius: 50%;
      background: #22c55e;
      display: inline-block;
    }
    .timer { color: #9ca3af; margin-left: auto; }

    #modal {
      display: none;
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,.55);
      z-index: 100;
      align-items: center;
      justify-content: center;
      backdrop-filter: blur(2px);
    }
    #modal.show { display: flex; }
    .modal-box {
      background: white;
      padding: 2rem;
      border-radius: 12px;
      text-align: center;
      max-width: 380px;
      width: 90%;
      box-shadow: 0 20px 60px rgba(0,0,0,.2);
    }
    .modal-box .icon { font-size: 2.5rem; margin-bottom: 1rem; }
    .modal-box h2 { margin-bottom: .5rem; }
    .modal-box p { color: #6b7280; margin-bottom: 1rem; font-size: .95rem; }
    .modal-input {
      width: 100%;
      padding: .65rem .875rem;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      font-size: .95rem;
      margin-bottom: .625rem;
      outline: none;
      transition: border-color .15s;
    }
    .modal-input:focus { border-color: #1a1a2e; }
    .modal-error {
      display: none;
      color: #ef4444;
      font-size: .85rem;
      margin-bottom: .75rem;
      text-align: left;
    }
    .btn {
      background: #1a1a2e;
      color: white;
      border: none;
      padding: .75rem 1.75rem;
      border-radius: 8px;
      cursor: pointer;
      font-size: .95rem;
      font-weight: 500;
      width: 100%;
      transition: background .15s;
    }
    .btn:hover:not(:disabled) { background: #2d2d4e; }
    .btn:disabled { opacity: .6; cursor: default; }

    .btn-divider {
      display: flex; align-items: center; gap: .75rem;
      margin: .75rem 0; color: #9ca3af; font-size: .8rem;
    }
    .btn-divider::before, .btn-divider::after {
      content: ''; flex: 1; height: 1px; background: #e5e7eb;
    }
    .btn-google {
      background: white; color: #374151; border: 1px solid #d1d5db;
      padding: .75rem 1.75rem; border-radius: 8px; cursor: pointer;
      font-size: .95rem; font-weight: 500; width: 100%;
      display: flex; align-items: center; justify-content: center; gap: .5rem;
      transition: background .15s, border-color .15s;
    }
    .btn-google:hover { background: #f9fafb; border-color: #9ca3af; }

    .fade { animation: fade .2s ease; }
    @keyframes fade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
  </style>
</head>
<body>
  <header>
    <span class="logo">Platform</span>
    <nav>
      <button onclick="navigate('home')" data-page="home">Home</button>
      <button onclick="navigate('dashboard')" data-page="dashboard">Dashboard</button>
      <button onclick="navigate('profile')" data-page="profile">Perfil</button>
      <button onclick="navigate('settings')" data-page="settings">Configurações</button>
      <div class="divider"></div>
      <button class="logout" onclick="logout()">Sair</button>
    </nav>
  </header>

  <main>
    <div class="card fade" id="page-card">
      <h1 id="page-title">Carregando...</h1>
      <p id="page-body"></p>
    </div>

    <div class="card">
      <div class="status-bar">
        <span><span class="dot"></span></span>
        <span>Sessão ativa:</span>
        <span class="user-badge" id="user-name">...</span>
        <span class="timer" id="last-check"></span>
      </div>
    </div>
  </main>

  <div id="modal">
    <div class="modal-box">
      <div class="icon">⏱️</div>
      <h2>Sessão expirada</h2>
      <p>Entre novamente para continuar de onde parou.</p>
      <div id="login-error" class="modal-error"></div>
      <input id="modal-user" class="modal-input" type="text" placeholder="Usuário" autocomplete="username">
      <input id="modal-pass" class="modal-input" type="password" placeholder="Senha" autocomplete="current-password">
      <button id="modal-btn" class="btn" onclick="modalLogin()">Entrar</button>
      <div class="btn-divider">ou</div>
      <button class="btn-google" onclick="loginWithGoogle()">
        <svg width="18" height="18" viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg">
          <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z" fill="#4285F4"/>
          <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" fill="#34A853"/>
          <path d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
          <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
        </svg>
        Entrar com Google
      </button>
    </div>
  </div>

  <script>
    const pages = ${JSON.stringify(pages)};
    let currentPage = 'home';
    let sessionCheckInterval;

    function setActivePage(page) {
      document.querySelectorAll('nav button[data-page]').forEach(b => {
        b.classList.toggle('active', b.dataset.page === page);
      });
    }

    function navigate(page) {
      const p = pages[page] || pages.home;
      currentPage = page;

      const card = document.getElementById('page-card');
      card.classList.remove('fade');
      void card.offsetWidth;
      card.classList.add('fade');

      document.getElementById('page-title').textContent = p.title;
      document.getElementById('page-body').textContent = p.body;
      setActivePage(page);

      // Trigger a request through Kong to renew session via session-auth plugin
      fetch('/', { method: 'GET' }).catch(() => {});
    }

    function showModal() {
      clearInterval(sessionCheckInterval);
      document.getElementById('modal').classList.add('show');
      setTimeout(() => document.getElementById('modal-user').focus(), 100);
    }

    async function modalLogin() {
      const username = document.getElementById('modal-user').value.trim();
      const password = document.getElementById('modal-pass').value;
      const btn = document.getElementById('modal-btn');
      const err = document.getElementById('login-error');

      if (!username || !password) {
        err.textContent = 'Preencha usuário e senha.';
        err.style.display = 'block';
        return;
      }

      btn.disabled = true;
      btn.textContent = 'Entrando...';
      err.style.display = 'none';

      try {
        const res = await fetch('/auth/login-direct', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password }),
        });

        if (res.ok) {
          const data = await res.json();
          document.getElementById('user-name').textContent = data.name || data.email;
          document.getElementById('modal').classList.remove('show');
          document.getElementById('modal-pass').value = '';
          document.getElementById('modal-user').value = '';
          sessionCheckInterval = setInterval(checkSession, 10_000);
        } else {
          err.textContent = 'Usuário ou senha inválidos.';
          err.style.display = 'block';
          document.getElementById('modal-pass').value = '';
          document.getElementById('modal-pass').focus();
        }
      } catch {
        err.textContent = 'Erro de conexão. Tente novamente.';
        err.style.display = 'block';
      } finally {
        btn.disabled = false;
        btn.textContent = 'Entrar';
      }
    }

    function loginWithGoogle() {
      const redirect = window.location.pathname + window.location.search;
      window.location.href = '/auth/login?idp_hint=google&redirect=' + encodeURIComponent(redirect);
    }

    async function logout() {
      const res = await fetch('/auth/logout', { method: 'POST' }).catch(() => {});
      const data = res ? await res.json().catch(() => {}) : null;
      window.location.href = data?.redirectUrl || '/auth/login';
    }

    async function checkSession() {
      try {
        const res = await fetch('/auth/check');
        if (!res.ok) {
          showModal();
          return;
        }
        document.getElementById('last-check').textContent =
          'Verificado às ' + new Date().toLocaleTimeString('pt-BR');
      } catch {
        showModal();
      }
    }

    async function loadUser() {
      try {
        const res = await fetch('/auth/check');
        if (!res.ok) { showModal(); return; }
        const data = await res.json();
        document.getElementById('user-name').textContent = data.name || data.email || data.userId;
      } catch {
        showModal();
      }
    }

    // Init
    loadUser();
    navigate('home');
    sessionCheckInterval = setInterval(checkSession, 10_000);
  </script>
</body>
</html>`;

app.get('/', (_req, res) => {
  res.send(html);
});

app.listen(PORT, () => console.log(`Home app listening on :${PORT}`));
