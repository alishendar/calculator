// Espace de travail enregistré dans la base : projets, partage, données des outils, connexion Microsoft.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig} from '../src/config.mjs';
import {buildApp} from '../src/app.mjs';
import {sign} from '../src/auth.mjs';

let app, devApp;
const H = {'content-type': 'application/json'};
const as = email => ({'x-remote-user': email});
const req = (method, url, body, headers = {}) => app.inject({method, url, headers: body ? {...H, ...headers} : headers, payload: body && JSON.stringify(body)});
const sync = (email, body) => req('POST', '/api/hub/sync', body, as(email));

before(async () => {
  app = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', AUTH_MODE: 'header'}));
  devApp = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent'}));
});
after(async () => { await app.close(); await devApp.close(); });

test('mode dev : synchronisation désactivée sans HUB_SYNC=1', async () => {
  assert.deepEqual((await devApp.inject({method: 'GET', url: '/api/hub'})).json(), {sync: false});
  assert.equal((await devApp.inject({method: 'POST', url: '/api/hub/sync', headers: H, payload: '{}'})).statusCode, 404);
  assert.equal(loadConfig({HUB_SYNC: '1'}).hubSync, true);
});

test('identification obligatoire', async () => {
  assert.equal((await req('GET', '/api/hub')).statusCode, 401);
  assert.equal((await req('POST', '/api/hub/sync', {projects: []})).statusCode, 401);
});

test('projet : création, mise à jour avec révision, conflit', async () => {
  let r = (await sync('alice@sottas.ch', {projects: [{id: 'p1', revision: 0, data: {id: 'p1', name: 'Hangar'}}]})).json();
  assert.deepEqual(r.projects[0], {id: 'p1', ok: true, revision: 1, role: 'owner', owner: 'alice@sottas.ch'});
  r = (await sync('alice@sottas.ch', {projects: [{id: 'p1', revision: 1, data: {id: 'p1', name: 'Hangar B'}}]})).json();
  assert.equal(r.projects[0].revision, 2);
  r = (await sync('alice@sottas.ch', {projects: [{id: 'p1', revision: 1, data: {id: 'p1', name: 'ancienne copie'}}]})).json();
  assert.equal(r.projects[0].error, 'conflict');
  assert.equal(r.projects[0].current.data.name, 'Hangar B');
  const hub = (await req('GET', '/api/hub', undefined, as('Alice@Sottas.ch'))).json();
  assert.equal(hub.user, 'alice@sottas.ch');
  assert.deepEqual(hub.projects.map(p => [p.id, p.role, p.revision, p.data.name]), [['p1', 'owner', 2, 'Hangar B']]);
  const summary = (await req('GET', '/api/hub?summary=1', undefined, as('alice@sottas.ch'))).json();
  assert.deepEqual(summary.projects, [{id: 'p1', revision: 2, role: 'owner', updatedBy: 'alice@sottas.ch'}]);
  // Un autre utilisateur ne voit rien et ne peut pas réutiliser l'identifiant.
  assert.equal((await req('GET', '/api/hub', undefined, as('bob@sottas.ch'))).json().projects.length, 0);
  assert.equal((await sync('bob@sottas.ch', {projects: [{id: 'p1', revision: 0, data: {id: 'p1'}}]})).json().projects[0].error, 'id_taken');
});

test('partage : éditeur, lecteur, retrait', async () => {
  await sync('carla@sottas.ch', {projects: [{id: 'p2', revision: 0, data: {id: 'p2', name: 'École'}}],
    entries: [{scope: 'project', projectId: 'p2', key: 'atelier-poutres-v2:p2:e1', revision: 0, value: '{"l":5}'}]});
  // Seul le propriétaire partage.
  assert.equal((await req('PUT', '/api/hub/projects/p2/members', {email: 'dan@sottas.ch', role: 'editor'}, as('dan@sottas.ch'))).statusCode, 404);
  let m = (await req('PUT', '/api/hub/projects/p2/members', {email: 'Dan@Sottas.ch', role: 'editor'}, as('carla@sottas.ch'))).json();
  assert.deepEqual(m.members.map(x => [x.email, x.role]), [['dan@sottas.ch', 'editor']]);
  await req('PUT', '/api/hub/projects/p2/members', {email: 'eve@sottas.ch', role: 'reader'}, as('carla@sottas.ch'));
  assert.equal((await req('PUT', '/api/hub/projects/p2/members', {email: 'x', role: 'editor'}, as('carla@sottas.ch'))).statusCode, 400);
  assert.equal((await req('PUT', '/api/hub/projects/p2/members', {email: 'f@sottas.ch', role: 'admin'}, as('carla@sottas.ch'))).statusCode, 400);

  // L'éditeur voit le projet et ses données, et peut les modifier.
  const dan = (await req('GET', '/api/hub', undefined, as('dan@sottas.ch'))).json();
  assert.deepEqual(dan.projects.map(p => [p.id, p.role, p.owner]), [['p2', 'editor', 'carla@sottas.ch']]);
  assert.deepEqual(dan.projectEntries.map(e => [e.projectId, e.key, e.value]), [['p2', 'atelier-poutres-v2:p2:e1', '{"l":5}']]);
  let r = (await sync('dan@sottas.ch', {projects: [{id: 'p2', revision: 1, data: {id: 'p2', name: 'École (Dan)'}}],
    entries: [{scope: 'project', projectId: 'p2', key: 'atelier-poutres-v2:p2:e1', revision: 1, value: '{"l":6}'}]})).json();
  assert.equal(r.projects[0].ok, true);
  assert.equal(r.entries[0].revision, 2);
  // L'éditeur ne supprime pas le projet.
  assert.equal((await sync('dan@sottas.ch', {projects: [{id: 'p2', revision: 2, deleted: true}]})).json().projects[0].error, 'forbidden');

  // Le lecteur voit, mais ne modifie pas.
  const eve = (await req('GET', '/api/hub', undefined, as('eve@sottas.ch'))).json();
  assert.equal(eve.projects[0].role, 'reader');
  r = (await sync('eve@sottas.ch', {projects: [{id: 'p2', revision: 2, data: {id: 'p2', name: 'non'}}],
    entries: [{scope: 'project', projectId: 'p2', key: 'atelier-poutres-v2:p2:e1', revision: 2, value: 'non'}]})).json();
  assert.equal(r.projects[0].error, 'read_only');
  assert.equal(r.entries[0].error, 'read_only');
  assert.equal(r.entries[0].current.value, '{"l":6}');

  // Un membre peut quitter ; le propriétaire peut retirer.
  assert.equal((await req('DELETE', '/api/hub/projects/p2/members/carla@sottas.ch', undefined, as('eve@sottas.ch'))).statusCode, 403);
  await req('DELETE', '/api/hub/projects/p2/members/eve@sottas.ch', undefined, as('eve@sottas.ch'));
  assert.equal((await req('GET', '/api/hub', undefined, as('eve@sottas.ch'))).json().projects.length, 0);
  m = (await req('DELETE', '/api/hub/projects/p2/members/dan@sottas.ch', undefined, as('carla@sottas.ch'))).json();
  assert.equal(m.members.length, 0);

  // Suppression par le propriétaire : projet et données disparaissent.
  r = (await sync('carla@sottas.ch', {projects: [{id: 'p2', revision: 2, deleted: true}]})).json();
  assert.equal(r.projects[0].deleted, true);
  assert.equal((await req('GET', '/api/hub', undefined, as('carla@sottas.ch'))).json().projectEntries.length, 0);
});

test('réglages personnels : création, conflit, suppression', async () => {
  let r = (await sync('gus@sottas.ch', {entries: [{scope: 'user', key: 'sottas-language', revision: 0, value: 'de'}]})).json();
  assert.equal(r.entries[0].revision, 1);
  r = (await sync('gus@sottas.ch', {entries: [{scope: 'user', key: 'sottas-language', revision: 0, value: 'fr'}]})).json();
  assert.equal(r.entries[0].error, 'conflict');
  assert.equal(r.entries[0].current.value, 'de');
  assert.deepEqual((await req('GET', '/api/hub', undefined, as('gus@sottas.ch'))).json().userEntries, [{key: 'sottas-language', value: 'de', revision: 1}]);
  assert.equal((await req('GET', '/api/hub', undefined, as('hal@sottas.ch'))).json().userEntries.length, 0);
  r = (await sync('gus@sottas.ch', {entries: [{scope: 'user', key: 'sottas-language', revision: 1, value: null}]})).json();
  assert.equal(r.entries[0].deleted, true);
  // Donnée de projet sur un projet inconnu.
  r = (await sync('gus@sottas.ch', {entries: [{scope: 'project', projectId: 'zz', key: 'k', revision: 0, value: 'v'}]})).json();
  assert.equal(r.entries[0].error, 'no_project');
});

test('écriture refusée depuis un autre site', async () => {
  const r = await app.inject({method: 'POST', url: '/api/hub/sync', headers: {...H, ...as('alice@sottas.ch'), origin: 'https://evil.example', host: 'calculator.sottas.ch'}, payload: '{}'});
  assert.equal(r.statusCode, 403);
});

test('connexion Microsoft (Entra) : code, contrôle du jeton, session', async () => {
  const tenant = '11111111-2222-3333-4444-555555555555', client = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  const secret = 'x'.repeat(40);
  assert.throws(() => loadConfig({AUTH_MODE: 'entra'}), /ENTRA_TENANT_ID/);
  let tokenRequest, nonce;
  const fakeFetch = async (url, init) => {
    tokenRequest = {url, body: Object.fromEntries(new URLSearchParams(init.body))};
    const claims = {aud: client, tid: tenant, iss: `https://login.microsoftonline.com/${tenant}/v2.0`, nonce, exp: Date.now() / 1000 + 600,
      preferred_username: 'Ivan.Test@Sottas.ch', name: 'Ivan Test'};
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
    // Mauvais état : refusé.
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
    // Cookie falsifié ou expiré : refusé.
    assert.equal((await e.inject({method: 'GET', url: '/api/me', headers: {cookie: cookie.slice(0, -2) + 'xx'}})).statusCode, 401);
    const expired = 'calc_session=' + encodeURIComponent(sign(secret, {u: 'ivan.test@sottas.ch', exp: Date.now() - 1}));
    assert.equal((await e.inject({method: 'GET', url: '/api/me', headers: {cookie: expired}})).statusCode, 401);
    // Partage proposé parmi les personnes connues.
    assert.deepEqual((await e.inject({method: 'GET', url: '/api/hub/users?q=ivan', headers: {cookie}})).json().users.map(u => u.email), ['ivan.test@sottas.ch']);
    assert.equal((await e.inject({method: 'GET', url: '/auth/logout', headers: {cookie}})).statusCode, 302);
  } finally {
    await e.close();
  }
});
