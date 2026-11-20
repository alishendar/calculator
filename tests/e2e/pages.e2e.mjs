// Ouvre chaque page et chaque route du hub dans Chromium et relève les erreurs JavaScript et les fichiers manquants.
// Prérequis : backend lancé (npm start). Usage : node tests/e2e/pages.e2e.mjs [http://127.0.0.1:3000] [résultat.json]
import {chromium} from 'playwright';
import fs from 'node:fs';

const base = (process.argv[2] ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const out = process.argv[3];
const PAGES = ['/index.html', '/atelier/index.html', '/atelier-poutres/index.html', '/facade-ventilee/index.html',
  '/facade-ventilee/manual.html', '/facade-ventilee/wind.html', '/profile-studio/index.html', '/transport-levage/index.html'];

const browser = await chromium.launch();
const results = {};

async function visit(url, key, setup) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on('dialog', d => { errors.push('dialog: ' + d.message().slice(0, 80)); d.dismiss().catch(() => {}); });
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message.split('\n')[0]));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('response', r => { const u = r.url(); if (r.status() >= 400 && !u.includes('/api/')) failed.push(r.status() + ' ' + u.replace(base, '')); });
  page.on('requestfailed', r => { if (!r.url().includes('/api/') && r.url().startsWith(base)) failed.push('failed ' + r.url().replace(base, '')); });
  try {
    await page.goto(url, {waitUntil: 'load', timeout: 30000});
    await page.waitForLoadState('networkidle', {timeout: 8000}).catch(() => {});
    if (setup) await setup(page);
    await page.waitForTimeout(1500);
  } catch (e) { errors.push('goto: ' + e.message.split('\n')[0]); }
  const info = await Promise.race([new Promise(r => setTimeout(() => r({error: 'evaluate timeout'}), 15000)), page.evaluate(() => ({
    title: document.title,
    text: document.body?.innerText.length ?? 0,
    elements: document.querySelectorAll('*').length,
    inputs: document.querySelectorAll('input,select,textarea,button').length,
    svg: document.querySelectorAll('svg').length,
  })).catch(e => ({error: e.message}))]);
  results[key] = {...info, errors: [...new Set(errors)], failed: [...new Set(failed)]};
  await Promise.race([ctx.close(), new Promise(r => setTimeout(r, 5000))]);
}

for (const p of PAGES) await visit(base + p, p);

// Routes du hub
const ctx = await browser.newContext();
const pg = await ctx.newPage();
await pg.goto(base + '/index.html', {waitUntil: 'load'});
await pg.waitForTimeout(2000);
const routes = await pg.evaluate(() => [...new Set([...document.querySelectorAll('a[href^="#"]')].map(a => a.getAttribute('href')))].filter(h => h.length > 1));
await ctx.close();
for (const r of routes) await visit(base + '/index.html' + r, 'hub' + r);

if (out) fs.writeFileSync(out, JSON.stringify(results, null, 1));
await browser.close();
const bad = Object.entries(results).filter(([, v]) => v.errors?.length || v.failed?.length);
console.log(`${Object.keys(results).length} vues, ${bad.length} avec erreurs`);
for (const [k, v] of bad) console.log(k, JSON.stringify({e: v.errors, f: v.failed}).slice(0, 400));
process.exitCode = bad.length ? 1 : 0;
