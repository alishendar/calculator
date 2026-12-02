// Vérifie la connexion M-Files et montre ce que le site va utiliser (aucune écriture dans M-Files).
// Usage : node scripts/mfiles-decouvrir.mjs [numéro de projet, ex. 11397] [--tout : toutes les propriétés du projet] [--moi="Prénom Nom" : projets de cette personne]
// Réglages lus dans le .env (MFILES_URL, MFILES_VAULT_GUID, MFILES_USER, MFILES_PASSWORD, MFILES_PD_*…).
import fs from 'node:fs';
import {loadConfig} from '../src/config.mjs';
import {createMFiles, TEAM_ROLES} from '../src/mfiles/client.mjs';

const envFile = new URL('../.env', import.meta.url);
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const config = loadConfig();
const mf = createMFiles(config, {warn() {}, info() {}});
if (!mf.enabled) { console.error('M-Files non configuré : MFILES_VAULT_GUID, MFILES_USER et MFILES_PASSWORD sont nécessaires.'); process.exit(1); }
try {
  const s = await mf.loadStructure();
  console.log(`Connexion OK : ${config.mfiles.url}`);
  console.log(`Type d'objet « Projets » : ${s.projectType || 'INTROUVABLE → régler MFILES_PROJECT_TYPE'}`);
  console.log(`Propriété >Affaire : ${s.affaireProp} · >Projets (sur les documents) : ${s.projectProp || 'introuvable → MFILES_PD_PROJECT'} · classe par défaut : ${s.defaultClass}`);
  for (const [key, label] of TEAM_ROLES) console.log(`  ${label.padEnd(36)} : ${s.team[key]?.id ?? 'introuvable'}`);
  console.log(`Liste des collaborateurs : ${s.peopleList || 'introuvable → MFILES_PEOPLE_LIST'} · propriétés d'équipe : ${s.teamPropIds.join(', ')}`);
  const moi = process.argv.find(a => a.startsWith('--moi='));
  if (moi) {
    const who = await mf.personItem(moi.slice(6));
    console.log(`Collaborateur « ${moi.slice(6)} » : ${who ? who.item + ' · ' + who.name + ' (' + who.initials + ')' : 'introuvable'}`);
    if (who) for (const p of (await mf.projectsOf(who.item)).slice(0, 15)) console.log(`  ${p.id} · ${p.title} · ${p.roles.join(', ')}`);
  }
  const classes = await mf.classes();
  console.log(`Classes de documents : ${classes.length} (ex. ${classes.slice(0, 5).map(c => c.id + ' ' + c.name).join(' · ')})`);
  const q = process.argv.slice(2).find(a => !a.startsWith('--'));
  if (q) {
    const found = await mf.searchProjects(q);
    console.log(`Recherche « ${q} » : ${found.length} projet(s)`);
    for (const p of found.slice(0, 5)) console.log(`  ${p.id} · ${p.title}`);
    if (found[0]) {
      const p = await mf.project(found[0].id);
      console.log(`Équipe de ${p.title} (affaire : ${p.affaire?.title ?? '—'}) :`);
      for (const g of Object.values(p.team)) if (g.people.length) console.log(`  ${g.label} : ${g.people.map(x => x.name + (x.initials ? ' (' + x.initials + ')' : '')).join(', ')}`);
      if (process.argv.includes('--tout')) {
        console.log('Toutes les propriétés remplies du projet :');
        for (const x of await mf.projectProperties(found[0].id)) console.log(`  ${String(x.id).padStart(5)} · ${x.name} : ${String(x.value).slice(0, 120)}`);
      }
    }
  }
} catch (e) {
  console.error('Échec :', e.message);
  process.exit(1);
}
