// Identification de l'utilisateur.
//  - dev    : utilisateur fixe, pour le poste de développement ;
//  - header : l'identité vient d'un proxy d'authentification (SSO d'entreprise) placé devant l'API.
//             L'API ne doit alors être joignable QUE par ce proxy (écoute sur 127.0.0.1) ;
//  - entra  : connexion Microsoft (OpenID Connect, code + PKCE) gérée par ce serveur.
//             Inscription d'application « Web » avec secret, URI de redirection <PUBLIC_URL>/auth/callback.
//             La session est un cookie signé (HMAC, SESSION_SECRET) : aucune table de sessions.
import crypto from 'node:crypto';

const SESSION_COOKIE = 'calc_session';
const LOGIN_COOKIE = 'calc_login';
const EMAIL = /^[^\s@<>"]{1,200}@[^\s@<>"]{1,120}$/;

const b64url = buffer => Buffer.from(buffer).toString('base64url');

export function sign(secret, value) {
  const body = b64url(JSON.stringify(value));
  return body + '.' + crypto.createHmac('sha256', secret).update(body).digest('base64url');
}

export function unsign(secret, token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, mac] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (mac.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
  try {
    const value = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return value && typeof value.exp === 'number' && value.exp > Date.now() ? value : null;
  } catch {
    return null;
  }
}

export function cookies(request) {
  const out = {};
  for (const part of String(request.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function setCookie(reply, config, name, value, maxAgeSeconds) {
  const secure = config.publicUrl.startsWith('https:') ? '; Secure' : '';
  const line = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
  const previous = reply.getHeader('set-cookie');
  reply.header('set-cookie', previous ? [].concat(previous, line) : line);
}

/** Session ouverte (mode entra) : {u: e-mail, n: nom, exp}. */
export function sessionOf(config, request) {
  return unsign(config.sessionSecret, cookies(request)[SESSION_COOKIE]);
}

export function userOf(config, request) {
  if (config.authMode === 'dev') return config.devUser;
  if (config.authMode === 'entra') return sessionOf(config, request)?.u ?? null;
  const value = request.headers[config.authHeader];
  return typeof value === 'string' && value.trim() && value.length <= 320 ? value.trim().toLowerCase() : null;
}

/** Nom affiché, quand l'identification le fournit. */
export function nameOf(config, request) {
  return config.authMode === 'entra' ? sessionOf(config, request)?.n ?? '' : '';
}

/** Adresse de retour sûre : chemin local uniquement. */
export function safeReturn(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : '/';
}

/** Refuse les écritures venant d'une autre origine (protection CSRF, comme l'ancienne API).
 *  Derrière un routeur qui transmet « Host: 127.0.0.1:8080 », les adresses publiques du site sont
 *  déclarées dans PUBLIC_ORIGINS (ex. https://calculator.sottas.ch). */
export function sameOrigin(request, config = {}) {
  const origin = request.headers.origin;
  if (!origin) return true; // requêtes hors navigateur (scripts, tests)
  try {
    const url = new URL(origin);
    if ((config.publicOrigins ?? []).includes(url.origin.toLowerCase())) return true;
    if (config.publicUrl && url.origin.toLowerCase() === new URL(config.publicUrl).origin.toLowerCase()) return true;
    const host = request.headers['x-forwarded-host'] ?? request.headers.host;
    return url.host === host;
  } catch {
    return false;
  }
}

/** Lit le contenu (non vérifié) d'un jeton JWT. Le jeton d'identité vient directement du point de jeton
 *  Microsoft, par TLS et avec le secret de l'application : la vérification de signature n'est pas requise
 *  (OpenID Connect Core, 3.1.3.7). Émetteur, audience, annuaire, nonce et expiration sont contrôlés. */
function jwtClaims(token) {
  const part = String(token ?? '').split('.')[1];
  if (!part) return null;
  try { return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')); } catch { return null; }
}

function page(reply, status, message) {
  return reply.code(status).type('text/html; charset=utf-8').send(`<!doctype html><meta charset="utf-8"><title>Connexion</title>
<body style="font:16px system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem"><h1>Connexion impossible</h1><p>${message}</p><p><a href="/auth/login">Réessayer</a></p></body>`);
}

export function authRoutes(app, config, db) {
  const seen = db?.prepare(`INSERT INTO users (email, name, first_seen, last_seen) VALUES (?, ?, ?, ?)
    ON CONFLICT (email) DO UPDATE SET name = COALESCE(NULLIF(excluded.name, ''), users.name), last_seen = excluded.last_seen`);
  const authority = `https://login.microsoftonline.com/${encodeURIComponent(config.entra?.tenantId ?? '')}`;
  const redirectUri = `${config.publicUrl}/auth/callback`;
  const doFetch = config.fetch ?? globalThis.fetch;

  app.get('/auth/login', async (request, reply) => {
    const back = safeReturn(request.query.return_to);
    if (config.authMode === 'header' && config.loginUrl) return reply.redirect(config.loginUrl.replace('{return_to}', encodeURIComponent(back)));
    if (config.authMode !== 'entra') return reply.redirect(back);
    const state = b64url(crypto.randomBytes(24));
    const nonce = b64url(crypto.randomBytes(24));
    const verifier = b64url(crypto.randomBytes(48));
    const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
    setCookie(reply, config, LOGIN_COOKIE, sign(config.sessionSecret, {state, nonce, verifier, back, exp: Date.now() + 10 * 60_000}), 600);
    const url = new URL(`${authority}/oauth2/v2.0/authorize`);
    for (const [k, v] of Object.entries({
      client_id: config.entra.clientId, response_type: 'code', redirect_uri: redirectUri, response_mode: 'query',
      scope: 'openid profile email', state, nonce, code_challenge: challenge, code_challenge_method: 'S256',
    })) url.searchParams.set(k, v);
    return reply.redirect(url.toString());
  });

  app.get('/auth/callback', async (request, reply) => {
    if (config.authMode !== 'entra') return reply.redirect('/');
    const pending = unsign(config.sessionSecret, cookies(request)[LOGIN_COOKIE]);
    const {code, state, error, error_description: description} = request.query;
    if (error) return page(reply, 401, `Microsoft a refusé la connexion (${String(error).slice(0, 80)}). ${String(description ?? '').slice(0, 300).replace(/[<>&]/g, '')}`);
    if (!pending || typeof state !== 'string' || state !== pending.state || typeof code !== 'string') return page(reply, 400, 'La demande de connexion a expiré. Recommence depuis le site.');
    let tokens;
    try {
      const response = await doFetch(`${authority}/oauth2/v2.0/token`, {
        method: 'POST',
        headers: {'content-type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({
          client_id: config.entra.clientId, client_secret: config.entra.clientSecret, grant_type: 'authorization_code',
          code, redirect_uri: redirectUri, code_verifier: pending.verifier, scope: 'openid profile email',
        }),
        signal: AbortSignal.timeout(15_000),
      });
      tokens = await response.json();
      if (!response.ok) throw Error(tokens.error_description ?? tokens.error ?? response.status);
    } catch (e) {
      request.log.warn({err: String(e?.message ?? e)}, 'Entra : échange du code refusé');
      return page(reply, 502, 'Le serveur n’a pas pu valider la connexion auprès de Microsoft.');
    }
    const claims = jwtClaims(tokens.id_token);
    const now = Date.now() / 1000;
    if (!claims || claims.aud !== config.entra.clientId || claims.tid !== config.entra.tenantId
      || claims.iss !== `https://login.microsoftonline.com/${config.entra.tenantId}/v2.0`
      || claims.nonce !== pending.nonce || !(claims.exp > now)) return page(reply, 401, 'Jeton d’identité refusé.');
    const email = String(claims.preferred_username ?? claims.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) return page(reply, 401, 'Le compte Microsoft ne fournit pas d’adresse e-mail.');
    const name = String(claims.name ?? '').slice(0, 200);
    const t = new Date().toISOString();
    seen?.run(email, name, t, t);
    setCookie(reply, config, LOGIN_COOKIE, '', 0);
    setCookie(reply, config, SESSION_COOKIE, sign(config.sessionSecret, {u: email, n: name, exp: Date.now() + config.sessionHours * 3_600_000}), config.sessionHours * 3600);
    return reply.redirect(safeReturn(pending.back));
  });

  app.get('/auth/logout', async (request, reply) => {
    if (config.authMode !== 'entra') return reply.redirect('/');
    setCookie(reply, config, SESSION_COOKIE, '', 0);
    return reply.redirect(`${authority}/oauth2/v2.0/logout?post_logout_redirect_uri=${encodeURIComponent(config.publicUrl + '/')}`);
  });

  app.get('/api/me', async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'authentication_required'});
    return {user, name: nameOf(config, request), authMode: config.authMode, hubSync: config.hubSync};
  });
}
