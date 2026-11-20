// Projets de Trame · Atelier façade (frontend/facade-ventilee/projects.mjs).
// Même contrat que l'ancienne API du dépôt calcul-facade-ventilee : révision (verrouillage optimiste),
// codes d'erreur repris par l'interface (authentication_required, conflict, invalid_date…).
import crypto from 'node:crypto';
import {projectStore} from '../db.mjs';
import {sameOrigin, userOf} from '../auth.mjs';

const UUID = /^[a-f0-9-]{36}$/;
const MAX_BODY = 250_000;

const text = (v, max, required = false) => {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string' || v.length > max || (required && !v.trim())) throw Error('invalid_project');
  return v;
};

export function validateFacade(body) {
  if (!body || typeof body !== 'object') throw Error('invalid_project');
  const m = body.meta ?? {};
  const date = text(m.date, 10, true);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw Error('invalid_date');
  const meta = {
    date,
    number: text(m.number, 150, true),
    name: text(m.name, 250),
    description: text(m.description, 4000),
    firstName: text(m.firstName, 150),
    lastName: text(m.lastName, 150),
  };
  // Le modèle appartient à l'outil : on contrôle seulement sa forme, pour ne bloquer aucune évolution de l'interface.
  const model = body.model;
  if (!model || typeof model !== 'object' || Array.isArray(model)) throw Error('invalid_model');
  return {meta, model, revision: body.revision};
}

export function facadeRoutes(app, config, db) {
  const store = projectStore(db, 'facade');
  const base = '/api/facade/projects';
  const summary = p => ({id: p.id, meta: p.meta, revision: p.revision, createdAt: p.createdAt, updatedAt: p.updatedAt});

  // Authentification et origine pour toutes les routes de l'outil.
  const guard = async (request, reply) => {
    request.user = userOf(config, request);
    if (!request.user) return reply.code(401).send({error: 'authentication_required'});
    if (request.method !== 'GET' && !sameOrigin(request, config)) return reply.code(403).send({error: 'origin_rejected'});
    const id = request.params?.id;
    if (id !== undefined && !UUID.test(id)) return reply.code(404).send({error: 'not_found'});
  };
  const parse = (request, reply) => {
    try {
      return validateFacade(request.body);
    } catch (e) {
      reply.code(400).send({error: ['invalid_date', 'invalid_model', 'invalid_project'].includes(e.message) ? e.message : 'invalid_project'});
      return null;
    }
  };
  const opts = {preHandler: guard, bodyLimit: MAX_BODY};

  app.get(base, opts, async request => {
    const projects = store.list(request.user).map(summary)
      .sort((a, b) => b.meta.date.localeCompare(a.meta.date) || b.updatedAt.localeCompare(a.updatedAt));
    return {projects};
  });

  app.get(base + '/:id', opts, async (request, reply) => {
    const p = store.get(request.user, request.params.id);
    return p ? {...summary(p), model: p.payload} : reply.code(404).send({error: 'not_found'});
  });

  app.post(base, opts, async (request, reply) => {
    const body = parse(request, reply);
    if (!body) return reply;
    const p = store.insert(request.user, crypto.randomUUID(), body.meta, body.model);
    return reply.code(201).send(summary(p));
  });

  app.put(base + '/:id', opts, async (request, reply) => {
    const body = parse(request, reply);
    if (!body) return reply;
    if (!Number.isInteger(body.revision) || body.revision < 1) return reply.code(400).send({error: 'revision_required'});
    const p = store.update(request.user, request.params.id, body.revision, body.meta, body.model);
    return p ? summary(p) : reply.code(409).send({error: 'conflict'});
  });

  app.delete(base + '/:id', opts, async (request, reply) => {
    const revision = Number(request.headers['if-match']);
    if (!Number.isInteger(revision)) return reply.code(428).send({error: 'revision_required'});
    return store.remove(request.user, request.params.id, revision) ? {ok: true} : reply.code(409).send({error: 'conflict'});
  });
}
