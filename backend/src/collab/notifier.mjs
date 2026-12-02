// Notifications du site, calculées par le serveur à partir de ce qui est enregistré :
//  - tâche attribuée à quelqu'un (administration.taches, champ « Responsable ») ;
//  - PV : participants présents ;
//  - double contrôle demandé (clé « sottas-double-review:… »), puis effectué ;
//  - rappel 24 h avant l'échéance d'une tâche (tâche planifiée, toutes les 15 minutes).
// Une personne reconnue qui n'a pas encore accès au projet y est ajoutée (tâche, double contrôle : éditeur ; PV : lecteur).
// Les e-mails partent si un serveur d'envoi est configuré et si la personne l'a demandé dans ses réglages.
import {resolvePerson} from './people.mjs';

export const SETTINGS_KEY = 'sottas-notifications';
const REVIEW_PREFIX = 'sottas-double-review:';
const zurichDay = (date = new Date()) => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit'}).format(date);
const parse = text => { try { return typeof text === 'string' ? JSON.parse(text) : text ?? null; } catch { return null; } };
const label = data => [data?.number, data?.name].filter(Boolean).join(' · ') || 'projet sans nom';
const short = (text, n = 140) => { const t = String(text ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const hash = text => { let h = 0x811c9dc5; for (const c of text) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
const dateFr = d => /^\d{4}-\d{2}-\d{2}$/.test(d ?? '') ? d.split('-').reverse().join('.') : '';

export function createNotifier({store, mailer, config, log = console, teamOf = null}) {
  // Équipe M-Files du projet lié (noms, initiales) : permet de reconnaître « BSP » dans un champ Responsable.
  const team = async (pid, all) => { try { return teamOf ? await teamOf(pid, all) : []; } catch { return []; } };
  let users = null, usersAt = 0;
  const known = async () => {
    if (!users || Date.now() - usersAt > 60_000) { users = await store.knownUsers(); usersAt = Date.now(); }
    return users;
  };
  const nameOf = (email, lists) => lists.flat().find(p => p.email === email)?.name || email;

  async function settings(email) {
    const row = await store.getUserEntry(email, SETTINGS_KEY);
    return {emailNotifications: false, emailReminders: false, ...(parse(row?.value) ?? {})};
  }

  async function deliver(email, n, mailKind) {
    const id = await store.notify(email, n);
    if (id == null) return false; // déjà envoyée
    if (mailer?.enabled) {
      const s = await settings(email);
      if (mailKind === 'reminder' ? s.emailReminders : s.emailNotifications) {
        const url = `${config.publicUrl || ''}/${n.link || ''}`;
        try {
          await mailer.send({to: email, subject: n.title, text: `${n.title}\n\n${n.body}\n\nOuvrir : ${url}\n\n— Calculator Sottas (réglages des notifications : ${config.publicUrl || ''}/)`});
          await store.markMailed(id);
        } catch (e) { log.warn?.({err: String(e?.message ?? e), to: email}, 'Notification : e-mail non envoyé'); }
      }
    }
    return true;
  }

  /** Après l'enregistrement d'un projet de l'accueil. `before` : texte JSON (null = nouveau projet). */
  async function onProject({projectId, before, after, actor}) {
    const old = parse(before);
    if (!old) return; // nouveau projet ou import : pas d'avalanche de notifications
    const people = await store.people(projectId), all = await known(), crew = await team(projectId, all);
    const who = text => resolvePerson(text, people, crew, all);
    const actorName = nameOf(actor, [people, all]);
    const project = label(after);

    // Tâches attribuées
    const oldTasks = new Map((old.administration?.taches ?? []).map(t => [t.id, t]));
    for (const task of after.administration?.taches ?? []) {
      if (!task?.id || task.done) continue;
      const email = who(task.owner);
      if (!email || email === actor) continue;
      const previous = oldTasks.get(task.id);
      if (previous && who(previous.owner) === email) continue;
      await store.ensureMember(projectId, email, 'editor', actor);
      await deliver(email, {
        kind: 'task', title: `Nouvelle tâche : ${short(task.title, 120)}`,
        body: `${project}${task.due ? ' · échéance ' + dateFr(task.due) : ''} · attribuée par ${actorName}${task.notes ? '\n' + short(task.notes, 400) : ''}`,
        link: `#taches/${encodeURIComponent(task.id)}`, projectId, actor, dedupe: `task:${projectId}:${task.id}:${email}`,
      });
    }

    // PV : participants présents
    const oldPv = new Map((old.administration?.['pv-seances'] ?? []).map(p => [p.id, p]));
    for (const pv of after.administration?.['pv-seances'] ?? []) {
      if (!pv?.id) continue;
      const present = (pv.attendance ?? []).filter(p => p?.present && p.name).map(p => who(p.name)).filter(Boolean);
      const before = new Set((oldPv.get(pv.id)?.attendance ?? []).filter(p => p?.present && p.name).map(p => who(p.name)).filter(Boolean));
      for (const email of new Set(present)) {
        if (email === actor || before.has(email) && oldPv.has(pv.id)) continue;
        await store.ensureMember(projectId, email, 'reader', actor);
        await deliver(email, {
          kind: 'pv', title: `PV de séance : ${short(pv.title, 120)}${pv.date ? ' du ' + dateFr(pv.date) : ''}`,
          body: `${project} · tu es indiqué(e) comme participant(e) · PV rédigé par ${actorName}`,
          link: `#pv-seances/${encodeURIComponent(pv.id)}`, projectId, actor, dedupe: `pv:${projectId}:${pv.id}:${email}`,
        });
      }
    }
  }

  /** Après l'enregistrement d'une donnée d'outil liée à un projet. */
  async function onEntry({projectId, key, before, after, actor}) {
    if (!key.startsWith(REVIEW_PREFIX)) return;
    const now = parse(after), old = parse(before);
    if (!now) return;
    const people = await store.people(projectId), all = await known(), crew = await team(projectId, all);
    const who = text => resolvePerson(text, people, crew, all);
    const project = label((await store.getProject(projectId)) ? parse((await store.getProject(projectId)).data) : null);
    const id = hash(key);
    if (now.status === 'requested') {
      const email = who(now.reviewer);
      if (!email || email === actor) return;
      if (old?.status === 'requested' && who(old.reviewer) === email) return;
      await store.ensureMember(projectId, email, 'editor', actor);
      await deliver(email, {
        kind: 'review', title: `Double contrôle demandé${now.label ? ' : ' + short(now.label, 120) : ''}`,
        body: `${project} · demandé par ${nameOf(now.requestedBy || actor, [people, all])}${now.due ? ' · échéance ' + dateFr(now.due) : ''}${now.comments ? '\n' + short(now.comments, 600) : ''}`,
        link: now.link || '', projectId, actor, dedupe: `review:${projectId}:${id}:${now.requestedAt || ''}:${email}`,
      });
    } else if (now.status === 'done' && old?.status !== 'done') {
      const email = now.requestedBy && String(now.requestedBy).toLowerCase();
      if (!email || email === actor) return;
      await deliver(email, {
        kind: 'review-done', title: `Double contrôle effectué${now.label ? ' : ' + short(now.label, 120) : ''}`,
        body: `${project} · contrôlé par ${nameOf(now.doneBy || actor, [people, all])}${now.doneComment ? '\n' + short(now.doneComment, 600) : ''}`,
        link: now.link || '', projectId, actor, dedupe: `review-done:${projectId}:${id}:${now.doneAt || ''}`,
      });
    }
  }

  /** Rappels : tâches non terminées dont l'échéance est demain (fuseau de Zurich). */
  async function reminders(at = new Date()) {
    const tomorrow = zurichDay(new Date(at.getTime() + 86_400_000));
    const all = await known();
    let sent = 0;
    for (const p of await store.allProjects()) {
      const data = parse(p.data);
      const tasks = (data?.administration?.taches ?? []).filter(t => t?.id && !t.done && t.due === tomorrow);
      if (!tasks.length) continue;
      const people = await store.people(p.id), crew = await team(p.id, all);
      for (const task of tasks) {
        const email = resolvePerson(task.owner, people, crew, all) ?? (task.owner ? null : p.owner);
        if (!email || !people.some(m => m.email === email)) continue;
        if (await deliver(email, {
          kind: 'reminder', title: `Échéance demain : ${short(task.title, 120)}`,
          body: `${label(data)} · à terminer pour le ${dateFr(task.due)}`,
          link: `#taches/${encodeURIComponent(task.id)}`, projectId: p.id, dedupe: `reminder:${p.id}:${task.id}:${task.due}`,
        }, 'reminder')) sent++;
      }
    }
    return sent;
  }

  /** Lance une fonction de notification sans bloquer la réponse ; les erreurs sont notées. */
  const later = (fn, args) => setImmediate(() => fn(args).catch(e => log.error?.({err: String(e?.stack ?? e)}, 'Notification : erreur')));
  return {onProject, onEntry, reminders, later, settings, deliverPublic: deliver, mailEnabled: Boolean(mailer?.enabled)};
}
