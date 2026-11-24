// API de calcul : valeurs de référence recalculées à la main (SIA 261:2020, SZS C5).
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {loadConfig} from '../src/config.mjs';
import {buildApp} from '../src/app.mjs';

let app, header;
before(async () => {
  const base = {DATABASE_FILE: ':memory:', LOG_LEVEL: 'silent', CALC_API_KEY: 'cle-test'};
  app = await buildApp(loadConfig(base));
  header = await buildApp(loadConfig({...base, AUTH_MODE: 'header'}));
});
after(async () => { await app.close(); await header.close(); });

const calc = (a, outil, body, headers = {}) => a.inject({method: 'POST', url: '/api/calc/' + outil, headers: {'content-type': 'application/json', ...headers}, payload: JSON.stringify(body)});

test('définitions des outils', async () => {
  const j = (await app.inject('/api/calc')).json();
  assert.deepEqual(j.outils.map(t => t.name), ['vent', 'neige', 'charges_utiles', 'profil']);
  assert.ok(j.tableaux_vent.some(t => t.tableau === '32' && t.page === 83));
});

test('accès : clé de service ou utilisateur identifié', async () => {
  assert.equal((await header.inject('/api/calc')).statusCode, 401);
  assert.equal((await header.inject({url: '/api/calc', headers: {authorization: 'Bearer faux'}})).statusCode, 401);
  assert.equal((await header.inject({url: '/api/calc', headers: {authorization: 'Bearer cle-test'}})).statusCode, 200);
  assert.equal((await header.inject({url: '/api/calc', headers: {'x-remote-user': 'a@sottas.ch'}})).statusCode, 200);
});

test('vent : ch, qp et pression nette (tableau 32, terrain III, h = 20 m)', async () => {
  const r = (await calc(app, 'vent', {qp0: 1.1, terrain: 'III', h: 20, b: 20, d: 20, tableau: '32'})).json().resultat;
  // ch = 1,6 · [(20/450)^0,23 + 0,375]² = 1,193 ; qp = 1,193 × 1,1 = 1,313
  assert.equal(r.profil.ch, 1.193);
  assert.equal(r.qp, 1.313);
  const A = r.zones.find(z => z.zone === 'A');
  assert.deepEqual([A.pression_max.cpe, A.pression_max.cpi, A.pression_max.p_net], [0.75, -0.35, 1.444]);
  assert.equal(r.donnees.page_norme, 83);
});

test('vent : choix du tableau selon la forme et la pente', async () => {
  const r = (await calc(app, 'vent', {qp0: 1.1, terrain: 'III', h: 8, b: 40, d: 20, forme: 'deux pans', pente: 30})).json().resultat;
  assert.equal(r.donnees.tableau, '36');
  assert.match(r.avertissements.join(' '), /choisi automatiquement/);
  assert.equal((await calc(app, 'vent', {qp0: 1.1, terrain: 'III', h: 12, b: 30, d: 15})).json().resultat.donnees.tableau, '32');
});

test('vent : terrain IV au-delà de 30 m → profil III', async () => {
  const r = (await calc(app, 'vent', {qp0: 0.9, terrain: 'IV', h: 40, b: 20, d: 20, tableau: '34'})).json().resultat;
  assert.equal(r.profil.terrain_applique, 'III');
});

test('vent : erreurs explicites', async () => {
  let r = await calc(app, 'vent', {terrain: 'III', h: 10, b: 10, d: 10});
  assert.equal(r.statusCode, 422);
  assert.match(r.json().message, /qp0/);
  r = await calc(app, 'vent', {qp0: 1.1, terrain: 'III', h: 10, b: 10, d: 10, tableau: '32', incidence: 30});
  assert.match(r.json().message, /Incidence 30° absente/);
  r = await calc(app, 'vent', {qp0: 1.1, terrain: 'III', h: 10, b: 10, d: 10, tableau: '69'});
  assert.match(r.json().message, /Atelier charges/);
});

test('neige : sk et deux pans 15°', async () => {
  const r = (await calc(app, 'neige', {altitude: 770, toiture: 'deux pans', pente: 15, longueur: 30, projection1: 8, projection2: 8})).json().resultat;
  // sk = 0,4 · [1 + (770/350)²] = 2,336 ; μ1(15°) = 0,8
  assert.equal(r.sk, 2.336);
  assert.equal(r.cas[0].zones[0].mu_debut, 0.8);
  assert.equal(r.q_max, 1.869);
  assert.equal(r.cas.length, 3);
});

test('neige : minimum 0,9 kN/m² en plaine', async () => {
  const r = (await calc(app, 'neige', {altitude: 300, toiture: 'plat', longueur: 10, profondeur: 10})).json().resultat;
  assert.equal(r.sk, 0.9);
});

test('charges utiles et profilés', async () => {
  const b = (await calc(app, 'charges_utiles', {categorie: 'b'})).json().resultat;
  assert.deepEqual([b.qk, b.Qk], [3, 2]);
  assert.equal((await calc(app, 'charges_utiles', {})).json().resultat.tableau.length, 14);
  const p = (await calc(app, 'profil', {profil: 'heb200', longueur_m: 6, quantite: 10, acier: 'S355'})).json().resultat;
  assert.deepEqual([p.profil, p.masse_kg_m, p.Wy_cm3, p.masse_totale_kg], ['HEB 200', 61.3, 570, 3678]);
  assert.equal(p.resistances_elastiques.My_el_Rd_kNm, 192.714); // 570e3 × 355 / 1,05 / 1e6
  assert.equal((await calc(app, 'profil', {profil: 'XYZ 12'})).statusCode, 422);
  assert.equal((await calc(app, 'inconnu', {})).statusCode, 404);
});
