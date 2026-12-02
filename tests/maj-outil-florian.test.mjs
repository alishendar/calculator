// Fusion des mises à jour de l'outil de Florian (scripts/maj-outil-florian.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {dataConstants, plan, apply} from '../scripts/maj-outil-florian.mjs';

const page = (cranes, lim, code = 'function calc(){return 1}') =>
  `<html><script>const CRANES = ${JSON.stringify(cranes)};\nconst LIM={W:${lim}};\n${code}\n</script></html>`;

test('données : reprises de Florian sans perdre les ajouts FPI, conflits signalés', () => {
  const base = page([{name: 'A', cap: 10}, {name: 'B', cap: 20}, {name: 'C', cap: 30}], 2.55);
  const fpi = page([{name: 'A', cap: 10, url: 'fiche-a.pdf'}, {name: 'B', cap: 21}, {name: 'C', cap: 30}, {name: 'FPI-1', cap: 5}], 2.55, 'function calc(){return 2}');
  const florian = page([{name: 'A', cap: 12}, {name: 'B', cap: 22}, {name: 'D', cap: 40}], 2.6, 'function calc(){return 1}\nfunction nouveau(){}');
  const p = plan(base, florian, fpi);
  assert.deepEqual(p.updates.map(u => u.name).sort(), ['CRANES', 'LIM']);
  assert.deepEqual(p.conflicts, ['CRANES › B (champs cap modifiés des deux côtés : version FPI gardée)']);
  const out = apply(fpi, p.updates);
  const cranes = JSON.parse(dataConstants(out).get('CRANES').value);
  assert.deepEqual(cranes, [{name: 'A', cap: 12, url: 'fiche-a.pdf'}, {name: 'B', cap: 21}, {name: 'FPI-1', cap: 5}, {name: 'D', cap: 40}]);
  assert.equal(dataConstants(out).get('LIM').value, '{W:2.6}');
  assert.ok(out.includes('function calc(){return 2}'), 'code FPI intact');
  assert.deepEqual(p.code.added, ['function nouveau(){}']);
});

test('aucun changement chez Florian : rien à faire', () => {
  const base = page([{name: 'A', cap: 1}], 1);
  const p = plan(base, base, page([{name: 'A', cap: 1, url: 'x'}], 1));
  assert.equal(p.updates.length, 0);
  assert.equal(p.conflicts.length, 0);
});
