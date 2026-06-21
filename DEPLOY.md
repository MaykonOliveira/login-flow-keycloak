# Guia de Implantação em Produção

## Visão Geral

Este guia cobre as mudanças necessárias para levar o ambiente de desenvolvimento para produção. O ambiente dev tem diversas simplificações intencionais que **não são seguras** para produção.

---

## Pré-requisitos

| Requisito | Detalhe |
|-----------|---------|
| Domínio configurado | Ex: `plataforma.empresa.com` |
| Certificado TLS | Let's Encrypt, ACM, ou similar |
| Servidor com Docker + Docker Compose | Mínimo: 4 vCPU, 8 GB RAM |
| Google OAuth App | Credenciais de produção no Google Cloud Console |

---

## 1. Mudanças Obrigatórias no Keycloak

### 1.1 Modo de Execução

No `docker-compose.yml` (ou equivalente), trocar `start-dev` por `start`:

```yaml
# DEV (não usar em prod)
command: start-dev --import-realm

# PROD
command: start --import-realm --hostname=https://auth.empresa.com --https-key-store-file=/opt/keycloak/certs/keystore.p12 --https-key-store-password=${KC_HTTPS_KEYSTORE_PASSWORD}
```

> `start-dev` desabilita TLS, usa H2 em memória, e reduz verificações de segurança. **Nunca usar em produção.**

### 1.2 Variáveis de Ambiente

```yaml
environment:
  KC_DB: postgres
  KC_DB_URL: jdbc:postgresql://<host-postgres>:5432/keycloak
  KC_DB_USERNAME: ${KC_DB_USERNAME}
  KC_DB_PASSWORD: ${KC_DB_PASSWORD}
  KEYCLOAK_ADMIN: ${KC_ADMIN_USER}
  KEYCLOAK_ADMIN_PASSWORD: ${KC_ADMIN_PASSWORD}
  KC_HOSTNAME: https://auth.empresa.com
  KC_HTTP_ENABLED: "false"           # desabilita HTTP puro
  KC_PROXY: edge                     # se usar reverse proxy (nginx/traefik) para TLS
  KC_HEALTH_ENABLED: "true"
  KC_LOG_LEVEL: warn
```

> Se o TLS for terminado no proxy (ex: nginx), use `KC_PROXY: edge` e `KC_HTTP_ENABLED: "true"` somente na rede interna.

### 1.3 Atualizar realm-export.json para Produção

**Redirect URIs e Web Origins:**

```json
"redirectUris": [
  "https://plataforma.empresa.com/auth/callback"
],
"webOrigins": [
  "https://plataforma.empresa.com"
],
"attributes": {
  "backchannel.logout.url": "http://auth-service:3000/auth/backchannel-logout",
  "post.logout.redirect.uris": "https://plataforma.empresa.com/auth/login"
}
```

**Credenciais Google OAuth (produção):**

```json
"identityProviders": [
  {
    "alias": "google",
    "config": {
      "clientId": "${GOOGLE_CLIENT_ID}",
      "clientSecret": "${GOOGLE_CLIENT_SECRET}"
    }
  }
]
```

> Nunca commitar `clientSecret` do Google no repositório. O Keycloak suporta substituição via variáveis de ambiente no arquivo de import desde a versão 20+.

**Remover usuários de teste do realm-export.json:**

```json
"users": []
```

Criar usuários reais via Admin Console ou API do Keycloak após deploy.

**Segredo do cliente:**

```json
"secret": "${KONG_CLIENT_SECRET}"
```

Gerar um segredo forte:
```bash
openssl rand -hex 32
```

---

## 2. Mudanças no auth-service

### 2.1 Cookie Seguro

Em `auth-service/src/index.js`, adicionar `secure: true` nos cookies:

```js
// Linha 123 e 223 — trocar:
res.cookie('platform_session', sessionId, {
  httpOnly: true,
  sameSite: 'lax',
  path: '/',
});

// Por:
res.cookie('platform_session', sessionId, {
  httpOnly: true,
  sameSite: 'strict',   // strict em prod (não precisa de cross-site)
  secure: true,          // obrigatório com HTTPS
  path: '/',
});
```

### 2.2 Verificar Assinatura do Backchannel Logout JWT

Atualmente o `logout_token` é decodificado **sem verificação de assinatura** (linha ~244). Em produção, validar com a chave pública do Keycloak:

```bash
npm install jose
```

```js
import { createRemoteJWKSet, jwtVerify } from 'jose';

const JWKS = createRemoteJWKSet(
  new URL(`${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/certs`)
);

app.post('/auth/backchannel-logout', async (req, res) => {
  const logoutToken = req.body.logout_token;
  if (!logoutToken) return res.status(400).end();

  try {
    const { payload: claims } = await jwtVerify(logoutToken, JWKS, {
      issuer: `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}`,
    });
    // ... resto da lógica
  } catch (err) {
    console.error('Invalid logout_token:', err.message);
    return res.status(400).end();
  }
});
```

### 2.3 Variáveis de Ambiente (produção)

```env
PORT=3000
KEYCLOAK_URL=http://keycloak:8080                         # URL interna (rede Docker)
KEYCLOAK_PUBLIC_URL=https://auth.empresa.com              # URL pública (browser)
KEYCLOAK_REALM=platform
CLIENT_ID=kong-client
CLIENT_SECRET=<segredo-gerado-com-openssl>
REDIRECT_URI=https://plataforma.empresa.com/auth/callback
SESSION_TTL_MS=1200000
MONGO_URL=mongodb://<user>:<password>@mongodb:27017/platform-sessions?authSource=admin
```

---

## 3. Mudanças no Kong

### 3.1 Porta Admin

A porta `8001` (Kong Admin API) **não deve ser exposta publicamente**:

```yaml
# docker-compose.yml — remover ou restringir
ports:
  - "8000:8000"          # OK — entrada pública
  # - "8001:8001"        # REMOVER da exposição pública
```

Se precisar de acesso admin, usar SSH tunnel ou rede de gerenciamento.

### 3.2 TLS no Kong

Opção recomendada: terminar TLS em um proxy reverso (nginx/traefik) na frente do Kong.

**nginx exemplo:**
```nginx
server {
    listen 443 ssl;
    server_name plataforma.empresa.com;

    ssl_certificate     /etc/letsencrypt/live/plataforma.empresa.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/plataforma.empresa.com/privkey.pem;

    location / {
        proxy_pass http://kong:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto https;
    }
}

server {
    listen 80;
    server_name plataforma.empresa.com;
    return 301 https://$host$request_uri;
}
```

---

## 4. Banco de Dados

### 4.1 PostgreSQL (Keycloak)

```yaml
environment:
  POSTGRES_DB: keycloak
  POSTGRES_USER: ${POSTGRES_USER}
  POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
```

- Usar senha forte gerada por `openssl rand -hex 32`
- Configurar backup automático (ex: `pg_dump` via cron ou serviço gerenciado como RDS/Cloud SQL)
- Limitar acesso da rede: somente o container Keycloak deve alcançar a porta 5432

### 4.2 MongoDB (Sessões)

Habilitar autenticação:

```yaml
mongodb:
  image: mongo:7
  command: --auth
  environment:
    MONGO_INITDB_ROOT_USERNAME: ${MONGO_ROOT_USER}
    MONGO_INITDB_ROOT_PASSWORD: ${MONGO_ROOT_PASSWORD}
    MONGO_INITDB_DATABASE: platform-sessions
```

Connection string do auth-service:
```
mongodb://platform_user:senha@mongodb:27017/platform-sessions?authSource=admin
```

---

## 5. Gestão de Segredos

Nunca commitar `.env` com segredos reais. Opções:

| Opção | Quando usar |
|-------|-------------|
| Docker secrets | Docker Swarm |
| AWS Secrets Manager / SSM | Deploy em AWS |
| HashiCorp Vault | Multi-cloud / on-prem |
| Arquivo `.env` não versionado | VPS simples, com permissões `600` |

Exemplo com arquivo `.env` (não versionado):

```bash
# .env (chmod 600, nunca no git)
KC_DB_USERNAME=keycloak
KC_DB_PASSWORD=<senha-forte>
KC_ADMIN_USER=admin
KC_ADMIN_PASSWORD=<senha-forte>
KONG_CLIENT_SECRET=<openssl-rand-hex-32>
GOOGLE_CLIENT_ID=<id-producao>
GOOGLE_CLIENT_SECRET=<secret-producao>
MONGO_ROOT_USER=root
MONGO_ROOT_PASSWORD=<senha-forte>
```

---

## 6. Checklist de Deploy

### Infraestrutura
- [ ] Domínio apontando para o servidor
- [ ] Certificado TLS válido configurado
- [ ] Portas `80`, `443`, `8080` (Keycloak admin) abertas no firewall; `8001`, `5432`, `27017` **fechadas** externamente

### Keycloak
- [ ] Rodando com `start` (não `start-dev`)
- [ ] `KC_HOSTNAME` configurado com HTTPS
- [ ] Segredo do `kong-client` rotacionado
- [ ] Redirect URIs atualizados para domínio de produção
- [ ] Credenciais Google OAuth de produção configuradas
- [ ] Usuários de teste removidos do realm
- [ ] Backup automático do PostgreSQL configurado

### auth-service
- [ ] `secure: true` no cookie `platform_session`
- [ ] `sameSite: 'strict'` no cookie
- [ ] Verificação de assinatura JWT no backchannel logout implementada
- [ ] `KEYCLOAK_PUBLIC_URL` apontando para URL pública do Keycloak
- [ ] `REDIRECT_URI` apontando para domínio de produção

### Kong
- [ ] Porta `8001` não exposta publicamente
- [ ] TLS terminado em proxy reverso ou no próprio Kong

### MongoDB
- [ ] Autenticação habilitada (`--auth`)
- [ ] Usuário dedicado com permissão mínima na collection `sessions`

### Geral
- [ ] Nenhum segredo no repositório git (`git log` limpo)
- [ ] `.env` com permissão `600` no servidor
- [ ] Imagens Docker buildadas com tag explícita (não `:latest`)
- [ ] Health checks funcionando para todos os serviços

---

## 7. Procedimento de Deploy

```bash
# 1. Clonar repositório no servidor
git clone <repo> && cd test-keycloak

# 2. Criar arquivo de variáveis
cp .env.example .env
# editar .env com os valores de produção
chmod 600 .env

# 3. Build das imagens
docker compose build --no-cache

# 4. Subir infraestrutura
docker compose up -d postgres mongodb
# Aguardar health checks
docker compose ps

# 5. Subir Keycloak (fará import do realm)
docker compose up -d keycloak
# Acompanhar logs — aguardar "Keycloak started"
docker compose logs -f keycloak

# 6. Subir restante
docker compose up -d auth-service home-app kong

# 7. Verificar saúde de todos os serviços
docker compose ps
```

### Verificação pós-deploy

```bash
# Kong responde
curl -I https://plataforma.empresa.com/

# Redireciona para /auth/login (sem sessão)
# Esperado: 302 → /auth/login

# Keycloak OIDC discovery
curl https://auth.empresa.com/realms/platform/.well-known/openid-configuration | jq .issuer
```

---

## 8. Considerações de Escalabilidade

### auth-service (stateless via MongoDB)
Múltiplas réplicas funcionam sem mudanças — sessões ficam no MongoDB, não em memória.

> **Atenção:** O `pendingAuth` Map (estado PKCE) está em memória no processo. Com múltiplas réplicas, um request de `/auth/login` pode ir para réplica A e o callback para réplica B — causando falha. Para múltiplas réplicas, migrar `pendingAuth` para Redis ou MongoDB com TTL de 5 minutos.

### Keycloak
Keycloak suporta cluster com Infinispan (embutido). Para alta disponibilidade, usar modo cluster com múltiplos nós e load balancer sticky-session ou sem state.

### Kong
Kong sem banco (`KONG_DATABASE: off`) é stateless — múltiplas réplicas funcionam com o mesmo `kong.yml`.
