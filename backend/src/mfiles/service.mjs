// Lien entre un projet du site et un projet M-Files, équipe projet, rapports déposés.
// Le lien et la liste des rapports déposés sont des données du projet (partagées avec ses membres) :
//   sottas-mfiles:<projet>       → {id, title, affaire}
//   sottas-mfiles-docs:<projet>  → {<clé du rapport>: {id, title, at}}
import {nameKey} from '../collab/people.mjs';

export const linkKey = pid => 'sottas-mfiles:' + pid;
export const docsKey = pid => 'sottas-mfiles-docs:' + pid;
const parse = t => { try { return t ? JSON.parse(t) : null; } catch { return null; } };

export function createMFilesService({mfiles, store, log = console}) {
  const teams = new Map();

  async function writeEntry(pid, key, value, actor) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const ok = await store.transaction(async tx => {
        const row = await tx.getProjectEntry(pid, key);
        if (value === null) return !row || tx.deleteProjectEntry(pid, key, row.revision);
        if (!row) { await tx.insertProjectEntry(pid, key, JSON.stringify(value), actor); return true; }
        return tx.updateProjectEntry(pid, key, JSON.stringify(value), actor, row.revision);
      });
      if (ok) return true;
    }
    throw Error('écriture concurrente : réessayer');
  }

  async function link(pid) { return parse((await store.getProjectEntry(pid, linkKey(pid)))?.value); }

  async function setLink(pid, mfilesId, actor) {
    teams.delete(pid);
    if (mfilesId == null) { await writeEntry(pid, linkKey(pid), null, actor); return null; }
    const p = await mfiles.project(mfilesId);
    const value = {id: p.id, title: p.title, affaire: p.affaire};
    await writeEntry(pid, linkKey(pid), value, actor);
    teams.set(pid, {at: Date.now(), project: p});
    return value;
  }

  /** Projet M-Files lié (avec son équipe), gardé 10 minutes. null si aucun lien ou M-Files injoignable. */
  async function linkedProject(pid) {
    if (!mfiles.enabled) return null;
    const cached = teams.get(pid);
    if (cached && Date.now() - cached.at < 600_000) return cached.project;
    const l = await link(pid);
    if (!l) return null;
    try {
      const project = await mfiles.project(l.id);
      teams.set(pid, {at: Date.now(), project});
      return project;
    } catch (e) {
      log.warn?.({err: String(e?.message ?? e), pid}, 'M-Files : équipe projet indisponible');
      return null;
    }
  }

  /** Personnes de l'équipe M-Files avec leur adresse (reconnue par le nom parmi les personnes connues). */
  async function teamPeople(pid, known) {
    const project = await linkedProject(pid);
    if (!project) return [];
    const byName = new Map(known.filter(u => u.name).map(u => [nameKey(u.name), u.email]));
    return Object.entries(project.team).flatMap(([role, group]) => group.people.map(p => ({...p, role, email: byName.get(nameKey(p.name)) ?? null})));
  }

  async function documents(pid) { return parse((await store.getProjectEntry(pid, docsKey(pid)))?.value) ?? {}; }
  async function rememberDocument(pid, key, doc, actor) {
    const all = await documents(pid);
    all[key] = doc;
    await writeEntry(pid, docsKey(pid), all, actor);
  }

  return {link, setLink, linkedProject, teamPeople, documents, rememberDocument};
}
