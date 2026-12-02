// Client M-Files (API REST « MFWS », https://mfiles.sottas.ch/REST/…), repris de la bibliothèque .NET
// « Sottas.MFiles.ExternalLogic » (OutSystems) : même connexion, mêmes propriétés.
//  - connexion : POST /REST/server/authenticationtokens.aspx {Username, Password, VaultGuid} → jeton X-Authentication ;
//  - affaire : propriété 1162 (liste de valeurs 117) ; classe : propriété 100 (classe par défaut 67) ;
//  - envoi : POST /REST/files.aspx (UploadID) puis POST /REST/objects/0.aspx.
// Les propriétés de l'équipe projet (« >Chef(fe)s de projet »…) et le type d'objet « Projets » sont
// retrouvés par leur nom (structure du coffre), ou fixés dans le .env (MFILES_PD_*, MFILES_PROJECT_TYPE).

export const TEAM_ROLES = [
  ['chefs', 'Chef(fe)s de projet', n => /chef/i.test(n) && /projet/i.test(n) && !/assistant/i.test(n)],
  ['assistants', 'Assistant(e)s chef(fe)s de projet', n => /assistant/i.test(n) && /projet/i.test(n)],
  ['techniciens', 'Techniciens / dessinateurs', n => /technicien|dessinateur/i.test(n)],
  ['responsablesBT', 'Responsables BT', n => /responsable\s*bt/i.test(n)],
  ['vente', 'Responsables vente', n => /responsable\s*vente/i.test(n)],
  ['directeurs', 'Directeur BT', n => /directeur\s*bt/i.test(n)],
];
const clean = name => String(name ?? '').replace(/^>\s*/, '').trim();
const nameKeyLoose = text => String(text ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  .replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter(Boolean).sort().join(' ');
/** « 11397-2 - RBW Bâtiment F - Bulle (FA - ) » → {number: '11397-2', name: 'RBW Bâtiment F - Bulle (FA - )'}. */
export function splitTitle(title) {
  const m = String(title ?? '').match(/^\s*([\w.\-\/]+)\s+-\s+(.*)$/);
  return m ? {number: m[1], name: m[2].trim()} : {number: '', name: String(title ?? '').trim()};
}

/** « Spicher Baptiste (BSP) » → {name: 'Spicher Baptiste', initials: 'BSP'}. */
export function parsePerson(display) {
  const text = String(display ?? '').trim();
  const m = text.match(/^(.*?)\s*\(([A-ZÀ-Ü]{2,5})\)\s*$/);
  return m ? {name: m[1].trim(), initials: m[2]} : {name: text, initials: ''};
}

export function createMFiles(config, log = console) {
  const m = config.mfiles ?? {};
  const enabled = Boolean(m.url && m.vaultGuid && m.user && m.password);
  const doFetch = config.fetch ?? globalThis.fetch;
  const base = (m.url ?? '').replace(/\/+$/, '');
  let token = null, tokenAt = 0, structure = null;

  async function login() {
    const r = await doFetch(`${base}/REST/server/authenticationtokens.aspx`, {
      method: 'POST', headers: {'content-type': 'application/json'},
      body: JSON.stringify({Username: m.user, Password: m.password, VaultGuid: m.vaultGuid}),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw Error(`M-Files : connexion refusée (${r.status})`);
    token = (await r.json()).Value;
    tokenAt = Date.now();
    if (!token) throw Error('M-Files : jeton absent');
  }

  async function call(method, path, body, raw = false, retry = true) {
    if (!enabled) throw Object.assign(Error('M-Files n’est pas configuré'), {code: 'mfiles_disabled'});
    if (!token || Date.now() - tokenAt > 45 * 60_000) await login();
    const init = {method, headers: {'X-Authentication': token}, signal: AbortSignal.timeout(60_000)};
    if (body !== undefined) {
      if (Buffer.isBuffer(body)) { init.body = body; init.headers['content-type'] = 'application/octet-stream'; }
      else { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
    }
    const r = await doFetch(base + path, init);
    if ((r.status === 401 || r.status === 403) && retry) { token = null; return call(method, path, body, raw, false); }
    if (!r.ok) {
      const text = await r.text().catch(() => '');
      throw Object.assign(Error(`M-Files ${method} ${path.split('?')[0]} : ${r.status} ${text.slice(0, 300)}`), {status: r.status});
    }
    if (raw) return Buffer.from(await r.arrayBuffer());
    const text = await r.text();
    return text ? JSON.parse(text) : null;
  }

  /** Structure du coffre utile au site : type « Projets », propriétés de l'équipe, >Affaire, >Projets. */
  async function loadStructure() {
    if (structure) return structure;
    const [types, props] = await Promise.all([call('GET', '/REST/structure/objecttypes.aspx'), call('GET', '/REST/structure/properties.aspx')]);
    const byName = test => props.filter(p => test(clean(p.Name)));
    const projectType = m.projectType || types.find(t => /^projets?$/i.test(clean(t.NamePlural ?? t.Name)) || /^projet$/i.test(clean(t.Name)))?.ID;
    const team = Object.fromEntries(TEAM_ROLES.map(([key, label, test]) => {
      const id = m.teamProps?.[key] || byName(test).find(p => p.DataType === 10 || p.DataType === 9)?.ID;
      return [key, id ? {id, label} : null];
    }));
    // Toutes les propriétés « équipe » du coffre (y compris les homonymes) et la liste des collaborateurs qu'elles utilisent.
    const teamPropIds = props.filter(p => (p.DataType === 10 || p.DataType === 9) && TEAM_ROLES.some(([, , test]) => test(clean(p.Name)))).map(p => p.ID);
    const lists = props.filter(p => teamPropIds.includes(p.ID) && p.ValueList).map(p => p.ValueList);
    const peopleList = m.peopleList || lists.sort((a, b) => lists.filter(x => x === b).length - lists.filter(x => x === a).length)[0] || 0;
    structure = {
      teamPropIds, peopleList,
      propNames: new Map(props.map(p => [p.ID, clean(p.Name)])),
      projectType,
      affaireProp: m.affaireProp || 1162,
      projectProp: m.projectProp || byName(n => /^projets?$/i.test(n)).find(p => p.DataType === 10 || p.DataType === 9)?.ID || 0,
      classProp: 100, nameProp: 0, dateProp: m.dateProp || 1236,
      defaultClass: m.defaultClass || 67,
      team,
    };
    return structure;
  }

  const lookups = tv => tv?.Lookups ?? (tv?.Lookup ? [tv.Lookup] : []);

  return {
    enabled,
    loadStructure,
    /** Projets M-Files dont le titre ou le numéro contient `q`. */
    async searchProjects(q) {
      const s = await loadStructure();
      if (!s.projectType) throw Error('Type d’objet « Projets » introuvable : régler MFILES_PROJECT_TYPE.');
      const r = await call('GET', `/REST/objects.aspx?q=${encodeURIComponent(q)}&o=${s.projectType}&limit=25`);
      return (r?.Items ?? []).map(o => ({id: o.ObjVer?.ID ?? o.ObjVer?.Id, type: s.projectType, title: o.Title, displayId: o.DisplayID ?? ''}));
    },
    /** Fiche « collaborateur » M-Files d'une personne, retrouvée par son nom (« Ali Shendar » = « Shendar Ali (SAL) »). */
    async personItem(fullName) {
      const s = await loadStructure();
      const key = nameKeyLoose(fullName);
      if (!s.peopleList || !key) return null;
      for (const word of String(fullName).split(/\s+/).filter(w => w.length > 1)) {
        const r = await call('GET', `/REST/valuelists/${s.peopleList}/items.aspx?filter=${encodeURIComponent(word)}`);
        const items = (Array.isArray(r) ? r : r?.Items ?? []).filter(i => !i.Deleted && !i.IsDeleted);
        const found = items.filter(i => nameKeyLoose(parsePerson(i.Name).name) === key);
        if (found.length === 1) return {item: found[0].ID, ...parsePerson(found[0].Name)};
      }
      return null;
    },
    /** Projets M-Files où cette personne fait partie de l'équipe (chef de projet, technicien, responsable…). */
    async projectsOf(item) {
      const s = await loadStructure();
      const out = new Map();
      for (const pd of s.teamPropIds) {
        let r;
        try { r = await call('GET', `/REST/objects.aspx?o=${s.projectType}&p${pd}=${item}&limit=200`); } catch { continue; }
        for (const o of r?.Items ?? []) {
          const id = o.ObjVer?.ID ?? o.ObjVer?.Id;
          const role = TEAM_ROLES.find(([, , test]) => test(s.propNames.get(pd) ?? ''))?.[1] ?? '';
          const entry = out.get(id) ?? {id, title: o.Title, displayId: o.DisplayID ?? '', roles: []};
          if (role && !entry.roles.includes(role)) entry.roles.push(role);
          out.set(id, entry);
        }
      }
      return [...out.values()].sort((a, b) => String(b.title).localeCompare(String(a.title), 'fr', {numeric: true}));
    },
    /** Équipe projet et affaire d'un projet M-Files. */
    async project(id) {
      const s = await loadStructure();
      const props = await call('GET', `/REST/objects/${s.projectType}/${id}/latest/properties.aspx`);
      const value = pd => props.find(p => p.PropertyDef === pd)?.TypedValue;
      // Équipe : propriétés réellement remplies sur le projet, reconnues par leur nom (plusieurs propriétés du coffre
      // peuvent porter un nom proche ; on prend celles qui ont une valeur). MFILES_PD_* force un numéro précis.
      const team = {};
      for (const [key, label, test] of TEAM_ROLES) {
        const forced = m.teamProps?.[key];
        const ids = forced ? [forced] : props.filter(p => lookups(p.TypedValue).length && test(s.propNames.get(p.PropertyDef) ?? '')).map(p => p.PropertyDef);
        const seen = new Set(), people = [];
        for (const id of ids) for (const l of lookups(value(id))) {
          if (seen.has(l.Item)) continue;
          seen.add(l.Item);
          people.push({...parsePerson(l.DisplayValue), item: l.Item});
        }
        team[key] = {label, people};
      }
      const affaire = lookups(value(s.affaireProp))[0];
      return {id, title: value(0)?.DisplayValue ?? '', affaire: affaire ? {id: affaire.Item, title: affaire.DisplayValue} : null, team};
    },
    /** Toutes les propriétés remplies d'un projet (diagnostic : scripts/mfiles-decouvrir.mjs). */
    async projectProperties(id) {
      const s = await loadStructure();
      const props = await call('GET', `/REST/objects/${s.projectType}/${id}/latest/properties.aspx`);
      return props.map(p => ({id: p.PropertyDef, name: s.propNames.get(p.PropertyDef) ?? '?',
        value: p.TypedValue?.DisplayValue ?? lookups(p.TypedValue).map(l => l.DisplayValue).join(', ')})).filter(p => p.value);
    },
    /** Classes de documents (pour le choix à l'enregistrement). */
    async classes() {
      const r = await call('GET', '/REST/structure/classes.aspx?objtype=0');
      return (Array.isArray(r) ? r : r?.Items ?? []).map(c => ({id: c.ID, name: c.Name})).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    },
    /** Dépose un PDF : nouveau document, ou nouvelle version si `documentId` est donné (et existe encore). */
    async saveDocument({project, title, classId, fileName, pdf, documentId}) {
      const s = await loadStructure();
      if (documentId) {
        try {
          const checked = await call('PUT', `/REST/objects/0/${documentId}/latest/checkedout.aspx`, {Value: 2});
          const file = checked.Files?.[0];
          const version = checked.ObjVer.Version;
          await call('PUT', `/REST/objects/0/${documentId}/${version}/files/${file.ID}/content.aspx`, pdf);
          const done = await call('PUT', `/REST/objects/0/${documentId}/latest/checkedout.aspx`, {Value: 0});
          return {id: documentId, version: done?.ObjVer?.Version ?? version, fileId: file.ID, newVersion: true};
        } catch (e) {
          if (e.status !== 404) throw e;
          log.warn?.({documentId}, 'M-Files : document précédent introuvable, création d’un nouveau');
        }
      }
      const upload = await call('POST', '/REST/files.aspx', pdf);
      const uploadId = upload?.UploadID ?? upload?.UploadId;
      const lookup = (pd, item) => ({PropertyDef: pd, TypedValue: {DataType: 9, Lookup: {Item: item, Version: -1}}});
      const values = [
        {PropertyDef: s.nameProp, TypedValue: {DataType: 1, Value: title}},
        {PropertyDef: s.classProp, TypedValue: {DataType: 9, Lookup: {Item: classId || s.defaultClass}}},
        {PropertyDef: s.dateProp, TypedValue: {DataType: 5, Value: new Date().toISOString().slice(0, 10)}},
      ];
      if (project.affaire?.id) values.push(lookup(s.affaireProp, project.affaire.id));
      if (s.projectProp && project.id) values.push({PropertyDef: s.projectProp, TypedValue: {DataType: 10, Lookups: [{Item: project.id, Version: -1}]}});
      const created = await call('POST', '/REST/objects/0.aspx', {
        PropertyValues: values,
        Files: [{UploadID: uploadId, Title: fileName.replace(/\.pdf$/i, ''), Extension: 'pdf', Size: pdf.length}],
      });
      return {id: created.ObjVer.ID, version: created.ObjVer.Version, fileId: created.Files?.[0]?.ID, newVersion: false};
    },
    url: (id, fileId) => `${base}/REST/objects/0/${id}/latest/files/${fileId}/content?format=pdf`,
    webUrl: id => `${base}/vnext/#/object/0-${id}`,
  };
}
