// Projets de l'Atelier charge SIA 261 (frontend/atelier/project-shell.js).
// Même contrat que l'ancienne route /api/projects du dépôt creer-site-charges-sia-261.
import {projectStore} from '../db.mjs';
import {sameOrigin, userOf} from '../auth.mjs';

const ID = /^[a-zA-Z0-9-]{1,80}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VERSIONS = [1, 2, 3, 4, 5, 6];

export function validCharges(p) {
  return !!p && typeof p.id === 'string' && ID.test(p.id)
    && typeof p.number === 'string' && !!p.number.trim() && p.number.length <= 120
    && typeof p.date === 'string' && DATE.test(p.date)
    && typeof p.name === 'string' && p.name.length <= 250
    && !!p.data && VERSIONS.includes(p.data.version) && !!p.data.data;
}

export function chargesRoutes(app, config, db) {
  const store = projectStore(db, 'charges');
  const base = '/api/charges/projects';

  app.get(base, async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({authenticated: false, projects: []});
    const id = request.query.id;
    if (id) {
      const p = typeof id === 'string' ? store.get(user, id) : null;
      return p ? {data: p.payload} : reply.code(404).send({error: 'not_found'});
    }
    return {
      authenticated: true,
      projects: store.list(user).map(p => ({id: p.id, number: p.meta.number, date: p.meta.date, name: p.meta.name, updated_at: p.updatedAt})),
    };
  });

  app.post(base, {bodyLimit: 2_000_000}, async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'sign_in_required'});
    if (!sameOrigin(request, config)) return reply.code(403).send({error: 'origin'});
    const p = request.body;
    if (!validCharges(p)) return reply.code(400).send({error: 'invalid_project'});
    const saved = store.upsert(user, p.id, {number: p.number, date: p.date, name: p.name}, p.data);
    return {id: saved.id, updatedAt: saved.updatedAt};
  });

  app.delete(base, async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'sign_in_required'});
    if (!sameOrigin(request, config)) return reply.code(403).send({error: 'origin'});
    const id = request.query.id;
    if (typeof id !== 'string' || !id) return reply.code(400).send({error: 'id'});
    store.remove(user, id);
    return {deleted: true};
  });
}
