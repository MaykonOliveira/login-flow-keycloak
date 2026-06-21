# keycloak

Configuração do Keycloak 26.2 para a plataforma: realm `platform`, client `kong-client`, Google SSO, tema customizado Trillia e importação automática via `--import-realm`.

## Estrutura

```
keycloak/
├── realm-export.json              # Realm completo — importado na inicialização
└── themes/
    └── trillia/
        └── login/
            ├── login.ftl          # Template da tela de login
            ├── theme.properties   # Herança do tema base
            ├── messages/
            │   ├── messages_en.properties
            │   └── messages_pt_BR.properties
            └── resources/
                ├── css/trillia-login.css
                └── img/logo.svg
```

## Importação automática

O `docker-compose.yml` monta `./keycloak` em `/opt/keycloak/data/import` e inicia Keycloak com `--import-realm`. Na primeira execução, o realm `platform` é criado automaticamente com todos os usuários, clients e flows configurados.

> Se o realm já existir (banco persistido), a importação é ignorada.

## Realm `platform`

### Configurações gerais

| Parâmetro | Valor |
|---|---|
| Tema de login | `trillia` |
| Internacionalização | habilitada |
| Idiomas suportados | `pt-BR`, `en` |
| Idioma padrão | `pt-BR` |

### Token lifetimes

| Parâmetro | Valor |
|---|---|
| `accessTokenLifespan` | 1200s (20 min) |
| `ssoSessionIdleTimeout` | 1200s (20 min) |
| `ssoSessionMaxLifespan` | 36000s (10 horas) |

## Client `kong-client`

| Configuração | Valor |
|---|---|
| Client ID | `kong-client` |
| Client Secret | `kong-client-secret` |
| Tipo | Confidencial (não público) |
| Standard Flow | habilitado (Authorization Code) |
| Direct Access Grants | habilitado (Resource Owner Password) |
| Implicit Flow | desabilitado |
| PKCE | S256 obrigatório |
| Redirect URI | `http://localhost:8000/auth/callback` |
| Web Origin | `http://localhost:8000` |
| Backchannel Logout URL | `http://auth-service:3000/auth/backchannel-logout` |
| Post Logout Redirect | `http://localhost:8000/auth/login` |
| Scopes padrão | `openid`, `profile`, `email` |

## Usuários pré-cadastrados

| Username | Email | Senha | Observação |
|---|---|---|---|
| `testuser` | `test@platform.local` | `password123` | Usuário de teste |
| `moliveira` | `moliveira.anschau@gmail.com` | — | Login via Google SSO |

## Google SSO

### Identity Provider

| Configuração | Valor |
|---|---|
| Alias | `google` |
| Provider ID | `google` |
| Trust Email | `true` — email do Google linkado ao usuário existente |
| Store Token | `false` |
| First Broker Login Flow | `google-existing-users-only` |

### Fluxo `google-existing-users-only`

Bloqueia auto-provisionamento. Apenas usuários **pré-cadastrados** no realm conseguem fazer login via Google:

1. `idp-detect-existing-broker-user` (REQUIRED) — verifica se existe usuário com o email do Google
2. `idp-auto-link` (REQUIRED) — vincula a conta Google ao usuário existente

Usuários sem cadastro prévio recebem erro de autenticação.

### Mappers

| Mapper | Claim Google | Atributo Keycloak |
|---|---|---|
| `google-email-mapper` | `email` | `email` |
| `google-name-mapper` | `name` | `name` |

> Para adicionar novos usuários Google: criar o usuário no Keycloak com o mesmo email da conta Google.

## Tema Trillia

Tema de login customizado com layout split-panel (marca à esquerda, formulário à direita).

### Estrutura visual

- **Painel esquerdo** (`kc-brand`): logo SVG, tagline, elemento decorativo
- **Painel direito** (`kc-form-panel`): formulário de login, botão Google, seletor de idioma

### Herança

`theme.properties` declara `parent=keycloak` — herda todos os templates do tema base Keycloak exceto `login.ftl` (sobrescrito) e `trillia-login.css`.

### Internacionalização

Strings customizadas definidas em:
- `messages_pt_BR.properties` — português (padrão)
- `messages_en.properties` — inglês

### Volumes Docker

```yaml
volumes:
  - ./keycloak/themes:/opt/keycloak/themes:ro
```

Montado como read-only. Alterações no CSS/FTL requerem restart do container Keycloak (sem hot-reload em `start-dev`).

## Acessar o console admin

```
URL:   http://localhost:8080/admin
User:  admin
Pass:  admin
```

## Exportar realm após mudanças

Para persistir mudanças feitas via console admin no `realm-export.json`:

```bash
docker compose exec keycloak \
  /opt/keycloak/bin/kc.sh export \
  --dir /tmp/export \
  --realm platform \
  --users realm_file

docker compose cp keycloak:/tmp/export/platform-realm.json keycloak/realm-export.json
```

## Configurar Google OAuth para outro ambiente

1. Criar projeto em [Google Cloud Console](https://console.cloud.google.com)
2. Criar credenciais OAuth 2.0 (Web application)
3. Adicionar redirect URI: `http://localhost:8080/realms/platform/broker/google/endpoint`
4. Atualizar `clientId` e `clientSecret` no `realm-export.json` (campo `identityProviders[0].config`)

> Em produção: usar variáveis de ambiente via `KC_SPI_IDENTITY_PROVIDER_*` ou Secret Manager ao invés de hardcode no JSON.
