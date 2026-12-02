// Travail à plusieurs : cloche des notifications, réglages des e-mails, noms proposés dans les champs
// « Responsable », « Participant » et « Personne chargée du double contrôle ».
// Script classique chargé après hub-sync.js ; ne fait rien si l'enregistrement sur le serveur est désactivé.
(function () {
  'use strict';
  if (window.top !== window) return;
  const hub = window.sottasHub;
  if (!hub?.enabled) return;

  const SETTINGS = 'sottas-notifications';
  const POLL = 60_000;
  const parse = (t, f) => { try { return t == null ? f : JSON.parse(t) ?? f; } catch { return f; } };
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
  const activeId = () => parse(localStorage.getItem('sottas-statique-v1'), {}).active ?? '';
  const when = iso => {
    const d = new Date(iso), diff = (Date.now() - d) / 60_000;
    if (diff < 1) return 'à l’instant';
    if (diff < 60) return `il y a ${Math.round(diff)} min`;
    if (diff < 24 * 60) return `il y a ${Math.round(diff / 60)} h`;
    return d.toLocaleDateString('fr-CH', {day: '2-digit', month: '2-digit', year: 'numeric'});
  };
  const ICON = {task: '✓', pv: '¶', review: '⇄', 'review-done': '✔', reminder: '⏰'};

  // ------------------------------------------------------------ cloche
  let state = {unread: 0, items: [], mail: false}, panel, badge;
  async function load(method = 'GET', body) {
    try {
      const r = await fetch(method === 'GET' ? '/api/notifications' : '/api/notifications/read', {
        method, credentials: 'same-origin', headers: body ? {'content-type': 'application/json'} : {}, body: body && JSON.stringify(body)});
      if (r.ok) { state = await r.json(); render(); }
    } catch { /* hors ligne : on réessaiera */ }
  }

  function open(item) {
    if (!item.read) load('POST', {id: item.id});
    const select = document.getElementById('project');
    if (item.projectId && select && activeId() !== item.projectId && [...select.options].some(o => o.value === item.projectId)) {
      select.value = item.projectId;
      select.dispatchEvent(new Event('change', {bubbles: true}));
    }
    if (item.link?.startsWith('#')) location.hash = item.link;
    panel.hidden = true;
  }

  function render() {
    if (!badge) return;
    badge.textContent = state.unread > 99 ? '99+' : String(state.unread);
    badge.hidden = !state.unread;
    document.getElementById('hub-bell').title = state.unread ? `${state.unread} notification(s) non lue(s)` : 'Notifications';
    if (panel.hidden) return;
    const s = {emailNotifications: false, emailReminders: false, ...parse(localStorage.getItem(SETTINGS), {})};
    panel.innerHTML = '<div class="hub-notes-head"><strong>Notifications</strong>'
      + (state.unread ? '<button type="button" data-read-all>Tout marquer comme lu</button>' : '') + '</div>'
      + (state.items.length ? '<ul>' + state.items.map((n, i) => `<li data-i="${i}" class="${n.read ? '' : 'unread'}"><button type="button">`
        + `<span class="hub-note-icon" aria-hidden="true">${ICON[n.kind] ?? '•'}</span><span><b>${esc(n.title)}</b>`
        + `<small>${esc(n.body).replace(/\n/g, '<br>')}</small><time>${esc(when(n.createdAt))}</time></span></button></li>`).join('') + '</ul>'
        : '<p class="hub-notes-empty">Aucune notification pour l’instant.</p>')
      + '<details class="hub-notes-settings"><summary>Réglages des e-mails</summary>'
      + `<label><input type="checkbox" data-setting="emailReminders"${s.emailReminders ? ' checked' : ''}> Rappel par e-mail 24 h avant l’échéance de mes tâches</label>`
      + `<label><input type="checkbox" data-setting="emailNotifications"${s.emailNotifications ? ' checked' : ''}> E-mail pour chaque nouvelle notification (tâche, PV, double contrôle)</label>`
      + (state.mail ? '' : '<p class="muted">L’envoi d’e-mails n’est pas encore activé sur le serveur : ces réglages serviront dès qu’il le sera. En attendant, tout arrive ici.</p>')
      + '</details>';
    panel.querySelector('[data-read-all]')?.addEventListener('click', () => load('POST', {}));
    panel.querySelectorAll('li[data-i] button').forEach(b => b.addEventListener('click', () => open(state.items[Number(b.closest('li').dataset.i)])));
    panel.querySelectorAll('[data-setting]').forEach(input => input.addEventListener('change', () => {
      const next = {...parse(localStorage.getItem(SETTINGS), {}), [input.dataset.setting]: input.checked};
      localStorage.setItem(SETTINGS, JSON.stringify(next)); // part sur le serveur comme les autres réglages
    }));
  }

  function mountBell() {
    const box = document.getElementById('hub-account');
    if (!box || document.getElementById('hub-bell')) return Boolean(box);
    const wrap = document.createElement('div');
    wrap.className = 'hub-bell-wrap';
    wrap.dataset.noFieldHelp = '';
    wrap.innerHTML = '<button type="button" id="hub-bell" class="secondary" aria-haspopup="true" aria-expanded="false">'
      + '<span aria-hidden="true">🔔</span><span class="hub-bell-label">Notifications</span><span class="hub-badge" hidden></span></button>'
      + '<div class="hub-notes" role="dialog" aria-label="Notifications" hidden></div>';
    box.prepend(wrap);
    panel = wrap.querySelector('.hub-notes');
    badge = wrap.querySelector('.hub-badge');
    const bell = wrap.querySelector('#hub-bell');
    bell.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      bell.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) { render(); load(); }
    });
    document.addEventListener('click', e => { if (!wrap.contains(e.target)) { panel.hidden = true; bell.setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { panel.hidden = true; bell.focus(); } });
    load();
    setInterval(() => { if (!document.hidden) load(); }, POLL);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
    return true;
  }

  // ------------------------------------------------------------ noms proposés
  // Membres du projet actif + personnes déjà connectées, proposés dans les champs qui désignent quelqu'un.
  const FIELDS = 'input[name="owner"], input[name^="point-owner-"], input[name^="participant-"], input[name="reviewer"]';
  let people = [], peopleFor = null;
  async function loadPeople() {
    const id = activeId();
    if (peopleFor === id && people.length) return;
    peopleFor = id;
    const list = new Map();
    try {
      if (id) {
        const r = await fetch('/api/hub/projects/' + encodeURIComponent(id) + '/members', {credentials: 'same-origin'});
        if (r.ok) { const m = await r.json(); for (const p of [m.owner, ...m.members]) if (p?.email) list.set(p.email, p.name || p.email); }
      }
      const u = await fetch('/api/hub/users?q=', {credentials: 'same-origin'});
      if (u.ok) for (const p of (await u.json()).users) if (!list.has(p.email)) list.set(p.email, p.name || p.email);
    } catch { /* suggestions seulement */ }
    people = [...list].map(([email, name]) => ({email, name}));
    for (const doc of documents()) fillList(doc);
  }
  function fillList(doc) {
    let list = doc.getElementById('sottas-people');
    if (!list) { list = doc.createElement('datalist'); list.id = 'sottas-people'; doc.body?.append(list); }
    if (!list) return;
    list.replaceChildren(...people.map(p => Object.assign(doc.createElement('option'), {value: p.name, label: p.name === p.email ? '' : p.email})));
  }
  function documents() {
    const docs = [document];
    for (const frame of document.querySelectorAll('iframe')) {
      try { if (frame.contentDocument?.body) docs.push(frame.contentDocument); } catch { /* autre origine */ }
    }
    return docs;
  }
  function decorate(doc) {
    if (!doc.body) return;
    if (!doc.getElementById('sottas-people')) fillList(doc);
    for (const input of doc.querySelectorAll(FIELDS)) {
      if (input.getAttribute('list') === 'sottas-people' || input.type === 'hidden') continue;
      if (input.getAttribute('list')) continue; // le champ a déjà ses propres propositions
      input.setAttribute('list', 'sottas-people');
      input.setAttribute('autocomplete', 'off');
      if (!input.title) input.title = 'Choisis un collègue dans la liste pour qu’il soit prévenu dans le site.';
    }
  }
  const watched = new WeakSet();
  function watch(doc) {
    if (watched.has(doc) || !doc.body) return;
    watched.add(doc);
    let pending = false;
    new MutationObserver(() => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; decorate(doc); for (const d of documents()) if (!watched.has(d)) watch(d); });
    }).observe(doc.body, {childList: true, subtree: true});
    decorate(doc);
  }

  // ------------------------------------------------------------ tâche depuis Outlook
  // Le complément Outlook ouvre #tache-mail?de=…&email=…&objet=…&recu=… : on propose la tâche
  // « Traiter mail de … », échéance dans 3 jours, responsable = la personne connectée ; elle choisit le projet.
  const HUB = 'sottas-statique-v1';
  const zurich = date => new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit'}).format(date);
  function mailTask() {
    if (!location.hash.startsWith('#tache-mail')) return;
    const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
    const from = q.get('de') || q.get('email') || 'expéditeur inconnu';
    const hubState = parse(localStorage.getItem(HUB), {projects: []});
    const projects = (hubState.projects ?? []).filter(p => p?.id && !p.archivedAt && hub.roles?.[p.id] !== 'reader');
    const dialog = document.createElement('dialog');
    dialog.id = 'hub-mail-task';
    dialog.dataset.noFieldHelp = '';
    const received = q.get('recu') ? new Date(q.get('recu')) : null;
    dialog.innerHTML = '<form method="dialog"><h2>Nouvelle tâche depuis Outlook</h2>'
      + '<label>Tâche<input name="title" required></label>'
      + '<label>Projet<select name="project" required>' + (projects.length ? '' : '<option value="">Aucun projet disponible</option>')
      + projects.map(p => `<option value="${esc(p.id)}"${p.id === hubState.active ? ' selected' : ''}>${esc([p.number, p.name].filter(Boolean).join(' · ') || 'Projet sans nom')}</option>`).join('') + '</select></label>'
      + '<label>Échéance<input type="date" name="due" required></label>'
      + '<label>Commentaire<textarea name="comment" rows="3"></textarea></label>'
      + '<p class="hub-mail-meta"></p><div class="hub-actions"><button type="button" data-cancel>Annuler</button><button class="primary" value="ok">Créer la tâche</button></div>'
      + '<p class="hub-error" role="alert"></p></form>';
    document.body.append(dialog);
    const f = dialog.querySelector('form');
    f.title.value = `Traiter mail de ${from}`;
    f.due.value = zurich(new Date(Date.now() + 3 * 86_400_000));
    dialog.querySelector('.hub-mail-meta').textContent = [`Objet : ${q.get('objet') || '(sans objet)'}`,
      received && !isNaN(received) ? `Reçu le ${received.toLocaleString('fr-CH')}` : '', `Responsable : ${hub.name || hub.user}`].filter(Boolean).join(' · ');
    const leave = () => { dialog.close(); dialog.remove(); history.replaceState(null, '', location.pathname + '#taches/tous'); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    dialog.querySelector('[data-cancel]').onclick = leave;
    f.onsubmit = async event => {
      event.preventDefault();
      const state = parse(localStorage.getItem(HUB), {projects: []});
      const project = state.projects?.find(p => p.id === f.project.value);
      if (!project) { dialog.querySelector('.hub-error').textContent = 'Choisis un projet.'; return; }
      const id = crypto.randomUUID?.() ?? String(Date.now()) + Math.random().toString(36).slice(2);
      const notes = [`De : ${q.get('de') || ''}${q.get('email') ? ' <' + q.get('email') + '>' : ''}`, `Objet : ${q.get('objet') || ''}`,
        received && !isNaN(received) ? `Reçu le : ${received.toLocaleString('fr-CH')}` : '', f.comment.value.trim()].filter(Boolean).join('\n');
      project.administration = {...(project.administration ?? {})};
      project.administration.taches = [...(project.administration.taches ?? []),
        {id, title: f.title.value.trim(), owner: hub.name || hub.user, due: f.due.value, notes, source: 'E-mail Outlook', done: false}];
      state.active = project.id;
      localStorage.setItem(HUB, JSON.stringify(state)); // envoyé au serveur par hub-sync.js
      await hub.flush?.();
      history.replaceState(null, '', location.pathname + '#taches/' + encodeURIComponent(id));
      location.reload(); // la page reprend l'état enregistré
    };
    dialog.showModal();
  }

  // ------------------------------------------------------------ styles et démarrage
  const style = document.createElement('style');
  style.textContent = `
.hub-bell-wrap{position:relative}
#hub-bell{display:inline-flex;align-items:center;gap:6px;position:relative}
#hub-bell .hub-bell-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.hub-badge{min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#c8102e;color:#fff;font:600 11px/18px system-ui,sans-serif;text-align:center}
.hub-notes{position:absolute;right:0;top:calc(100% + 6px);z-index:3000;width:min(420px,calc(100vw - 24px));max-height:min(70vh,560px);overflow:auto;
 background:#fff;color:#1d2a30;border:1px solid #cad3d8;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.2);font:14px/1.4 system-ui,sans-serif;text-align:left}
.hub-notes-head{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid #e3e9ec;position:sticky;top:0;background:#fff}
.hub-notes-head button,.hub-notes summary{border:0;background:none;color:#16687b;cursor:pointer;font:inherit;padding:0}
.hub-notes ul{list-style:none;margin:0;padding:0}
.hub-notes li button{display:flex;gap:10px;width:100%;padding:10px 14px;border:0;border-bottom:1px solid #eef2f4;background:none;text-align:left;cursor:pointer;font:inherit;color:inherit}
.hub-notes li button:hover{background:#f4f8f9}
.hub-notes li.unread button{background:#eef6f8}
.hub-notes li.unread b::after{content:"";display:inline-block;width:7px;height:7px;margin-left:6px;border-radius:50%;background:#c8102e;vertical-align:middle}
.hub-notes b{display:block;font-weight:600}
.hub-notes small{display:block;color:#4a5960;margin-top:2px}
.hub-notes time{display:block;color:#7a8a91;font-size:12px;margin-top:2px}
.hub-note-icon{flex:none;width:22px;height:22px;border-radius:50%;background:#e6f0f2;color:#16687b;text-align:center;line-height:22px}
.hub-notes-empty{padding:16px 14px;color:#4a5960;margin:0}
.hub-notes-settings{padding:10px 14px;border-top:1px solid #e3e9ec}
.hub-notes-settings label{display:flex;gap:8px;align-items:flex-start;margin:8px 0}
.hub-notes-settings input{width:auto;margin-top:3px}
.hub-notes-settings .muted{color:#6b7b82;font-size:12px;margin:6px 0 0}
#hub-mail-task{width:min(520px,calc(100vw - 24px));border:1px solid #cad3d8;border-radius:8px;padding:20px;font:14px/1.45 system-ui,sans-serif}
#hub-mail-task h2{margin:0 0 12px;font-size:18px}#hub-mail-task label{display:grid;gap:4px;margin:0 0 10px;font-weight:600}
#hub-mail-task .hub-mail-meta{color:#4a5960;font-size:13px}#hub-mail-task .hub-actions{display:flex;justify-content:flex-end;gap:8px}
#hub-mail-task .hub-error{color:#8a2a1e;margin:6px 0 0;min-height:1em}`;
  document.head.append(style);

  function start() {
    if (!mountBell()) { setTimeout(start, 200); return; }
    loadPeople();
    watch(document);
    mailTask();
    window.addEventListener('hashchange', mailTask);
    document.getElementById('project')?.addEventListener('change', () => setTimeout(loadPeople, 50));
    window.addEventListener('hashchange', () => setTimeout(() => { loadPeople(); for (const d of documents()) watch(d); }, 300));
    document.addEventListener('load', e => { if (e.target.tagName === 'IFRAME') setTimeout(() => { for (const d of documents()) { watch(d); fillList(d); decorate(d); } }, 100); }, true);
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, {once: true}) : start();
})();
