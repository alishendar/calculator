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

/** Lit le contenu (non vérifié) d'un jeton JWT. */
function jwtParts(token) {
  const parts = String(token ?? '').split('.');
  if (parts.length !== 3) return null;
  try {
    return {header: JSON.parse(Buffer.from(parts[0], 'base64url')), claims: JSON.parse(Buffer.from(parts[1], 'base64url')), parts};
  } catch { return null; }
}

/** Clés publiques de Microsoft (JWKS), gardées une heure ; relues si une clé inconnue apparaît. */
function keyStore(url, doFetch) {
  let keys = null, at = 0;
  const load = async () => {
    const r = await doFetch(url, {signal: AbortSignal.timeout(15_000)});
    if (!r.ok) throw Error(`clés Microsoft : ${r.status}`);
    keys = new Map((await r.json()).keys.filter(k => k.kty === 'RSA' && k.kid).map(k => [k.kid, crypto.createPublicKey({key: k, format: 'jwk'})]));
    at = Date.now();
  };
  return async kid => {
    if (!keys || Date.now() - at > 3_600_000) await load();
    if (!keys.has(kid) && Date.now() - at > 60_000) await load();
    return keys.get(kid) ?? null;
  };
}

/** Vérifie un jeton d'identité Microsoft : signature RS256, émetteur, audience, annuaire, nonce, expiration. */
export async function verifyIdToken(token, {tenantId, clientId, authority, nonce, signed, keyOf}) {
  const jwt = jwtParts(token);
  if (!jwt) return null;
  const {header, claims, parts} = jwt;
  if (signed) {
    if (header.alg !== 'RS256') return null;
    const key = await keyOf(header.kid);
    if (!key || !crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'))) return null;
  }
  const now = Date.now() / 1000;
  const ok = claims.aud === clientId && claims.tid === tenantId && claims.iss === `${authority}/${tenantId}/v2.0`
    && claims.nonce === nonce && claims.exp > now - 60 && !(claims.nbf > now + 300);
  return ok ? claims : null;
}

function page(reply, status, message) {
  return reply.code(status).type('text/html; charset=utf-8').send(`<!doctype html><meta charset="utf-8"><title>Connexion</title>
<body style="font:16px system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1rem"><h1>Connexion impossible</h1><p>${message}</p><p><a href="/auth/login">Réessayer</a></p></body>`);
}

export function authRoutes(app, config, store) {
  const e = config.entra ?? {};
  const authority = `${e.authority ?? 'https://login.microsoftonline.com'}/${encodeURIComponent(e.tenantId ?? '')}`;
  const issuerBase = e.authority ?? 'https://login.microsoftonline.com';
  // SPA : Microsoft revient sur la page d'accueil (URI enregistrée dans l'inscription existante).
  // Web : sur /auth/callback.
  const redirectUri = e.flow === 'spa' ? `${config.publicUrl}/` : `${config.publicUrl}/auth/callback`;
  const doFetch = config.fetch ?? globalThis.fetch;
  const keyOf = keyStore(`${authority}/discovery/v2.0/keys`, doFetch);

  /** Ouvre la session après un jeton d'identité valide. */
  async function openSession(reply, claims) {
    const email = String(claims.preferred_username ?? claims.email ?? '').trim().toLowerCase();
    if (!EMAIL.test(email)) return null;
    const name = String(claims.name ?? '').slice(0, 200);
    // Personne enregistrée (ou complétée) avec son identifiant Entra : rattache un partage fait avant sa première connexion.
    await store?.touchUser(email, name, String(claims.oid ?? ''), String(claims.tid ?? ''));
    setCookie(reply, config, LOGIN_COOKIE, '', 0);
    setCookie(reply, config, SESSION_COOKIE, sign(config.sessionSecret, {u: email, n: name, exp: Date.now() + config.sessionHours * 3_600_000}), config.sessionHours * 3600);
    return email;
  }

  app.get('/auth/login', async (request, reply) => {
    const back = safeReturn(request.query.return_to);
    if (config.authMode === 'header' && config.loginUrl) return reply.redirect(config.loginUrl.replace('{return_to}', encodeURIComponent(back)));
    if (config.authMode !== 'entra') return reply.redirect(back);
    const state = b64url(crypto.randomBytes(24));
    const nonce = b64url(crypto.randomBytes(24));
    const params = {client_id: e.clientId, response_type: 'code', redirect_uri: redirectUri, response_mode: 'query',
      scope: e.scopes, state, nonce, code_challenge_method: 'S256'};
    if (e.flow === 'web') {
      const verifier = b64url(crypto.randomBytes(48));
      setCookie(reply, config, LOGIN_COOKIE, sign(config.sessionSecret, {state, nonce, verifier, back, exp: Date.now() + 10 * 60_000}), 600);
      const url = new URL(`${authority}/oauth2/v2.0/authorize`);
      for (const [k, v] of Object.entries({...params, code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest())})) url.searchParams.set(k, v);
      return reply.redirect(url.toString());
    }
    // SPA : le vérificateur PKCE reste dans le navigateur (sessionStorage) ; frontend/hub-sync.js échange le code
    // au retour sur la page d'accueil, puis envoie le jeton d'identité à POST /auth/session.
    setCookie(reply, config, LOGIN_COOKIE, sign(config.sessionSecret, {state, nonce, back, exp: Date.now() + 10 * 60_000}), 600);
    const pending = {state, authority, clientId: e.clientId, redirectUri, scope: e.scopes, params};
    return reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-store').send(`<!doctype html><meta charset="utf-8"><title>Connexion…</title>
<body style="font:16px system-ui,sans-serif;margin:4rem auto;max-width:40rem">Connexion Microsoft…<script>
(async () => {
  const p = ${JSON.stringify(pending).replace(/</g, '\\u003c')};
  const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '');
  const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  sessionStorage.setItem('calc-login', JSON.stringify({state: p.state, verifier, authority: p.authority, clientId: p.clientId, redirectUri: p.redirectUri, scope: p.scope}));
  const url = new URL(p.authority + '/oauth2/v2.0/authorize');
  for (const [k, v] of Object.entries({...p.params, code_challenge: challenge})) url.searchParams.set(k, v);
  location.replace(url);
})();
</script></body>`);
  });

  // SPA : jeton d'identité obtenu par le navigateur.
  app.post('/auth/session', async (request, reply) => {
    if (config.authMode !== 'entra' || e.flow !== 'spa') return reply.code(404).send({error: 'not_found'});
    if (!sameOrigin(request, config)) return reply.code(403).send({error: 'origin'});
    const pending = unsign(config.sessionSecret, cookies(request)[LOGIN_COOKIE]);
    const {id_token: token, state} = request.body ?? {};
    if (!pending || typeof state !== 'string' || state !== pending.state) return reply.code(400).send({error: 'login_expired'});
    let claims;
    try {
      claims = await verifyIdToken(token, {tenantId: e.tenantId, clientId: e.clientId, authority: issuerBase, nonce: pending.nonce, signed: true, keyOf});
    } catch (err) {
      request.log.warn({err: String(err?.message ?? err)}, 'Entra : clés publiques indisponibles');
      return reply.code(502).send({error: 'keys_unavailable'});
    }
    if (!claims) return reply.code(401).send({error: 'invalid_token'});
    const email = await openSession(reply, claims);
    if (!email) return reply.code(401).send({error: 'no_email'});
    return {user: email, back: safeReturn(pending.back)};
  });

  app.get('/auth/callback', async (request, reply) => {
    if (config.authMode !== 'entra' || e.flow !== 'web') return reply.redirect('/');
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
          client_id: e.clientId, client_secret: e.clientSecret, grant_type: 'authorization_code',
          code, redirect_uri: redirectUri, code_verifier: pending.verifier, scope: e.scopes,
        }),
        signal: AbortSignal.timeout(15_000),
      });
      tokens = await response.json();
      if (!response.ok) throw Error(tokens.error_description ?? tokens.error ?? response.status);
    } catch (err) {
      request.log.warn({err: String(err?.message ?? err)}, 'Entra : échange du code refusé');
      return page(reply, 502, 'Le serveur n’a pas pu valider la connexion auprès de Microsoft.');
    }
    // Jeton reçu directement du point de jeton (TLS + secret) : signature non requise (OpenID Connect Core 3.1.3.7).
    const claims = await verifyIdToken(tokens.id_token, {tenantId: e.tenantId, clientId: e.clientId, authority: issuerBase, nonce: pending.nonce, signed: false});
    if (!claims) return page(reply, 401, 'Jeton d’identité refusé.');
    if (!await openSession(reply, claims)) return page(reply, 401, 'Le compte Microsoft ne fournit pas d’adresse e-mail.');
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
