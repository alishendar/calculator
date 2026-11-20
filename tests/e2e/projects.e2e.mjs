// Parcours complet dans Chromium : enregistrer, recharger et supprimer un projet depuis les interfaces.
// Prérequis : backend lancé (npm start) et Playwright installé (npx playwright install chromium).
// Usage : node tests/e2e/projects.e2e.mjs [http://127.0.0.1:3000]
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const browser = await chromium.launch();
const errors = [];
const open = async path => {
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(path + ' : ' + e.message));
  page.on('dialog', d => d.accept());
  await page.goto(base + path, {waitUntil: 'load'});
  await page.waitForTimeout(1500);
  return page;
};
const api = async path => (await fetch(base + path)).json();

try {
  // Trame · Atelier façade
  const number = 'E2E-F-' + Date.now();
  let page = await open('/facade-ventilee/index.html');
  // Dans le hub, ce bouton est masqué (les projets y sont gérés par le hub) : on l'actionne directement.
  await page.evaluate(() => document.getElementById('projectsButton').click());
  await page.fill('#projectnumber', number);
  await page.fill('#projectname', 'Test façade');
  await page.click('#projectSave');
  await page.waitForFunction(() => /enregistré/i.test(document.getElementById('projectMessage').textContent), null, {timeout: 10000});
  let saved = (await api('/api/facade/projects')).projects.find(p => p.meta.number === number);
  assert.ok(saved, 'projet façade absent de l\'API');
  await page.click('#projectSave'); // deuxième enregistrement : révision 2
  await page.waitForTimeout(1000);
  saved = (await api('/api/facade/projects')).projects.find(p => p.meta.number === number);
  assert.equal(saved.revision, 2);
  await page.close();
  page = await open('/facade-ventilee/index.html');
  await page.evaluate(() => document.getElementById('projectsButton').click());
  await page.waitForFunction(id => [...document.querySelectorAll('#projectList option')].some(o => o.value === id), saved.id);
  await page.selectOption('#projectList', saved.id);
  await page.click('#projectLoad');
  await page.waitForFunction(() => /chargé/i.test(document.getElementById('projectMessage').textContent));
  assert.equal(await page.inputValue('#projectnumber'), number);
  await page.selectOption('#projectList', saved.id);
  await page.click('#projectDelete');
  await page.waitForFunction(() => /supprimé/i.test(document.getElementById('projectMessage').textContent));
  assert.ok(!(await api('/api/facade/projects')).projects.some(p => p.id === saved.id));
  await page.close();
  console.log('ok façade : enregistrer, réviser, recharger, supprimer');

  // Atelier charge SIA 261
  page = await open('/atelier/index.html');
  await page.click('#projects');
  await page.waitForFunction(() => !document.getElementById('cloud-save').disabled, null, {timeout: 10000});
  const chargesNumber = 'E2E-C-' + Date.now();
  await page.evaluate(n => {
    const input = document.getElementById('project-number');
    if (!input) throw Error('champ numéro introuvable');
    input.value = n; input.dispatchEvent(new Event('input', {bubbles: true}));
  }, chargesNumber);
  await page.click('#cloud-save');
  await page.waitForFunction(() => /enregistré/i.test(document.getElementById('project-feedback').textContent), null, {timeout: 10000});
  const list = (await api('/api/charges/projects')).projects;
  const c = list.find(p => p.number === chargesNumber);
  assert.ok(c, 'projet charges absent de l\'API');
  const record = await api('/api/charges/projects?id=' + c.id);
  assert.equal(record.data.version, 6);
  await page.close();
  console.log('ok charges SIA 261 : enregistrer, relire');

  assert.deepEqual(errors, []);
  console.log('Parcours complet réussi.');
} finally {
  await browser.close();
}
