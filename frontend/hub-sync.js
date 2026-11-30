// Enregistrement dans la base du serveur.
// La base est la référence : projets de l'accueil, données des outils, réglages. Le navigateur (localStorage)
// n'en garde qu'une copie de travail, que les pages et les outils continuent de lire et d'écrire comme avant.
//
// Script classique, chargé AVANT le script principal de index.html : il remplit la copie de travail avec la
// version du serveur (requête synchrone, le script principal lit localStorage dès son démarrage), puis
// envoie chaque modification au serveur. Les outils affichés dans un cadre écrivent dans le même
// localStorage ; leurs modifications arrivent ici par l'événement « storage ».
//
// Conflit (un collègue a modifié la même donnée entre-temps) : la version du serveur est gardée, la nôtre
// est mise de côté sur le serveur (réglage personnel « #conflit:… ») et un bandeau propose de recharger.
(function () {
  'use strict';
  if (window.top !== window || !window.localStorage) return;

  const HUB = 'sottas-statique-v1';
  const META = 'sottas-sync-meta';
  const HUB_STATE = '#hub';
  const CHECK_EVERY = 120_000;
  const SEND_DELAY = 250;          // envoi presque immédiat ; regroupe les frappes rapprochées
  const WARN_AFTER = 5_000;        // modification non enregistrée depuis 5 s : bandeau rouge
  const store = window.localStorage;
  const native = {
    get: Storage.prototype.getItem, set: Storage.prototype.setItem, remove: Storage.prototype.removeItem,
    key: Storage.prototype.key, clear: Storage.prototype.clear,
  };
  const get = key => native.get.call(store, key);
  const put = (key, value) => native.set.call(store, key, value);
  const drop = key => native.remove.call(store, key);
  const localOnly = key => key === META || key.startsWith('sottas-sync-');
  const keys = () => { const out = []; for (let i = 0; i < store.length; i++) { const k = native.key.call(store, i); if (k != null) out.push(k); } return out; };
  const parse = (text, fallback) => { try { return text == null ? fallback : JSON.parse(text) ?? fallback; } catch { return fallback; } };
  // Empreinte courte : on compare sans garder une deuxième copie (la place est comptée dans le navigateur).
  const hash = text => { let h = 0x811c9dc5; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ':' + text.length; };
  const projectHash = project => hash(JSON.stringify(project));
  const projectLabel = data => 'le projet ' + ([data?.number, data?.name].filter(Boolean).join(' · ') || 'sans nom');

  const hub = window.sottasHub = {enabled: false, status: 'local', user: '', name: '', authMode: '', roles: {}};
  const conflicts = [];   // éléments remplacés par la version du serveur, mis de côté
  const notices = new Set();

  // ---------------------------------------------------------------- retour de la connexion Microsoft
  // Inscription Entra « application monopage » : Microsoft revient ici avec ?code=…&state=…
  // Le code s'échange contre un jeton d'identité (PKCE, vérificateur gardé par /auth/login dans sessionStorage),
  // que le serveur vérifie avant d'ouvrir la session (POST /auth/session).
  let loginError = '';
  const query = new URLSearchParams(location.search);
  if (query.has('state') && (query.has('code') || query.has('error'))) {
    const login = parse(sessionStorage.getItem('calc-login'), null);
    sessionStorage.removeItem('calc-login');
    let back = location.pathname + location.hash;
    try {
      if (query.has('error')) throw Error(query.get('error_description') || query.get('error'));
      if (!login || login.state !== query.get('state')) throw Error('demande de connexion expirée');
      const token = new XMLHttpRequest();
      token.open('POST', login.authority + '/oauth2/v2.0/token', false);
      token.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');
      token.send(new URLSearchParams({client_id: login.clientId, grant_type: 'authorization_code', code: query.get('code'),
        redirect_uri: login.redirectUri, code_verifier: login.verifier, scope: login.scope || 'openid profile'}).toString());
      const tokens = parse(token.responseText, {});
      if (token.status !== 200 || !tokens.id_token) throw Error(tokens.error_description || tokens.error || 'jeton refusé');
      const session = new XMLHttpRequest();
      session.open('POST', '/auth/session', false);
      session.setRequestHeader('Content-Type', 'application/json');
      session.send(JSON.stringify({id_token: tokens.id_token, state: login.state}));
      const opened = parse(session.responseText, {});
      if (session.status !== 200) throw Error(opened.error || 'session refusée');
      back = opened.back || back;
    } catch (e) {
      loginError = String(e?.message ?? e).split('\n')[0].slice(0, 200);
    }
    history.replaceState(null, '', back);
  }

  // ---------------------------------------------------------------- chargement
  let server = null;
  try {
    const x = new XMLHttpRequest();
    x.open('GET', '/api/hub', false);
    x.setRequestHeader('Accept', 'application/json');
    x.send();
    if (x.status === 401 && loginError) {
      hub.status = 'offline';
      document.addEventListener('DOMContentLoaded', () => banner('session', 'Connexion Microsoft impossible : ' + loginError, 'Réessayer', () => location.assign('/auth/login?return_to=' + encodeURIComponent(location.pathname + location.hash))));
      return;
    }
    if (x.status === 401) {
      // Connexion requise : on arrête le chargement de la page (le script principal ne s'exécute pas) et on part vers Microsoft.
      document.documentElement.style.visibility = 'hidden';
      window.stop();
      location.replace('/auth/login?return_to=' + encodeURIComponent(location.pathname + location.search + location.hash));
      return;
    }
    if (x.status === 200) server = JSON.parse(x.responseText);
    else if (x.status !== 404) hub.status = 'offline';
  } catch {
    hub.status = 'offline';
  }
  if (!server?.sync) {
    if (hub.status === 'offline') document.addEventListener('DOMContentLoaded', () => banner('offline', 'Serveur injoignable : tes modifications restent dans ce navigateur et seront envoyées à la prochaine ouverture.'));
    return;
  }

  Object.assign(hub, {enabled: true, status: 'saved', user: server.user, name: server.name ?? '', authMode: server.authMode});
  let meta = parse(get(META), null);
  let first = !meta;
  if (meta && meta.user !== server.user) {
    // Ce navigateur a servi à un autre compte : sa copie de travail n'est pas à nous, on l'efface.
    for (const key of Object.keys(meta.e ?? {})) drop(key);
    drop(HUB);
    meta = null;
    first = false;
  }
  meta = meta ?? {user: server.user, p: {}, e: {}, hub: null};
  meta.p ??= {}; meta.e ??= {};

  const pending = {projects: [], entries: []};
  const backup = (label, value) => conflicts.push({label, value});
  const serverProjects = new Map(server.projects.map(p => [p.id, p]));
  const serverEntries = new Map();
  for (const e of server.projectEntries) serverEntries.set(e.key, {scope: 'project', projectId: e.projectId, revision: e.revision, value: e.value});
  let serverHubState = null;
  for (const e of server.userEntries) {
    if (e.key === HUB_STATE) serverHubState = e;
    else if (!e.key.startsWith('#')) serverEntries.set(e.key, {scope: 'user', revision: e.revision, value: e.value});
  }

  // Projets
  const localHub = parse(get(HUB), null);
  const localProjects = new Map((Array.isArray(localHub?.projects) ? localHub.projects : []).filter(p => p && typeof p.id === 'string').map(p => [p.id, p]));
  const kept = new Map();
  const dropped = new Set();
  for (const id of new Set([...localProjects.keys(), ...serverProjects.keys(), ...Object.keys(meta.p)])) {
    const L = localProjects.get(id), S = serverProjects.get(id), M = meta.p[id];
    const lh = L ? projectHash(L) : null;
    const changed = first ? !!L : L ? !M || lh !== M.h : !!M;
    if (S) {
      const sh = projectHash(S.data);
      hub.roles[id] = S.role;
      if (!changed || lh === sh) { kept.set(id, S.data); meta.p[id] = {rev: S.revision, h: sh, role: S.role}; continue; }
      if (M && M.rev === S.revision && S.role !== 'reader') {
        if (L) { kept.set(id, L); pending.projects.push({id, revision: S.revision, data: L, h: lh}); }
        else if (S.role === 'owner') { dropped.add(id); pending.projects.push({id, revision: S.revision, deleted: true}); }
        else kept.set(id, S.data);
        meta.p[id] = {rev: S.revision, h: M.h, role: S.role};
        continue;
      }
      if (L) backup('projet ' + (L.name ?? L.number ?? id), L);
      kept.set(id, S.data);
      meta.p[id] = {rev: S.revision, h: sh, role: S.role};
    } else if (L) {
      if (M) { if (changed) backup('projet ' + (L.name ?? id), L); dropped.add(id); delete meta.p[id]; continue; }
      kept.set(id, L);
      hub.roles[id] = 'owner';
      pending.projects.push({id, revision: 0, data: L, h: lh});
    } else {
      if (M) dropped.add(id);
      delete meta.p[id];
    }
  }

  // Ordre des projets, projet actif et autres réglages de l'accueil : réglage personnel « #hub ».
  const serverState = parse(serverHubState?.value, null);
  const state = {...(serverState ?? {}), ...withoutProjects(localHub ?? {})};
  const order = [...(localHub?.projects ?? []).map(p => p?.id), ...(serverState?.order ?? []), ...kept.keys()];
  const projects = [...new Set(order)].filter(id => kept.has(id)).map(id => kept.get(id));
  if (!kept.has(state.active)) state.active = kept.has(serverState?.active) ? serverState.active : '';
  delete state.order;
  put(HUB, JSON.stringify({...state, projects}));
  meta.hub = {rev: serverHubState?.revision ?? 0, h: hash(JSON.stringify(hubState()))};
  if (!serverHubState || hash(serverHubState.value) !== meta.hub.h) pending.entries.push({scope: 'user', key: HUB_STATE, value: JSON.stringify(hubState()), revision: serverHubState?.revision ?? 0, h: meta.hub.h});

  // Données des outils et réglages
  const knownIds = [...kept.keys()].filter(id => id.length >= 6);
  const scopeOf = key => { const id = knownIds.find(i => key.includes(i)); return id ? {scope: 'project', projectId: id} : {scope: 'user'}; };
  for (const key of new Set([...keys(), ...serverEntries.keys(), ...Object.keys(meta.e)])) {
    if (key === HUB || localOnly(key)) continue;
    if ([...dropped].some(id => key.includes(id))) { drop(key); delete meta.e[key]; continue; }
    const L = get(key), S = serverEntries.get(key), M = meta.e[key];
    const lh = L == null ? null : hash(L);
    const changed = first ? L != null : L != null ? !M || lh !== M.h : !!M;
    if (S) {
      const record = {s: S.scope, pid: S.projectId, rev: S.revision, h: hash(S.value)};
      if (!changed || lh === record.h) { if (L !== S.value) put(key, S.value); meta.e[key] = record; continue; }
      const writable = S.scope === 'user' || ['owner', 'editor'].includes(hub.roles[S.projectId]);
      if (M && M.rev === S.revision && writable) {
        pending.entries.push({scope: S.scope, projectId: S.projectId, key, value: L, revision: S.revision, h: lh});
        meta.e[key] = {...record, h: M.h};
        continue;
      }
      if (L != null) backup(key, L);
      put(key, S.value);
      meta.e[key] = record;
    } else if (L != null) {
      if (M) { if (changed) backup(key, L); drop(key); delete meta.e[key]; continue; }
      const scope = scopeOf(key);
      pending.entries.push({...scope, key, value: L, revision: 0, h: lh});
    } else delete meta.e[key];
  }
  meta.user = server.user;
  saveMeta();

  function withoutProjects(h) { const {projects: _, ...rest} = h; return rest; }
  function hubState() {
    const h = parse(get(HUB), {projects: []});
    const {projects: list, ...rest} = h;
    return {...rest, order: (Array.isArray(list) ? list : []).map(p => p?.id).filter(Boolean)};
  }
  function hubIds() { const h = parse(get(HUB), {projects: []}); return (Array.isArray(h.projects) ? h.projects : []).map(p => p?.id).filter(i => typeof i === 'string' && i.length >= 6); }
  function saveMeta() { try { put(META, JSON.stringify(meta)); } catch { /* place pleine : on recalculera au prochain chargement */ } }

  // ---------------------------------------------------------------- envoi des modifications
  const dirty = new Set();
  let timer = 0, inflight = null, retry = 0, applying = false;

  function touch(key) {
    if (applying) return;
    if (key == null) { for (const k of keys()) dirty.add(k); for (const k of Object.keys(meta.e)) dirty.add(k); dirty.add(HUB); }
    else if (!localOnly(key)) dirty.add(key);
    else return;
    setStatus('pending');
    clearTimeout(timer);
    timer = setTimeout(flush, SEND_DELAY);
  }
  Storage.prototype.setItem = function (key, value) { const r = native.set.call(this, key, value); if (this === store) touch(String(key)); return r; };
  Storage.prototype.removeItem = function (key) { const r = native.remove.call(this, key); if (this === store) touch(String(key)); return r; };
  Storage.prototype.clear = function () { const r = native.clear.call(this); if (this === store) { saveMeta(); touch(null); } return r; };
  window.addEventListener('storage', event => { if (event.storageArea === store) touch(event.key); });

  /** Rassemble les changements des clés modifiées depuis le dernier envoi. */
  function collect() {
    const batch = {projects: [], entries: []};
    const changedKeys = [...dirty];
    dirty.clear();
    for (const key of changedKeys) {
      if (key === HUB) {
        const h = parse(get(HUB), {projects: []});
        const list = new Map((Array.isArray(h.projects) ? h.projects : []).filter(p => p?.id).map(p => [p.id, p]));
        for (const [id, project] of list) {
          const ph = projectHash(project), M = meta.p[id];
          if (M && M.h === ph) continue;
          batch.projects.push({id, revision: M?.rev ?? 0, data: project, h: ph});
        }
        for (const id of Object.keys(meta.p)) {
          if (list.has(id)) continue;
          if (meta.p[id].role === 'owner') batch.projects.push({id, revision: meta.p[id].rev, deleted: true});
          else delete meta.p[id]; // un projet partagé retiré de la liste réapparaîtra au prochain chargement
        }
        const sh = hash(JSON.stringify(hubState()));
        if (sh !== meta.hub?.h) batch.entries.push({scope: 'user', key: HUB_STATE, value: JSON.stringify(hubState()), revision: meta.hub?.rev ?? 0, h: sh});
        continue;
      }
      const value = get(key), M = meta.e[key];
      const h = value == null ? null : hash(value);
      if (M ? M.h === h : value == null) continue;
      const id = M?.pid ?? hubIds().find(i => key.includes(i));
      const scope = M ? {scope: M.s === 'project' ? 'project' : 'user', projectId: M.pid} : id ? {scope: 'project', projectId: id} : {scope: 'user'};
      batch.entries.push({...scope, key, value, revision: M?.rev ?? 0, h});
    }
    return batch;
  }

  async function send(batch) {
    if (!batch.projects.length && !batch.entries.length) return true;
    const body = {
      projects: batch.projects.map(({h, ...p}) => p),
      entries: batch.entries.map(({h, ...e}) => e),
    };
    let response;
    try {
      response = await fetch('/api/hub/sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), credentials: 'same-origin'});
    } catch {
      requeue(batch);
      setStatus('offline');
      return false;
    }
    if (response.status === 401) {
      requeue(batch);
      setStatus('offline');
      // Les modifications restent dans le navigateur : après reconnexion, le chargement les renvoie.
      banner('session', 'Ta session a expiré. Tes dernières modifications sont gardées dans ce navigateur et seront envoyées après reconnexion.', 'Se reconnecter', () => location.reload());
      return false;
    }
    if (!response.ok) { requeue(batch); setStatus('offline'); return false; }
    const results = await response.json();
    results.projects.forEach((r, i) => projectResult(batch.projects[i], r));
    results.entries.forEach((r, i) => entryResult(batch.entries[i], r));
    saveMeta();
    if (conflicts.length) await saveConflicts();
    return true;
  }

  function requeue(batch) {
    for (const p of batch.projects) dirty.add(HUB);
    for (const e of batch.entries) dirty.add(e.key === HUB_STATE ? HUB : e.key);
  }

  function projectResult(sent, r) {
    if (r.ok && r.deleted) { delete meta.p[sent.id]; return; }
    if (r.ok) { meta.p[sent.id] = {rev: r.revision, h: sent.h, role: r.role ?? meta.p[sent.id]?.role ?? 'owner'}; return; }
    const name = projectLabel(sent.data ?? {id: sent.id});
    if ((r.error === 'conflict' || r.error === 'read_only') && r.current) {
      if (sent.data) backup(name, sent.data);
      replaceProject(sent.id, r.current.data);
      meta.p[sent.id] = {rev: r.current.revision, h: projectHash(r.current.data), role: r.current.role};
      refused(r.error, name, r.current.updatedBy);
      return;
    }
    if (r.error === 'conflict') { dirty.add(HUB); return; } // supprimé pendant ce temps : on renverra
    refused(r.error, name);
  }

  function entryResult(sent, r) {
    if (sent.key === HUB_STATE) {
      if (r.ok) meta.hub = {rev: r.revision, h: sent.h};
      else if (r.error === 'conflict') { meta.hub = {rev: r.current?.revision ?? 0, h: ''}; dirty.add(HUB); clearTimeout(timer); timer = setTimeout(flush, SEND_DELAY); }
      return;
    }
    if (r.ok && r.deleted) { delete meta.e[sent.key]; return; }
    if (r.ok) { meta.e[sent.key] = {s: sent.scope, pid: sent.projectId, rev: r.revision, h: sent.h}; return; }
    if (r.error === 'conflict' || r.error === 'read_only') {
      if (sent.value != null) backup(sent.key, sent.value);
      applying = true;
      try { r.current ? put(sent.key, r.current.value) : drop(sent.key); } finally { applying = false; }
      if (r.current) meta.e[sent.key] = {s: sent.scope, pid: sent.projectId, rev: r.current.revision, h: hash(r.current.value)};
      else delete meta.e[sent.key];
      refused(r.error, entryLabel(sent), r.current?.updatedBy);
      return;
    }
    if (r.error === 'no_project' && sent.scope === 'project') {
      // Projet pas encore enregistré (ou supprimé) : donnée gardée comme réglage personnel.
      dirty.add(sent.key); meta.e[sent.key] = {s: 'user', rev: 0, h: ''};
      return;
    }
    refused(r.error, entryLabel(sent));
  }

  function replaceProject(id, data) {
    const h = parse(get(HUB), {projects: []});
    h.projects = (h.projects ?? []).map(p => p?.id === id ? data : p);
    applying = true;
    try { put(HUB, JSON.stringify(h)); } finally { applying = false; }
  }

  async function saveConflicts() {
    const list = conflicts.splice(0);
    const at = new Date().toISOString();
    const entries = list.map((c, i) => ({scope: 'user', key: `#conflit:${at}:${i}:${c.label}`.slice(0, 290), revision: 0, value: typeof c.value === 'string' ? c.value : JSON.stringify(c.value)}));
    try { await fetch('/api/hub/sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({entries}), credentials: 'same-origin'}); } catch { /* best effort */ }
  }

  function projectName(id) {
    const p = parse(get(HUB), {projects: []}).projects?.find(x => x?.id === id);
    return p ? [p.number, p.name].filter(Boolean).join(' · ') || 'sans nom' : 'supprimé';
  }
  function entryLabel(sent) {
    return sent.scope === 'project' ? 'les données de calcul du projet ' + projectName(sent.projectId) : 'un réglage personnel';
  }
  function refused(error, label, by) {
    if (error === 'read_only') notice('readonly', `Lecture seule : tes changements sur ${label} ne sont pas enregistrés (tu es lecteur de ce projet).`);
    else if (error === 'conflict') notice('conflict', `${by ? by + ' a' : 'Quelqu’un a'} modifié ${label} en même temps que toi. Sa version est gardée ; la tienne est mise de côté sur le serveur.`);
    else if (error === 'id_taken' || error === 'forbidden') notice('forbidden', `${label} n’a pas pu être enregistré (accès refusé).`);
    else if (error === 'too_large') notice('large', `${label} est trop volumineux pour être enregistré.`);
    else notice('error', `${label} n’a pas pu être enregistré (${error}).`);
  }

  async function flush() {
    clearTimeout(timer);
    if (inflight) { timer = setTimeout(flush, 500); return inflight; }
    const batch = collect();
    inflight = send(batch).then(ok => {
      inflight = null;
      if (ok) { retry = 0; setStatus(dirty.size ? 'pending' : 'saved'); if (dirty.size) timer = setTimeout(flush, SEND_DELAY); }
      else { retry = Math.min(retry + 1, 4); timer = setTimeout(flush, 2000 * 2 ** retry); }
      return ok;
    });
    return inflight;
  }
  hub.flush = flush;

  // En quittant avec une modification pas encore enregistrée : le navigateur demande confirmation.
  // (Elle n'est pas perdue : elle reste dans ce navigateur et part à la prochaine ouverture.)
  window.addEventListener('beforeunload', event => {
    if (!dirty.size && !inflight) return;
    flush();
    event.preventDefault();
    event.returnValue = '';
  });

  // Données modifiées ailleurs (collègue, autre poste) : on prévient, sans écraser la page ouverte.
  async function check() {
    if (document.hidden || inflight || dirty.size) return;
    let s;
    try { const r = await fetch('/api/hub?summary=1', {credentials: 'same-origin'}); if (!r.ok) return; s = await r.json(); } catch { return; }
    const others = [];
    for (const p of s.projects) {
      const M = meta.p[p.id];
      if (!M) others.push('nouveau projet partagé');
      else if (p.revision > M.rev) others.push(p.updatedBy && p.updatedBy !== hub.user ? p.updatedBy : 'autre poste');
      if (M && M.role !== p.role) { M.role = p.role; hub.roles[p.id] = p.role; }
    }
    for (const e of s.projectEntries) { const M = meta.e[e.key]; if (M && e.revision > M.rev) others.push(e.updatedBy && e.updatedBy !== hub.user ? e.updatedBy : 'autre poste'); }
    for (const e of s.userEntries) { if (e.key.startsWith('#')) continue; const M = meta.e[e.key]; if (M && e.revision > M.rev) others.push('autre poste'); }
    if (others.length) banner('update', `Des données ont été modifiées (${[...new Set(others)].slice(0, 3).join(', ')}). Recharge la page pour voir la dernière version.`, 'Recharger', () => location.reload());
  }
  setInterval(check, CHECK_EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });

  // ---------------------------------------------------------------- interface
  let unsavedSince = 0, warnTimer = 0;
  function setStatus(status) {
    hub.status = status;
    if (status === 'saved') {
      unsavedSince = 0; clearTimeout(warnTimer);
      const bar = document.getElementById('hub-banner');
      if (bar?.dataset.kind === 'unsaved' || bar?.dataset.kind === 'session') bar.remove();
    } else if (!unsavedSince) {
      unsavedSince = Date.now();
      clearTimeout(warnTimer);
      warnTimer = setTimeout(() => {
        if (hub.status !== 'saved') banner('unsaved', 'Attention : tes dernières modifications ne sont pas encore enregistrées sur le serveur (connexion au serveur interrompue). Nouvel essai automatique ; elles restent dans ce navigateur en attendant.');
      }, WARN_AFTER);
    }
    const chip = document.getElementById('hub-status');
    if (!chip) return;
    chip.dataset.state = status;
    chip.textContent = {saved: 'Enregistré', pending: 'Enregistrement…', offline: 'Non enregistré'}[status] ?? status;
    chip.title = status === 'offline' ? 'Le serveur ne répond pas : nouvel essai automatique.' : 'Les projets sont enregistrés sur le serveur.';
  }

  function notice(kind, text) {
    notices.add(text);
    banner(kind, [...notices].slice(-3).join(' '), 'Recharger', () => location.reload());
  }

  function banner(kind, text, action, onAction) {
    const show = () => {
      let bar = document.getElementById('hub-banner');
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'hub-banner';
        bar.setAttribute('role', 'status');
        document.body.prepend(bar);
      }
      bar.dataset.kind = kind;
      bar.replaceChildren();
      const p = document.createElement('span'); p.textContent = text; bar.append(p);
      if (action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = action; b.onclick = onAction; bar.append(b); }
      const close = document.createElement('button'); close.type = 'button'; close.className = 'hub-close'; close.textContent = '×'; close.title = 'Fermer';
      close.onclick = () => { bar.remove(); notices.clear(); };
      bar.append(close);
    };
    document.body ? show() : document.addEventListener('DOMContentLoaded', show, {once: true});
  }

  const css = `
#hub-banner{position:sticky;top:0;z-index:2000;display:flex;gap:12px;align-items:center;padding:8px 16px;background:#fff6dd;color:#4b360b;border-bottom:1px solid #e0c27a;font:14px/1.4 system-ui,sans-serif}
#hub-banner span{flex:1}#hub-banner button{border:1px solid #9b7b2f;background:#fff;color:#4b360b;border-radius:4px;padding:3px 10px;cursor:pointer;font:inherit}
#hub-banner .hub-close{border:0;background:none;font-size:18px;padding:0 4px}
#hub-banner[data-kind=unsaved],#hub-banner[data-kind=session],#hub-banner[data-kind=offline]{background:#fbe5e3;color:#7a1f14;border-color:#e2a59c}
.hub-account{display:flex;align-items:center;gap:8px;font:13px system-ui,sans-serif}
#hub-status{border-radius:999px;padding:2px 8px;font-size:12px;background:#e6f2ec;color:#1d5b3a;white-space:nowrap}
#hub-status[data-state=pending]{background:#eef2f6;color:#3b4a57}#hub-status[data-state=offline]{background:#fbe5e3;color:#8a2a1e}
.hub-role{border-radius:999px;padding:2px 8px;font-size:12px;background:#eef2f6;color:#3b4a57;white-space:nowrap}
.hub-user{max-width:22ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#hub-share-dialog{width:min(560px,calc(100vw - 32px));border:1px solid #cad3d8;border-radius:8px;padding:20px;font:14px/1.45 system-ui,sans-serif}
#hub-share-dialog h2{margin:0 0 4px;font-size:18px}#hub-share-dialog p{margin:0 0 12px;color:#4a5960}
#hub-share-dialog table{width:100%;border-collapse:collapse;margin:8px 0 16px}#hub-share-dialog td{padding:6px 4px;border-bottom:1px solid #e3e9ec}
#hub-share-dialog form.hub-add{display:flex;gap:8px;flex-wrap:wrap}#hub-share-dialog input[type=email]{flex:1;min-width:200px}
#hub-share-dialog :is(input,select,button){width:auto;min-width:0;margin:0}#hub-share-dialog td:last-child{white-space:nowrap;text-align:right}
#hub-share-dialog td:last-child>span{display:inline-flex;gap:6px;align-items:center}#hub-share-dialog form.hub-add input[type=email]{flex:1 1 220px}
#hub-share-dialog .hub-error{color:#8a2a1e;min-height:1.4em}#hub-share-dialog .hub-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}`;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  const activeId = () => parse(get(HUB), {}).active ?? '';
  const ROLE_LABEL = {owner: 'Propriétaire', editor: 'Éditeur', reader: 'Lecteur'};

  function mountAccount() {
    const host = document.querySelector('.top-controls');
    if (!host || document.getElementById('hub-account')) return;
    const box = document.createElement('div');
    box.id = 'hub-account';
    box.className = 'hub-account';
    box.dataset.noFieldHelp = '';
    box.innerHTML = '<span id="hub-role" class="hub-role" hidden></span><button type="button" id="hub-share" class="secondary">Partager</button>'
      + '<span id="hub-status"></span><span class="hub-user"></span>';
    box.querySelector('.hub-user').textContent = hub.name || hub.user;
    box.querySelector('.hub-user').title = hub.user;
    if (hub.authMode === 'entra') {
      const out = document.createElement('a'); out.href = '/auth/logout'; out.textContent = 'Déconnexion'; box.append(out);
    }
    host.append(box);
    // Mentions d'avant l'enregistrement sur le serveur.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.nodeValue.includes('enregistrées dans ce navigateur')) n.nodeValue = n.nodeValue.replace('enregistrées dans ce navigateur', 'enregistrées sur le serveur Sottas');
    }
    box.querySelector('#hub-share').addEventListener('click', openShare);
    setStatus(hub.status);
    refreshRole();
    document.getElementById('project')?.addEventListener('change', () => setTimeout(refreshRole));
    window.addEventListener('hashchange', refreshRole);
  }

  function refreshRole() {
    const id = activeId(), role = meta.p[id]?.role ?? (id ? 'owner' : '');
    const chip = document.getElementById('hub-role'), share = document.getElementById('hub-share');
    if (!chip) return;
    chip.hidden = !id || role === 'owner';
    chip.textContent = role === 'reader' ? 'Lecture seule' : 'Partagé avec moi';
    share.hidden = !id;
  }

  async function api(method, url, body) {
    const r = await fetch(url, {method, credentials: 'same-origin', headers: body ? {'content-type': 'application/json'} : {}, body: body && JSON.stringify(body)});
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(Error(data.error ?? String(r.status)), {code: data.error, status: r.status});
    return data;
  }

  async function openShare() {
    const id = activeId();
    if (!id) return;
    await flush(); // un projet tout neuf doit exister sur le serveur avant d'être partagé
    let dialog = document.getElementById('hub-share-dialog');
    if (!dialog) { dialog = document.createElement('dialog'); dialog.id = 'hub-share-dialog'; dialog.dataset.noFieldHelp = ''; document.body.append(dialog); }
    const project = parse(get(HUB), {projects: []}).projects?.find(p => p?.id === id) ?? {};
    const render = (data, error = '') => {
      const owner = data.role === 'owner';
      dialog.innerHTML = '<h2></h2><p></p><table><tbody></tbody></table><div class="hub-error" role="alert"></div><div class="hub-actions"><button type="button" class="hub-done">Fermer</button></div>';
      dialog.querySelector('h2').textContent = 'Partager · ' + ([project.number, project.name].filter(Boolean).join(' · ') || 'projet');
      dialog.querySelector('p').textContent = owner
        ? 'Les personnes ajoutées voient le projet et ses calculs. Un éditeur peut les modifier, un lecteur seulement les consulter.'
        : 'Projet partagé par ' + (data.owner.name || data.owner.email) + '. Seul le propriétaire gère le partage.';
      const body = dialog.querySelector('tbody');
      const row = (who, cell) => { const tr = document.createElement('tr'); const a = document.createElement('td'); a.textContent = who; tr.append(a); const b = document.createElement('td'); b.append(cell); tr.append(b); body.append(tr); return tr; };
      row((data.owner.name ? data.owner.name + ' · ' : '') + data.owner.email, document.createTextNode(ROLE_LABEL.owner));
      for (const m of data.members) {
        const cell = document.createElement('span');
        if (owner) {
          const select = document.createElement('select');
          select.innerHTML = '<option value="editor">Éditeur</option><option value="reader">Lecteur</option>';
          select.value = m.role;
          select.onchange = () => change('PUT', {email: m.email, role: select.value});
          const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = 'Retirer';
          remove.onclick = () => change('DELETE', null, m.email);
          cell.append(select, ' ', remove);
        } else if (m.email === hub.user) {
          const leave = document.createElement('button'); leave.type = 'button'; leave.textContent = 'Quitter le projet';
          leave.onclick = async () => { if (confirm('Quitter ce projet ? Il disparaîtra de ta liste.')) { await change('DELETE', null, m.email); location.reload(); } };
          cell.append(ROLE_LABEL[m.role] + ' · ', leave);
        } else cell.textContent = ROLE_LABEL[m.role];
        row((m.name ? m.name + ' · ' : '') + m.email, cell);
      }
      if (owner) {
        const form = document.createElement('form');
        form.className = 'hub-add';
        form.innerHTML = '<input type="email" name="email" required placeholder="prenom.nom@sottas.ch" list="hub-people" autocomplete="off"><datalist id="hub-people"></datalist>'
          + '<select name="role"><option value="editor">Éditeur</option><option value="reader">Lecteur</option></select><button class="hub-add-button">Ajouter</button>';
        form.onsubmit = event => { event.preventDefault(); const f = new FormData(form); change('PUT', {email: f.get('email'), role: f.get('role')}); };
        const input = form.querySelector('input');
        input.oninput = async () => {
          if (input.value.length < 2) return;
          try { const r = await api('GET', '/api/hub/users?q=' + encodeURIComponent(input.value)); form.querySelector('datalist').replaceChildren(...r.users.map(u => Object.assign(document.createElement('option'), {value: u.email, label: u.name}))); } catch { /* proposition seulement */ }
        };
        dialog.querySelector('.hub-error').before(form);
      }
      dialog.querySelector('.hub-error').textContent = error;
      dialog.querySelector('.hub-done').onclick = () => dialog.close();
    };
    const url = '/api/hub/projects/' + encodeURIComponent(id) + '/members';
    const messages = {invalid_email: 'Adresse e-mail invalide.', already_owner: 'Cette personne est déjà propriétaire.', owner_only: 'Seul le propriétaire peut modifier le partage.', not_found: 'Projet pas encore enregistré sur le serveur. Réessaie dans un instant.'};
    let current;
    async function change(method, body, email) {
      try { current = await api(method, email ? url + '/' + encodeURIComponent(email) : url, body); render(current); }
      catch (e) { render(current, messages[e.code] ?? 'Erreur : ' + e.message); }
    }
    try { current = await api('GET', url); render(current); }
    catch (e) { current = {role: '', owner: {email: '', name: ''}, members: []}; render(current, messages[e.code] ?? 'Erreur : ' + e.message); }
    if (!dialog.open) dialog.showModal();
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mountAccount, {once: true}) : mountAccount();
  if (conflicts.length) notice('conflict', 'Certaines données de ce navigateur étaient plus anciennes que celles du serveur ; la version du serveur est affichée et l’ancienne est mise de côté.');
  if (pending.projects.length || pending.entries.length) {
    setStatus('pending');
    inflight = send(pending).then(ok => {
      inflight = null;
      setStatus(ok && !dirty.size ? 'saved' : hub.status);
      if (!ok || dirty.size) timer = setTimeout(flush, ok ? SEND_DELAY : 5000);
      return ok;
    });
  } else if (conflicts.length) saveConflicts();
})();
