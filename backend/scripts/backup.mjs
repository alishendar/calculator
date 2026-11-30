// Sauvegarde de la base SQLite, sans arrêter le service (copie cohérente, même pendant les écritures).
// Usage : node scripts/backup.mjs [dossier]   (défaut : <dossier de la base>/sauvegardes)
// Garde les 30 dernières copies. À lancer chaque nuit (cron), voir docs/CONNEXION-PARTAGE.md.
import fs from 'node:fs';
import path from 'node:path';
import {backup, DatabaseSync} from 'node:sqlite';
import {loadConfig} from '../src/config.mjs';

const envFile = new URL('../.env', import.meta.url);
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const {database} = loadConfig();
if (database === ':memory:' || !fs.existsSync(database)) throw Error(`Base introuvable : ${database}`);
const dir = path.resolve(process.argv[2] ?? path.join(path.dirname(database), 'sauvegardes'));
fs.mkdirSync(dir, {recursive: true});
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const target = path.join(dir, `calculator-${stamp}.db`);
const db = new DatabaseSync(database, {readOnly: true});
await backup(db, target);
db.close();
const old = fs.readdirSync(dir).filter(f => /^calculator-.*\.db$/.test(f)).sort().slice(0, -30);
for (const f of old) fs.rmSync(path.join(dir, f));
console.log(`Sauvegarde : ${target} (${(fs.statSync(target).size / 1024).toFixed(0)} Ko)`);
