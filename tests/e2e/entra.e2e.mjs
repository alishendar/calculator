// Parcours dans Chromium : connexion Microsoft avec l'inscription « application monopage » (sans secret).
// Un faux Microsoft local joue l'annuaire (autorisation, jeton, clés publiques) ; le backend vérifie la signature.
// Usage : npm run test:e2e:entra
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calc-entra-'));
const TENANT = 'd5cd0993-a4b8-4b29-8d76-f5492baa55ce', CLIENT = '13e2558c-1977-4e85-a184-29ade29d3bcf';
const APP_PORT = 4000 + Math.floor(Math.random() * 500), IDP_PORT = APP_PORT + 600;
const APP = `http://127.0.0.1:${APP_PORT}`, IDP = `http://127.0.0.1:${IDP_PORT}`;
const ok = (cond, msg) => { console.log((cond ? 'ok : ' : 'ÉCHEC : ') + msg); if (!cond) process.exitCode = 1; };

// ---- faux Microsoft
const {privateKey, publicKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
const codes = new Map();
let user = {preferred_username: 'Shendar.Ali@sottas.ch', name: 'Ali Shendar', oid: '6eb6d30f-d5ae-49f1-931e-1903362692ab'};
const b64 = v => Buffer.from(JSON.stringify(v)).toString('base64url');
const idp = http.createServer((req, res) => {
  const url = new URL(req.url, IDP);
  const cors = {'access-control-allow-origin': req.headers.origin ?? '*', 'content-type': 'application/json'};
  if (url.pathname === `/${TENANT}/oauth2/v2.0/authorize`) {
    const p = url.searchParams;
    const code = crypto.randomBytes(8).toString('hex');
    codes.set(code, {nonce: p.get('nonce'), challenge: p.get('code_challenge'), redirect: p.get('redirect_uri'), client: p.get('client_id')});
    res.writeHead(302, {location: `${p.get('redirect_uri')}?code=${code}&state=${encodeURIComponent(p.get('state'))}`});
    return res.end();
  }
  if (url.pathname === `/${TENANT}/oauth2/v2.0/token` && req.method === 'OPTIONS') { res.writeHead(204, {...cors, 'access-control-allow-headers': 'content-type'}); return res.end(); }
  if (url.pathname === `/${TENANT}/oauth2/v2.0/token`) {
    let body = '';
    req.on('data', c => body += c);
    req.on('end', () => {
      const f = new URLSearchParams(body), c = codes.get(f.get('code'));
      codes.delete(f.get('code'));
      const verifierOk = c && crypto.createHash('sha256').update(f.get('code_verifier') ?? '').digest('base64url') === c.challenge;
      if (!verifierOk || !req.headers.origin || f.get('redirect_uri') !== c.redirect) { res.writeHead(400, cors); return res.end(JSON.stringify({error: 'invalid_grant'})); }
      const head = b64({alg: 'RS256', kid: 'k1'}) + '.' + b64({aud: c.client, tid: TENANT, iss: `${IDP}/${TENANT}/v2.0`, nonce: c.nonce, exp: Date.now() / 1000 + 3600, ...user});
      res.writeHead(200, cors);
      res.end(JSON.stringify({id_token: head + '.' + crypto.sign('RSA-SHA256', Buffer.from(head), privateKey).toString('base64url')}));
    });
    return;
  }
  if (url.pathname === `/${TENANT}/discovery/v2.0/keys`) { res.writeHead(200, cors); return res.end(JSON.stringify({keys: [{...publicKey.export({format: 'jwk'}), kid: 'k1'}]})); }
  if (url.pathname === `/${TENANT}/oauth2/v2.0/logout`) { res.writeHead(302, {location: url.searchParams.get('post_logout_redirect_uri')}); return res.end(); }
  res.writeHead(404); res.end();
});
await new Promise(r => idp.listen(IDP_PORT, '127.0.0.1', r));

const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.mjs'], {
  cwd: path.join(root, 'backend'),
  env: {...process.env, AUTH_MODE: 'entra', ENTRA_TENANT_ID: TENANT, ENTRA_PORTAL_CLIENT_ID: CLIENT, ENTRA_AUTHORITY: IDP,
    PUBLIC_URL: APP, SESSION_SECRET: crypto.randomBytes(32).toString('hex'), HOST: '127.0.0.1', PORT: String(APP_PORT),
    DATABASE_FILE: path.join(dir, 'e2e.db'), LOG_LEVEL: 'warn'},
  stdio: 'inherit',
});
for (let i = 0; i < 50; i++) { try { if ((await fetch(APP + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }

const browser = await chromium.launch();
try {
  const errors = [];
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(APP + '/#projets');
  await page.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 20000});
  ok(new URL(page.url()).search === '' && page.url().endsWith('/#projets'), 'retour sur la page demandée, sans code dans l’adresse : ' + page.url());
  ok((await page.locator('.hub-user').textContent()) === 'Ali Shendar', 'nom affiché dans l’en-tête');
  ok(await page.locator('#hub-account a[href="/auth/logout"]').count() === 1, 'lien de déconnexion');
  const me = await page.evaluate(async () => (await fetch('/api/me')).json());
  ok(me.user === 'shendar.ali@sottas.ch' && me.authMode === 'entra', 'session ouverte pour shendar.ali@sottas.ch');
  await page.evaluate(() => localStorage.setItem('sottas-language', 'de'));
  await page.waitForFunction(() => window.sottasHub.status === 'saved');
  await page.waitForTimeout(500);
  const hub = await page.evaluate(async () => (await fetch('/api/hub')).json());
  ok(hub.userEntries.some(e => e.key === 'sottas-language' && e.value === 'de'), 'modification enregistrée avec la session Microsoft');
  // Rechargement : la session suffit, pas de nouveau passage par Microsoft.
  const before = codes.size;
  await page.reload();
  await page.waitForFunction(() => window.sottasHub?.status === 'saved');
  ok(codes.size === before && !page.url().includes('code='), 'rechargement sans nouvelle connexion');
  // Déconnexion puis reconnexion.
  await page.goto(APP + '/auth/logout');
  await page.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 20000});
  ok((await page.locator('.hub-user').textContent()) === 'Ali Shendar', 'reconnexion après déconnexion');
  // Code faux dans un navigateur sans session : message clair, pas de boucle de redirection.
  const fresh = await browser.newPage();
  fresh.on('pageerror', e => errors.push(e.message));
  await fresh.goto(APP + '/?code=faux&state=faux#accueil');
  await fresh.waitForSelector('#hub-banner[data-kind=session]', {timeout: 10000});
  ok(/Connexion Microsoft impossible : demande de connexion expirée/.test(await fresh.locator('#hub-banner').textContent()), 'code invalide : message clair, pas de boucle');
  ok(!fresh.url().includes('code='), 'code retiré de l’adresse');
  await fresh.click('#hub-banner button:has-text("Réessayer")');
  await fresh.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 20000});
  ok(fresh.url().endsWith('/#accueil'), '« Réessayer » connecte et revient à la page');
  ok(!errors.filter(e => !/status of 40[01]/.test(e)).length, 'aucune erreur JavaScript' + (errors.length ? ' (' + errors.join(' | ').slice(0, 300) + ')' : ''));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
  idp.close();
}
