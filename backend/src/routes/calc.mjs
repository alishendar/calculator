// API de calcul : expose le moteur de l'Atelier charges (vent, neige, charges utiles) et les tables SZS C5
// aux autres applications, en premier lieu à Arès (outils appelés par le modèle).
//   GET  /api/calc            → définitions des outils (format « function calling »)
//   POST /api/calc/:outil     → {resultat} ou {error, message}
// Accès : utilisateur identifié (navigateur) ou clé de service « Authorization: Bearer CALC_API_KEY » (Arès).
import crypto from 'node:crypto';
import {userOf} from '../auth.mjs';
import {createEngine, CalcError, TOOLS} from '../calc/engine.mjs';

const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function serviceKeyOk(config, request) {
  const key = config.calcApiKey;
  const auth = request.headers.authorization;
  return Boolean(key && typeof auth === 'string' && auth.startsWith('Bearer ') && same(auth.slice(7).trim(), key));
}

export async function calcRoutes(app, config) {
  const engine = await createEngine(config.frontendDir);
  const run = {vent: engine.vent, neige: engine.neige, charges_utiles: engine.chargesUtiles, profil: engine.profil};
  const allowed = request => serviceKeyOk(config, request) || Boolean(userOf(config, request));

  app.get('/api/calc', async (request, reply) => {
    if (!allowed(request)) return reply.code(401).send({error: 'authentication_required'});
    return {version: 1, outils: TOOLS, tableaux_vent: engine.tables()};
  });

  app.post('/api/calc/:outil', {bodyLimit: 20_000}, async (request, reply) => {
    if (!allowed(request)) return reply.code(401).send({error: 'authentication_required'});
    const fn = run[request.params.outil];
    if (!fn) return reply.code(404).send({error: 'unknown_tool', message: `Outils : ${Object.keys(run).join(', ')}.`});
    const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? request.body : {};
    try {
      return {outil: request.params.outil, resultat: fn(body)};
    } catch (e) {
      if (e instanceof CalcError) return reply.code(422).send({error: 'invalid_input', message: e.message});
      throw e;
    }
  });
}
