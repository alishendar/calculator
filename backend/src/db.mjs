// Stockage des projets (SQLite intégré à Node 22, aucune dépendance).
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';

const MIGRATIONS = [
  `CREATE TABLE projects (
     owner      TEXT    NOT NULL,
     tool       TEXT    NOT NULL,          -- charges | facade
     id         TEXT    NOT NULL,
     meta       TEXT    NOT NULL,          -- JSON : date, numéro, nom…
     payload    TEXT    NOT NULL,          -- JSON : données de l'outil
     revision   INTEGER NOT NULL DEFAULT 1,
     created_at TEXT    NOT NULL,
     updated_at TEXT    NOT NULL,
     PRIMARY KEY (owner, tool, id)
   );
   CREATE INDEX projects_list ON projects (owner, tool, updated_at DESC);`,
];

export function openDatabase(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), {recursive: true});
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const version = db.prepare('PRAGMA user_version').get().user_version;
  for (let v = version; v < MIGRATIONS.length; v++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return db;
}

/** Accès aux projets d'un outil, toujours limité à un propriétaire. */
export function projectStore(db, tool) {
  const q = {
    list: db.prepare('SELECT id, meta, revision, created_at, updated_at FROM projects WHERE owner = ? AND tool = ? ORDER BY updated_at DESC LIMIT 1000'),
    get: db.prepare('SELECT id, meta, payload, revision, created_at, updated_at FROM projects WHERE owner = ? AND tool = ? AND id = ?'),
    insert: db.prepare('INSERT INTO projects (owner, tool, id, meta, payload, revision, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)'),
    upsert: db.prepare(`INSERT INTO projects (owner, tool, id, meta, payload, revision, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT (owner, tool, id) DO UPDATE SET meta = excluded.meta, payload = excluded.payload, revision = revision + 1, updated_at = excluded.updated_at`),
    update: db.prepare('UPDATE projects SET meta = ?, payload = ?, revision = revision + 1, updated_at = ? WHERE owner = ? AND tool = ? AND id = ? AND revision = ?'),
    remove: db.prepare('DELETE FROM projects WHERE owner = ? AND tool = ? AND id = ?'),
    removeAt: db.prepare('DELETE FROM projects WHERE owner = ? AND tool = ? AND id = ? AND revision = ?'),
  };
  const row = r => r && {id: r.id, meta: JSON.parse(r.meta), revision: r.revision, createdAt: r.created_at, updatedAt: r.updated_at,
    ...(r.payload !== undefined ? {payload: JSON.parse(r.payload)} : {})};
  const now = () => new Date().toISOString();
  return {
    list: owner => q.list.all(owner, tool).map(row),
    get: (owner, id) => row(q.get.get(owner, tool, id)),
    insert(owner, id, meta, payload) {
      const t = now();
      q.insert.run(owner, tool, id, JSON.stringify(meta), JSON.stringify(payload), t, t);
      return this.get(owner, id);
    },
    upsert(owner, id, meta, payload) {
      const t = now();
      q.upsert.run(owner, tool, id, JSON.stringify(meta), JSON.stringify(payload), t, t);
      return this.get(owner, id);
    },
    /** null si la révision ne correspond plus (modifié ailleurs). */
    update(owner, id, revision, meta, payload) {
      const r = q.update.run(JSON.stringify(meta), JSON.stringify(payload), now(), owner, tool, id, revision);
      return r.changes ? this.get(owner, id) : null;
    },
    remove: (owner, id, revision) => (revision === undefined ? q.remove.run(owner, tool, id) : q.removeAt.run(owner, tool, id, revision)).changes > 0,
  };
}
