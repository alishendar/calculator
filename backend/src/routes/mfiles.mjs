// M-Files dans le site (demandes 8, 9, 11 de Baptiste) :
//  - choisir le projet M-Files lié à un projet du site, voir son équipe ;
//  - enregistrer un rapport PDF dans M-Files (nouvelle version s'il y est déjà) ; les chefs de projet sont prévenus.
import {sameOrigin, userOf} from '../auth.mjs';
import {resolvePerson} from '../collab/people.mjs';
import {splitTitle} from '../mfiles/client.mjs';

const PDF = Buffer.from('%PDF');

export function mfilesRoutes(app, config, {store, mfiles, service, notifier}) {
  async function access(request, reply, {write = false, projectId} = {}) {
    const user = userOf(config, request);
    if (!user) { reply.code(401).send({error: 'authentication_required'}); return null; }
    if (write && !sameOrigin(request, config)) { reply.code(403).send({error: 'origin'}); return null; }
    if (!mfiles.enabled) { reply.code(503).send({error: 'mfiles_disabled'}); return null; }
    if (projectId === undefined) return {user};
    const project = await store.getProject(String(projectId ?? ''));
    const role = project && await store.roleOf(project, user);
    if (!role) { reply.code(404).send({error: 'not_found'}); return null; }
    if (write && role === 'reader') { reply.code(403).send({error: 'read_only'}); return null; }
    return {user, project, role};
  }
  const failed = (reply, request, e) => {
    request.log.warn({err: String(e?.message ?? e)}, 'M-Files : erreur');
    return reply.code(e.status === 404 ? 404 : 502).send({error: 'mfiles_error', message: String(e?.message ?? e).slice(0, 300)});
  };

  app.get('/api/mfiles/status', async request => ({enabled: mfiles.enabled && Boolean(userOf(config, request))}));

  app.get('/api/mfiles/projects', async (request, reply) => {
    if (!await access(request, reply)) return;
    const q = String(request.query.q ?? '').trim().slice(0, 80);
    if (q.length < 2) return {projects: []};
    try { return {projects: (await mfiles.searchProjects(q)).map(p => ({...p, ...splitTitle(p.title)}))}; } catch (e) { return failed(reply, request, e); }
  });

  // Projets M-Files où la personne connectée fait partie de l'équipe (proposés à la création d'un projet).
  const mine = new Map();
  app.get('/api/mfiles/my-projects', async (request, reply) => {
    const a = await access(request, reply);
    if (!a) return;
    const cached = mine.get(a.user);
    if (cached && Date.now() - cached.at < 300_000) return cached.value;
    try {
      // Nom affiché (connexion Microsoft), sinon déduit de l'adresse : prenom.nom@… → « prenom nom ».
      const name = (await store.userName(a.user)) || a.user.split('@')[0].replace(/[._-]+/g, ' ').trim();
      const person = name ? await mfiles.personItem(name) : null;
      const value = person
        ? {person: {name: person.name, initials: person.initials}, projects: (await mfiles.projectsOf(person.item)).map(p => ({...p, ...splitTitle(p.title)}))}
        : {person: null, projects: [], reason: name ? 'person_not_found' : 'no_name'};
      mine.set(a.user, {at: Date.now(), value});
      return value;
    } catch (e) { return failed(reply, request, e); }
  });

  app.get('/api/mfiles/link', async (request, reply) => {
    const a = await access(request, reply, {projectId: request.query.projectId});
    if (!a) return;
    const link = await service.link(a.project.id);
    if (!link) return {link: null};
    const project = await service.linkedProject(a.project.id);
    return {link, team: project?.team ?? null, role: a.role};
  });

  app.put('/api/mfiles/link', async (request, reply) => {
    const a = await access(request, reply, {write: true, projectId: request.body?.projectId});
    if (!a) return;
    const id = request.body?.mfilesId;
    if (id != null && !Number.isSafeInteger(Number(id))) return reply.code(400).send({error: 'invalid'});
    try {
      const link = await service.setLink(a.project.id, id == null ? null : Number(id), a.user);
      const project = link && await service.linkedProject(a.project.id);
      return {link, team: project?.team ?? null};
    } catch (e) { return failed(reply, request, e); }
  });

  app.get('/api/mfiles/classes', async (request, reply) => {
    if (!await access(request, reply)) return;
    try {
      const s = await mfiles.loadStructure();
      return {classes: await mfiles.classes(), default: s.defaultClass};
    } catch (e) { return failed(reply, request, e); }
  });

  // Rapport PDF (corps = le fichier). key : identifiant du rapport dans le site (même clé = nouvelle version).
  app.addContentTypeParser('application/pdf', {parseAs: 'buffer', bodyLimit: 40_000_000}, (request, body, done) => done(null, body));
  app.post('/api/mfiles/documents', {bodyLimit: 40_000_000}, async (request, reply) => {
    const a = await access(request, reply, {write: true, projectId: request.query.projectId});
    if (!a) return;
    const pdf = request.body;
    if (!Buffer.isBuffer(pdf) || pdf.subarray(0, 4).compare(PDF) !== 0) return reply.code(415).send({error: 'pdf_required'});
    const linked = await service.linkedProject(a.project.id);
    if (!linked) return reply.code(409).send({error: 'no_link'});
    const title = String(request.query.title ?? '').trim().slice(0, 200) || 'Rapport';
    const key = String(request.query.key ?? title).slice(0, 300);
    const classId = Number(request.query.classId) || undefined;
    try {
      const previous = (await service.documents(a.project.id))[key];
      const saved = await mfiles.saveDocument({project: linked, title, classId, fileName: title + '.pdf', pdf, documentId: previous?.id});
      await service.rememberDocument(a.project.id, key, {id: saved.id, title, at: new Date().toISOString(), by: a.user}, a.user);
      // Chefs de projet prévenus (demande 11).
      const known = await store.knownUsers();
      const team = await service.teamPeople(a.project.id, known);
      const chefs = [...new Set(team.filter(p => p.role === 'chefs').map(p => p.email ?? resolvePerson(p.name, known)).filter(Boolean))];
      const data = JSON.parse(a.project.data);
      const label = [data.number, data.name].filter(Boolean).join(' · ');
      for (const email of chefs) {
        if (email === a.user) continue;
        notifier?.later(async () => notifier.deliverPublic(email, {
          kind: 'mfiles', title: `${saved.newVersion ? 'Nouvelle version' : 'Nouveau rapport'} dans M-Files : ${title}`,
          body: `${label} · déposé par ${a.user} · projet M-Files ${linked.title}`,
          link: mfiles.url(saved.id, saved.fileId), projectId: a.project.id, actor: a.user,
          dedupe: `mfiles:${a.project.id}:${saved.id}:${saved.version}`,
        }), {});
      }
      return {...saved, url: mfiles.url(saved.id, saved.fileId), notified: chefs.filter(e => e !== a.user)};
    } catch (e) { return failed(reply, request, e); }
  });
}
