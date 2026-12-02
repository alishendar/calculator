// M-Files : lien de projet, équipe (chefs de projet, initiales), dépôt de rapport et nouvelle version.
// Faux serveur M-Files (REST MFWS) : mêmes adresses et formats que mfiles.sottas.ch.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {loadConfig} from '../src/config.mjs';
import {buildApp} from '../src/app.mjs';
import {parsePerson} from '../src/mfiles/client.mjs';

let fake, app, off, created = [], versions = [];
const H = {'content-type': 'application/json'};
const as = email => ({'x-remote-user': email});
const SHENDAR = 'shendar.ali@sottas.ch', BAPTISTE = 'baptiste.spicher@sottas.ch', ANDREAS = 'andreas.ostwald@sottas.ch', PATRICK = 'patrick.longchamp@sottas.ch', EVE = 'eve@sottas.ch';
const PID = 'proj-mfiles-1';

before(async () => {
  fake = http.createServer((req, res) => {
    let chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => {
      const body = Buffer.concat(chunks), url = new URL(req.url, 'http://x');
      const send = (v, status = 200) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(v)); };
      if (url.pathname === '/REST/server/authenticationtokens.aspx') {
        const b = JSON.parse(body);
        return b.Username === 'svc' && b.Password === 'pw' && b.VaultGuid === '{VAULT}' ? send({Value: 'tok'}) : send({Message: 'refusé'}, 403);
      }
      if (req.headers['x-authentication'] !== 'tok') return send({Message: 'jeton'}, 401);
      const p = url.pathname;
      if (p === '/REST/structure/objecttypes.aspx') return send([{ID: 0, Name: 'Document', NamePlural: 'Documents'}, {ID: 101, Name: 'Affaire', NamePlural: 'Affaires'}, {ID: 130, Name: 'Projet', NamePlural: 'Projets'}]);
      if (p === '/REST/structure/properties.aspx') return send([{ID: 0, Name: 'Nom ou titre', DataType: 1}, {ID: 1162, Name: '>Affaire', DataType: 9}, {ID: 1500, Name: '>Projets', DataType: 10},
        {ID: 1766, Name: 'Chef(fe)s de projet', DataType: 10, ValueList: 140}, {ID: 2001, Name: '>Chef(fe)s de projet', DataType: 10, ValueList: 140}, {ID: 2002, Name: '>Assistants chef(fe)s de projet', DataType: 10},
        {ID: 2003, Name: '>Techniciens/Dessinateurs', DataType: 10, ValueList: 140}, {ID: 2004, Name: '>Responsable BT', DataType: 10}]);
      if (p === '/REST/valuelists/140/items.aspx') return send({Items: [{ID: 9, Name: 'Spicher Baptiste (BSP)'}, {ID: 10, Name: 'Spicher Anne (ASP)'}]
        .filter(i => i.Name.toLowerCase().includes(url.searchParams.get('filter').toLowerCase()))});
      if (p === '/REST/objects.aspx' && url.searchParams.get('p2003') === '9') return send({Items: [{Title: '11397-2 - RBW Bâtiment F - Bulle (FA - )', DisplayID: '11397-2', ObjVer: {ID: 55}}]});
      if (p === '/REST/objects.aspx' && url.searchParams.get('o') === '130' && !url.searchParams.get('q')) return send({Items: []});
      if (p === '/REST/objects.aspx') return send({Items: url.searchParams.get('q') === '11397' && url.searchParams.get('o') === '130'
        ? [{Title: '11397-2 - RBW Bâtiment F - Bulle (FA - )', DisplayID: '11397-2', ObjVer: {ID: 55, Type: 130, Version: 3}}] : []});
      if (p === '/REST/objects/130/55/latest/properties.aspx') return send([
        {PropertyDef: 0, TypedValue: {DataType: 1, DisplayValue: '11397-2 - RBW Bâtiment F - Bulle (FA - )'}},
        {PropertyDef: 1162, TypedValue: {DataType: 9, Lookup: {Item: 11397, DisplayValue: '11397 - RBW Bâtiment F - Bulle'}}},
        {PropertyDef: 2001, TypedValue: {DataType: 10, Lookups: [{Item: 7, DisplayValue: 'Ostwald Andreas (AOS)'}, {Item: 8, DisplayValue: 'Longchamp Patrick (PLO)'}]}},
        {PropertyDef: 2003, TypedValue: {DataType: 10, Lookups: [{Item: 9, DisplayValue: 'Spicher Baptiste (BSP)'}]}}]);
      if (p === '/REST/structure/classes.aspx') return send([{ID: 67, Name: 'Organisation chantier'}, {ID: 12, Name: 'Note de calcul'}]);
      if (p === '/REST/files.aspx' && req.method === 'POST') return send({UploadID: 77, Size: body.length});
      if (p === '/REST/objects/0.aspx' && req.method === 'POST') { created.push(JSON.parse(body)); return send({ObjVer: {ID: 900, Version: 1}, Files: [{ID: 901}]}); }
      if (p === '/REST/objects/0/900/latest/checkedout.aspx') { const v = JSON.parse(body).Value; versions.push(v); return send({ObjVer: {ID: 900, Version: v === 2 ? 2 : 2}, Files: [{ID: 901}]}); }
      if (p === '/REST/objects/0/900/2/files/901/content.aspx' && req.method === 'PUT') { versions.push('content:' + body.subarray(0, 4)); return send({}); }
      send({Message: 'inconnu ' + p}, 404);
    });
  });
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const base = {DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', AUTH_MODE: 'header'};
  app = await buildApp(loadConfig({...base, MFILES_URL: `http://127.0.0.1:${fake.address().port}`, MFILES_VAULT_GUID: '{VAULT}', MFILES_USER: 'svc', MFILES_PASSWORD: 'pw'}));
  off = await buildApp(loadConfig(base));
  for (const [email, name] of [[SHENDAR, 'Ali Shendar'], [BAPTISTE, 'Spicher Baptiste'], [ANDREAS, 'Ostwald Andreas'], [PATRICK, 'Longchamp Patrick'], [EVE, 'Eve Test']])
    await app.hubStore.touchUser(email, name);
});
after(async () => { await app.close(); await off.close(); fake.close(); });

const req = (method, url, body, headers = {}) => app.inject({method, url, headers: body ? {...H, ...headers} : headers, payload: body && JSON.stringify(body)});
const inbox = async (email, kind) => {
  for (let i = 0; i < 50; i++) {
    const found = (await req('GET', '/api/notifications', undefined, as(email))).json().items.filter(n => n.kind === kind);
    if (found.length) return found;
    await new Promise(r => setTimeout(r, 40));
  }
  return [];
};

test('nom M-Files avec initiales', () => {
  assert.deepEqual(parsePerson('Spicher Baptiste (BSP)'), {name: 'Spicher Baptiste', initials: 'BSP'});
  assert.deepEqual(parsePerson('Clément Patrick'), {name: 'Clément Patrick', initials: ''});
});

test('M-Files non configuré : fonctions masquées', async () => {
  assert.equal((await off.inject({url: '/api/mfiles/status', headers: as(SHENDAR)})).json().enabled, false);
  assert.equal((await off.inject({url: '/api/mfiles/projects?q=11397', headers: as(SHENDAR)})).statusCode, 503);
});

test('lien, équipe, initiales, dépôt de rapport et chefs de projet prévenus', async () => {
  assert.equal((await req('GET', '/api/mfiles/status', undefined, as(SHENDAR))).json().enabled, true);
  // Projet du site, Eve lectrice.
  await req('POST', '/api/hub/sync', {projects: [{id: PID, revision: 0, data: {id: PID, number: '11397', name: 'RBW Bâtiment F', administration: {taches: []}}}]}, as(SHENDAR));
  await req('PUT', `/api/hub/projects/${PID}/members`, {email: EVE, role: 'reader'}, as(SHENDAR));

  const found = (await req('GET', '/api/mfiles/projects?q=11397', undefined, as(SHENDAR))).json().projects;
  assert.deepEqual(found, [{id: 55, type: 130, title: '11397-2 - RBW Bâtiment F - Bulle (FA - )', displayId: '11397-2', number: '11397-2', name: 'RBW Bâtiment F - Bulle (FA - )'}]);
  // Projets M-Files de Baptiste (fiche « Spicher Baptiste (BSP) », technicien du projet 55).
  const mine = (await req('GET', '/api/mfiles/my-projects', undefined, as(BAPTISTE))).json();
  assert.deepEqual(mine.person, {name: 'Spicher Baptiste', initials: 'BSP'});
  assert.deepEqual(mine.projects.map(p => [p.id, p.number, p.roles.join()]), [[55, '11397-2', 'Techniciens / dessinateurs']]);
  assert.equal((await req('GET', '/api/mfiles/my-projects', undefined, as(EVE))).json().reason, 'person_not_found');
  // Sans nom enregistré : déduit de l'adresse (prenom.nom@…).
  assert.equal((await req('GET', '/api/mfiles/my-projects', undefined, as('baptiste.spicher.bis@sottas.ch'))).json().reason, 'person_not_found');
  assert.deepEqual((await req('GET', '/api/mfiles/my-projects', undefined, as('spicher.baptiste@sottas.ch'))).json().person, {name: 'Spicher Baptiste', initials: 'BSP'});
  assert.equal((await req('PUT', '/api/mfiles/link', {projectId: PID, mfilesId: 55}, as(EVE))).statusCode, 403);
  const linked = (await req('PUT', '/api/mfiles/link', {projectId: PID, mfilesId: 55}, as(SHENDAR))).json();
  assert.deepEqual(linked.link.affaire, {id: 11397, title: '11397 - RBW Bâtiment F - Bulle'});
  assert.deepEqual(linked.team.chefs.people.map(p => p.initials), ['AOS', 'PLO']);
  const seen = (await req('GET', `/api/mfiles/link?projectId=${PID}`, undefined, as(EVE))).json();
  assert.equal(seen.link.id, 55);
  assert.equal(seen.team.techniciens.people[0].name, 'Spicher Baptiste');
  // Le lien est une donnée du projet : il arrive aussi dans la copie de travail des membres.
  assert.ok((await req('GET', '/api/hub', undefined, as(EVE))).json().projectEntries.some(e => e.key === 'sottas-mfiles:' + PID));

  // Responsable « BSP » : reconnu grâce à l'équipe M-Files.
  await req('POST', '/api/hub/sync', {projects: [{id: PID, revision: 1, data: {id: PID, number: '11397', name: 'RBW Bâtiment F',
    administration: {taches: [{id: 't1', title: 'Plans de façade', owner: 'BSP', due: '2030-02-01'}]}}}]}, as(SHENDAR));
  const task = await inbox(BAPTISTE, 'task');
  assert.equal(task.length, 1);
  assert.match(task[0].title, /Plans de façade/);

  // Dépôt d'un rapport : nouveau document, puis nouvelle version.
  const pdf = Buffer.from('%PDF-1.4\n…rapport…');
  const post = (body, query, email = SHENDAR, type = 'application/pdf') => app.inject({method: 'POST', url: `/api/mfiles/documents?projectId=${PID}&${query}`, headers: {'content-type': type, ...as(email)}, payload: body});
  assert.equal((await post(Buffer.from('pas un pdf'), 'title=x')).statusCode, 415);
  assert.equal((await post(pdf, 'title=x', EVE)).statusCode, 403);
  let r = await post(pdf, 'title=Note%20de%20calcul%20poutre%20P1&key=poutre-p1&classId=12');
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().newVersion, false);
  assert.deepEqual(r.json().notified.sort(), [ANDREAS, PATRICK]);
  const props = Object.fromEntries(created[0].PropertyValues.map(v => [v.PropertyDef, v.TypedValue]));
  assert.equal(props[0].Value, 'Note de calcul poutre P1');
  assert.equal(props[100].Lookup.Item, 12);
  assert.equal(props[1162].Lookup.Item, 11397);
  assert.deepEqual(props[1500].Lookups, [{Item: 55, Version: -1}]);
  assert.deepEqual(created[0].Files, [{UploadID: 77, Title: 'Note de calcul poutre P1', Extension: 'pdf', Size: pdf.length}]);
  const note = await inbox(ANDREAS, 'mfiles');
  assert.match(note[0].title, /Nouveau rapport dans M-Files : Note de calcul poutre P1/);
  r = await post(pdf, 'title=Note%20de%20calcul%20poutre%20P1&key=poutre-p1');
  assert.equal(r.json().newVersion, true);
  assert.deepEqual(versions, [2, 'content:%PDF', 0]);
  assert.equal(created.length, 1);
  // Projet sans lien.
  await req('POST', '/api/hub/sync', {projects: [{id: 'sans-lien', revision: 0, data: {id: 'sans-lien'}}]}, as(SHENDAR));
  assert.equal((await app.inject({method: 'POST', url: '/api/mfiles/documents?projectId=sans-lien&title=x', headers: {'content-type': 'application/pdf', ...as(SHENDAR)}, payload: pdf})).json().error, 'no_link');
});
