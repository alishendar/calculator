// Espace de travail enregistré dans la base (frontend/hub-sync.js).
//  - projets de l'accueil (un enregistrement par projet, révision pour le verrouillage optimiste) ;
//  - membres d'un projet : propriétaire, éditeurs, lecteurs ;
//  - données des outils : clés du navigateur liées à un projet (partagées avec ses membres)
//    ou personnelles (réglages, bibliothèques).
// GET /api/hub donne tout ce que l'utilisateur peut voir ; POST /api/hub/sync enregistre un lot de changements.
// Stockage : SQL Server (DATABASE_URL=mssql://…, base Calculator) ou SQLite (développement, tests).
import {nameOf, sameOrigin, userOf} from '../auth.mjs';

const ID = /^[A-Za-z0-9._:-]{1,120}$/;
const EMAIL = /^[^\s@<>"]{1,200}@[^\s@<>"]{1,120}$/;
const ROLES = ['editor', 'reader'];
const MAX_KEY = 300;
const MAX_VALUE = 20_000_000;
const MAX_BODY = 60_000_000;

export function hubRoutes(app, config, store, notifier) {
  const projectOut = (p, role) => ({id: p.id, owner: p.owner, role, revision: p.revision, updatedAt: p.updatedAt, updatedBy: p.updatedBy, data: JSON.parse(p.data)});

  /** Identifie l'utilisateur et le note dans la table des personnes. */
  async function identify(request, reply, write = false) {
    if (!config.hubSync) { reply.code(404).send({error: 'hub_sync_disabled'}); return null; }
    const user = userOf(config, request);
    if (!user) { reply.code(401).send({error: 'authentication_required'}); return null; }
    if (write && !sameOrigin(request, config)) { reply.code(403).send({error: 'origin'}); return null; }
    await store.touchUser(user, nameOf(config, request));
    return user;
  }

  app.get('/api/hub', async (request, reply) => {
    if (!config.hubSync) return {sync: false};
    const user = await identify(request, reply);
    if (!user) return;
    const [projects, projectEntries, userEntries] = [await store.visible(user), await store.projectEntries(user), await store.userEntries(user)];
    // ?summary=1 : seulement les révisions, pour vérifier régulièrement si un collègue a modifié quelque chose.
    if (request.query.summary) return {
      sync: true,
      user,
      projects: projects.map(p => ({id: p.id, revision: p.revision, role: p.role, updatedBy: p.updatedBy})),
      projectEntries: projectEntries.map(e => ({projectId: e.projectId, key: e.key, revision: e.revision, updatedBy: e.updatedBy})),
      userEntries: userEntries.map(e => ({key: e.key, revision: e.revision})),
    };
    return {
      sync: true,
      user,
      name: await store.userName(user),
      authMode: config.authMode,
      storage: store.kind,
      projects: projects.map(p => projectOut(p, p.role)),
      projectEntries: projectEntries.map(e => ({projectId: e.projectId, key: e.key, value: e.value, revision: e.revision, updatedAt: e.updatedAt, updatedBy: e.updatedBy})),
      userEntries: userEntries.map(e => ({key: e.key, value: e.value, revision: e.revision})),
    };
  });

  // Lot de changements. Chaque élément porte la révision sur laquelle il a été fait (0 = nouveau) ;
  // un élément modifié entre-temps est refusé (conflict) avec la version enregistrée.
  app.post('/api/hub/sync', {bodyLimit: MAX_BODY}, async (request, reply) => {
    const user = await identify(request, reply, true);
    if (!user) return;
    const body = request.body ?? {};
    const projects = Array.isArray(body.projects) ? body.projects : [];
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (projects.length > 2000 || entries.length > 5000) return reply.code(413).send({error: 'payload_too_large'});

    const events = [];
    const out = await store.transaction(async tx => {
      const results = {projects: [], entries: []};
      for (const change of projects) {
        const id = change?.id, base = Number(change?.revision ?? 0);
        if (typeof id !== 'string' || !ID.test(id) || !Number.isInteger(base) || base < 0) { results.projects.push({id, error: 'invalid'}); continue; }
        const validData = change.data && typeof change.data === 'object' && !Array.isArray(change.data);
        const data = validData ? JSON.stringify(change.data) : null;
        if (data && data.length > MAX_VALUE) { results.projects.push({id, error: 'too_large'}); continue; }
        const existing = await tx.getProject(id);
        if (!existing) {
          if (change.deleted) { results.projects.push({id, ok: true, deleted: true}); continue; }
          if (base !== 0) { results.projects.push({id, error: 'gone'}); continue; }
          if (!data) { results.projects.push({id, error: 'invalid'}); continue; }
          await tx.insertProject(id, user, data);
          results.projects.push({id, ok: true, revision: 1, role: 'owner', owner: user});
          continue;
        }
        const role = await tx.roleOf(existing, user);
        if (!role) { results.projects.push({id, error: 'id_taken'}); continue; }
        const conflict = () => results.projects.push({id, error: 'conflict', current: projectOut(existing, role)});
        if (change.deleted) {
          if (role !== 'owner') { results.projects.push({id, error: 'forbidden'}); continue; }
          if (await tx.deleteProject(id, base, user)) results.projects.push({id, ok: true, deleted: true});
          else conflict();
          continue;
        }
        if (role === 'reader') { results.projects.push({id, error: 'read_only', current: projectOut(existing, role)}); continue; }
        if (!data) { results.projects.push({id, error: 'invalid'}); continue; }
        if (await tx.updateProject(id, data, user, base)) {
          results.projects.push({id, ok: true, revision: base + 1});
          events.push(['onProject', {projectId: id, before: existing.data, after: change.data, actor: user}]);
        } else conflict();
      }

      for (const change of entries) {
        const key = change?.key, base = Number(change?.revision ?? 0), value = change?.value;
        const ref = {scope: change?.scope, projectId: change?.projectId, key};
        if (typeof key !== 'string' || !key || key.length > MAX_KEY || !Number.isInteger(base) || base < 0
          || (value !== null && (typeof value !== 'string' || value.length > MAX_VALUE))) { results.entries.push({...ref, error: 'invalid'}); continue; }
        if (change.scope === 'user') {
          const row = await tx.getUserEntry(user, key);
          const conflict = () => results.entries.push({...ref, error: 'conflict', current: row ? {value: row.value, revision: row.revision} : null});
          if (value === null) {
            if (!row || await tx.deleteUserEntry(user, key, base)) results.entries.push({...ref, ok: true, deleted: true});
            else conflict();
          } else if (!row) {
            if (base === 0) { await tx.insertUserEntry(user, key, value); results.entries.push({...ref, ok: true, revision: 1}); }
            else conflict();
          } else if (await tx.updateUserEntry(user, key, value, base)) results.entries.push({...ref, ok: true, revision: base + 1});
          else conflict();
          continue;
        }
        if (change.scope !== 'project' || typeof change.projectId !== 'string') { results.entries.push({...ref, error: 'invalid'}); continue; }
        const project = await tx.getProject(change.projectId);
        const role = project && await tx.roleOf(project, user);
        if (!role) { results.entries.push({...ref, error: project ? 'forbidden' : 'no_project'}); continue; }
        const row = await tx.getProjectEntry(change.projectId, key);
        const current = row ? {value: row.value, revision: row.revision, updatedAt: row.updatedAt, updatedBy: row.updatedBy} : null;
        if (role === 'reader') { results.entries.push({...ref, error: 'read_only', current}); continue; }
        const conflict = () => results.entries.push({...ref, error: 'conflict', current});
        if (value === null) {
          if (!row || await tx.deleteProjectEntry(change.projectId, key, base)) results.entries.push({...ref, ok: true, deleted: true});
          else conflict();
        } else if (!row) {
          if (base === 0) {
            await tx.insertProjectEntry(change.projectId, key, value, user);
            results.entries.push({...ref, ok: true, revision: 1});
            events.push(['onEntry', {projectId: change.projectId, key, before: null, after: value, actor: user}]);
          } else conflict();
        } else if (await tx.updateProjectEntry(change.projectId, key, value, user, base)) {
          results.entries.push({...ref, ok: true, revision: base + 1});
          events.push(['onEntry', {projectId: change.projectId, key, before: row.value, after: value, actor: user}]);
        } else conflict();
      }
      return results;
    });
    // Notifications après l'enregistrement, sans retarder la réponse.
    if (notifier) for (const [kind, args] of events) notifier.later(notifier[kind], args);
    return out;
  });

  // Photos liées à un projet (contrôle de chantier) : envoyées telles quelles (corps = image), lues par les membres.
  const IMAGE_TYPES = {'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/webp': [0x52, 0x49, 0x46, 0x46]};
  app.addContentTypeParser(Object.keys(IMAGE_TYPES), {parseAs: 'buffer', bodyLimit: 15_000_000}, (request, body, done) => done(null, body));
  app.post('/api/files', {bodyLimit: 15_000_000}, async (request, reply) => {
    const user = await identify(request, reply, true);
    if (!user) return;
    const type = String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    const data = request.body;
    const magic = IMAGE_TYPES[type];
    if (!magic || !Buffer.isBuffer(data) || !data.length || !magic.every((b, i) => data[i] === b)) return reply.code(415).send({error: 'image_required'});
    const projectId = String(request.query.projectId ?? '');
    const project = await store.getProject(projectId);
    const role = project && await store.roleOf(project, user);
    if (!role) return reply.code(404).send({error: 'not_found'});
    if (role === 'reader') return reply.code(403).send({error: 'read_only'});
    const name = String(request.query.name ?? 'photo').replace(/[\\/\r\n]/g, '_').slice(0, 200) || 'photo';
    const id = await store.saveFile(projectId, name, type, data, user);
    return {id, url: `/api/files/${id}`, size: data.length};
  });
  app.get('/api/files/:id', async (request, reply) => {
    const user = await identify(request, reply);
    if (!user) return;
    const id = Number(request.params.id);
    const file = Number.isSafeInteger(id) && id > 0 ? await store.getFile(id) : null;
    const project = file && await store.getProject(file.projectId);
    if (!project || !await store.roleOf(project, user)) return reply.code(404).send({error: 'not_found'});
    return reply.type(file.type).header('Cache-Control', 'private, max-age=31536000, immutable')
      .header('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`).send(Buffer.from(file.data));
  });

  // Notifications (cloche) : les 50 dernières et le nombre de non lues.
  app.get('/api/notifications', async (request, reply) => {
    const user = await identify(request, reply);
    if (!user) return;
    return {...await store.notifications(user, Math.min(Number(request.query.limit) || 50, 200)), mail: Boolean(notifier?.mailEnabled)};
  });
  app.post('/api/notifications/read', async (request, reply) => {
    const user = await identify(request, reply, true);
    if (!user) return;
    const id = request.body?.id;
    if (id != null && !Number.isSafeInteger(Number(id))) return reply.code(400).send({error: 'invalid'});
    await store.markRead(user, id == null ? null : Number(id));
    return {...await store.notifications(user, 50), mail: Boolean(notifier?.mailEnabled)};
  });

  // Membres d'un projet : visibles par tous les membres, modifiables par le propriétaire.
  const base = '/api/hub/projects/:id/members';
  const load = async (request, reply, user) => {
    const project = await store.getProject(request.params.id);
    const role = project && await store.roleOf(project, user);
    if (!role) { reply.code(404).send({error: 'not_found'}); return null; }
    return {project, role};
  };

  app.get(base, async (request, reply) => {
    const user = await identify(request, reply);
    const found = user && await load(request, reply, user);
    if (!found) return;
    return {role: found.role, ...await store.members(found.project.id)};
  });

  app.put(base, async (request, reply) => {
    const user = await identify(request, reply, true);
    const found = user && await load(request, reply, user);
    if (!found) return;
    if (found.role !== 'owner') return reply.code(403).send({error: 'owner_only'});
    const email = String(request.body?.email ?? '').trim().toLowerCase();
    const role = request.body?.role;
    if (!EMAIL.test(email)) return reply.code(400).send({error: 'invalid_email'});
    if (!ROLES.includes(role)) return reply.code(400).send({error: 'invalid_role'});
    if (email === found.project.owner) return reply.code(400).send({error: 'already_owner'});
    await store.setMember(found.project.id, email, role, user);
    return {role: found.role, ...await store.members(found.project.id)};
  });

  app.delete(`${base}/:email`, async (request, reply) => {
    const user = await identify(request, reply, true);
    const found = user && await load(request, reply, user);
    if (!found) return;
    const email = String(request.params.email).toLowerCase();
    // Le propriétaire retire qui il veut ; un membre peut quitter le projet.
    if (found.role !== 'owner' && email !== user) return reply.code(403).send({error: 'owner_only'});
    await store.removeMember(found.project.id, email, user);
    return {role: email === user ? null : found.role, ...await store.members(found.project.id)};
  });

  // Personnes déjà connues (connectées au moins une fois), pour proposer des adresses.
  app.get('/api/hub/users', async (request, reply) => {
    const user = await identify(request, reply);
    if (!user) return;
    return {users: await store.searchUsers(String(request.query.q ?? '').slice(0, 80))};
  });
}
