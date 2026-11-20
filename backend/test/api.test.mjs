// Tests de l'API : node --test test/   (base en mémoire, aucune installation)
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig} from '../src/config.mjs';
import {buildApp} from '../src/app.mjs';

let app, headerApp;
const H = {'content-type': 'application/json'};
before(async () => {
  app = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent'}));
  headerApp = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', AUTH_MODE: 'header', AUTH_HEADER: 'x-remote-user'}));
});
after(async () => { await app.close(); await headerApp.close(); });

const req = (a, method, url, body, headers = {}) => a.inject({method, url, headers: body ? {...H, ...headers} : headers, payload: body && JSON.stringify(body)});

test('santé et frontend servi', async () => {
  assert.equal((await req(app, 'GET', '/api/health')).json().status, 'ok');
  const home = await req(app, 'GET', '/');
  assert.equal(home.statusCode, 200);
  assert.match(home.body, /<html/i);
  assert.equal((await req(app, 'GET', '/atelier/index.html')).statusCode, 200);
  assert.equal((await req(app, 'GET', '/api/inconnu')).json().error, 'not_found');
});

test('charges SIA 261 : enregistrer, lister, charger, supprimer', async () => {
  const project = {id: 'a1b2', number: 'P-12', date: '2026-11-20', name: 'Hangar', data: {version: 6, data: {wind: 1}}};
  assert.equal((await req(app, 'POST', '/api/charges/projects', {...project, number: ''})).statusCode, 400);
  const saved = await req(app, 'POST', '/api/charges/projects', project);
  assert.equal(saved.statusCode, 200);
  await req(app, 'POST', '/api/charges/projects', {...project, name: 'Hangar B'}); // mise à jour (upsert)
  const list = (await req(app, 'GET', '/api/charges/projects')).json();
  assert.equal(list.authenticated, true);
  assert.deepEqual(list.projects.map(p => [p.id, p.number, p.date, p.name]), [['a1b2', 'P-12', '2026-11-20', 'Hangar B']]);
  assert.deepEqual((await req(app, 'GET', '/api/charges/projects?id=a1b2')).json(), {data: project.data});
  assert.equal((await req(app, 'GET', '/api/charges/projects?id=zz')).statusCode, 404);
  assert.equal((await req(app, 'DELETE', '/api/charges/projects?id=a1b2')).json().deleted, true);
  assert.equal((await req(app, 'GET', '/api/charges/projects')).json().projects.length, 0);
});

test('façade : révision, conflit et suppression', async () => {
  const meta = {date: '2026-11-20', number: 'F-7', name: 'Façade nord'};
  const model = {params: {span: 1.2}, wind: 'suction'};
  assert.equal((await req(app, 'POST', '/api/facade/projects', {meta: {...meta, date: '2026-02-31'}, model})).json().error, 'invalid_date');
  assert.equal((await req(app, 'POST', '/api/facade/projects', {meta, model: null})).json().error, 'invalid_model');
  const created = await req(app, 'POST', '/api/facade/projects', {meta, model});
  assert.equal(created.statusCode, 201);
  const {id, revision} = created.json();
  assert.equal(revision, 1);
  const loaded = (await req(app, 'GET', '/api/facade/projects/' + id)).json();
  assert.deepEqual(loaded.model, model);
  assert.equal(loaded.meta.number, 'F-7');
  const updated = (await req(app, 'PUT', '/api/facade/projects/' + id, {meta, model, revision: 1})).json();
  assert.equal(updated.revision, 2);
  assert.equal((await req(app, 'PUT', '/api/facade/projects/' + id, {meta, model, revision: 1})).json().error, 'conflict');
  assert.equal((await req(app, 'DELETE', '/api/facade/projects/' + id, undefined, {'if-match': '1'})).statusCode, 409);
  assert.equal((await req(app, 'DELETE', '/api/facade/projects/' + id, undefined, {'if-match': '2'})).json().ok, true);
  assert.equal((await req(app, 'GET', '/api/facade/projects/not-a-uuid')).statusCode, 404);
});

test('les projets des deux outils restent séparés', async () => {
  await req(app, 'POST', '/api/charges/projects', {id: 'x1', number: 'C', date: '2026-01-01', name: '', data: {version: 6, data: {}}});
  assert.equal((await req(app, 'GET', '/api/facade/projects')).json().projects.length, 0);
});

test('origine étrangère refusée', async () => {
  const body = {id: 'o1', number: 'N', date: '2026-01-01', name: '', data: {version: 6, data: {}}};
  const r = await req(app, 'POST', '/api/charges/projects', body, {origin: 'https://evil.example', host: 'calculator.sottas.ch'});
  assert.equal(r.statusCode, 403);
  const ok = await req(app, 'POST', '/api/charges/projects', body, {origin: 'http://calculator.sottas.ch', host: 'calculator.sottas.ch'});
  assert.equal(ok.statusCode, 200);
});

test('mode header : identité du proxy, projets privés par utilisateur', async () => {
  assert.equal((await req(headerApp, 'GET', '/api/facade/projects')).json().error, 'authentication_required');
  assert.equal((await req(headerApp, 'GET', '/api/charges/projects')).statusCode, 401);
  const body = {id: 'u1', number: 'N', date: '2026-01-01', name: '', data: {version: 6, data: {}}};
  await req(headerApp, 'POST', '/api/charges/projects', body, {'x-remote-user': 'Alice@Sottas.ch'});
  assert.equal((await req(headerApp, 'GET', '/api/charges/projects', undefined, {'x-remote-user': 'alice@sottas.ch'})).json().projects.length, 1);
  assert.equal((await req(headerApp, 'GET', '/api/charges/projects', undefined, {'x-remote-user': 'bob@sottas.ch'})).json().projects.length, 0);
  assert.equal((await req(headerApp, 'GET', '/api/me', undefined, {'x-remote-user': 'bob@sottas.ch'})).json().user, 'bob@sottas.ch');
});

test('connexion : retour local seulement', async () => {
  assert.equal((await req(app, 'GET', '/auth/login?return_to=%2Fatelier%2Findex.html')).headers.location, '/atelier/index.html');
  assert.equal((await req(app, 'GET', '/auth/login?return_to=https%3A%2F%2Fevil.example')).headers.location, '/');
  assert.equal((await req(app, 'GET', '/auth/login?return_to=%2F%2Fevil.example')).headers.location, '/');
});
