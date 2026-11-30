// Parcours dans Chromium : base de données comme référence, import, partage, conflit, lecture seule, hors ligne.
// Lance son propre backend (AUTH_MODE=header, base temporaire) : trois utilisateurs simulés par l'en-tête x-remote-user.
// Prérequis : Playwright + Chromium (npx playwright install chromium).
// Usage : npm run test:e2e:hub
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calc-hub-'));
const PORT = 3000 + Math.floor(Math.random() * 1000) + 3000;
const BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.mjs'], {
  cwd: path.join(root, 'backend'),
  env: {...process.env, AUTH_MODE: 'header', HOST: '127.0.0.1', PORT: String(PORT), DATABASE_FILE: path.join(dir, 'e2e.db'), LOG_LEVEL: 'warn', PUBLIC_ORIGINS: BASE, HUB_SYNC: '1'},
  stdio: 'inherit',
});
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const shots = path.join(dir, 'captures');
fs.mkdirSync(shots);
const PID = '7b1c2d3e-0000-4000-8000-00000000aaaa';
const api = async (user, path, init = {}) => (await fetch(BASE + path, {...init, headers: {'x-remote-user': user, 'content-type': 'application/json', ...(init.headers || {})}})).json();
const ok = (cond, msg) => { if (!cond) { console.log('ÉCHEC :', msg); process.exitCode = 1; } else console.log('ok :', msg); };
try {
  const browser = await chromium.launch();
  const ctx = async user => { const c = await browser.newContext({extraHTTPHeaders: {'x-remote-user': user}}); return c; };
  const errors = [];
  const watch = (page, who) => { page.on('dialog', d => d.accept()); page.on('pageerror', e => errors.push(who + ' : ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) errors.push(who + ' console : ' + m.text()); }); };

  // 1. Alice a déjà des projets dans son navigateur : import à la première ouverture.
  const A = await ctx('alice@sottas.ch');
  await A.addInitScript(([pid]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sottas-statique-v1', JSON.stringify({projects: [{id: pid, number: '12000', name: 'Test 397'}], active: pid}));
    localStorage.setItem('atelier-poutres-v2:' + pid + ':e1', '{"longueur":5}');
    localStorage.setItem('sottas-language', 'fr');
  }, [PID]);
  const a = await A.newPage(); watch(a, 'alice');
  await a.goto(BASE + '/#projets');
  await a.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 15000});
  let hub = await api('alice@sottas.ch', '/api/hub');
  ok(hub.projects.length === 1 && hub.projects[0].data.name === 'Test 397', 'projet importé dans la base');
  ok(hub.projectEntries.some(e => e.projectId === PID && e.value === '{"longueur":5}'), 'donnée d’outil liée au projet');
  ok(hub.userEntries.some(e => e.key === 'sottas-language') && hub.userEntries.some(e => e.key === '#hub'), 'réglages personnels et état de l’accueil');
  ok(await a.locator('#hub-account').isVisible(), 'compte et état affichés dans l’en-tête');
  ok((await a.locator('#hub-status').textContent()) === 'Enregistré', 'état « Enregistré »');
  ok(await a.locator('#project option').count() >= 1, 'sélecteur de projet rempli');

  // 2. Modification dans le navigateur → envoyée.
  await a.evaluate(pid => { const s = JSON.parse(localStorage.getItem('sottas-statique-v1')); s.projects[0].name = 'Test 397 B'; localStorage.setItem('sottas-statique-v1', JSON.stringify(s)); localStorage.setItem('atelier-poutres-v2:' + pid + ':e2', '{"longueur":7}'); }, PID);
  await a.waitForFunction(() => window.sottasHub.status === 'saved' && !document.getElementById('hub-banner'), null, {timeout: 10000});
  await a.waitForTimeout(1500);
  hub = await api('alice@sottas.ch', '/api/hub');
  ok(hub.projects[0].data.name === 'Test 397 B' && hub.projects[0].revision === 2, 'modification du projet enregistrée');
  ok(hub.projectEntries.some(e => e.key.endsWith(':e2')), 'nouvelle donnée d’outil rattachée au projet');

  // 3. Partage par la fenêtre « Partager ».
  await a.click('#hub-share');
  await a.waitForSelector('#hub-share-dialog[open] form.hub-add');
  await a.fill('#hub-share-dialog input[type=email]', 'bob@sottas.ch');
  await a.click('#hub-share-dialog form.hub-add .hub-add-button');
  await a.waitForSelector(`#hub-share-dialog td:has-text("bob@sottas.ch")`);
  await a.fill('#hub-share-dialog input[type=email]', 'carla@sottas.ch');
  await a.selectOption('#hub-share-dialog form.hub-add select', 'reader');
  await a.click('#hub-share-dialog form.hub-add .hub-add-button');
  await a.waitForSelector('#hub-share-dialog td:has-text("carla@sottas.ch")');
  await a.screenshot({path: path.join(shots, 'partage.png')});
  await a.click('#hub-share-dialog .hub-done');
  const members = await api('alice@sottas.ch', `/api/hub/projects/${PID}/members`);
  ok(members.members.map(m => m.email + ':' + m.role).join() === 'bob@sottas.ch:editor,carla@sottas.ch:reader', 'Bob éditeur, Carla lectrice');

  // 4. Bob ouvre le site sur un autre poste : il retrouve le projet et ses calculs.
  const B = await ctx('bob@sottas.ch');
  const b = await B.newPage(); watch(b, 'bob');
  await b.goto(BASE + '/#projets');
  await b.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 15000});
  const bobLocal = await b.evaluate(pid => ({hub: JSON.parse(localStorage.getItem('sottas-statique-v1')), e1: localStorage.getItem('atelier-poutres-v2:' + pid + ':e1'), lang: localStorage.getItem('sottas-language')}), PID);
  ok(bobLocal.hub.projects.length === 1 && bobLocal.hub.projects[0].name === 'Test 397 B', 'Bob voit le projet partagé');
  ok(bobLocal.e1 === '{"longueur":5}', 'Bob voit les données de calcul');
  ok(bobLocal.lang === null, 'les réglages d’Alice restent à Alice');
  await b.evaluate(pid => { const s = JSON.parse(localStorage.getItem('sottas-statique-v1')); s.active = pid; localStorage.setItem('sottas-statique-v1', JSON.stringify(s)); }, PID);
  await b.reload();
  await b.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 15000});
  ok((await b.locator('#hub-role').textContent()) === 'Partagé avec moi' && await b.locator('#hub-role').isVisible(), 'Bob voit « Partagé avec moi »');

  // 5. Bob modifie un calcul ; Alice modifie le même avec une copie périmée → conflit, version de Bob gardée.
  await b.evaluate(pid => localStorage.setItem('atelier-poutres-v2:' + pid + ':e1', '{"longueur":6}'), PID);
  await b.waitForTimeout(2000);
  await a.evaluate(pid => localStorage.setItem('atelier-poutres-v2:' + pid + ':e1', '{"longueur":9}'), PID);
  await a.waitForSelector('#hub-banner[data-kind=conflict]', {timeout: 10000});
  const banner = await a.locator('#hub-banner').textContent();
  ok(/bob@sottas.ch a modifié les données de calcul du projet 12000/.test(banner), 'Alice est prévenue du conflit : ' + banner.slice(0, 90));
  ok(await a.evaluate(pid => localStorage.getItem('atelier-poutres-v2:' + pid + ':e1'), PID) === '{"longueur":6}', 'la version de Bob est gardée chez Alice');
  hub = await api('alice@sottas.ch', '/api/hub');
  ok(hub.userEntries.some(e => e.key.startsWith('#conflit:') && e.value === '{"longueur":9}'), 'la version d’Alice est mise de côté sur le serveur');

  // 6. Carla, lectrice : ses changements ne passent pas.
  const C = await ctx('carla@sottas.ch');
  const c = await C.newPage(); watch(c, 'carla');
  await c.goto(BASE + '/#projets');
  await c.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 15000});
  await c.evaluate(pid => localStorage.setItem('atelier-poutres-v2:' + pid + ':e1', '{"longueur":1}'), PID);
  await c.waitForSelector('#hub-banner[data-kind=readonly]', {timeout: 10000});
  ok(await c.evaluate(pid => localStorage.getItem('atelier-poutres-v2:' + pid + ':e1'), PID) === '{"longueur":6}', 'lecture seule : valeur du serveur rétablie');

  // 7. Hors ligne puis retour : modification gardée et envoyée à la réouverture.
  await b.route('**/api/hub/sync', r => r.abort());
  await b.evaluate(pid => localStorage.setItem('atelier-poutres-v2:' + pid + ':e1', '{"longueur":8}'), PID);
  await b.waitForFunction(() => window.sottasHub.status === 'offline', null, {timeout: 10000});
  await b.waitForSelector('#hub-banner[data-kind=unsaved]', {timeout: 10000});
  ok(true, 'bandeau rouge « pas encore enregistrées » après 5 s sans serveur');
  await b.unroute('**/api/hub/sync');
  await b.reload();
  await b.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 15000});
  await b.waitForTimeout(1000);
  hub = await api('bob@sottas.ch', '/api/hub');
  ok(hub.projectEntries.find(e => e.key.endsWith(':e1')).value === '{"longueur":8}', 'modification faite hors ligne envoyée à la réouverture');

  // 8. Autre utilisateur sur le même navigateur : la copie d'Alice est effacée.
  await a.close();
  const A2 = await browser.newContext({extraHTTPHeaders: {'x-remote-user': 'alice@sottas.ch'}});
  const p2 = await A2.newPage();
  await p2.goto(BASE + '/#projets');
  await p2.waitForFunction(() => window.sottasHub?.status === 'saved');
  await A2.setExtraHTTPHeaders({'x-remote-user': 'dan@sottas.ch'});
  await p2.reload();
  await p2.waitForFunction(() => window.sottasHub?.status === 'saved');
  const danHub = await p2.evaluate(() => JSON.parse(localStorage.getItem('sottas-statique-v1')));
  ok(danHub.projects.length === 0, 'Dan ne voit pas la copie d’Alice laissée dans le navigateur');
  ok((await api('dan@sottas.ch', '/api/hub')).projects.length === 0, 'rien d’Alice n’est importé chez Dan');

  await b.screenshot({path: path.join(shots, 'bob.png')});
  ok(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.slice(0, 5).join(' | ') : ''));
  await browser.close();
  console.log(process.exitCode ? 'Échecs ci-dessus.' : 'Parcours réussi. Captures : ' + shots);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  server.kill();
}
