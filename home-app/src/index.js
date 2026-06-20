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

    async function logout() {
      await fetch('/auth/logout', { method: 'POST' }).catch(() => {});
      window.location.href = '/auth/login';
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
