// Parcours dans Chromium : cloche des notifications, tâche attribuée, tâche créée depuis Outlook, noms proposés.
// Lance son propre backend (AUTH_MODE=header). Usage : npm run test:e2e:collab
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calc-collab-'));
const PORT = 5000 + Math.floor(Math.random() * 900), BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.mjs'], {
  cwd: path.join(root, 'backend'),
  env: {...process.env, AUTH_MODE: 'header', HOST: '127.0.0.1', PORT: String(PORT), DATABASE_FILE: path.join(dir, 'e2e.db'), LOG_LEVEL: 'warn', PUBLIC_ORIGINS: BASE, HUB_SYNC: '1'},
  stdio: 'inherit',
});
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const ok = (cond, msg) => { console.log((cond ? 'ok : ' : 'ÉCHEC : ') + msg); if (!cond) process.exitCode = 1; };
const api = async (user, p, init = {}) => (await fetch(BASE + p, {...init, headers: {'x-remote-user': user, 'content-type': 'application/json', ...(init.headers ?? {})}})).json();
const PID = '7b1c2d3e-0000-4000-8000-00000000cccc';
const ALICE = 'alice@sottas.ch', BOB = 'bob@sottas.ch';
const browser = await chromium.launch();
const errors = [];
const open = async (user, hash, seed, arg) => {
  const ctx = await browser.newContext({extraHTTPHeaders: {'x-remote-user': user}});
  if (seed) await ctx.addInitScript(seed, arg);
  const page = await ctx.newPage();
  page.on('dialog', d => d.accept());
  page.on('pageerror', e => errors.push(user + ' : ' + e.message));
  await page.goto(BASE + '/' + hash);
  await page.waitForFunction(() => window.sottasHub?.status === 'saved', null, {timeout: 20000});
  return page;
};
try {
  // Alice a un projet ; Bob se connecte une fois (il devient une personne connue).
  const alice = await open(ALICE, '#accueil', ([pid]) => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    localStorage.setItem('sottas-statique-v1', JSON.stringify({active: pid, projects: [{id: pid, number: '12000', name: 'École', administration: {taches: []}}]}));
  }, [PID]);
  const bob = await open(BOB, '#accueil');
  ok(await alice.locator('#hub-bell').isVisible(), 'cloche affichée dans l’en-tête');

  // Alice attribue une tâche à Bob (champ Responsable).
  await alice.evaluate(([pid, bob]) => {
    const s = JSON.parse(localStorage.getItem('sottas-statique-v1'));
    s.projects[0].administration.taches = [{id: 't1', title: 'Contrôler les ancrages', owner: bob, due: '2030-01-10', done: false}];
    localStorage.setItem('sottas-statique-v1', JSON.stringify(s));
  }, [PID, BOB]);
  await alice.waitForFunction(() => window.sottasHub.status === 'saved');
  let n = {unread: 0};
  for (let i = 0; i < 40 && !n.unread; i++) { await new Promise(r => setTimeout(r, 100)); n = await api(BOB, '/api/notifications'); }
  ok(n.unread === 1 && /Contrôler les ancrages/.test(n.items[0].title), 'Bob reçoit la notification de tâche');
  await bob.reload();
  await bob.waitForFunction(() => window.sottasHub?.status === 'saved');
  await bob.waitForSelector('#hub-bell .hub-badge:not([hidden])', {timeout: 10000});
  ok((await bob.locator('#hub-bell .hub-badge').textContent()) === '1', 'pastille « 1 » sur la cloche de Bob');
  await bob.click('#hub-bell');
  await bob.waitForSelector('.hub-notes li.unread');
  await bob.screenshot({path: path.join(dir, 'cloche.png')});
  await bob.click('.hub-notes li.unread button');
  await bob.waitForFunction(() => location.hash === '#taches/t1');
  ok(await bob.evaluate(pid => document.getElementById('project').value === pid, PID), 'clic : projet partagé activé et tâche ouverte');
  await bob.waitForFunction(() => document.querySelector('.hub-badge')?.hidden === true, null, {timeout: 10000});
  ok(true, 'notification marquée comme lue');

  // Noms proposés dans le champ Responsable.
  await bob.waitForSelector('input[name="owner"]', {timeout: 10000});
  const owner = bob.locator('input[name="owner"]').first();
  if (await owner.count()) {
    await bob.waitForFunction(() => document.querySelector('input[name="owner"]')?.getAttribute('list') === 'sottas-people', null, {timeout: 5000});
    const names = await bob.evaluate(() => [...document.querySelectorAll('#sottas-people option')].map(o => o.value));
    ok(names.includes(ALICE) && names.includes(BOB), 'collègues proposés dans « Responsable » : ' + names.join(', '));
  } else ok(false, 'champ Responsable introuvable sur #taches/t1');

  // Tâche créée depuis Outlook (le complément ouvre cette adresse).
  const q = new URLSearchParams({de: 'Jean Dupont', email: 'jean.dupont@exemple.ch', objet: 'Offre de levage', recu: '2026-12-02T09:15:00Z'});
  await alice.goto(BASE + '/#tache-mail?' + q);
  await alice.waitForSelector('#hub-mail-task[open]');
  ok((await alice.inputValue('#hub-mail-task input[name=title]')) === 'Traiter mail de Jean Dupont', 'titre « Traiter mail de Jean Dupont »');
  const due = await alice.inputValue('#hub-mail-task input[name=due]');
  const expected = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Zurich'}).format(new Date(Date.now() + 3 * 86400000));
  ok(due === expected, 'échéance dans 3 jours : ' + due);
  await alice.fill('#hub-mail-task textarea[name=comment]', 'Répondre avant vendredi');
  await alice.screenshot({path: path.join(dir, 'outlook.png')});
  await Promise.all([alice.waitForNavigation(), alice.click('#hub-mail-task button.primary')]);
  await alice.waitForFunction(() => window.sottasHub?.status === 'saved');
  ok(/^#taches\//.test(await alice.evaluate(() => location.hash)), 'retour sur la tâche créée');
  const hub = await api(ALICE, '/api/hub');
  const task = hub.projects[0].data.administration.taches.find(t => t.source === 'E-mail Outlook');
  ok(task && task.title === 'Traiter mail de Jean Dupont' && task.owner === ALICE && /Offre de levage/.test(task.notes) && /vendredi/.test(task.notes), 'tâche enregistrée dans la base, responsable = Alice');

  ok(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  console.log('Captures : ' + dir);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
}
