// Espace de travail enregistré dans la base : projets, partage, données des outils, connexion Microsoft.
// SQLite à chaque fois ; SQL Server aussi quand TEST_DATABASE_URL est donné (base Calculator_Test) :
//   TEST_DATABASE_URL='mssql://calculator_app:…@sotdata01.sottas.ch/Calculator_Test?instanceName=outsystems&trustServerCertificate=true' npm test
// Les identifiants portent un suffixe propre à chaque passage : on peut relancer sur la même base.
import {test, describe, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig} from '../src/config.mjs';
import {buildApp} from '../src/app.mjs';
import {sign} from '../src/auth.mjs';

const H = {'content-type': 'application/json'};
const R = Date.now().toString(36);
const mail = name => `${name}.${R}@sottas.ch`;
const pid = name => `${name}-${R}`;

function hubSuite(label, env) {
  describe(label, () => {
    let app;
    const as = email => ({'x-remote-user': email});
    const req = (method, url, body, headers = {}) => app.inject({method, url, headers: body ? {...H, ...headers} : headers, payload: body && JSON.stringify(body)});
    const sync = (email, body) => req('POST', '/api/hub/sync', body, as(email));
    const [alice, bob, carla, dan, eve, gus, hal] = ['alice', 'bob', 'carla', 'dan', 'eve', 'gus', 'hal'].map(mail);
    const p1 = pid('p1'), p2 = pid('p2'), key = `atelier-poutres-v2:${p2}:e1`;

    before(async () => { app = await buildApp(loadConfig({LOG_LEVEL: 'silent', AUTH_MODE: 'header', ...env})); });
    after(async () => { await app?.close(); });

    test('identification obligatoire', async () => {
      assert.equal((await req('GET', '/api/hub')).statusCode, 401);
      assert.equal((await req('POST', '/api/hub/sync', {projects: []})).statusCode, 401);
    });

    test('projet : création, mise à jour avec révision, conflit', async () => {
      let r = (await sync(alice, {projects: [{id: p1, revision: 0, data: {id: p1, number: '12000', name: 'Hangar'}}]})).json();
      assert.deepEqual(r.projects[0], {id: p1, ok: true, revision: 1, role: 'owner', owner: alice});
      r = (await sync(alice, {projects: [{id: p1, revision: 1, data: {id: p1, number: '12000', name: 'Hangar B'}}]})).json();
      assert.equal(r.projects[0].revision, 2);
      r = (await sync(alice, {projects: [{id: p1, revision: 1, data: {id: p1, name: 'ancienne copie'}}]})).json();
      assert.equal(r.projects[0].error, 'conflict');
      assert.equal(r.projects[0].current.data.name, 'Hangar B');
      const hub = (await req('GET', '/api/hub', undefined, as(alice.toUpperCase()))).json();
      assert.equal(hub.user, alice);
      assert.deepEqual(hub.projects.map(p => [p.id, p.role, p.revision, p.data.name, p.updatedBy]), [[p1, 'owner', 2, 'Hangar B', alice]]);
      const summary = (await req('GET', '/api/hub?summary=1', undefined, as(alice))).json();
      assert.deepEqual(summary.projects, [{id: p1, revision: 2, role: 'owner', updatedBy: alice}]);
      assert.equal((await req('GET', '/api/hub', undefined, as(bob))).json().projects.length, 0);
      assert.equal((await sync(bob, {projects: [{id: p1, revision: 0, data: {id: p1}}]})).json().projects[0].error, 'id_taken');
    });

    test('partage : éditeur, lecteur, retrait, suppression', async () => {
      await sync(carla, {projects: [{id: p2, revision: 0, data: {id: p2, name: 'École'}}],
        entries: [{scope: 'project', projectId: p2, key, revision: 0, value: '{"l":5}'}]});
      assert.equal((await req('PUT', `/api/hub/projects/${p2}/members`, {email: dan, role: 'editor'}, as(dan))).statusCode, 404);
      let m = (await req('PUT', `/api/hub/projects/${p2}/members`, {email: dan.toUpperCase(), role: 'editor'}, as(carla))).json();
      assert.deepEqual(m.members.map(x => [x.email, x.role]), [[dan, 'editor']]);
      assert.equal(m.owner.email, carla);
      await req('PUT', `/api/hub/projects/${p2}/members`, {email: eve, role: 'reader'}, as(carla));
      assert.equal((await req('PUT', `/api/hub/projects/${p2}/members`, {email: 'x', role: 'editor'}, as(carla))).statusCode, 400);
      assert.equal((await req('PUT', `/api/hub/projects/${p2}/members`, {email: mail('f'), role: 'admin'}, as(carla))).statusCode, 400);
      assert.equal((await req('PUT', `/api/hub/projects/${p2}/members`, {email: carla, role: 'reader'}, as(carla))).json().error, 'already_owner');

      const danHub = (await req('GET', '/api/hub', undefined, as(dan))).json();
      assert.deepEqual(danHub.projects.map(p => [p.id, p.role, p.owner]), [[p2, 'editor', carla]]);
      assert.deepEqual(danHub.projectEntries.map(e => [e.projectId, e.key, e.value]), [[p2, key, '{"l":5}']]);
      let r = (await sync(dan, {projects: [{id: p2, revision: 1, data: {id: p2, name: 'École (Dan)'}}],
        entries: [{scope: 'project', projectId: p2, key, revision: 1, value: '{"l":6}'}]})).json();
      assert.equal(r.projects[0].ok, true);
      assert.equal(r.entries[0].revision, 2);
      assert.equal((await sync(dan, {projects: [{id: p2, revision: 2, deleted: true}]})).json().projects[0].error, 'forbidden');

      const eveHub = (await req('GET', '/api/hub', undefined, as(eve))).json();
      assert.equal(eveHub.projects[0].role, 'reader');
      r = (await sync(eve, {projects: [{id: p2, revision: 2, data: {id: p2, name: 'non'}}],
        entries: [{scope: 'project', projectId: p2, key, revision: 2, value: 'non'}]})).json();
      assert.equal(r.projects[0].error, 'read_only');
      assert.equal(r.entries[0].error, 'read_only');
      assert.equal(r.entries[0].current.value, '{"l":6}');
      assert.equal(r.entries[0].current.updatedBy, dan);

      assert.equal((await req('DELETE', `/api/hub/projects/${p2}/members/${carla}`, undefined, as(eve))).statusCode, 403);
      await req('DELETE', `/api/hub/projects/${p2}/members/${eve}`, undefined, as(eve));
      assert.equal((await req('GET', '/api/hub', undefined, as(eve))).json().projects.length, 0);
      m = (await req('DELETE', `/api/hub/projects/${p2}/members/${dan}`, undefined, as(carla))).json();
      assert.equal(m.members.length, 0);
      assert.ok((await req('GET', `/api/hub/users?q=${encodeURIComponent('carla.' + R)}`, undefined, as(carla))).json().users.some(u => u.email === carla));

      r = (await sync(carla, {projects: [{id: p2, revision: 2, deleted: true}]})).json();
      assert.equal(r.projects[0].deleted, true);
      const after = (await req('GET', '/api/hub', undefined, as(carla))).json();
      assert.equal(after.projects.length, 0);
      assert.equal(after.projectEntries.length, 0);
      // L'identifiant d'un projet supprimé peut resservir.
      assert.equal((await sync(carla, {projects: [{id: p2, revision: 0, data: {id: p2, name: 'Nouvelle école'}}]})).json().projects[0].ok, true);
    });

    test('réglages personnels : création, conflit, suppression, casse des clés', async () => {
      let r = (await sync(gus, {entries: [{scope: 'user', key: 'sottas-language', revision: 0, value: 'de'}, {scope: 'user', key: 'Sottas-Language', revision: 0, value: 'es'}]})).json();
      assert.deepEqual(r.entries.map(e => e.revision), [1, 1]);
      r = (await sync(gus, {entries: [{scope: 'user', key: 'sottas-language', revision: 0, value: 'fr'}]})).json();
      assert.equal(r.entries[0].error, 'conflict');
      assert.equal(r.entries[0].current.value, 'de');
      const entries = (await req('GET', '/api/hub', undefined, as(gus))).json().userEntries.sort((a, b) => a.key < b.key ? -1 : 1);
      assert.deepEqual(entries, [{key: 'Sottas-Language', value: 'es', revision: 1}, {key: 'sottas-language', value: 'de', revision: 1}]);
      assert.equal((await req('GET', '/api/hub', undefined, as(hal))).json().userEntries.length, 0);
      r = (await sync(gus, {entries: [{scope: 'user', key: 'sottas-language', revision: 1, value: null}]})).json();
      assert.equal(r.entries[0].deleted, true);
      r = (await sync(gus, {entries: [{scope: 'project', projectId: pid('zz'), key: 'k', revision: 0, value: 'v'}]})).json();
      assert.equal(r.entries[0].error, 'no_project');
      // Grande valeur (image en base64 par exemple).
      const big = 'x'.repeat(3_000_000);
      r = (await sync(gus, {entries: [{scope: 'user', key: 'grand', revision: 0, value: big}]})).json();
      assert.equal(r.entries[0].ok, true);
      assert.equal((await req('GET', '/api/hub', undefined, as(gus))).json().userEntries.find(e => e.key === 'grand').value.length, big.length);
    });

    test('notifications : tâche attribuée, PV, double contrôle, rappel', async () => {
      const [ivo, jan, kim, lea] = ['ivo', 'jan', 'kim', 'lea'].map(mail);
      const p3 = pid('p3');
      const inbox = async (email, kind, n = 1) => {
        for (let i = 0; i < 50; i++) {
          const list = (await req('GET', '/api/notifications', undefined, as(email))).json();
          const found = list.items.filter(x => x.kind === kind);
          if (found.length >= n) return {list, found};
          await new Promise(r => setTimeout(r, 40));
        }
        return {list: (await req('GET', '/api/notifications', undefined, as(email))).json(), found: []};
      };
      let rev = 1;
      const base = {id: p3, number: 'N-' + R, name: 'Notifications', administration: {taches: [], 'pv-seances': []}};
      await sync(ivo, {projects: [{id: p3, revision: 0, data: base}]});
      const save = async data => { const r = (await sync(ivo, {projects: [{id: p3, revision: rev, data}]})).json(); rev = r.projects[0].revision; return r; };

      // Tâche attribuée à Jan (pas encore membre) : notification + accès éditeur.
      const t1 = {id: 't1', title: 'Contrôler les ancrages', owner: jan, due: '2030-01-10', done: false};
      await save({...base, administration: {...base.administration, taches: [t1]}});
      let {found} = await inbox(jan, 'task');
      assert.equal(found.length, 1);
      assert.match(found[0].title, /Contrôler les ancrages/);
      assert.equal(found[0].link, '#taches/t1');
      assert.equal(found[0].projectId, p3);
      assert.equal(found[0].actor, ivo);
      let jh = (await req('GET', '/api/hub', undefined, as(jan))).json();
      assert.deepEqual(jh.projects.map(p => [p.id, p.role]), [[p3, 'editor']]);
      // Même enregistrement encore une fois : pas de doublon. Tâche à soi-même : pas de notification.
      await save({...base, administration: {...base.administration, taches: [{...t1, notes: 'x'}, {id: 't2', title: 'Moi', owner: ivo}]}});
      assert.equal((await inbox(jan, 'task')).found.length, 1);
      assert.equal((await inbox(ivo, 'task', 0)).found.length, 0);

      // PV : Kim présente (reconnue par son adresse), Lea absente.
      const pv = {id: 'pv1', title: 'Séance de chantier', date: '2030-01-05', attendance: [{name: kim, present: true}, {name: lea, present: false}, {name: 'Entreprise X', present: true}]};
      await save({...base, administration: {taches: [t1], 'pv-seances': [pv]}});
      found = (await inbox(kim, 'pv')).found;
      assert.equal(found.length, 1);
      assert.equal(found[0].link, '#pv-seances/pv1');
      assert.equal((await req('GET', '/api/hub', undefined, as(kim))).json().projects[0].role, 'reader');
      assert.equal((await req('GET', '/api/hub', undefined, as(lea))).json().projects.length, 0);

      // Double contrôle : demandé par Ivo à Lea, effectué par Lea → Ivo prévenu.
      const key = 'sottas-double-review:' + JSON.stringify([p3, 'Poutre', 'b1', 'abc']);
      const request = {status: 'requested', reviewer: lea, due: '2030-01-12', comments: 'Vérifier les appuis', requestedBy: ivo,
        requestedAt: '2030-01-04T10:00:00Z', label: 'Poutre B1', link: '#atelier-poutres'};
      await sync(ivo, {entries: [{scope: 'project', projectId: p3, key, revision: 0, value: JSON.stringify(request)}]});
      found = (await inbox(lea, 'review')).found;
      assert.equal(found.length, 1);
      assert.match(found[0].title, /Poutre B1/);
      assert.match(found[0].body, /Vérifier les appuis/);
      assert.equal(found[0].link, '#atelier-poutres');
      const r = (await sync(lea, {entries: [{scope: 'project', projectId: p3, key, revision: 1,
        value: JSON.stringify({...request, status: 'done', doneBy: lea, doneAt: '2030-01-06T09:00:00Z'})}]})).json();
      assert.equal(r.entries[0].ok, true);
      assert.equal((await inbox(ivo, 'review-done')).found.length, 1);

      // Rappel : échéance demain.
      const tomorrow = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Zurich'}).format(new Date(Date.now() + 86_400_000));
      await save({...base, administration: {taches: [{...t1, due: tomorrow}], 'pv-seances': [pv]}});
      assert.ok(await app.notifier.reminders() >= 1);
      assert.equal(await app.notifier.reminders(), 0); // déjà envoyé
      found = (await inbox(jan, 'reminder')).found;
      assert.equal(found.length, 1);
      assert.match(found[0].title, /Échéance demain/);

      // Lu / non lu.
      let list = (await req('GET', '/api/notifications', undefined, as(jan))).json();
      assert.equal(list.unread, 2);
      list = (await req('POST', '/api/notifications/read', {id: list.items[0].id}, as(jan))).json();
      assert.equal(list.unread, 1);
      list = (await req('POST', '/api/notifications/read', {}, as(jan))).json();
      assert.equal(list.unread, 0);
      assert.equal((await req('GET', '/api/notifications', undefined, as(ivo))).json().items.some(x => x.kind === 'task'), false);
    });

    test('photos de chantier : envoi par un éditeur, lecture par les membres seulement', async () => {
      const [mia, ned, ola] = ['mia', 'ned', 'ola'].map(mail);
      const p4 = pid('p4');
      await sync(mia, {projects: [{id: p4, revision: 0, data: {id: p4, name: 'Photos'}}]});
      await req('PUT', `/api/hub/projects/${p4}/members`, {email: ned, role: 'reader'}, as(mia));
      const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(2000, 7)]);
      const up = (email, body, type = 'image/png', project = p4) => app.inject({method: 'POST', url: `/api/files?projectId=${project}&name=fa%C3%A7ade.png`,
        headers: {'content-type': type, ...as(email)}, payload: body});
      const r = await up(mia, png);
      assert.equal(r.statusCode, 200);
      const {url, size} = r.json();
      assert.match(url, /^\/api\/files\/\d+$/);
      assert.equal(size, png.length);
      const got = await app.inject({method: 'GET', url, headers: as(ned)});
      assert.equal(got.statusCode, 200);
      assert.equal(got.headers['content-type'], 'image/png');
      assert.match(got.headers['cache-control'], /private/);
      assert.ok(got.rawPayload.equals(png));
      assert.equal((await app.inject({method: 'GET', url, headers: as(ola)})).statusCode, 404);
      assert.equal((await up(ned, png)).statusCode, 403);
      assert.equal((await up(ola, png)).statusCode, 404);
      assert.equal((await up(mia, Buffer.from('pas une image'), 'image/png')).statusCode, 415);
      assert.equal((await up(mia, png, 'image/jpeg')).statusCode, 415);
      assert.equal((await app.inject({method: 'GET', url: '/api/files/999999999', headers: as(mia)})).statusCode, 404);
    });

    test('écriture refusée depuis un autre site', async () => {
      const r = await app.inject({method: 'POST', url: '/api/hub/sync', headers: {...H, ...as(alice), origin: 'https://evil.example', host: 'calculator.sottas.ch'}, payload: '{}'});
      assert.equal(r.statusCode, 403);
    });
  });
}

hubSuite('SQLite', {DATABASE_FILE: ':memory:'});

test('reconnaissance des personnes : adresse, nom dans les deux ordres, accents', async () => {
  const {resolvePerson} = await import('../src/collab/people.mjs');
  const people = [{email: 'baptiste.spicher@sottas.ch', name: 'Spicher Baptiste'}, {email: 'ali.shendar@sottas.ch', name: 'Ali Shendar'}];
  assert.equal(resolvePerson('Baptiste Spicher', people), 'baptiste.spicher@sottas.ch');
  assert.equal(resolvePerson('  spicher   BAPTISTE ', people), 'baptiste.spicher@sottas.ch');
  assert.equal(resolvePerson('Ali Shendar <Shendar.Ali@Sottas.ch>', people), 'shendar.ali@sottas.ch');
  assert.equal(resolvePerson('BSP', people), null);
  assert.equal(resolvePerson('Baptiste', people), null);
  assert.equal(resolvePerson('Inconnu Total', people), null);
  assert.equal(resolvePerson('Hélène Dùpont', [], [{email: 'h@sottas.ch', name: 'Dupont Helene'}]), 'h@sottas.ch');
});
if (process.env.TEST_DATABASE_URL) hubSuite('SQL Server', {DATABASE_FILE: ':memory:', DATABASE_URL: process.env.TEST_DATABASE_URL});
else test('SQL Server : TEST_DATABASE_URL absent, suite non lancée', {skip: true}, () => {});

test('mode dev : synchronisation désactivée sans HUB_SYNC=1', async () => {
  const dev = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent'}));
  try {
    assert.deepEqual((await dev.inject({method: 'GET', url: '/api/hub'})).json(), {sync: false});
    assert.equal((await dev.inject({method: 'POST', url: '/api/hub/sync', headers: H, payload: '{}'})).statusCode, 404);
    assert.equal(loadConfig({HUB_SYNC: '1'}).hubSync, true);
  } finally { await dev.close(); }
});

test('connexion Microsoft (Entra) : code, contrôle du jeton, session', async () => {
  const tenant = '11111111-2222-3333-4444-555555555555', client = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const secret = 'x'.repeat(40);
  assert.throws(() => loadConfig({AUTH_MODE: 'entra'}), /ENTRA_TENANT_ID/);
  let tokenRequest, nonce;
  const fakeFetch = async (url, init) => {
    tokenRequest = {url, body: Object.fromEntries(new URLSearchParams(init.body))};
    const claims = {aud: client, tid: tenant, iss: `https://login.microsoftonline.com/${tenant}/v2.0`, nonce, exp: Date.now() / 1000 + 600,
      preferred_username: 'Ivan.Test@Sottas.ch', name: 'Ivan Test', oid: 'oid-ivan'};
    const jwt = ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'sig'].join('.');
    return new Response(JSON.stringify({id_token: jwt}), {status: 200, headers: {'content-type': 'application/json'}});
  };
  const config = {...loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', AUTH_MODE: 'entra', ENTRA_TENANT_ID: tenant,
    ENTRA_CLIENT_ID: client, ENTRA_CLIENT_SECRET: 's3cret', PUBLIC_URL: 'https://calculator.sottas.ch', SESSION_SECRET: secret}), fetch: fakeFetch};
  const e = await buildApp(config);
  try {
    assert.equal((await e.inject({method: 'GET', url: '/api/hub'})).statusCode, 401);
    const login = await e.inject({method: 'GET', url: '/auth/login?return_to=/%23projets'});
    assert.equal(login.statusCode, 302);
    const target = new URL(login.headers.location);
    assert.equal(target.origin + target.pathname, `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize`);
    assert.equal(target.searchParams.get('redirect_uri'), 'https://calculator.sottas.ch/auth/callback');
    assert.equal(target.searchParams.get('code_challenge_method'), 'S256');
    nonce = target.searchParams.get('nonce');
    const loginCookie = [].concat(login.headers['set-cookie'])[0].split(';')[0];
    assert.match(loginCookie, /^calc_login=/);
    assert.equal((await e.inject({method: 'GET', url: '/auth/callback?code=c&state=faux', headers: {cookie: loginCookie}})).statusCode, 400);
    const cb = await e.inject({method: 'GET', url: `/auth/callback?code=abc&state=${target.searchParams.get('state')}`, headers: {cookie: loginCookie}});
    assert.equal(cb.statusCode, 302);
    assert.equal(cb.headers.location, '/#projets');
    assert.equal(tokenRequest.body.client_secret, 's3cret');
    assert.equal(tokenRequest.body.code, 'abc');
    const session = [].concat(cb.headers['set-cookie']).find(c => c.startsWith('calc_session=') && !c.startsWith('calc_session=;'));
    assert.match(session, /HttpOnly/);
    assert.match(session, /Secure/);
    const cookie = session.split(';')[0];
    const me = (await e.inject({method: 'GET', url: '/api/me', headers: {cookie}})).json();
    assert.deepEqual([me.user, me.name, me.hubSync], ['ivan.test@sottas.ch', 'Ivan Test', true]);
    assert.equal((await e.inject({method: 'GET', url: '/api/hub', headers: {cookie}})).json().name, 'Ivan Test');
    assert.equal((await e.inject({method: 'GET', url: '/api/me', headers: {cookie: cookie.slice(0, -2) + 'xx'}})).statusCode, 401);
    const expired = 'calc_session=' + encodeURIComponent(sign(secret, {u: 'ivan.test@sottas.ch', exp: Date.now() - 1}));
    assert.equal((await e.inject({method: 'GET', url: '/api/me', headers: {cookie: expired}})).statusCode, 401);
    assert.equal((await e.inject({method: 'GET', url: '/auth/logout', headers: {cookie}})).statusCode, 302);
  } finally {
    await e.close();
  }
});

test('connexion Microsoft, inscription existante (SPA) : jeton signé vérifié par le serveur', async () => {
  const crypto = await import('node:crypto');
  const tenant = 'd5cd0993-a4b8-4b29-8d76-f5492baa55ce', client = '13e2558c-1977-4e85-a184-29ade29d3bcf';
  const {privateKey, publicKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
  const other = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
  const jwk = {...publicKey.export({format: 'jwk'}), kid: 'k1', use: 'sig'};
  let keyRequests = 0;
  const fakeFetch = async url => {
    assert.equal(url, `https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`);
    keyRequests++;
    return new Response(JSON.stringify({keys: [jwk]}), {status: 200, headers: {'content-type': 'application/json'}});
  };
  const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
  const token = (claims, key = privateKey, kid = 'k1') => {
    const head = b64({alg: 'RS256', kid, typ: 'JWT'}) + '.' + b64(claims);
    return head + '.' + crypto.sign('RSA-SHA256', Buffer.from(head), key).toString('base64url');
  };
  // Variables reprises de l'ancienne plateforme (ENTRA_PORTAL_CLIENT_ID), sans secret.
  const config = {...loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', AUTH_MODE: 'entra', ENTRA_TENANT_ID: tenant,
    ENTRA_PORTAL_CLIENT_ID: client, PUBLIC_URL: 'https://calculator.sottas.ch', SESSION_SECRET: 'z'.repeat(40)}), fetch: fakeFetch};
  assert.equal(config.entra.flow, 'spa');
  const e = await buildApp(config);
  try {
    const login = await e.inject({method: 'GET', url: '/auth/login?return_to=/%23projets'});
    assert.equal(login.statusCode, 200);
    const pending = JSON.parse(login.body.match(/const p = (\{.*\});/)[1]);
    assert.equal(pending.redirectUri, 'https://calculator.sottas.ch/');
    assert.equal(pending.clientId, client);
    assert.equal(pending.params.scope, `openid profile api://${client}/access_as_user`);
    assert.equal(pending.scope, pending.params.scope);
    const cookie = [].concat(login.headers['set-cookie'])[0].split(';')[0];
    const claims = {aud: client, tid: tenant, iss: `https://login.microsoftonline.com/${tenant}/v2.0`, nonce: pending.params.nonce,
      exp: Date.now() / 1000 + 600, preferred_username: 'Shendar.Ali@sottas.ch', name: 'Ali Shendar', oid: '6eb6d30f-d5ae-49f1-931e-1903362692ab'};
    const post = (id_token, state = pending.state, c = cookie) => e.inject({method: 'POST', url: '/auth/session', headers: {...H, cookie: c}, payload: JSON.stringify({id_token, state})});
    // Refus : mauvaise signature, autre application, autre nonce, état faux, sans cookie.
    assert.equal((await post(token(claims, other.privateKey))).statusCode, 401);
    assert.equal((await post(token({...claims, aud: 'autre'}))).statusCode, 401);
    assert.equal((await post(token({...claims, nonce: 'rejoue'}))).statusCode, 401);
    assert.equal((await post(token({...claims, exp: Date.now() / 1000 - 3600}))).statusCode, 401);
    assert.equal((await post(token(claims), 'faux')).statusCode, 400);
    assert.equal((await post(token(claims), pending.state, '')).statusCode, 400);
    const ok = await post(token(claims));
    assert.equal(ok.statusCode, 200);
    assert.deepEqual(ok.json(), {user: 'shendar.ali@sottas.ch', back: '/#projets'});
    assert.equal(keyRequests, 1);
    const session = [].concat(ok.headers['set-cookie']).find(c => c.startsWith('calc_session=') && !c.startsWith('calc_session=;')).split(';')[0];
    const me = (await e.inject({method: 'GET', url: '/api/me', headers: {cookie: session}})).json();
    assert.deepEqual([me.user, me.name], ['shendar.ali@sottas.ch', 'Ali Shendar']);
    assert.equal((await e.inject({method: 'GET', url: '/auth/callback?code=x&state=y'})).statusCode, 302);
  } finally {
    await e.close();
  }
});
