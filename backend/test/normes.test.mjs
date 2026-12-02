// Assistant Arès – Normes : relais vers un faux serveur Pipelines (SSE).
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {loadConfig} from '../src/config.mjs';
import {buildApp} from '../src/app.mjs';

let fake, app, off, received;
before(async () => {
  fake = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      if (req.method === 'GET' && req.url === '/v1/models') {
        res.writeHead(200, {'content-type': 'application/json'});
        return res.end(JSON.stringify({data: [{id: 'ares.NORMES', name: 'Arès Normes'}, {id: 'ares.p12000', name: '12000 - École de Bulle'},
          {id: 'ares.p13000', name: '13000 Halle'}, {id: 'pipelineGLPI-IT', name: 'pipelineGLPI-IT'}]}));
      }
      received = {auth: req.headers.authorization, url: req.url, body: JSON.parse(body)};
      res.writeHead(200, {'content-type': 'text/event-stream'});
      for (const piece of ['Selon la **SIA 358**', ', art. 3.1.'])
        res.write('data: ' + JSON.stringify({choices: [{delta: {content: piece}}]}) + '\n\n');
      res.end('data: [DONE]\n\n');
    });
  });
  await new Promise(r => fake.listen(0, '127.0.0.1', r));
  const base = {DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent'};
  app = await buildApp(loadConfig({...base, ARES_PIPELINES_URL: `http://127.0.0.1:${fake.address().port}/`, ARES_PIPELINES_KEY: 'k', NORMES_RATE_LIMIT: '2'}));
  off = await buildApp(loadConfig(base));
});
after(async () => { await app.close(); await off.close(); fake.close(); });

const ask = (a, messages, headers = {}) => a.inject({method: 'POST', url: '/api/normes/chat', headers: {'content-type': 'application/json', ...headers}, payload: JSON.stringify({messages})});

test('statut et désactivation sans URL', async () => {
  assert.deepEqual((await app.inject('/api/normes/status')).json(), {enabled: true, allowed: true, model: 'ares.NORMES'});
  assert.equal((await off.inject('/api/normes/status')).json().enabled, false);
  assert.equal((await ask(off, [{role: 'user', content: 'x'}])).json().error, 'normes_disabled');
});

test('question relayée avec l’utilisateur, réponse en texte', async () => {
  const r = await ask(app, [{role: 'user', content: 'Hauteur d’un garde-corps ?'}]);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body, 'Selon la **SIA 358**, art. 3.1.');
  assert.equal(received.url, '/v1/chat/completions');
  assert.equal(received.auth, 'Bearer k');
  assert.equal(received.body.model, 'ares.NORMES');
  assert.equal(received.body.stream, true);
  assert.equal(received.body.user.email, 'dev@sottas.local');
});

test('refus : conversation invalide, admin, autre origine, limite', async () => {
  assert.equal((await ask(app, [{role: 'assistant', content: 'x'}])).json().error, 'invalid_messages');
  assert.equal((await ask(app, [{role: 'system', content: 'x'}, {role: 'user', content: 'y'}])).json().error, 'invalid_messages');
  assert.equal((await ask(app, [{role: 'user', content: '/norme-supprimer SIA 261'}])).json().error, 'admin_in_openwebui');
  assert.equal((await ask(app, [{role: 'user', content: 'x'}], {origin: 'https://ailleurs.example', host: 'calc'})).statusCode, 403);
  await ask(app, [{role: 'user', content: 'deuxième'}]);
  assert.equal((await ask(app, [{role: 'user', content: 'troisième'}])).json().error, 'too_many_questions');
});

test('routeur en façade : PUBLIC_ORIGINS accepte l’adresse publique', async () => {
  const proxied = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', PUBLIC_ORIGINS: 'https://calculator.sottas.ch/'}));
  const post = origin => proxied.inject({method: 'POST', url: '/api/charges/projects', headers: {'content-type': 'application/json', host: '127.0.0.1:8080', origin},
    payload: JSON.stringify({id: 'p1', number: 'P-1', date: '2026-11-20', name: 'x', data: {version: 6, data: {}}})});
  assert.equal((await post('https://calculator.sottas.ch')).statusCode, 200);
  assert.equal((await post('https://ailleurs.example')).statusCode, 403);
  await proxied.close();
});

test('modèles Arès : un par dossier, celui du projet ouvert par défaut', async () => {
  const r = (await app.inject('/api/normes/models?project=12000')).json();
  assert.deepEqual(r.models.map(m => m.id), ['ares.NORMES', 'ares.p12000', 'ares.p13000']);
  assert.equal(r.default, 'ares.p12000');
  assert.equal((await app.inject('/api/normes/models?project=99999')).json().default, 'ares.NORMES');
  assert.equal((await app.inject('/api/normes/models?project=1200')).json().default, 'ares.NORMES'); // pas de correspondance partielle
  // Une nouvelle application : la limite de questions de la précédente ne compte pas.
  const fresh = await buildApp(loadConfig({DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', ARES_PIPELINES_URL: `http://127.0.0.1:${fake.address().port}`, ARES_PIPELINES_KEY: 'k'}));
  try {
    const ask2 = model => fresh.inject({method: 'POST', url: '/api/normes/chat', headers: {'content-type': 'application/json'},
      payload: JSON.stringify({messages: [{role: 'user', content: 'Résumé du dossier ?'}], model})});
    assert.equal((await ask2('ares.p12000')).statusCode, 200);
    assert.equal(received.body.model, 'ares.p12000');
    assert.equal((await ask2('ares.inconnu')).json().error, 'invalid_model');
    assert.equal((await ask2()).statusCode, 200);
    assert.equal(received.body.model, 'ares.NORMES');
  } finally { await fresh.close(); }
});
