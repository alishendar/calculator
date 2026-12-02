// Stockage de l'espace de travail dans SQL Server (base Calculator, SOTDATA01\outsystems).
// DATABASE_URL=mssql://utilisateur:motdepasse@sotdata01.sottas.ch/Calculator?instanceName=outsystems&trustServerCertificate=true
// Tables : T_User, T_Project (+ HubId/HubData), T_ProjectMember, T_ProjectData, T_UserData, T_AuditEvent
// (migrations/mssql/0002_hub.sql, appliquée au démarrage).
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sql from 'mssql';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations/mssql');
const truthy = (value, fallback) => value == null || value === '' ? fallback : ['1', 'true', 'yes', 'oui'].includes(value.toLowerCase());
const ROLE_IN = {editor: 'editor', reader: 'viewer'};
const ROLE_OUT = {owner: 'owner', editor: 'editor', viewer: 'reader'};

/** Traduit DATABASE_URL (mssql://…) en configuration du pilote. Même format que l'ancienne plateforme. */
export function parseMssqlUrl(raw) {
  const url = new URL(raw.replace(/^sqlserver:/i, 'mssql:'));
  const q = url.searchParams;
  const database = decodeURIComponent(url.pathname.replace(/^\//, '')) || q.get('database') || '';
  if (!url.hostname) throw Error('DATABASE_URL : nom du serveur SQL Server manquant.');
  if (!database) throw Error('DATABASE_URL : nom de la base manquant (…/Calculator).');
  const instanceName = q.get('instanceName') ?? q.get('instance');
  return {
    server: url.hostname,
    database,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    ...(q.get('domain') ? {domain: q.get('domain')} : {}),
    ...(instanceName ? {} : {port: url.port ? Number(url.port) : 1433}),
    connectionTimeout: Number(q.get('connectTimeout') ?? 15_000),
    requestTimeout: Number(q.get('requestTimeout') ?? 60_000),
    pool: {min: 0, max: 10, propagateCreateError: true},
    options: {
      ...(instanceName ? {instanceName} : {}),
      encrypt: truthy(q.get('encrypt'), true),
      trustServerCertificate: truthy(q.get('trustServerCertificate'), false),
      useUTC: true,
      appName: 'Calculator (sottas-statique)',
    },
  };
}

// Paramètres : {nom: [type, valeur]}.
const S = v => [sql.NVarChar(400), v];
const T = v => [sql.NVarChar(sql.MAX), v];
const I = v => [sql.Int, v];
async function run(target, text, params = {}) {
  const request = new sql.Request(target);
  for (const [name, [type, value]] of Object.entries(params)) request.input(name, type, value);
  return request.query(text);
}

/** Numéro, nom et date d'archivage recopiés du projet pour SSMS. */
function columns(data) {
  let p = {};
  try { p = JSON.parse(data) ?? {}; } catch { /* contrôlé avant */ }
  const archived = typeof p.archivedAt === 'string' && !Number.isNaN(Date.parse(p.archivedAt)) ? new Date(p.archivedAt) : null;
  return {number: String(p.number ?? '').slice(0, 120), name: String(p.name ?? '').slice(0, 250), archived};
}

/** Applique, dans l'ordre, les fichiers migrations/mssql/NNNN_nom.sql absents de T_SchemaVersion. */
export async function migrate(pool) {
  const files = fs.readdirSync(migrationsDir).filter(f => /^\d{4}_.+\.sql$/.test(f)).sort();
  const done = [];
  for (const file of files) {
    const name = file.replace(/\.sql$/, '');
    const tx = new sql.Transaction(pool);
    await tx.begin();
    try {
      await run(tx, `EXEC sp_getapplock @Resource = N'calculator-migrations', @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 120000`);
      const table = (await run(tx, `SELECT OBJECT_ID(N'dbo.T_SchemaVersion', N'U') AS id`)).recordset[0].id;
      const applied = table && (await run(tx, 'SELECT 1 AS x FROM dbo.T_SchemaVersion WHERE Name = @name', {name: S(name)})).recordset.length;
      if (applied) { await tx.commit(); continue; }
      const text = fs.readFileSync(path.join(migrationsDir, file), 'utf8').replace(/\r\n/g, '\n');
      for (const batch of text.split(/^\s*GO\s*$/im)) if (batch.trim()) await new sql.Request(tx).batch(batch);
      await run(tx, `IF NOT EXISTS (SELECT 1 FROM dbo.T_SchemaVersion WHERE Name = @name) INSERT INTO dbo.T_SchemaVersion (Name) VALUES (@name)`, {name: S(name)});
      await tx.commit();
      done.push(name);
    } catch (e) {
      await tx.rollback().catch(() => {});
      throw Error(`Migration ${name} : ${e.message}`);
    }
  }
  return done;
}

export async function mssqlHubStore(databaseUrl, log = console) {
  const pool = new sql.ConnectionPool(parseMssqlUrl(databaseUrl));
  await pool.connect();
  const applied = await migrate(pool);
  if (applied.length) log.info?.(`SQL Server : migration(s) appliquée(s) ${applied.join(', ')}`);

  const ids = new Map(); // e-mail → PK_User

  /** Identifiant de la personne ; créée si besoin (partage avant sa première connexion). */
  async function userId(target, email, name = '', oid = '', tenant = '') {
    if (!name && !oid && ids.has(email)) return ids.get(email);
    const text = `
      DECLARE @id int = (SELECT TOP 1 PK_User FROM dbo.T_User WHERE @oid <> N'' AND EntraObjectId = @oid);
      IF @id IS NULL SET @id = (SELECT TOP 1 PK_User FROM dbo.T_User WHERE Email = @email ORDER BY PK_User);
      IF @id IS NULL BEGIN
        INSERT INTO dbo.T_User (EntraObjectId, TenantId, Email, DisplayName)
        VALUES (CASE WHEN @oid <> N'' THEN @oid ELSE N'email:' + @email END, @tenant, @email, @name);
        SET @id = SCOPE_IDENTITY();
      END ELSE IF @name <> N'' OR @oid <> N'' OR @touch = 1
        UPDATE dbo.T_User SET Email = @email, LastSeenAt = SYSUTCDATETIME(),
          DisplayName = CASE WHEN @name <> N'' THEN @name ELSE DisplayName END,
          EntraObjectId = CASE WHEN @oid <> N'' THEN @oid ELSE EntraObjectId END,
          TenantId = CASE WHEN @tenant <> N'' THEN @tenant ELSE TenantId END
        WHERE PK_User = @id;
      SELECT @id AS id;`;
    const params = {email: S(email), name: S(name), oid: S(oid), tenant: S(tenant), touch: I(name || oid ? 1 : 0)};
    let r;
    try { r = await run(target, text, params); }
    catch (e) { if (e.number === 2627 || e.number === 2601) r = await run(target, text, params); else throw e; } // création simultanée
    const id = r.recordset[0].id;
    ids.set(email, id);
    return id;
  }

  const lastSeen = new Map();
  const audit = (target, uid, action, entityType, entityId, details = {}) => run(target,
    `INSERT INTO dbo.T_AuditEvent (FK_ActorUser, Action, EntityType, EntityId, Details) VALUES (@uid, @action, @type, @entity, @details)`,
    {uid: I(uid), action: S(action), type: S(entityType), entity: S(String(entityId)), details: T(JSON.stringify(details))});

  const PROJECT_COLUMNS = `p.PK_Project AS pk, p.HubId AS id, o.Email AS owner, p.FK_CreatedByUser AS ownerId, p.HubData AS data,
      p.Revision AS revision, p.UpdatedAt AS updatedAt, COALESCE(u.Email, o.Email) AS updatedBy`;
  const PROJECT_FROM = `FROM dbo.T_Project p JOIN dbo.T_User o ON o.PK_User = p.FK_CreatedByUser LEFT JOIN dbo.T_User u ON u.PK_User = p.FK_UpdatedByUser`;
  const PROJECT = `SELECT ${PROJECT_COLUMNS} ${PROJECT_FROM}`;
  const iso = d => d instanceof Date ? d.toISOString() : d;
  const project = r => r && {...r, updatedAt: iso(r.updatedAt)};

  function access(target) {
    return {
      async getProject(id) {
        const r = await run(target, `${PROJECT} WHERE p.HubId = @id AND p.DeletedAt IS NULL`, {id: S(id)});
        return project(r.recordset[0]) ?? null;
      },
      async roleOf(p, email) {
        const uid = await userId(target, email);
        if (p.ownerId === uid) return 'owner';
        const r = await run(target, 'SELECT Role FROM dbo.T_ProjectMember WHERE FK_Project = @pk AND FK_User = @uid', {pk: I(p.pk), uid: I(uid)});
        return ROLE_OUT[r.recordset[0]?.Role] ?? null;
      },
      async insertProject(id, owner, data) {
        const uid = await userId(target, owner);
        const c = columns(data);
        const r = await run(target, `
          INSERT INTO dbo.T_Project (Number, Name, Visibility, Revision, FK_CreatedByUser, FK_UpdatedByUser, HubId, HubData, ArchivedAt)
          OUTPUT INSERTED.PK_Project AS pk VALUES (@number, @name, N'members', 1, @uid, @uid, @id, @data, @archived)`,
          {number: S(c.number), name: S(c.name), uid: I(uid), id: S(id), data: T(data), archived: [sql.DateTime2(3), c.archived]});
        const pk = r.recordset[0].pk;
        await run(target, `INSERT INTO dbo.T_ProjectMember (FK_Project, FK_User, Role) VALUES (@pk, @uid, N'owner')`, {pk: I(pk), uid: I(uid)});
        await audit(target, uid, 'project.create', 'project', id, {number: c.number, name: c.name});
      },
      async updateProject(id, data, email, base) {
        const uid = await userId(target, email);
        const c = columns(data);
        const r = await run(target, `
          UPDATE dbo.T_Project SET HubData = @data, Number = @number, Name = @name, ArchivedAt = @archived,
            Revision = Revision + 1, UpdatedAt = SYSUTCDATETIME(), FK_UpdatedByUser = @uid
          WHERE HubId = @id AND DeletedAt IS NULL AND Revision = @base`,
          {data: T(data), number: S(c.number), name: S(c.name), archived: [sql.DateTime2(3), c.archived], uid: I(uid), id: S(id), base: I(base)});
        return r.rowsAffected[0] > 0;
      },
      async deleteProject(id, base, email) {
        const uid = await userId(target, email);
        const r = await run(target, `
          UPDATE dbo.T_Project SET DeletedAt = SYSUTCDATETIME(), HubId = HubId + N'#supprime#' + CAST(PK_Project AS nvarchar(20)),
            Revision = Revision + 1, UpdatedAt = SYSUTCDATETIME(), FK_UpdatedByUser = @uid
          WHERE HubId = @id AND DeletedAt IS NULL AND Revision = @base`, {uid: I(uid), id: S(id), base: I(base)});
        if (r.rowsAffected[0]) await audit(target, uid, 'project.delete', 'project', id);
        return r.rowsAffected[0] > 0;
      },
      async getProjectEntry(pid, key) {
        const r = await run(target, `
          SELECT d.Value AS value, d.Revision AS revision, d.UpdatedAt AS updatedAt, u.Email AS updatedBy
          FROM dbo.T_ProjectData d JOIN dbo.T_Project p ON p.PK_Project = d.FK_Project JOIN dbo.T_User u ON u.PK_User = d.FK_UpdatedByUser
          WHERE p.HubId = @pid AND p.DeletedAt IS NULL AND d.DataKey = @key`, {pid: S(pid), key: S(key)});
        return project(r.recordset[0]) ?? null;
      },
      async insertProjectEntry(pid, key, value, email) {
        const uid = await userId(target, email);
        await run(target, `
          INSERT INTO dbo.T_ProjectData (FK_Project, DataKey, Value, Revision, FK_UpdatedByUser)
          SELECT PK_Project, @key, @value, 1, @uid FROM dbo.T_Project WHERE HubId = @pid AND DeletedAt IS NULL`,
          {key: S(key), value: T(value), uid: I(uid), pid: S(pid)});
      },
      async updateProjectEntry(pid, key, value, email, base) {
        const uid = await userId(target, email);
        const r = await run(target, `
          UPDATE d SET Value = @value, Revision = d.Revision + 1, UpdatedAt = SYSUTCDATETIME(), FK_UpdatedByUser = @uid
          FROM dbo.T_ProjectData d JOIN dbo.T_Project p ON p.PK_Project = d.FK_Project
          WHERE p.HubId = @pid AND p.DeletedAt IS NULL AND d.DataKey = @key AND d.Revision = @base`,
          {value: T(value), uid: I(uid), pid: S(pid), key: S(key), base: I(base)});
        return r.rowsAffected[0] > 0;
      },
      async deleteProjectEntry(pid, key, base) {
        const r = await run(target, `
          DELETE d FROM dbo.T_ProjectData d JOIN dbo.T_Project p ON p.PK_Project = d.FK_Project
          WHERE p.HubId = @pid AND p.DeletedAt IS NULL AND d.DataKey = @key AND d.Revision = @base`, {pid: S(pid), key: S(key), base: I(base)});
        return r.rowsAffected[0] > 0;
      },
      async getUserEntry(email, key) {
        const uid = await userId(target, email);
        const r = await run(target, 'SELECT Value AS value, Revision AS revision FROM dbo.T_UserData WHERE FK_User = @uid AND DataKey = @key', {uid: I(uid), key: S(key)});
        return r.recordset[0] ?? null;
      },
      async insertUserEntry(email, key, value) {
        const uid = await userId(target, email);
        await run(target, 'INSERT INTO dbo.T_UserData (FK_User, DataKey, Value, Revision) VALUES (@uid, @key, @value, 1)', {uid: I(uid), key: S(key), value: T(value)});
      },
      async updateUserEntry(email, key, value, base) {
        const uid = await userId(target, email);
        const r = await run(target, `UPDATE dbo.T_UserData SET Value = @value, Revision = Revision + 1, UpdatedAt = SYSUTCDATETIME()
          WHERE FK_User = @uid AND DataKey = @key AND Revision = @base`, {value: T(value), uid: I(uid), key: S(key), base: I(base)});
        return r.rowsAffected[0] > 0;
      },
      async deleteUserEntry(email, key, base) {
        const uid = await userId(target, email);
        const r = await run(target, 'DELETE FROM dbo.T_UserData WHERE FK_User = @uid AND DataKey = @key AND Revision = @base', {uid: I(uid), key: S(key), base: I(base)});
        return r.rowsAffected[0] > 0;
      },
    };
  }

  const VISIBLE = `LEFT JOIN dbo.T_ProjectMember m ON m.FK_Project = p.PK_Project AND m.FK_User = @uid
    WHERE p.HubData IS NOT NULL AND p.DeletedAt IS NULL AND (p.FK_CreatedByUser = @uid OR m.PK_ProjectMember IS NOT NULL)`;

  return {
    kind: 'mssql',
    ...access(pool),
    /** Note la visite (au plus une écriture par minute et par personne). */
    async touchUser(email, name = '', oid = '', tenant = '') {
      const t = Date.now();
      if (!oid && ids.has(email) && t - (lastSeen.get(email) ?? 0) < 60_000) return;
      lastSeen.set(email, t);
      const request = name || oid ? [name, oid, tenant] : ['', '', ''];
      const id = await userId(pool, email, ...request);
      if (!name && !oid) await run(pool, 'UPDATE dbo.T_User SET LastSeenAt = SYSUTCDATETIME() WHERE PK_User = @id', {id: I(id)});
    },
    async visible(email) {
      const uid = await userId(pool, email);
      const r = await run(pool, `SELECT ${PROJECT_COLUMNS}, CASE WHEN p.FK_CreatedByUser = @uid THEN N'owner' ELSE m.Role END AS role
        ${PROJECT_FROM} ${VISIBLE} ORDER BY p.CreatedAt, p.PK_Project`, {uid: I(uid)});
      return r.recordset.map(row => ({...project(row), role: ROLE_OUT[row.role]}));
    },
    async projectEntries(email) {
      const uid = await userId(pool, email);
      const r = await run(pool, `SELECT p.HubId AS projectId, d.DataKey AS [key], d.Value AS value, d.Revision AS revision,
          d.UpdatedAt AS updatedAt, u.Email AS updatedBy
        FROM dbo.T_ProjectData d JOIN dbo.T_Project p ON p.PK_Project = d.FK_Project JOIN dbo.T_User u ON u.PK_User = d.FK_UpdatedByUser
        ${VISIBLE}`, {uid: I(uid)});
      return r.recordset.map(row => ({...row, updatedAt: iso(row.updatedAt)}));
    },
    async userEntries(email) {
      const uid = await userId(pool, email);
      return (await run(pool, 'SELECT DataKey AS [key], Value AS value, Revision AS revision FROM dbo.T_UserData WHERE FK_User = @uid', {uid: I(uid)})).recordset;
    },
    async transaction(fn) {
      const tx = new sql.Transaction(pool);
      await tx.begin(sql.ISOLATION_LEVEL.READ_COMMITTED);
      try { const r = await fn(access(tx)); await tx.commit(); return r; }
      catch (e) { await tx.rollback().catch(() => {}); ids.clear(); throw e; }
    },
    async members(id) {
      const p = await access(pool).getProject(id);
      const owner = (await run(pool, 'SELECT Email AS email, DisplayName AS name FROM dbo.T_User WHERE PK_User = @uid', {uid: I(p.ownerId)})).recordset[0];
      const r = await run(pool, `SELECT u.Email AS email, u.DisplayName AS name, m.Role AS role, m.CreatedAt AS addedAt
        FROM dbo.T_ProjectMember m JOIN dbo.T_User u ON u.PK_User = m.FK_User
        WHERE m.FK_Project = @pk AND m.Role <> N'owner' ORDER BY u.Email`, {pk: I(p.pk)});
      return {owner, members: r.recordset.map(m => ({email: m.email, name: m.name ?? '', role: ROLE_OUT[m.role], addedAt: iso(m.addedAt)}))};
    },
    async setMember(id, email, role, by) {
      const p = await access(pool).getProject(id);
      const uid = await userId(pool, email), actor = await userId(pool, by);
      await run(pool, `UPDATE dbo.T_ProjectMember SET Role = @role WHERE FK_Project = @pk AND FK_User = @uid AND Role <> N'owner';
        IF @@ROWCOUNT = 0 AND NOT EXISTS (SELECT 1 FROM dbo.T_ProjectMember WHERE FK_Project = @pk AND FK_User = @uid)
          INSERT INTO dbo.T_ProjectMember (FK_Project, FK_User, Role) VALUES (@pk, @uid, @role)`,
        {role: S(ROLE_IN[role]), pk: I(p.pk), uid: I(uid)});
      await audit(pool, actor, 'project.share', 'project', id, {email, role});
    },
    async removeMember(id, email, by) {
      const p = await access(pool).getProject(id);
      const uid = await userId(pool, email), actor = await userId(pool, by);
      await run(pool, `DELETE FROM dbo.T_ProjectMember WHERE FK_Project = @pk AND FK_User = @uid AND Role <> N'owner'`, {pk: I(p.pk), uid: I(uid)});
      await audit(pool, actor, 'project.unshare', 'project', id, {email});
    },
    async userName(email) {
      const r = await run(pool, 'SELECT TOP 1 DisplayName AS name FROM dbo.T_User WHERE Email = @email ORDER BY PK_User', {email: S(email)});
      return r.recordset[0]?.name ?? '';
    },
    async searchUsers(text) {
      const like = `%${text.replace(/[\\%_[]/g, c => '\\' + c)}%`;
      const r = await run(pool, `SELECT TOP 20 Email AS email, DisplayName AS name FROM dbo.T_User
        WHERE Email <> N'' AND (Email LIKE @like ESCAPE '\\' OR DisplayName LIKE @like ESCAPE '\\') ORDER BY LastSeenAt DESC`, {like: S(like)});
      return r.recordset.map(u => ({email: u.email, name: u.name ?? ''}));
    },
    // ---- personnes et notifications
    async people(id) {
      const p = await access(pool).getProject(id);
      if (!p) return [];
      const r = await run(pool, `SELECT u.Email AS email, u.DisplayName AS name, m.Role AS role
        FROM dbo.T_ProjectMember m JOIN dbo.T_User u ON u.PK_User = m.FK_User WHERE m.FK_Project = @pk`, {pk: I(p.pk)});
      const list = r.recordset.map(m => ({email: m.email, name: m.name ?? '', role: ROLE_OUT[m.role]}));
      if (!list.some(m => m.role === 'owner')) list.unshift({email: p.owner, name: await this.userName(p.owner), role: 'owner'});
      return list;
    },
    async knownUsers() {
      return (await run(pool, `SELECT Email AS email, DisplayName AS name FROM dbo.T_User WHERE Email <> N'' AND Email LIKE N'%@%'`)).recordset
        .map(u => ({email: u.email.toLowerCase(), name: u.name ?? ''}));
    },
    async ensureMember(id, email, role, by) {
      const p = await access(pool).getProject(id);
      if (!p || p.owner === email) return false;
      const uid = await userId(pool, email), actor = await userId(pool, by);
      const r = await run(pool, `IF NOT EXISTS (SELECT 1 FROM dbo.T_ProjectMember WHERE FK_Project = @pk AND FK_User = @uid)
          INSERT INTO dbo.T_ProjectMember (FK_Project, FK_User, Role) VALUES (@pk, @uid, @role)`,
        {pk: I(p.pk), uid: I(uid), role: S(ROLE_IN[role])});
      const added = r.rowsAffected.some(n => n > 0);
      if (added) await audit(pool, actor, 'project.share.auto', 'project', id, {email, role});
      return added;
    },
    async allProjects() {
      return (await run(pool, `SELECT p.HubId AS id, o.Email AS owner, p.HubData AS data FROM dbo.T_Project p
        JOIN dbo.T_User o ON o.PK_User = p.FK_CreatedByUser WHERE p.HubData IS NOT NULL AND p.DeletedAt IS NULL`)).recordset;
    },
    async notify(email, n) {
      const uid = await userId(pool, email);
      const actor = n.actor ? await userId(pool, n.actor) : null;
      const r = await run(pool, `IF NOT EXISTS (SELECT 1 FROM dbo.T_Notification WHERE FK_User = @uid AND DedupeKey = @dedupe)
          INSERT INTO dbo.T_Notification (FK_User, Kind, Title, Body, Link, ProjectHubId, FK_ActorUser, DedupeKey)
          OUTPUT INSERTED.PK_Notification AS id
          VALUES (@uid, @kind, @title, @body, @link, @pid, @actor, @dedupe)`,
        {uid: I(uid), dedupe: S(n.dedupe.slice(0, 400)), kind: S(n.kind), title: S(n.title.slice(0, 400)), body: T((n.body ?? '').slice(0, 2000)),
          link: S((n.link ?? '').slice(0, 400)), pid: S(n.projectId ?? null), actor: I(actor)}).catch(e => {
        if (e.number === 2627 || e.number === 2601) return {recordset: []}; // créée au même moment
        throw e;
      });
      return r.recordset?.[0]?.id != null ? Number(r.recordset[0].id) : null;
    },
    async notifications(email, limit = 50) {
      const uid = await userId(pool, email);
      const items = (await run(pool, `SELECT TOP (@limit) n.PK_Notification AS id, n.Kind AS kind, n.Title AS title, n.Body AS body,
          n.Link AS link, n.ProjectHubId AS projectId, a.Email AS actor, n.CreatedAt AS createdAt, n.ReadAt AS readAt
        FROM dbo.T_Notification n LEFT JOIN dbo.T_User a ON a.PK_User = n.FK_ActorUser
        WHERE n.FK_User = @uid ORDER BY n.CreatedAt DESC, n.PK_Notification DESC`, {uid: I(uid), limit: I(limit)})).recordset;
      const unread = (await run(pool, 'SELECT COUNT(*) AS n FROM dbo.T_Notification WHERE FK_User = @uid AND ReadAt IS NULL', {uid: I(uid)})).recordset[0].n;
      return {unread, items: items.map(n => ({id: Number(n.id), kind: n.kind, title: n.title, body: n.body, link: n.link, projectId: n.projectId,
        actor: n.actor, createdAt: iso(n.createdAt), read: Boolean(n.readAt)}))};
    },
    async markRead(email, id) {
      const uid = await userId(pool, email);
      if (id == null) await run(pool, 'UPDATE dbo.T_Notification SET ReadAt = SYSUTCDATETIME() WHERE FK_User = @uid AND ReadAt IS NULL', {uid: I(uid)});
      else await run(pool, 'UPDATE dbo.T_Notification SET ReadAt = SYSUTCDATETIME() WHERE FK_User = @uid AND PK_Notification = @id AND ReadAt IS NULL',
        {uid: I(uid), id: [sql.BigInt, id]});
    },
    async markMailed(id) { await run(pool, 'UPDATE dbo.T_Notification SET MailedAt = SYSUTCDATETIME() WHERE PK_Notification = @id', {id: [sql.BigInt, id]}); },
    async saveFile(projectId, name, type, data, email) {
      const uid = await userId(pool, email);
      const r = await run(pool, `INSERT INTO dbo.T_ProjectFile (FK_Project, Name, ContentType, Size, Data, FK_CreatedByUser)
        OUTPUT INSERTED.PK_ProjectFile AS id
        SELECT PK_Project, @name, @type, @size, @data, @uid FROM dbo.T_Project WHERE HubId = @pid AND DeletedAt IS NULL`,
        {name: S(name.slice(0, 260)), type: S(type), size: I(data.length), data: [sql.VarBinary(sql.MAX), data], uid: I(uid), pid: S(projectId)});
      return Number(r.recordset[0].id);
    },
    async getFile(id) {
      const r = await run(pool, `SELECT p.HubId AS projectId, f.Name AS name, f.ContentType AS type, f.Data AS data
        FROM dbo.T_ProjectFile f JOIN dbo.T_Project p ON p.PK_Project = f.FK_Project
        WHERE f.PK_ProjectFile = @id AND p.DeletedAt IS NULL`, {id: [sql.BigInt, id]});
      return r.recordset[0] ?? null;
    },
    async ping() { await run(pool, 'SELECT 1 AS ok'); },
    async close() { await pool.close(); },
  };
}
