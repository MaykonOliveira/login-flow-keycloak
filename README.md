# Platform Auth

Plataforma de autenticação baseada em sessão usando Keycloak como IdP, Kong como API Gateway e um Auth Service intermediário. O browser nunca vê tokens JWT — apenas um cookie de sessão opaco (`platform_session`).

## Componentes

| Serviço | Tecnologia | Porta | Papel |
|---|---|---|---|
| `kong` | Kong Gateway + Lua | 8000 | Proxy reverso, plugin de autenticação |
| `auth-service` | Node.js / Express | 3000 | Fluxos OAuth2/OIDC, gestão de sessão |
| `keycloak` | Keycloak 26.2 | 8080 | Identity Provider |
| `postgres` | PostgreSQL 16 | 5432 | Persistência do Keycloak |
| `mongodb` | MongoDB 7 | 27017 | Store de sessões |
| `home-app` | Node.js | 4000 | Aplicação protegida |

Todos na rede Docker `platform-net` (bridge).

## Início rápido

```bash
docker compose up --build
```

Aguardar Keycloak subir (~60s) e acessar:

| URL | O quê |
|---|---|
| `http://localhost:8000` | Aplicação (entra pelo Kong) |
| `http://localhost:8080/admin` | Console admin Keycloak (`admin` / `admin`) |
| `http://localhost:8001` | Kong Admin API |

## Fluxo resumido

```
Browser → Kong :8000
  ├── /auth/*  → auth-service :3000  (sem autenticação)
  └── /        → session-auth plugin
                   ├── cookie válido → home-app :4000
                   └── sem cookie    → 302 /auth/login
```

1. Usuário acessa `/` sem sessão → Kong redireciona para `/auth/login`
2. `auth-service` gera PKCE e redireciona para Keycloak
3. Keycloak autentica (senha ou Google SSO) e retorna code
4. `auth-service` troca code por tokens, salva sessão no MongoDB, seta cookie
5. Kong valida cookie em cada requisição via `GET /auth/check`

## Estrutura

```
.
├── auth-service/          # Node.js — OAuth2/OIDC + sessões
├── home-app/              # Node.js — aplicação protegida
├── kong/                  # Kong Gateway + plugin Lua session-auth
├── keycloak/              # Realm export + tema Trillia
├── docker-compose.yml
└── ARCHITECTURE.md        # Diagramas e decisões arquiteturais
```

## Variáveis de ambiente relevantes

Definidas no `docker-compose.yml`. Para desenvolvimento local com valores diferentes, crie um `.env` na raiz e use `env_file` no compose.

| Variável | Padrão | Serviço |
|---|---|---|
| `KEYCLOAK_ADMIN` | `admin` | keycloak |
| `KEYCLOAK_ADMIN_PASSWORD` | `admin` | keycloak |
| `SESSION_TTL_MS` | `1200000` (20 min) | auth-service |
| `MONGO_URL` | `mongodb://mongodb:27017/platform-sessions` | auth-service |
| `CLIENT_SECRET` | `kong-client-secret` | auth-service |

## Limitações (ambiente dev)

- Keycloak em modo `start-dev` — não usar em produção
- Backchannel logout não verifica assinatura do JWT
- Credenciais em texto plano no `docker-compose.yml`
- Cookie sem flag `Secure` (requer HTTPS em produção)

## Documentação por serviço

- [`auth-service/README.md`](auth-service/README.md)
- [`home-app/README.md`](home-app/README.md)
- [`kong/README.md`](kong/README.md)
- [`keycloak/README.md`](keycloak/README.md)
- [`ARCHITECTURE.md`](ARCHITECTURE.md) — diagramas de sequência completos
