# Design Arquitetural — Platform Auth

## Visão Geral

Plataforma de autenticação baseada em sessão usando Keycloak como IdP, Kong como API Gateway e um Auth Service intermediário que gerencia sessões no MongoDB. O usuário final nunca lida diretamente com tokens JWT — apenas com um cookie de sessão opaco.

---

## Componentes

| Serviço       | Tecnologia              | Porta  | Responsabilidade                              |
|---------------|-------------------------|--------|-----------------------------------------------|
| `kong`        | Kong Gateway + Lua      | 8000   | Proxy reverso, autenticação via plugin custom |
| `auth-service`| Node.js / Express       | 3000   | Fluxos OAuth2/OIDC, gestão de sessão          |
| `keycloak`    | Keycloak 26.2           | 8080   | Identity Provider (OIDC/OAuth2)               |
| `postgres`    | PostgreSQL 16           | 5432   | Persistência do Keycloak                      |
| `mongodb`     | MongoDB 7               | 27017  | Store de sessões da plataforma                |
| `home-app`    | Node.js                 | 4000   | Aplicação protegida (recurso)                 |

Todos na rede Docker `platform-net` (bridge).

---

## Diagrama de Componentes

```mermaid
graph TD
    Browser -->|HTTP| Kong["Kong Gateway<br/>:8000"]

    Kong -->|"/auth/* bypass"| AuthSvc["auth-service<br/>:3000"]
    Kong -->|"/ session-auth plugin"| HomeApp["home-app<br/>:4000"]
    Kong -.->|GET /auth/check| AuthSvc

    AuthSvc -->|OIDC/OAuth2| Keycloak["Keycloak<br/>:8080"]
    AuthSvc -->|read/write sessions| MongoDB[("MongoDB<br/>:27017")]

    Keycloak -->|persistence| Postgres[("PostgreSQL<br/>:5432")]
    Keycloak -.->|backchannel logout| AuthSvc
```

---

## Fluxo de Autenticação — Authorization Code + PKCE

```mermaid
sequenceDiagram
    actor Browser
    participant Kong
    participant AuthSvc as auth-service
    participant KC as Keycloak
    participant DB as MongoDB

    Browser->>Kong: GET /
    Kong->>Kong: session-auth: sem cookie
    Kong-->>Browser: 302 /auth/login?redirect=/

    Browser->>AuthSvc: GET /auth/login
    AuthSvc->>AuthSvc: gera PKCE state+verifier
    AuthSvc-->>Browser: 302 Keycloak /auth?code_challenge=...

    Browser->>KC: GET /realms/platform/.../auth
    KC-->>Browser: login form / Google SSO
    Browser->>KC: credenciais
    KC-->>Browser: 302 /auth/callback?code=...

    Browser->>AuthSvc: GET /auth/callback?code=...
    AuthSvc->>KC: POST /token (code + verifier)
    KC-->>AuthSvc: tokens JWT
    AuthSvc->>DB: insertOne(session)
    AuthSvc-->>Browser: Set-Cookie: platform_session=UUID + 302 /

    Browser->>Kong: GET / (com cookie)
    Kong->>AuthSvc: GET /auth/check + X-Renew-Session: true
    AuthSvc->>DB: findOne(sessionId)
    DB-->>AuthSvc: session valida
    AuthSvc-->>Kong: 200 {userId, name, email}
    Kong-->>Browser: home-app response
```

---

## Fluxo Alternativo — Direct Access Grant

Endpoint `POST /auth/login-direct` aceita `username/password` e troca pelo Keycloak via Resource Owner Password Credentials (grant_type=password). Cria sessão idêntica. Usado para clientes não-browser ou testes.

---

## Fluxo de Logout

### Logout Iniciado pelo Usuário

```mermaid
sequenceDiagram
    actor Browser
    participant AuthSvc as auth-service
    participant DB as MongoDB

    Browser->>AuthSvc: POST /auth/logout (cookie)
    AuthSvc->>DB: deleteOne(sessionId)
    AuthSvc-->>Browser: clearCookie platform_session + 200
```

### Backchannel Logout (Keycloak → Platform)

```mermaid
sequenceDiagram
    participant KC as Keycloak
    participant AuthSvc as auth-service
    participant DB as MongoDB

    KC->>AuthSvc: POST /auth/backchannel-logout (logout_token JWT)
    AuthSvc->>AuthSvc: decode JWT claims (sid, sub)
    AuthSvc->>DB: deleteMany keycloakSid=sid ou userId=sub
    AuthSvc-->>KC: HTTP 200
```

---

## Gestão de Sessão

### Schema MongoDB (`sessions` collection)

```json
{
  "_id": "<UUID>",
  "userId": "<keycloak sub>",
  "keycloakSid": "<session_state>",
  "name": "string",
  "email": "string",
  "expiresAt": "ISODate"
}
```

### Índices
- `expiresAt` com `expireAfterSeconds: 0` — TTL automático pelo MongoDB
- `keycloakSid` — lookup rápido para backchannel logout

### Renovação de TTL
O plugin Kong envia `X-Renew-Session: true` em cada requisição de navegação. O auth-service atualiza `expiresAt` = agora + `SESSION_TTL_MS` (padrão: 20 min).

---

## Plugin Kong — `session-auth` (Lua)

Aplicado apenas na rota `home-service` (rota `/`). Rotas `/auth/*` ficam sem plugin (bypass).

**Lógica:**
1. Verifica cookie `platform_session` presente na requisição
2. Faz `GET /auth/check` com o cookie original + header `X-Renew-Session: true`
3. `200` → deixa passar para o upstream
4. Qualquer outro status → `302` para `/auth/login?redirect=<path original>`
5. Serviço inacessível → `502`

---

## Keycloak — Realm `platform`

### Client `kong-client`
| Configuração               | Valor                                    |
|----------------------------|------------------------------------------|
| Flow habilitado            | Standard (Authorization Code)            |
| Direct Access Grants       | Habilitado                               |
| PKCE                       | S256 obrigatório                         |
| Redirect URI               | `http://localhost:8000/auth/callback`    |
| Backchannel Logout URL     | `http://auth-service:3000/auth/backchannel-logout` |

### Identity Provider — Google
- Fluxo customizado `google-existing-users-only`: bloqueia auto-provisionamento
- Apenas usuários pré-cadastrados no realm conseguem fazer login via Google
- `trustEmail: true` — email do Google linkado ao user existente por email

### Token Lifetimes
| Parâmetro              | Valor   |
|------------------------|---------|
| `accessTokenLifespan`  | 1200s   |
| `ssoSessionIdleTimeout`| 1200s   |
| `ssoSessionMaxLifespan`| 36000s  |

---

## Segurança

| Aspecto                     | Implementação                                              |
|-----------------------------|------------------------------------------------------------|
| Cookie                      | `HttpOnly`, `SameSite=Lax`, não exposto ao JavaScript      |
| CSRF                        | PKCE `state` parameter (one-time, expira em 5 min)         |
| Sessão opaca                | JWT nunca chega ao browser — apenas UUID de sessão         |
| Revogação centralizada      | Backchannel logout propaga revogação do Keycloak           |
| TTL index                   | MongoDB remove sessões expiradas automaticamente           |
| Rede interna                | Todos os serviços se comunicam via `platform-net`, sem exposição externa exceto Kong (:8000) e Keycloak (:8080) |

### Limitações (ambiente dev)
- Backchannel logout não verifica assinatura do `logout_token` (JWT decodificado sem validação)
- Credenciais do cliente Keycloak em texto plano no `docker-compose.yml`
- Keycloak rodando em `start-dev` (não produção)

---

## Portas Expostas ao Host

| Porta | Serviço   | Uso                              |
|-------|-----------|----------------------------------|
| 8000  | Kong      | Ponto de entrada da plataforma   |
| 8001  | Kong Admin| API admin do Kong                |
| 8080  | Keycloak  | Console admin + endpoints OIDC   |
