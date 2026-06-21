# kong

Kong Gateway configurado em modo DB-less (declarativo) com um plugin Lua customizado `session-auth` que valida sessões antes de liberar acesso à aplicação.

## Estrutura

```
kong/
├── Dockerfile                      # Kong + instalação do plugin
├── kong.yml                        # Configuração declarativa (serviços e rotas)
└── plugins/
    └── session-auth/
        ├── handler.lua             # Lógica do plugin
        └── schema.lua              # Definição de configuração
```

## Configuração declarativa (`kong.yml`)

### Serviços e rotas

```
kong:8000
├── /auth/login          → auth-service:3000  (sem plugin)
├── /auth/callback       → auth-service:3000  (sem plugin)
├── /auth/check          → auth-service:3000  (sem plugin)
├── /auth/logout         → auth-service:3000  (sem plugin)
├── /auth/login-direct   → auth-service:3000  (sem plugin, POST only)
└── /                    → home-app:4000      [plugin: session-auth]
```

Rotas `/auth/*` são bypass — acessíveis sem sessão. Apenas a rota `/` tem o plugin aplicado.

## Plugin `session-auth`

Plugin Lua customizado. Executado na fase `access` (antes do upstream receber a requisição).

### Lógica (`handler.lua`)

```
1. Verifica se o header Cookie contém "platform_session="
   └── Não → 302 /auth/login?redirect=<path atual>

2. Faz GET http://auth-service:3000/auth/check
     Cookie: <forwarded>
     X-Renew-Session: true
   ├── 200  → libera para home-app
   ├── 4xx  → 302 /auth/login?redirect=<path atual>
   └── erro → 502 {"error":"auth service unavailable"}
```

O header `X-Renew-Session: true` informa ao `auth-service` que deve renovar o TTL da sessão (sliding window).

### Schema (`schema.lua`)

| Campo | Tipo | Padrão | Descrição |
|---|---|---|---|
| `auth_service_url` | string | `http://auth-service:3000` | URL base do auth-service |

Configurar via `kong.yml` se o auth-service estiver em endereço diferente.

### Prioridade

`PRIORITY = 1000` — executa antes de plugins com prioridade menor.

## Variáveis de ambiente

| Variável | Valor | Descrição |
|---|---|---|
| `KONG_DATABASE` | `off` | Modo DB-less (declarativo) |
| `KONG_DECLARATIVE_CONFIG` | `/etc/kong/kong.yml` | Path da config |
| `KONG_PLUGINS` | `bundled,session-auth` | Habilita o plugin customizado |
| `KONG_LOG_LEVEL` | `info` | Nível de log |
| `KONG_PROXY_LISTEN` | `0.0.0.0:8000` | Porta do proxy |
| `KONG_ADMIN_LISTEN` | `0.0.0.0:8001` | Porta da Admin API |

## Portas expostas

| Porta | Uso |
|---|---|
| `8000` | Proxy — ponto de entrada da plataforma |
| `8001` | Admin API (sem autenticação em dev) |

## Verificar configuração via Admin API

```bash
# Listar serviços
curl http://localhost:8001/services

# Listar rotas
curl http://localhost:8001/routes

# Listar plugins ativos
curl http://localhost:8001/plugins
```

## Testar o plugin manualmente

```bash
# Sem cookie — deve redirecionar para login
curl -v http://localhost:8000/

# Com cookie inválido — deve redirecionar para login
curl -v -H "Cookie: platform_session=invalido" http://localhost:8000/
```

## Adicionar o plugin a outra rota

Em `kong.yml`, adicionar `plugins` na rota ou serviço desejado:

```yaml
routes:
  - name: nova-rota
    paths:
      - /api/recurso
    plugins:
      - name: session-auth
        config:
          auth_service_url: http://auth-service:3000
```
