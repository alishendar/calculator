// Identification de l'utilisateur.
//  - dev    : utilisateur fixe, pour le poste de développement ;
//  - header : l'identité vient d'un proxy d'authentification (SSO d'entreprise) placé devant l'API.
//             L'API ne doit alors être joignable QUE par ce proxy (écoute sur 127.0.0.1).

export function userOf(config, request) {
  if (config.authMode === 'dev') return config.devUser;
  const value = request.headers[config.authHeader];
  return typeof value === 'string' && value.trim() && value.length <= 320 ? value.trim().toLowerCase() : null;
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
    const host = request.headers['x-forwarded-host'] ?? request.headers.host;
    return url.host === host;
  } catch {
    return false;
  }
}

export function authRoutes(app, config) {
  app.get('/auth/login', async (request, reply) => {
    const back = safeReturn(request.query.return_to);
    if (config.authMode === 'header' && config.loginUrl) return reply.redirect(config.loginUrl.replace('{return_to}', encodeURIComponent(back)));
    return reply.redirect(back);
  });
  app.get('/api/me', async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'authentication_required'});
    return {user, authMode: config.authMode};
  });
}
