# auth-service

Serviço Node.js/Express responsável por todos os fluxos de autenticação OAuth2/OIDC e pelo gerenciamento de sessões no MongoDB.

## Responsabilidades

- Iniciar fluxo Authorization Code + PKCE com Keycloak
- Trocar authorization code por tokens JWT
- Criar/validar/renovar/deletar sessões no MongoDB
- Receber backchannel logout do Keycloak
- Expor endpoint de login direto (Resource Owner Password Credentials)

## Stack

| Dependência | Uso |
|---|---|
| `express` | HTTP server |
| `cookie-parser` | Leitura do cookie `platform_session` |
| `openid-client` | Geração de PKCE (code verifier / challenge) |
| `mongodb` | Driver nativo para store de sessões |
| `crypto` (built-in) | Geração de UUID para session ID |

## Variáveis de ambiente

| Variável | Obrigatória | Descrição |
|---|---|---|
| `PORT` | não (padrão `3000`) | Porta de escuta |
| `KEYCLOAK_URL` | sim | URL interna do Keycloak (rede Docker) |
| `KEYCLOAK_PUBLIC_URL` | não | URL pública do Keycloak (usada nos redirects do browser) |
| `KEYCLOAK_REALM` | sim | Nome do realm (`platform`) |
| `CLIENT_ID` | sim | Client ID no Keycloak (`kong-client`) |
| `CLIENT_SECRET` | sim | Client secret do Keycloak |
| `REDIRECT_URI` | sim | URI de callback (`http://localhost:8000/auth/callback`) |
| `SESSION_TTL_MS` | não (padrão `1200000`) | TTL da sessão em ms (20 min) |
| `MONGO_URL` | não | Connection string MongoDB |

## Endpoints

### `GET /auth/login`

Inicia o fluxo Authorization Code + PKCE.

**Query params:**
- `redirect` — path de destino após autenticação (padrão `/`)
- `idp_hint` — alias do identity provider para skip da tela de seleção (ex: `google`)

**Fluxo:**
1. Gera `codeVerifier`, `codeChallenge` (S256) e `state`
2. Armazena `{ codeVerifier, redirect }` em memória com TTL de 5 minutos
3. Redireciona para `/realms/{realm}/protocol/openid-connect/auth` do Keycloak

---

### `GET /auth/callback`

Recebe o retorno do Keycloak após autenticação.

**Query params:** `code`, `state`, `session_state` (fornecidos pelo Keycloak)

**Fluxo:**
1. Valida `state` e recupera `codeVerifier` da memória
2. Faz `POST /token` no Keycloak com `code + code_verifier`
3. Decodifica `id_token` para extrair claims (`sub`, `name`, `email`, `session_state`)
4. Insere documento de sessão no MongoDB com TTL
5. Seta cookie `platform_session=<UUID>` (HttpOnly, SameSite=Lax)
6. Redireciona para `redirect` original

---

### `GET /auth/check`

Valida uma sessão existente. Chamado pelo plugin Kong a cada requisição.

**Headers esperados:**
- `Cookie: platform_session=<UUID>` (forwarded pelo Kong)
- `X-Renew-Session: true` — se presente, renova o TTL da sessão

**Respostas:**

| Status | Body | Significado |
|---|---|---|
| `200` | `{ userId, name, email }` | Sessão válida |
| `401` | `{ error: "no_session" }` | Cookie ausente |
| `401` | `{ error: "session_not_found" }` | Sessão não existe no MongoDB |
| `401` | `{ error: "session_expired" }` | Sessão expirada (race com TTL index) |

---

### `POST /auth/logout`

Encerra a sessão do usuário.

**Fluxo:**
1. Lê `platform_session` do cookie
2. Busca `id_token` da sessão no MongoDB
3. Deleta a sessão do MongoDB
4. Limpa o cookie
5. Retorna `{ ok: true, redirectUrl }` com URL de logout do Keycloak (para o browser redirecionar)

**Resposta:**
```json
{
  "ok": true,
  "redirectUrl": "http://localhost:8080/realms/platform/protocol/openid-connect/logout?..."
}
```

---

### `POST /auth/login-direct`

Login sem redirect de browser (Resource Owner Password Credentials). Útil para testes e clientes não-browser.

**Body (JSON):**
```json
{ "username": "user@example.com", "password": "senha" }
```

**Fluxo:**
1. Faz `POST /token` no Keycloak com `grant_type=password`
2. Cria sessão no MongoDB identicamente ao fluxo OIDC
3. Seta cookie `platform_session`

**Resposta:**
```json
{ "ok": true, "name": "Nome do Usuário", "email": "user@example.com" }
```

---

### `POST /auth/backchannel-logout`

Recebe notificações de revogação de sessão do Keycloak.

**Body (form-urlencoded):** `logout_token=<JWT>`

**Fluxo:**
1. Decodifica payload do JWT (sem verificação de assinatura em dev)
2. Extrai `sid` (Keycloak session ID) e `sub` (user ID)
3. `deleteMany` no MongoDB por `keycloakSid=sid` ou `userId=sub`
4. Retorna HTTP 200 para confirmar recebimento ao Keycloak

---

## Schema de sessão (MongoDB)

```json
{
  "_id": "<UUID>",
  "userId": "<keycloak sub>",
  "keycloakSid": "<session_state>",
  "name": "Nome Sobrenome",
  "email": "user@example.com",
  "idToken": "<JWT string>",
  "expiresAt": "2026-01-01T00:00:00.000Z"
}
```

**Índices:**
- `expiresAt` com `expireAfterSeconds: 0` — TTL automático (MongoDB remove automaticamente)
- `keycloakSid` — lookup rápido para backchannel logout

## Segurança

| Aspecto | Implementação |
|---|---|
| PKCE | S256 obrigatório, `state` expira em 5 min e é deletado após uso |
| Cookie | `HttpOnly`, `SameSite=Lax` — inacessível ao JavaScript |
| Token exposure | Tokens JWT nunca saem do servidor — browser recebe apenas UUID |
| State storage | In-memory, não persiste restarts (aceitável em dev) |

## Executar localmente (sem Docker)

```bash
cd auth-service
npm install
KEYCLOAK_URL=http://localhost:8080 \
KEYCLOAK_REALM=platform \
CLIENT_ID=kong-client \
CLIENT_SECRET=kong-client-secret \
REDIRECT_URI=http://localhost:3000/auth/callback \
MONGO_URL=mongodb://localhost:27017/platform-sessions \
node src/index.js
```
