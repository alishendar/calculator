// Espace de travail enregistré dans la base (frontend/hub-sync.js).
//  - projets de l'accueil (un enregistrement par projet, révision pour le verrouillage optimiste) ;
//  - membres d'un projet : propriétaire, éditeurs, lecteurs ;
//  - données des outils : clés du navigateur liées à un projet (partagées avec ses membres)
//    ou personnelles (réglages, bibliothèques) ;
// GET /api/hub donne tout ce que l'utilisateur peut voir ; POST /api/hub/sync enregistre un lot de changements.
import {nameOf, sameOrigin, userOf} from '../auth.mjs';

const ID = /^[A-Za-z0-9._:-]{1,120}$/;
const EMAIL = /^[^\s@<>"]{1,200}@[^\s@<>"]{1,120}$/;
const ROLES = ['editor', 'reader'];
const MAX_KEY = 300;
const MAX_VALUE = 20_000_000;
const MAX_BODY = 60_000_000;
// Clé personnelle réservée : ordre des projets et projet actif.
export const HUB_STATE_KEY = '#hub';

export function hubRoutes(app, config, db) {
  const now = () => new Date().toISOString();
  const q = {
    seen: db.prepare(`INSERT INTO users (email, name, first_seen, last_seen) VALUES (?, ?, ?, ?)
      ON CONFLICT (email) DO UPDATE SET name = COALESCE(NULLIF(excluded.name, ''), users.name), last_seen = excluded.last_seen`),
    visible: db.prepare(`SELECT p.id, p.owner, p.data, p.revision, p.updated_at, p.updated_by,
        CASE WHEN p.owner = ?1 THEN 'owner' ELSE m.role END AS role
      FROM hub_projects p LEFT JOIN hub_members m ON m.project_id = p.id AND m.email = ?1
      WHERE p.owner = ?1 OR m.email IS NOT NULL ORDER BY p.created_at`),
    project: db.prepare('SELECT id, owner, data, revision, updated_at, updated_by FROM hub_projects WHERE id = ?'),
    member: db.prepare('SELECT role FROM hub_members WHERE project_id = ? AND email = ?'),
    insertProject: db.prepare('INSERT INTO hub_projects (id, owner, data, revision, created_at, updated_at, updated_by) VALUES (?, ?, ?, 1, ?, ?, ?)'),
    updateProject: db.prepare('UPDATE hub_projects SET data = ?, revision = revision + 1, updated_at = ?, updated_by = ? WHERE id = ? AND revision = ?'),
    deleteProject: db.prepare('DELETE FROM hub_projects WHERE id = ? AND revision = ?'),
    projectEntries: db.prepare(`SELECT e.project_id, e.key, e.value, e.revision, e.updated_at, e.updated_by FROM project_entries e
      JOIN hub_projects p ON p.id = e.project_id LEFT JOIN hub_members m ON m.project_id = p.id AND m.email = ?1
      WHERE p.owner = ?1 OR m.email IS NOT NULL`),
    projectEntry: db.prepare('SELECT value, revision, updated_at, updated_by FROM project_entries WHERE project_id = ? AND key = ?'),
    insertProjectEntry: db.prepare('INSERT INTO project_entries (project_id, key, value, revision, updated_at, updated_by) VALUES (?, ?, ?, 1, ?, ?)'),
    updateProjectEntry: db.prepare('UPDATE project_entries SET value = ?, revision = revision + 1, updated_at = ?, updated_by = ? WHERE project_id = ? AND key = ? AND revision = ?'),
    deleteProjectEntry: db.prepare('DELETE FROM project_entries WHERE project_id = ? AND key = ? AND revision = ?'),
    userEntries: db.prepare('SELECT key, value, revision, updated_at FROM user_entries WHERE email = ?'),
    userEntry: db.prepare('SELECT value, revision FROM user_entries WHERE email = ? AND key = ?'),
    insertUserEntry: db.prepare('INSERT INTO user_entries (email, key, value, revision, updated_at) VALUES (?, ?, ?, 1, ?)'),
    updateUserEntry: db.prepare('UPDATE user_entries SET value = ?, revision = revision + 1, updated_at = ? WHERE email = ? AND key = ? AND revision = ?'),
    deleteUserEntry: db.prepare('DELETE FROM user_entries WHERE email = ? AND key = ? AND revision = ?'),
    members: db.prepare(`SELECT m.email, m.role, m.added_at, u.name FROM hub_members m LEFT JOIN users u ON u.email = m.email
      WHERE m.project_id = ? ORDER BY m.email`),
    setMember: db.prepare(`INSERT INTO hub_members (project_id, email, role, added_at, added_by) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (project_id, email) DO UPDATE SET role = excluded.role`),
    removeMember: db.prepare('DELETE FROM hub_members WHERE project_id = ? AND email = ?'),
    userName: db.prepare('SELECT name FROM users WHERE email = ?'),
    users: db.prepare(`SELECT email, name FROM users WHERE email LIKE ?1 ESCAPE '\\' OR name LIKE ?1 ESCAPE '\\' ORDER BY last_seen DESC LIMIT 20`),
  };

  /** Rôle de l'utilisateur sur un projet existant : owner | editor | reader | null. */
  const roleOf = (project, user) => project.owner === user ? 'owner' : q.member.get(project.id, user)?.role ?? null;
  const projectOut = (p, role) => ({id: p.id, owner: p.owner, role, revision: p.revision, updatedAt: p.updated_at, updatedBy: p.updated_by, data: JSON.parse(p.data)});

  /** Identifie l'utilisateur et le note dans la table des utilisateurs. */
  function identify(request, reply, write = false) {
    if (!config.hubSync) { reply.code(404).send({error: 'hub_sync_disabled'}); return null; }
    const user = userOf(config, request);
    if (!user) { reply.code(401).send({error: 'authentication_required'}); return null; }
    if (write && !sameOrigin(request, config)) { reply.code(403).send({error: 'origin'}); return null; }
    const t = now();
    q.seen.run(user, nameOf(config, request), t, t);
    return user;
  }

  app.get('/api/hub', async (request, reply) => {
    if (!config.hubSync) return {sync: false};
    const user = identify(request, reply);
    if (!user) return;
    const own = q.userEntries.all(user);
    // ?summary=1 : seulement les révisions, pour vérifier régulièrement si un collègue a modifié quelque chose.
    if (request.query.summary) return {
      sync: true,
      user,
      projects: q.visible.all(user).map(p => ({id: p.id, revision: p.revision, role: p.role, updatedBy: p.updated_by})),
      projectEntries: q.projectEntries.all(user).map(e => ({projectId: e.project_id, key: e.key, revision: e.revision, updatedBy: e.updated_by})),
      userEntries: own.map(e => ({key: e.key, revision: e.revision})),
    };
    return {
      sync: true,
      user,
      name: q.userName.get(user)?.name ?? '',
      authMode: config.authMode,
      projects: q.visible.all(user).map(p => projectOut(p, p.role)),
      projectEntries: q.projectEntries.all(user).map(e => ({projectId: e.project_id, key: e.key, value: e.value, revision: e.revision, updatedAt: e.updated_at, updatedBy: e.updated_by})),
      userEntries: own.map(e => ({key: e.key, value: e.value, revision: e.revision})),
    };
  });

  // Lot de changements. Chaque élément porte la révision sur laquelle il a été fait (0 = nouveau) ;
  // un élément modifié entre-temps est refusé (conflict) avec la version enregistrée.
  app.post('/api/hub/sync', {bodyLimit: MAX_BODY}, async (request, reply) => {
    const user = identify(request, reply, true);
    if (!user) return;
    const body = request.body ?? {};
    const projects = Array.isArray(body.projects) ? body.projects : [];
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (projects.length > 2000 || entries.length > 5000) return reply.code(413).send({error: 'payload_too_large'});
    const results = {projects: [], entries: []};
    const t = now();

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const change of projects) {
        const id = change?.id, base = Number(change?.revision ?? 0);
        if (typeof id !== 'string' || !ID.test(id) || !Number.isInteger(base) || base < 0) { results.projects.push({id, error: 'invalid'}); continue; }
        const existing = q.project.get(id);
        if (!existing) {
          if (change.deleted) { results.projects.push({id, ok: true, deleted: true}); continue; }
          if (base !== 0) { results.projects.push({id, error: 'gone'}); continue; }
          if (!change.data || typeof change.data !== 'object' || Array.isArray(change.data)) { results.projects.push({id, error: 'invalid'}); continue; }
          const data = JSON.stringify(change.data);
          if (data.length > MAX_VALUE) { results.projects.push({id, error: 'too_large'}); continue; }
          q.insertProject.run(id, user, data, t, t, user);
          results.projects.push({id, ok: true, revision: 1, role: 'owner', owner: user});
          continue;
        }
        const role = roleOf(existing, user);
        if (!role) { results.projects.push({id, error: 'id_taken'}); continue; }
        const conflict = () => results.projects.push({id, error: 'conflict', current: projectOut(existing, role)});
        if (change.deleted) {
          if (role !== 'owner') { results.projects.push({id, error: 'forbidden'}); continue; }
          if (q.deleteProject.run(id, base).changes) results.projects.push({id, ok: true, deleted: true});
          else conflict();
          continue;
        }
        if (role === 'reader') { results.projects.push({id, error: 'read_only', current: projectOut(existing, role)}); continue; }
        if (!change.data || typeof change.data !== 'object' || Array.isArray(change.data)) { results.projects.push({id, error: 'invalid'}); continue; }
        const data = JSON.stringify(change.data);
        if (data.length > MAX_VALUE) { results.projects.push({id, error: 'too_large'}); continue; }
        if (q.updateProject.run(data, t, user, id, base).changes) results.projects.push({id, ok: true, revision: base + 1});
        else conflict();
      }

      for (const change of entries) {
        const key = change?.key, base = Number(change?.revision ?? 0), value = change?.value;
        const ref = {scope: change?.scope, projectId: change?.projectId, key};
        if (typeof key !== 'string' || !key || key.length > MAX_KEY || !Number.isInteger(base) || base < 0
          || (value !== null && (typeof value !== 'string' || value.length > MAX_VALUE))) { results.entries.push({...ref, error: 'invalid'}); continue; }
        if (change.scope === 'user') {
          const row = q.userEntry.get(user, key);
          const conflict = () => results.entries.push({...ref, error: 'conflict', current: row ? {value: row.value, revision: row.revision} : null});
          if (value === null) {
            if (!row) results.entries.push({...ref, ok: true, deleted: true});
            else if (q.deleteUserEntry.run(user, key, base).changes) results.entries.push({...ref, ok: true, deleted: true});
            else conflict();
          } else if (!row) {
            if (base === 0) { q.insertUserEntry.run(user, key, value, t); results.entries.push({...ref, ok: true, revision: 1}); }
            else conflict();
          } else if (q.updateUserEntry.run(value, t, user, key, base).changes) results.entries.push({...ref, ok: true, revision: base + 1});
          else conflict();
          continue;
        }
        if (change.scope !== 'project' || typeof change.projectId !== 'string') { results.entries.push({...ref, error: 'invalid'}); continue; }
        const project = q.project.get(change.projectId);
        const role = project && roleOf(project, user);
        if (!role) { results.entries.push({...ref, error: project ? 'forbidden' : 'no_project'}); continue; }
        const row = q.projectEntry.get(change.projectId, key);
        const current = row ? {value: row.value, revision: row.revision, updatedAt: row.updated_at, updatedBy: row.updated_by} : null;
        if (role === 'reader') { results.entries.push({...ref, error: 'read_only', current}); continue; }
        const conflict = () => results.entries.push({...ref, error: 'conflict', current});
        if (value === null) {
          if (!row) results.entries.push({...ref, ok: true, deleted: true});
          else if (q.deleteProjectEntry.run(change.projectId, key, base).changes) results.entries.push({...ref, ok: true, deleted: true});
          else conflict();
        } else if (!row) {
          if (base === 0) { q.insertProjectEntry.run(change.projectId, key, value, t, user); results.entries.push({...ref, ok: true, revision: 1}); }
          else conflict();
        } else if (q.updateProjectEntry.run(value, t, user, change.projectId, key, base).changes) results.entries.push({...ref, ok: true, revision: base + 1});
        else conflict();
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return results;
  });

  // Membres d'un projet : visibles par tous les membres, modifiables par le propriétaire.
  const base = '/api/hub/projects/:id/members';
  const load = (request, reply, user) => {
    const project = q.project.get(request.params.id);
    const role = project && roleOf(project, user);
    if (!role) { reply.code(404).send({error: 'not_found'}); return null; }
    return {project, role};
  };
  const list = project => ({
    owner: {email: project.owner, name: q.userName.get(project.owner)?.name ?? ''},
    members: q.members.all(project.id).map(m => ({email: m.email, name: m.name ?? '', role: m.role, addedAt: m.added_at})),
  });

  app.get(base, async (request, reply) => {
    const user = identify(request, reply);
    const found = user && load(request, reply, user);
    if (!found) return;
    return {role: found.role, ...list(found.project)};
  });

  app.put(base, async (request, reply) => {
    const user = identify(request, reply, true);
    const found = user && load(request, reply, user);
    if (!found) return;
    if (found.role !== 'owner') return reply.code(403).send({error: 'owner_only'});
    const email = String(request.body?.email ?? '').trim().toLowerCase();
    const role = request.body?.role;
    if (!EMAIL.test(email)) return reply.code(400).send({error: 'invalid_email'});
    if (!ROLES.includes(role)) return reply.code(400).send({error: 'invalid_role'});
    if (email === found.project.owner) return reply.code(400).send({error: 'already_owner'});
    q.setMember.run(found.project.id, email, role, now(), user);
    return {role: found.role, ...list(found.project)};
  });

  app.delete(`${base}/:email`, async (request, reply) => {
    const user = identify(request, reply, true);
    const found = user && load(request, reply, user);
    if (!found) return;
    const email = String(request.params.email).toLowerCase();
    // Le propriétaire retire qui il veut ; un membre peut quitter le projet.
    if (found.role !== 'owner' && email !== user) return reply.code(403).send({error: 'owner_only'});
    q.removeMember.run(found.project.id, email);
    return {role: email === user ? null : found.role, ...list(found.project)};
  });

  // Personnes déjà connues (connectées au moins une fois), pour proposer des adresses.
  app.get('/api/hub/users', async (request, reply) => {
    const user = identify(request, reply);
    if (!user) return;
    const text = String(request.query.q ?? '').slice(0, 80).replace(/[\\%_]/g, c => '\\' + c);
    return {users: q.users.all(`%${text}%`).map(u => ({email: u.email, name: u.name ?? ''}))};
  });
}
