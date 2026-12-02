// Mise à jour de l'outil « Transport et levage » à partir d'une nouvelle version de Florian Pittet,
// sans perdre les adaptations FPI de frontend/transport-levage/index.html.
//
// Principe (fusion à trois versions) :
//  - base   : la version de Florian sur laquelle l'outil FPI a été construit
//             (gardée dans outil-original.html, balise originalLiftSource, en base64) ;
//  - florian: la nouvelle version reçue de Florian (fichier HTML) ;
//  - fpi    : notre outil adapté (index.html).
//  Données (constantes en majuscules : CRANES, CATS, LIM…) changées par Florian :
//    - reprises automatiquement si FPI ne les a pas modifiées ;
//    - signalées en conflit si FPI les a aussi modifiées (rien n'est écrasé).
//  Code (fonctions, mise en page) changé par Florian : listé dans un rapport, à reporter à la main.
//
// Usage :
//   node scripts/maj-outil-florian.mjs chemin/vers/nouvelle-version.html             (aperçu, ne modifie rien)
//   node scripts/maj-outil-florian.mjs chemin/vers/nouvelle-version.html --appliquer (écrit index.html et la nouvelle base)
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'frontend/transport-levage');
const fpiFile = path.join(dir, 'index.html');
const shellFile = path.join(dir, 'outil-original.html');
const reportFile = path.join(dir, 'maj-florian-rapport.txt');

/** Fin d'un littéral JS ([…] ou {…}) qui commence à `start`, en tenant compte des chaînes et commentaires. */
function literalEnd(text, start) {
  const open = text[start], close = open === '[' ? ']' : '}';
  let depth = 0, quote = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === '\\') { i++; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '/' && text[i + 1] === '/') { i = text.indexOf('\n', i); if (i < 0) return -1; continue; }
    if (c === '/' && text[i + 1] === '*') { i = text.indexOf('*/', i + 2) + 1; if (i <= 0) return -1; continue; }
    if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') { depth--; if (depth === 0) return c === close ? i + 1 : -1; }
  }
  return -1;
}

/** Constantes de données : `const NOM = [...]` ou `{...}` avec un nom en majuscules. */
export function dataConstants(text) {
  const found = new Map();
  const re = /\bconst\s+([A-Z][A-Z0-9_]*)\s*=\s*([[{])/g;
  for (let m; (m = re.exec(text));) {
    const start = m.index + m[0].length - 1;
    const end = literalEnd(text, start);
    if (end < 0 || found.has(m[1])) continue;
    found.set(m[1], {start, end, value: text.slice(start, end)});
    re.lastIndex = end;
  }
  return found;
}

const scriptCode = (html, constants) => {
  let code = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.length < 400_000).join('\n');
  for (const [name, c] of constants) code = code.split(c.value).join(`/*${name}*/`);
  return code;
};

function lineDiff(a, b) {
  const A = a.split('\n').map(s => s.trim()).filter(Boolean), B = b.split('\n').map(s => s.trim()).filter(Boolean);
  const setA = new Set(A), setB = new Set(B);
  return {removed: A.filter(l => !setB.has(l)), added: B.filter(l => !setA.has(l))};
}

export function readBase() {
  const shell = fs.readFileSync(shellFile, 'utf8');
  const m = shell.match(/<script type="application\/octet-stream" id="originalLiftSource">([A-Za-z0-9+/=\s]+)<\/script>/);
  if (!m) throw Error('Version de base introuvable dans outil-original.html (balise originalLiftSource).');
  return {shell, base: Buffer.from(m[1].replace(/\s+/g, ''), 'base64').toString('utf8'), match: m[0], encoded: m[1]};
}

const asJson = text => { try { return JSON.parse(text); } catch { return undefined; } };
const keyOf = item => item && typeof item === 'object' && !Array.isArray(item) ? item.name ?? item.id : undefined;
const keyed = list => Array.isArray(list) && list.length && list.every(i => keyOf(i) !== undefined) && new Set(list.map(keyOf)).size === list.length;

/** Fusion élément par élément d'une liste d'objets identifiés par « name » (ex. CRANES : une grue = un élément).
 *  Grue changée ou ajoutée par Florian : reprise ; grue ajoutée ou modifiée par FPI seulement : gardée ;
 *  même grue modifiée des deux côtés : conflit (version FPI gardée). */
function mergeList(base, florian, fpi) {
  const B = new Map(base.map(i => [keyOf(i), JSON.stringify(i)])), N = new Map(florian.map(i => [keyOf(i), i]));
  const conflicts = [], changes = [];
  const out = [];
  for (const item of fpi) {
    const k = keyOf(item), b = B.get(k), n = N.get(k), o = JSON.stringify(item);
    if (b === undefined) { out.push(item); continue; } // ajout FPI
    if (!n) { if (o === b) { changes.push('retiré : ' + k); continue; } conflicts.push(k + ' (retiré par Florian, modifié par FPI)'); out.push(item); continue; }
    const nj = JSON.stringify(n);
    if (nj === b || nj === o) { out.push(item); continue; }
    if (o === b) { out.push(n); changes.push('mis à jour : ' + k); continue; }
    // Modifiée des deux côtés : fusion champ par champ (ex. FPI a ajouté la fiche technique, Florian corrige une charge).
    const bo = JSON.parse(b), merged = {...item}, clash = [], fields = [];
    for (const f of new Set([...Object.keys(bo), ...Object.keys(n)])) {
      const [bv, nv, ov] = [bo[f], n[f], item[f]].map(v => JSON.stringify(v));
      if (nv === bv || nv === ov) continue;
      if (ov === bv) { if (n[f] === undefined) delete merged[f]; else merged[f] = n[f]; fields.push(f); }
      else clash.push(f);
    }
    out.push(merged);
    if (fields.length) changes.push(`mis à jour : ${k} (${fields.join(', ')})`);
    if (clash.length) conflicts.push(`${k} (champs ${clash.join(', ')} modifiés des deux côtés : version FPI gardée)`);
  }
  for (const [k, n] of N) if (!B.has(k) && !fpi.some(i => keyOf(i) === k)) { out.push(n); changes.push('ajouté : ' + k); }
  return {out, conflicts, changes};
}

export function plan(base, florian, fpi) {
  const B = dataConstants(base), N = dataConstants(florian), O = dataConstants(fpi);
  const updates = [], conflicts = [], newOnes = [], unchanged = [];
  for (const [name, n] of N) {
    const b = B.get(name), o = O.get(name);
    if (b && b.value === n.value) { unchanged.push(name); continue; }
    if (!o) { newOnes.push(name); continue; }
    if (!b || o.value === b.value) { updates.push({name, from: o, to: n.value, detail: ['remplacé en entier']}); continue; }
    if (o.value === n.value) { unchanged.push(name); continue; }
    const [bj, nj, oj] = [b.value, n.value, o.value].map(asJson);
    if (keyed(bj) && keyed(nj) && keyed(oj)) {
      const m = mergeList(bj, nj, oj);
      if (m.changes.length) updates.push({name, from: o, to: JSON.stringify(m.out), detail: m.changes});
      for (const c of m.conflicts) conflicts.push(`${name} › ${c}`);
      if (!m.changes.length && !m.conflicts.length) unchanged.push(name);
    } else conflicts.push(name);
  }
  const code = lineDiff(scriptCode(base, B), scriptCode(florian, N));
  return {updates, conflicts, newOnes, unchanged, code};
}

export function apply(fpi, updates) {
  let out = fpi;
  for (const u of [...updates].sort((a, b) => b.from.start - a.from.start)) out = out.slice(0, u.from.start) + u.to + out.slice(u.from.end);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('maj-outil-florian.mjs')) {
  const [file, flag] = process.argv.slice(2);
  if (!file) { console.error('Usage : node scripts/maj-outil-florian.mjs nouvelle-version.html [--appliquer]'); process.exit(2); }
  const florian = fs.readFileSync(file, 'utf8');
  const fpi = fs.readFileSync(fpiFile, 'utf8');
  const {shell, base, match, encoded} = readBase();
  const p = plan(base, florian, fpi);
  const lines = [
    `Mise à jour de l'outil de Florian — ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
    `Nouvelle version : ${path.basename(file)}`, '',
    `Données reprises automatiquement (${p.updates.length}) : ${p.updates.map(u => u.name).join(', ') || '—'}`,
    ...p.updates.flatMap(u => u.detail.slice(0, 200).map(d => `    ${u.name} : ${d}`)),
    `Données en conflit, modifiées aussi par FPI, à reprendre à la main (${p.conflicts.length}) : ${p.conflicts.join(', ') || '—'}`,
    `Nouvelles données chez Florian, absentes de l'outil FPI (${p.newOnes.length}) : ${p.newOnes.join(', ') || '—'}`,
    `Données inchangées : ${p.unchanged.length}`, '',
    `Code modifié par Florian (lignes retirées : ${p.code.removed.length}, ajoutées : ${p.code.added.length}) — à reporter à la main si utile :`,
    ...p.code.removed.slice(0, 300).map(l => '  - ' + l.slice(0, 300)),
    ...p.code.added.slice(0, 300).map(l => '  + ' + l.slice(0, 300)),
  ];
  fs.writeFileSync(reportFile, lines.join('\n') + '\n');
  console.log(lines.slice(0, 8).join('\n'));
  console.log(`Rapport complet : ${path.relative(root, reportFile)}`);
  if (flag === '--appliquer') {
    fs.writeFileSync(fpiFile, apply(fpi, p.updates));
    const fresh = Buffer.from(florian, 'utf8').toString('base64');
    fs.writeFileSync(shellFile, shell.replace(match, match.replace(encoded, fresh)));
    console.log(`Appliqué : ${p.updates.length} donnée(s) mise(s) à jour dans index.html ; nouvelle base enregistrée dans outil-original.html.`);
  } else console.log('Aperçu seulement : relancer avec --appliquer pour écrire les fichiers.');
}
