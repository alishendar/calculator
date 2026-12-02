// Stockage de l'espace de travail dans SQLite : développement et tests (sans DATABASE_URL).
// Même interface que mssql.mjs ; toutes les méthodes sont asynchrones.
export function sqliteHubStore(db) {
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
    allUsers: db.prepare(`SELECT email, name FROM users WHERE email <> ''`),
    allProjects: db.prepare('SELECT id, owner, data FROM hub_projects'),
    addMember: db.prepare(`INSERT INTO hub_members (project_id, email, role, added_at, added_by) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (project_id, email) DO NOTHING`),
    notify: db.prepare(`INSERT INTO notifications (email, kind, title, body, link, project_id, actor, dedupe, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (email, dedupe) DO NOTHING`),
    notifications: db.prepare(`SELECT id, kind, title, body, link, project_id, actor, created_at, read_at FROM notifications
      WHERE email = ? ORDER BY created_at DESC, id DESC LIMIT ?`),
    unread: db.prepare('SELECT COUNT(*) AS n FROM notifications WHERE email = ? AND read_at IS NULL'),
    readAll: db.prepare('UPDATE notifications SET read_at = ? WHERE email = ? AND read_at IS NULL'),
    readOne: db.prepare('UPDATE notifications SET read_at = ? WHERE email = ? AND id = ? AND read_at IS NULL'),
    mailed: db.prepare('UPDATE notifications SET mailed_at = ? WHERE id = ?'),
    saveFile: db.prepare('INSERT INTO project_files (project_id, name, type, size, data, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    file: db.prepare('SELECT project_id, name, type, data FROM project_files WHERE id = ?'),
  };
  const now = () => new Date().toISOString();
  const project = r => r && {id: r.id, owner: r.owner, data: r.data, revision: r.revision, updatedAt: r.updated_at, updatedBy: r.updated_by};
  const entry = r => r && {value: r.value, revision: r.revision, updatedAt: r.updated_at, updatedBy: r.updated_by};

  const tx = {
    async getProject(id) { return project(q.project.get(id)); },
    async roleOf(p, email) { return p.owner === email ? 'owner' : q.member.get(p.id, email)?.role ?? null; },
    async insertProject(id, owner, data) { const t = now(); q.insertProject.run(id, owner, data, t, t, owner); },
    async updateProject(id, data, email, base) { return q.updateProject.run(data, now(), email, id, base).changes > 0; },
    async deleteProject(id, base) { return q.deleteProject.run(id, base).changes > 0; },
    async getProjectEntry(pid, key) { return entry(q.projectEntry.get(pid, key)); },
    async insertProjectEntry(pid, key, value, email) { q.insertProjectEntry.run(pid, key, value, now(), email); },
    async updateProjectEntry(pid, key, value, email, base) { return q.updateProjectEntry.run(value, now(), email, pid, key, base).changes > 0; },
    async deleteProjectEntry(pid, key, base) { return q.deleteProjectEntry.run(pid, key, base).changes > 0; },
    async getUserEntry(email, key) { return entry(q.userEntry.get(email, key)); },
    async insertUserEntry(email, key, value) { q.insertUserEntry.run(email, key, value, now()); },
    async updateUserEntry(email, key, value, base) { return q.updateUserEntry.run(value, now(), email, key, base).changes > 0; },
    async deleteUserEntry(email, key, base) { return q.deleteUserEntry.run(email, key, base).changes > 0; },
  };

  return {
    kind: 'sqlite',
    ...tx,
    async touchUser(email, name) { const t = now(); q.seen.run(email, name ?? '', t, t); },
    async visible(email) { return q.visible.all(email).map(r => ({...project(r), role: r.role})); },
    async projectEntries(email) { return q.projectEntries.all(email).map(e => ({projectId: e.project_id, key: e.key, ...entry(e)})); },
    async userEntries(email) { return q.userEntries.all(email).map(e => ({key: e.key, value: e.value, revision: e.revision})); },
    async transaction(fn) {
      db.exec('BEGIN IMMEDIATE');
      try { const r = await fn(tx); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    async members(id) {
      const p = q.project.get(id);
      return {
        owner: {email: p.owner, name: q.userName.get(p.owner)?.name ?? ''},
        members: q.members.all(id).map(m => ({email: m.email, name: m.name ?? '', role: m.role, addedAt: m.added_at})),
      };
    },
    async setMember(id, email, role, by) { q.setMember.run(id, email, role, now(), by); },
    async removeMember(id, email) { q.removeMember.run(id, email); },
    async userName(email) { return q.userName.get(email)?.name ?? ''; },
    async searchUsers(text) {
      const like = `%${text.replace(/[\\%_]/g, c => '\\' + c)}%`;
      return q.users.all(like).map(u => ({email: u.email, name: u.name ?? ''}));
    },
    // ---- personnes et notifications
    /** Propriétaire et membres d'un projet. */
    async people(id) {
      const p = q.project.get(id);
      if (!p) return [];
      return [{email: p.owner, name: q.userName.get(p.owner)?.name ?? '', role: 'owner'},
        ...q.members.all(id).map(m => ({email: m.email, name: m.name ?? '', role: m.role}))];
    },
    async knownUsers() { return q.allUsers.all().map(u => ({email: u.email, name: u.name ?? ''})); },
    /** Ajoute un membre s'il n'a pas encore accès (ne change jamais un rôle existant). */
    async ensureMember(id, email, role, by) {
      const p = q.project.get(id);
      if (!p || p.owner === email) return false;
      return q.addMember.run(id, email, role, now(), by).changes > 0;
    },
    async allProjects() { return q.allProjects.all().map(p => ({id: p.id, owner: p.owner, data: p.data})); },
    /** Crée une notification ; null si elle existe déjà (même clé de dédoublonnage). */
    async notify(email, n) {
      const r = q.notify.run(email, n.kind, n.title, n.body ?? '', n.link ?? '', n.projectId ?? null, n.actor ?? null, n.dedupe, now());
      return r.changes ? Number(r.lastInsertRowid) : null;
    },
    async notifications(email, limit = 50) {
      return {
        unread: q.unread.get(email).n,
        items: q.notifications.all(email, limit).map(n => ({id: n.id, kind: n.kind, title: n.title, body: n.body, link: n.link,
          projectId: n.project_id, actor: n.actor, createdAt: n.created_at, read: Boolean(n.read_at)})),
      };
    },
    async markRead(email, id) { id == null ? q.readAll.run(now(), email) : q.readOne.run(now(), email, id); },
    async markMailed(id) { q.mailed.run(now(), id); },
    async saveFile(projectId, name, type, data, email) {
      return Number(q.saveFile.run(projectId, name, type, data.length, data, email, now()).lastInsertRowid);
    },
    async getFile(id) {
      const f = q.file.get(id);
      return f && {projectId: f.project_id, name: f.name, type: f.type, data: Buffer.from(f.data)};
    },
    async close() {},
  };
}
