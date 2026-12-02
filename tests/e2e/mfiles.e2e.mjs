// Parcours dans Chromium : lier un projet à M-Files, voir l'équipe, enregistrer un rapport PDF.
// Faux M-Files local (mêmes adresses REST que mfiles.sottas.ch). Usage : npm run test:e2e:mfiles
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'calc-mfiles-'));
const ok = (cond, msg) => { console.log((cond ? 'ok : ' : 'ÉCHEC : ') + msg); if (!cond) process.exitCode = 1; };
const created = [];
const fake = http.createServer((req, res) => {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const p = new URL(req.url, 'http://x').pathname, body = Buffer.concat(chunks);
    const send = v => { res.writeHead(200, {'content-type': 'application/json'}); res.end(JSON.stringify(v)); };
    if (p === '/REST/server/authenticationtokens.aspx') return send({Value: 'tok'});
    if (p === '/REST/structure/objecttypes.aspx') return send([{ID: 0, Name: 'Document'}, {ID: 130, Name: 'Projet', NamePlural: 'Projets'}]);
    if (p === '/REST/structure/properties.aspx') return send([{ID: 1162, Name: '>Affaire', DataType: 9}, {ID: 1500, Name: '>Projets', DataType: 10},
      {ID: 2001, Name: '>Chef(fe)s de projet', DataType: 10, ValueList: 140}, {ID: 2003, Name: '>Techniciens/Dessinateurs', DataType: 10, ValueList: 140}]);
    if (p === '/REST/valuelists/140/items.aspx') return send({Items: [{ID: 3, Name: 'Shendar Ali (SAL)'}]});
    if (p === '/REST/objects.aspx' && new URL(req.url, 'http://x').searchParams.get('p2001') === '3')
      return send({Items: [{Title: '11397-2 - RBW Bâtiment F - Bulle (FA - )', DisplayID: '11397-2', ObjVer: {ID: 55}}, {Title: '12040-1 - Halle Romont (CH - )', DisplayID: '12040-1', ObjVer: {ID: 61}}]});
    if (p === '/REST/objects.aspx' && !new URL(req.url, 'http://x').searchParams.get('q')) return send({Items: []});
    if (p === '/REST/objects.aspx') return send({Items: [{Title: '11397-2 - RBW Bâtiment F - Bulle (FA - )', DisplayID: '11397-2', ObjVer: {ID: 55, Type: 130}}]});
    if (/^\/REST\/objects\/130\/(55|61)\/latest\/properties\.aspx$/.test(p)) return send([
      {PropertyDef: 0, TypedValue: {DisplayValue: p.includes('/61/') ? '12040-1 - Halle Romont (CH - )' : '11397-2 - RBW Bâtiment F - Bulle (FA - )'}},
      {PropertyDef: 1162, TypedValue: {Lookup: {Item: 11397, DisplayValue: '11397 - RBW Bâtiment F - Bulle'}}},
      {PropertyDef: 2001, TypedValue: {Lookups: [{Item: 7, DisplayValue: 'Ostwald Andreas (AOS)'}, {Item: 8, DisplayValue: 'Longchamp Patrick (PLO)'}]}},
      {PropertyDef: 2003, TypedValue: {Lookups: [{Item: 9, DisplayValue: 'Spicher Baptiste (BSP)'}]}}]);
    if (p === '/REST/structure/classes.aspx') return send([{ID: 67, Name: 'Organisation chantier'}, {ID: 12, Name: 'Note de calcul'}]);
    if (p === '/REST/files.aspx') return send({UploadID: 77});
    if (p === '/REST/objects/0.aspx') { created.push(JSON.parse(body)); return send({ObjVer: {ID: 900, Version: 1}, Files: [{ID: 901}]}); }
    res.writeHead(404); res.end('{}');
  });
});
await new Promise(r => fake.listen(0, '127.0.0.1', r));
const PORT = 6000 + Math.floor(Math.random() * 900), BASE = `http://127.0.0.1:${PORT}`;
const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.mjs'], {
  cwd: path.join(root, 'backend'),
  env: {...process.env, AUTH_MODE: 'header', HOST: '127.0.0.1', PORT: String(PORT), DATABASE_FILE: path.join(dir, 'e2e.db'), LOG_LEVEL: 'warn', PUBLIC_ORIGINS: BASE,
    MFILES_URL: `http://127.0.0.1:${fake.address().port}`, MFILES_VAULT_GUID: '{V}', MFILES_USER: 'svc', MFILES_PASSWORD: 'pw'},
  stdio: 'inherit',
});
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/health')).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch();
const errors = [];
try {
  const ctx = await browser.newContext({extraHTTPHeaders: {'x-remote-user': 'shendar.ali@sottas.ch'}});
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return; sessionStorage.setItem('seeded', '1');
    const id = 'aaaaaaaa-1111-4222-8333-555555555555';
    localStorage.setItem('sottas-statique-v1', JSON.stringify({active: id, projects: [{id, number: '11397', name: 'RBW Bâtiment F',
      administration: {visits: [{id: 'v1', date: '2026-12-02', title: 'Contrôle façade', photos: [], attendance: []}]}}]}));
  });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  await page.goto(BASE + '/#projet');
  await page.waitForFunction(() => window.sottasHub?.status === 'saved');
  await page.waitForSelector('#hub-mfiles input[type=search]', {timeout: 10000});
  ok(true, 'panneau « Projet M-Files » dans la fiche du projet');
  await page.fill('#hub-mfiles input[type=search]', '11397');
  await page.waitForSelector('#hub-mfiles li button');
  await page.click('#hub-mfiles li button');
  await page.waitForSelector('#hub-mfiles .hub-team');
  const team = await page.locator('#hub-mfiles .hub-team').innerText();
  ok(/Chef\(fe\)s de projet/.test(team) && /Ostwald Andreas/.test(team) && /BSP/.test(team), 'équipe projet affichée');
  await page.locator('#hub-mfiles').screenshot({path: path.join(dir, 'lien.png')});

  await page.goto(BASE + '/#controle-chantier/v1');
  await page.waitForSelector('button:has-text("Enregistrer dans M-Files")', {timeout: 10000});
  await page.click('button:has-text("Enregistrer dans M-Files")');
  await page.waitForSelector('#hub-mfiles-save[open] input[type=file]');
  ok(/RBW Bâtiment F/.test(await page.locator('#hub-mfiles-save').innerText()), 'fenêtre d’enregistrement avec le projet M-Files');
  await page.setInputFiles('#hub-mfiles-save input[type=file]', {name: 'rapport.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 test')});
  await page.selectOption('#hub-mfiles-save select', '12');
  await page.screenshot({path: path.join(dir, 'enregistrer.png')});
  await page.click('#hub-mfiles-save button.primary');
  await page.waitForSelector('#hub-mfiles-save h2:has-text("Enregistré dans M-Files")', {timeout: 10000});
  const props = Object.fromEntries(created[0].PropertyValues.map(v => [v.PropertyDef, v.TypedValue]));
  ok(props[100].Lookup.Item === 12 && props[1162].Lookup.Item === 11397 && props[1500].Lookups[0].Item === 55, 'document créé dans M-Files : classe, affaire, projet');
  // Nouveau projet depuis « mes projets M-Files ».
  await page.click('#hub-mfiles-save [data-close]');
  await page.goto(BASE + '/#accueil');
  await page.click('button[data-new]');
  await page.waitForSelector('#hub-mfiles-pick li button', {timeout: 10000});
  const offers = await page.locator('#hub-mfiles-pick li button').allInnerTexts();
  ok(offers.length === 2 && /12040-1/.test(offers.join()) && /Chef/.test(offers.join()), 'mes projets M-Files proposés : ' + offers.map(o => o.split('\n')[0]).join(' | '));
  await page.click('#hub-mfiles-pick li button:has-text("12040-1")');
  ok(await page.inputValue('#edit-form input[name=number]') === '12040-1' && await page.inputValue('#edit-form input[name=name]') === 'Halle Romont (CH - )', 'nom et numéro remplis');
  await page.screenshot({path: path.join(dir, 'nouveau.png')});
  await page.click('#edit-form button.primary, #edit-form [type=submit]');
  await page.waitForSelector('#hub-mfiles .hub-team', {timeout: 15000});
  ok(/Halle Romont/.test(await page.locator('#hub-mfiles').innerText()), 'projet créé et lié à M-Files : ' + (await page.locator('#hub-mfiles b').first().innerText()));
  ok(!errors.length, 'aucune erreur JavaScript' + (errors.length ? ' : ' + errors.join(' | ') : ''));
  console.log('Captures : ' + dir);
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  server.kill();
  fake.close();
}
