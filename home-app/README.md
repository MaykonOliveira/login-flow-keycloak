# home-app

Aplicação protegida da plataforma. SPA simples renderizada server-side em Node.js/Express. Nunca lida diretamente com autenticação — delega tudo ao Kong e ao `auth-service`.

## Responsabilidades

- Servir a interface principal da plataforma
- Exibir informações do usuário autenticado (obtidas via `/auth/check`)
- Detectar sessão expirada e exibir modal de re-login inline
- Disparar renovação de sessão a cada navegação de página

## Stack

| Dependência | Uso |
|---|---|
| `express` | HTTP server, serve HTML |

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `4000` | Porta de escuta |

## Como funciona

O `home-app` serve uma única rota `GET /` que retorna um HTML completo com JavaScript inline. Todo o comportamento de autenticação é client-side:

### Inicialização

```
loadUser()     → GET /auth/check   (via Kong)
navigate('home')
setInterval(checkSession, 10_000)  → polling a cada 10s
```

### Verificação de sessão

A cada 10 segundos o JS faz `GET /auth/check`. Se a resposta não for `200`, exibe modal de sessão expirada.

### Renovação de TTL

Cada chamada de `navigate(page)` dispara um `fetch('/')` — que passa pelo plugin Kong `session-auth` com header `X-Renew-Session: true` — renovando o TTL da sessão no MongoDB.

### Modal de re-login

Quando a sessão expira, um modal sobrepõe a tela sem redirecionar o usuário. Duas opções:

1. **Login direto** — `POST /auth/login-direct` com usuário/senha → seta novo cookie sem reload de página
2. **Login com Google** — redireciona para `/auth/login?idp_hint=google`

### Logout

`POST /auth/logout` → recebe `{ redirectUrl }` → redireciona para Keycloak logout (que por sua vez redireciona para `/auth/login`).

## Páginas disponíveis

| Página | Título |
|---|---|
| `home` | Bem-vindo à Plataforma |
| `dashboard` | Dashboard |
| `profile` | Perfil |
| `settings` | Configurações |

Navegação client-side — não há rotas separadas no servidor. O servidor só tem `GET /`.

## Executar localmente (sem Docker)

```bash
cd home-app
npm install
PORT=4000 node src/index.js
```

> Rodando isolado, o app não consegue validar sessões (sem Kong e auth-service). Para testar o fluxo completo, use `docker compose up`.
