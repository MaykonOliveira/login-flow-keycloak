const express = require('express');
const cookieParser = require('cookie-parser');
const { generators } = require('openid-client');
const { MongoClient } = require('mongodb');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const { createRemoteJWKSet, jwtVerify } = require('jose');

const app = express();
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

const {
  PORT = 3000,
  KEYCLOAK_URL,
  KEYCLOAK_PUBLIC_URL,
  KEYCLOAK_REALM,
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI,
  SESSION_TTL_MS = '1200000',
  MONGO_URL = 'mongodb://localhost:27017/platform-sessions',
  INTERNAL_SECRET,
} = process.env;

const KC_PUBLIC_BASE = KEYCLOAK_PUBLIC_URL || KEYCLOAK_URL;
const SESSION_TTL = parseInt(SESSION_TTL_MS, 10);
const APP_BASE = REDIRECT_URI ? REDIRECT_URI.replace('/auth/callback', '') : '';

// JWKS fetched lazily on first use
const jwks = createRemoteJWKSet(
  new URL(`${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/certs`)
);

// state → { codeVerifier, redirect } — short-lived, in-memory only
const pendingAuth = new Map();

let sessions; // MongoDB collection

async function connectMongo() {
  const client = new MongoClient(MONGO_URL);
  await client.connect();
  const db = client.db();
  sessions = db.collection('sessions');

  // TTL index: MongoDB auto-deletes expired sessions
  await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  // Index for fast backchannel logout lookup by Keycloak session ID
  await sessions.createIndex({ keycloakSid: 1 });

  console.log('MongoDB connected');
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'too_many_attempts' },
});

function csrfGuard(req, res, next) {
  const origin = req.headers.origin || req.headers.referer || '';
  if (!APP_BASE || !origin.startsWith(APP_BASE)) {
    return res.status(403).json({ error: 'forbidden' });
  }
  next();
}

app.get('/auth/login', (req, res) => {
  const raw = req.query.redirect || '/';
  // Only allow relative paths — block open redirect
  const redirect = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';

  const codeVerifier = generators.codeVerifier();
  const codeChallenge = generators.codeChallenge(codeVerifier);
  const state = generators.state();

  pendingAuth.set(state, { codeVerifier, redirect });
  setTimeout(() => pendingAuth.delete(state), 5 * 60 * 1000);

  const authUrl = new URL(
    `${KC_PUBLIC_BASE}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/auth`
  );
  authUrl.searchParams.set('client_id', CLIENT_ID);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', 'openid profile email');
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  authUrl.searchParams.set('state', state);

  const idpHint = req.query.idp_hint;
  if (idpHint) authUrl.searchParams.set('kc_idp_hint', idpHint);

  res.redirect(authUrl.toString());
});

app.get('/auth/callback', async (req, res) => {
  try {
    const { code, state, session_state } = req.query;

    if (!code || !state) {
      return res.status(400).send('Parâmetros ausentes. <a href="/auth/login">Tentar novamente</a>');
    }

    const pending = pendingAuth.get(state);
    if (!pending) {
      return res.status(400).send('State inválido ou expirado. <a href="/auth/login">Tentar novamente</a>');
    }
    pendingAuth.delete(state);

    const tokenRes = await fetch(
      `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          code,
          redirect_uri: REDIRECT_URI,
          code_verifier: pending.codeVerifier,
        }),
      }
    );

    if (!tokenRes.ok) {
      const err = await tokenRes.text();
      console.error('Token exchange failed:', tokenRes.status, err);
      return res.status(500).send('Falha na autenticação. <a href="/auth/login">Tentar novamente</a>');
    }

    const tokens = await tokenRes.json();
    const payloadB64 = tokens.id_token.split('.')[1];
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

    const sessionId = crypto.randomUUID();
    await sessions.insertOne({
      _id: sessionId,
      userId: claims.sub,
      keycloakSid: session_state || claims.session_state || null,
      name: claims.name || claims.preferred_username,
      email: claims.email || '',
      idToken: tokens.id_token,
      expiresAt: new Date(Date.now() + SESSION_TTL),
    });

    res.cookie('platform_session', sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });

    res.redirect(pending.redirect);
  } catch (err) {
    console.error('Callback error:', err);
    res.status(500).send('Falha na autenticação. <a href="/auth/login">Tentar novamente</a>');
  }
});

app.get('/auth/check', async (req, res) => {
  const sessionId = req.cookies.platform_session;
  if (!sessionId) return res.status(401).json({ error: 'no_session' });

  const session = await sessions.findOne({ _id: sessionId });
  if (!session) return res.status(401).json({ error: 'session_not_found' });

  // Guard against race with MongoDB TTL (document found but already past expiry)
  if (session.expiresAt < new Date()) {
    await sessions.deleteOne({ _id: sessionId });
    return res.status(401).json({ error: 'session_expired' });
  }

  // Renew TTL only when request comes from trusted internal caller (Kong)
  const renewRequested = req.headers['x-renew-session'] === 'true';
  const callerTrusted = !INTERNAL_SECRET || req.headers['x-internal-secret'] === INTERNAL_SECRET;
  if (renewRequested && callerTrusted) {
    await sessions.updateOne(
      { _id: sessionId },
      { $set: { expiresAt: new Date(Date.now() + SESSION_TTL) } }
    );
  }

  res.json({ userId: session.userId, name: session.name, email: session.email });
});

app.post('/auth/logout', csrfGuard, async (req, res) => {
  const sessionId = req.cookies.platform_session;
  let idToken = null;
  if (sessionId) {
    const session = await sessions.findOne({ _id: sessionId });
    idToken = session?.idToken || null;
    await sessions.deleteOne({ _id: sessionId });
  }
  res.clearCookie('platform_session', { path: '/' });

  const appBase = REDIRECT_URI.replace('/auth/callback', '');
  const logoutUrl = new URL(
    `${KC_PUBLIC_BASE}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/logout`
  );
  logoutUrl.searchParams.set('post_logout_redirect_uri', `${appBase}/auth/login`);
  if (idToken) logoutUrl.searchParams.set('id_token_hint', idToken);

  res.json({ ok: true, redirectUrl: logoutUrl.toString() });
});

app.post('/auth/login-direct', csrfGuard, loginLimiter, async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'missing_credentials' });
  }

  try {
    const tokenRes = await fetch(
      `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'password',
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          username,
          password,
          scope: 'openid profile email',
        }),
      }
    );

    if (!tokenRes.ok) {
      return res.status(401).json({ error: 'invalid_credentials' });
    }

    const tokens = await tokenRes.json();
    const payloadB64 = tokens.id_token.split('.')[1];
    const claims = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

    const sessionId = crypto.randomUUID();
    await sessions.insertOne({
      _id: sessionId,
      userId: claims.sub,
      keycloakSid: tokens.session_state || claims.session_state || null,
      name: claims.name || claims.preferred_username,
      email: claims.email || '',
      idToken: tokens.id_token,
      expiresAt: new Date(Date.now() + SESSION_TTL),
    });

    res.cookie('platform_session', sessionId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });

    res.json({ ok: true, name: claims.name || claims.preferred_username, email: claims.email || '' });
  } catch (err) {
    console.error('login-direct error:', err);
    res.status(500).json({ error: 'server_error' });
  }
});

// Keycloak Backchannel Logout — called by Keycloak when a session is revoked
app.post('/auth/backchannel-logout', async (req, res) => {
  console.log('Backchannel logout received');
  try {
    const logoutToken = req.body.logout_token;
    if (!logoutToken) { console.log('No logout_token in body'); return res.status(400).end(); }

    // Verify JWT signature and standard claims against Keycloak JWKS
    let claims;
    try {
      const { payload } = await jwtVerify(logoutToken, jwks, {
        issuer: [
          `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}`,
          `${KC_PUBLIC_BASE}/realms/${KEYCLOAK_REALM}`,
        ],
        audience: CLIENT_ID,
      });
      claims = payload;
    } catch (verifyErr) {
      console.error('Backchannel logout token verification failed:', verifyErr.message);
      return res.status(400).end();
    }

    // OIDC backchannel logout spec requires this event claim
    if (!claims.events?.['http://schemas.openid.net/event/backchannel-logout']) {
      console.error('Backchannel logout: missing required events claim');
      return res.status(400).end();
    }

    const sid = claims.sid;
    const sub = claims.sub;

    console.log('Backchannel logout claims - sid:', sid, 'sub:', sub);
    if (sid) {
      const result = await sessions.deleteMany({ keycloakSid: sid });
      console.log('Deleted by sid:', result.deletedCount, 'sessions');
    } else if (sub) {
      const result = await sessions.deleteMany({ userId: sub });
      console.log('Deleted by sub:', result.deletedCount, 'sessions');
    }

    // Keycloak requires 200 to confirm receipt
    res.status(200).end();
  } catch (err) {
    console.error('Backchannel logout error:', err);
    res.status(400).end();
  }
});

connectMongo().then(() => {
  app.listen(PORT, () => console.log(`Auth service listening on :${PORT}`));
}).catch(err => {
  console.error('MongoDB connection failed:', err.message);
  process.exit(1);
});
