// Contrôle du frontend sans navigateur :
//  1. chaque fichier JavaScript se lit sans erreur de syntaxe ;
//  2. chaque chemin relatif (import, src, href, new URL) désigne un fichier existant.
// Usage : node scripts/check-frontend.mjs
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../frontend');
const files = fs.readdirSync(root, {recursive: true})
  .map(f => f.split(path.sep).join('/'))
  .filter(f => !f.startsWith('vendor/') && fs.statSync(path.join(root, f)).isFile());
const problems = [];

for (const f of files.filter(f => /\.m?js$/.test(f))) {
  try {
    execFileSync(process.execPath, ['--check', path.join(root, f)], {stdio: 'pipe'});
  } catch (e) {
    problems.push(`${f} : syntaxe — ${String(e.stderr).split('\n').find(l => /Error/.test(l)) ?? 'erreur'}`);
  }
}

const PATH = String.raw`(\.{0,2}\/?[\w@.\/-]+\.(?:m?js|css|json|html|png|webp|svg|pdf|wasm))`;
// new URL(…) seulement relatif au module (import.meta.url) : les autres bases sont dynamiques.
const REF = new RegExp(String.raw`(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\b(?:src|href)=)(['"])` + PATH + String.raw`\1|new URL\(\s*(['"])` + PATH + String.raw`\3\s*,\s*import\.meta\.url`, 'g');
for (const f of files.filter(f => /\.(m?js|html|css)$/.test(f))) {
  const text = fs.readFileSync(path.join(root, f), 'utf8');
  for (const m of text.matchAll(REF)) {
    const spec = m[2] ?? m[4];
    if (/^[a-z]+:/i.test(spec)) continue;
    const target = spec.startsWith('/') ? path.join(root, spec) : path.join(root, path.dirname(f), spec);
    if (!fs.existsSync(target)) problems.push(`${f} : « ${spec} » introuvable`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problème(s) dans le frontend.`);
  process.exit(1);
}
console.log(`Frontend : ${files.length} fichiers contrôlés, aucun problème.`);
