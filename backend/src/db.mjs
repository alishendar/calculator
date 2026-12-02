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
  // Espace de travail partagé (hub) : projets, membres, données des outils et réglages de chaque utilisateur.
  // La base est la référence ; le navigateur n'en garde qu'une copie de travail (frontend/hub-sync.js).
  `CREATE TABLE users (
     email      TEXT PRIMARY KEY,
     name       TEXT,
     first_seen TEXT NOT NULL,
     last_seen  TEXT NOT NULL
   );
   CREATE TABLE hub_projects (
     id         TEXT    PRIMARY KEY,
     owner      TEXT    NOT NULL,
     data       TEXT    NOT NULL,          -- JSON : le projet tel que l'accueil le garde
     revision   INTEGER NOT NULL DEFAULT 1,
     created_at TEXT    NOT NULL,
     updated_at TEXT    NOT NULL,
     updated_by TEXT    NOT NULL
   );
   CREATE INDEX hub_projects_owner ON hub_projects (owner);
   CREATE TABLE hub_members (
     project_id TEXT NOT NULL REFERENCES hub_projects (id) ON DELETE CASCADE,
     email      TEXT NOT NULL,
     role       TEXT NOT NULL CHECK (role IN ('editor', 'reader')),
     added_at   TEXT NOT NULL,
     added_by   TEXT NOT NULL,
     PRIMARY KEY (project_id, email)
   );
   CREATE INDEX hub_members_email ON hub_members (email);
   CREATE TABLE project_entries (            -- données d'outil liées à un projet (clé du navigateur)
     project_id TEXT    NOT NULL REFERENCES hub_projects (id) ON DELETE CASCADE,
     key        TEXT    NOT NULL,
     value      TEXT    NOT NULL,
     revision   INTEGER NOT NULL DEFAULT 1,
     updated_at TEXT    NOT NULL,
     updated_by TEXT    NOT NULL,
     PRIMARY KEY (project_id, key)
   );
   CREATE TABLE user_entries (               -- réglages et données personnelles (clé du navigateur)
     email      TEXT    NOT NULL,
     key        TEXT    NOT NULL,
     value      TEXT    NOT NULL,
     revision   INTEGER NOT NULL DEFAULT 1,
     updated_at TEXT    NOT NULL,
     PRIMARY KEY (email, key)
   );`,
  // Notifications du site (tâche attribuée, PV, double contrôle, rappel) et personnes rattachées automatiquement.
  `CREATE TABLE notifications (
     id         INTEGER PRIMARY KEY AUTOINCREMENT,
     email      TEXT NOT NULL,
     kind       TEXT NOT NULL,
     title      TEXT NOT NULL,
     body       TEXT NOT NULL DEFAULT '',
     link       TEXT NOT NULL DEFAULT '',
     project_id TEXT,
     actor      TEXT,
     dedupe     TEXT NOT NULL,
     created_at TEXT NOT NULL,
     read_at    TEXT,
     mailed_at  TEXT,
     UNIQUE (email, dedupe)
   );
   CREATE INDEX notifications_list ON notifications (email, created_at DESC);`,
  // Fichiers liés à un projet (photos de chantier) : gardés sur le serveur au lieu du navigateur.
  `CREATE TABLE project_files (
     id         INTEGER PRIMARY KEY AUTOINCREMENT,
     project_id TEXT NOT NULL REFERENCES hub_projects (id) ON DELETE CASCADE,
     name       TEXT NOT NULL,
     type       TEXT NOT NULL,
     size       INTEGER NOT NULL,
     data       BLOB NOT NULL,
     created_by TEXT NOT NULL,
     created_at TEXT NOT NULL
   );
   CREATE INDEX project_files_project ON project_files (project_id);`,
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
