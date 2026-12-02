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
  const ICON = {task: '✓', pv: '¶', review: '⇄', 'review-done': '✔', reminder: '⏰', mfiles: 'M'};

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
    else if (/^(https?|m-files):/i.test(item.link ?? '')) window.open(item.link, '_blank', 'noopener');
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

  // ------------------------------------------------------------ M-Files
  // Fiche du projet : choix du projet M-Files lié et équipe projet (chefs de projet, techniciens…).
  // Rapports : « Enregistrer dans M-Files » dépose le PDF dans le projet lié (nouvelle version s'il y est déjà).
  let mfilesEnabled = null;
  const mfilesOn = async () => {
    if (mfilesEnabled === null) {
      try { mfilesEnabled = (await (await fetch('/api/mfiles/status', {credentials: 'same-origin'})).json()).enabled === true; } catch { mfilesEnabled = false; }
    }
    return mfilesEnabled;
  };
  const jsonOf = async r => { const data = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(data.message || data.error || r.status), {code: data.error}); return data; };
  const teamHtml = team => Object.values(team ?? {}).filter(g => g.people.length).map(g =>
    `<div><dt>${esc(g.label)}</dt><dd>${g.people.map(p => esc(p.name) + (p.initials ? ` <small>(${esc(p.initials)})</small>` : '')).join(', ')}</dd></div>`).join('');

  let mountingPanel = false;
  async function mountMFilesPanel() {
    if (mountingPanel) return;
    mountingPanel = true;
    try { await mountPanelOnce(); } finally { mountingPanel = false; }
  }
  async function mountPanelOnce() {
    if (!await mfilesOn()) return;
    const form = document.getElementById('project-form');
    if (!form || document.getElementById('hub-mfiles')) return;
    const id = activeId();
    if (!id) return;
    const box = document.createElement('section');
    box.id = 'hub-mfiles';
    box.className = 'panel';
    box.dataset.noFieldHelp = '';
    form.after(box);
    const readOnly = hub.roles?.[id] === 'reader';
    async function show(data) {
      box.innerHTML = '<h2>Projet M-Files</h2>' + (data?.link
        ? `<p><b>${esc(data.link.title)}</b>${data.link.affaire ? '<br><small>Affaire ' + esc(data.link.affaire.title) + '</small>' : ''}</p>`
          + (data.team ? `<dl class="hub-team">${teamHtml(data.team)}</dl>` : '<p class="muted">Équipe projet indisponible pour l’instant.</p>')
          + (readOnly ? '' : '<button type="button" data-change>Changer de projet M-Files</button>')
        : '<p class="muted">Lie ce projet à son projet M-Files : les rapports y seront déposés, les chefs de projet prévenus, et les initiales de l’équipe (ex. BSP) reconnues dans les tâches.</p>')
        + (readOnly ? '' : '<div class="hub-mfiles-search"' + (data?.link ? ' hidden' : '') + '><label>Rechercher un projet M-Files (numéro ou nom)<input type="search" placeholder="ex. 11397" autocomplete="off"></label><ul></ul></div>')
        + '<p class="hub-error" role="alert"></p>';
      box.querySelector('[data-change]')?.addEventListener('click', () => { box.querySelector('.hub-mfiles-search').hidden = false; box.querySelector('input').focus(); });
      const input = box.querySelector('input[type=search]'), list = box.querySelector('.hub-mfiles-search ul');
      let timer;
      input?.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (input.value.trim().length < 2) { list.replaceChildren(); return; }
          try {
            const {projects} = await jsonOf(await fetch('/api/mfiles/projects?q=' + encodeURIComponent(input.value.trim()), {credentials: 'same-origin'}));
            list.innerHTML = projects.length ? projects.map((p, i) => `<li><button type="button" data-i="${i}">${esc(p.title)}</button></li>`).join('') : '<li class="muted">Aucun projet trouvé.</li>';
            list.querySelectorAll('button[data-i]').forEach(b => b.addEventListener('click', async () => {
              try {
                show(await jsonOf(await fetch('/api/mfiles/link', {method: 'PUT', credentials: 'same-origin', headers: {'content-type': 'application/json'},
                  body: JSON.stringify({projectId: id, mfilesId: projects[Number(b.dataset.i)].id})})));
              } catch (e) { box.querySelector('.hub-error').textContent = 'M-Files : ' + e.message; }
            }));
          } catch (e) { box.querySelector('.hub-error').textContent = 'M-Files : ' + e.message; }
        }, 300);
      });
    }
    try { show(await jsonOf(await fetch('/api/mfiles/link?projectId=' + encodeURIComponent(id), {credentials: 'same-origin'}))); }
    catch (e) { show(null); box.querySelector('.hub-error').textContent = 'M-Files : ' + e.message; }
  }

  // Fenêtre « Nouveau projet » : mes projets M-Files (où je suis dans l'équipe) ou recherche ; un choix remplit
  // le nom et le numéro, et le projet créé est lié à M-Files. Un projet absent de M-Files se saisit comme avant.
  let pendingLink = null;
  async function mountNewProjectPicker() {
    const form = document.getElementById('edit-form');
    if (!form || document.getElementById('editor-title')?.textContent !== 'Nouveau projet' || form.querySelector('#hub-mfiles-pick') || !await mfilesOn()) return;
    pendingLink = null;
    const box = document.createElement('section');
    box.id = 'hub-mfiles-pick';
    box.dataset.noFieldHelp = '';
    box.innerHTML = '<p class="hub-pick-title"><b>Depuis M-Files</b> <span class="muted">— ou saisis un nouveau projet ci-dessous</span></p>'
      + '<input type="search" placeholder="Rechercher un projet M-Files (numéro ou nom)" autocomplete="off"><ul><li class="muted">Chargement de tes projets…</li></ul>';
    form.querySelector('.form-grid')?.before(box);
    const list = box.querySelector('ul'), input = box.querySelector('input');
    let mine = [];
    const render = (projects, empty) => {
      list.innerHTML = projects.length ? projects.slice(0, 30).map((p, i) => `<li><button type="button" data-i="${i}"><b>${esc(p.number || p.displayId)}</b> ${esc(p.name)}`
        + (p.roles?.length ? ` <small>${esc(p.roles.join(', '))}</small>` : '') + '</button></li>').join('') : `<li class="muted">${empty}</li>`;
      list.querySelectorAll('button[data-i]').forEach(b => b.addEventListener('click', () => {
        const p = projects[Number(b.dataset.i)];
        for (const [field, value] of [['name', p.name], ['number', p.number || p.displayId]]) {
          const el = form.elements.namedItem(field);
          if (el) { el.value = value; el.dispatchEvent(new Event('input', {bubbles: true})); }
        }
        pendingLink = {mfilesId: p.id, number: p.number || p.displayId, title: p.title};
        list.querySelectorAll('button').forEach(x => x.classList.toggle('selected', x === b));
      }));
    };
    try {
      const r = await jsonOf(await fetch('/api/mfiles/my-projects', {credentials: 'same-origin'}));
      mine = r.projects;
      render(mine, r.person ? 'Aucun projet M-Files où tu fais partie de l’équipe.' : 'Ta fiche collaborateur M-Files n’a pas été trouvée : utilise la recherche.');
    } catch { render([], 'M-Files indisponible : saisis le projet ci-dessous.'); }
    let timer;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const q = input.value.trim();
        if (q.length < 2) { render(mine, 'Aucun projet.'); return; }
        try { render((await jsonOf(await fetch('/api/mfiles/projects?q=' + encodeURIComponent(q), {credentials: 'same-origin'}))).projects, 'Aucun projet trouvé.'); }
        catch { render([], 'Recherche M-Files indisponible.'); }
      }, 300);
    });
  }
  // Projet créé (enregistrement de l'accueil) : lien M-Files choisi dans la fenêtre « Nouveau projet ».
  window.addEventListener('sottas-tasks-changed', async () => {
    if (!pendingLink) return;
    const state = parse(localStorage.getItem('sottas-statique-v1'), {});
    const project = state.projects?.find(p => p.id === state.active);
    if (!project || String(project.number ?? '') !== String(pendingLink.number)) return;
    const link = pendingLink;
    pendingLink = null;
    try {
      await hub.flush?.(); // le projet doit exister sur le serveur
      await jsonOf(await fetch('/api/mfiles/link', {method: 'PUT', credentials: 'same-origin', headers: {'content-type': 'application/json'},
        body: JSON.stringify({projectId: project.id, mfilesId: link.mfilesId})}));
      document.getElementById('hub-mfiles')?.remove();
      mountMFilesPanel();
    } catch { /* le lien peut être fait ensuite dans la fiche du projet */ }
  });

  /** Appelé par le bouton « Enregistrer dans M-Files » des rapports (frontend/report-workflow.mjs). */
  window.sottasMFilesSave = async ({title = '', key = ''} = {}) => {
    const id = activeId();
    document.getElementById('hub-mfiles-save')?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'hub-mfiles-save';
    dialog.dataset.noFieldHelp = '';
    document.body.append(dialog);
    const fail = text => { dialog.innerHTML = `<h2>Enregistrer dans M-Files</h2><p>${text}</p><div class="hub-actions"><button type="button" data-close>Fermer</button></div>`;
      dialog.querySelector('[data-close]').onclick = () => dialog.close(); if (!dialog.open) dialog.showModal(); };
    if (!await mfilesOn()) return fail('M-Files n’est pas encore relié au site (réglages du serveur).');
    if (!id) return fail('Choisis d’abord un projet actif.');
    let link, classes;
    try {
      link = await jsonOf(await fetch('/api/mfiles/link?projectId=' + encodeURIComponent(id), {credentials: 'same-origin'}));
      classes = await jsonOf(await fetch('/api/mfiles/classes', {credentials: 'same-origin'}));
    } catch (e) { return fail('M-Files : ' + esc(e.message)); }
    if (!link.link) return fail('Ce projet n’est pas encore lié à un projet M-Files. <a href="#projet">Ouvrir la fiche du projet</a> pour le lier.');
    dialog.innerHTML = '<form><h2>Enregistrer dans M-Files</h2>'
      + `<p class="muted">Projet M-Files : <b>${esc(link.link.title)}</b></p>`
      + '<ol class="hub-steps"><li>Clique sur <b>Imprimer / PDF</b> et choisis la destination <b>« Enregistrer au format PDF »</b>.</li><li>Choisis ici le fichier PDF obtenu.</li></ol>'
      + '<label>Fichier PDF<input type="file" name="pdf" accept="application/pdf,.pdf" required></label>'
      + '<label>Titre du document<input name="title" required></label>'
      + '<label>Classe M-Files<select name="classId">' + classes.classes.map(c => `<option value="${c.id}"${c.id === classes.default ? ' selected' : ''}>${esc(c.name)}</option>`).join('') + '</select></label>'
      + '<p class="muted">Si ce rapport a déjà été enregistré, M-Files garde l’ancien en version précédente. Les chefs de projet sont prévenus.</p>'
      + '<div class="hub-actions"><button type="button" data-close>Annuler</button><button class="primary">Enregistrer</button></div><p class="hub-error" role="alert"></p></form>';
    const f = dialog.querySelector('form');
    f.title.value = title;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    f.onsubmit = async event => {
      event.preventDefault();
      const file = f.pdf.files[0], button = f.querySelector('button.primary'), error = f.querySelector('.hub-error');
      if (!file) return;
      button.disabled = true; error.textContent = 'Envoi…';
      try {
        const q = new URLSearchParams({projectId: id, title: f.title.value.trim(), classId: f.classId.value, key: key || f.title.value.trim()});
        const saved = await jsonOf(await fetch('/api/mfiles/documents?' + q, {method: 'POST', credentials: 'same-origin', headers: {'content-type': 'application/pdf'}, body: file}));
        dialog.innerHTML = `<h2>Enregistré dans M-Files</h2><p>${saved.newVersion ? 'Nouvelle version du document.' : 'Nouveau document créé.'}`
          + (saved.notified?.length ? ' Chef(fe)s de projet prévenu(e)s : ' + esc(saved.notified.join(', ')) + '.' : '') + '</p>'
          + `<div class="hub-actions"><a href="${esc(saved.url)}" target="_blank" rel="noopener">Ouvrir le PDF</a><button type="button" data-close>Fermer</button></div>`;
        dialog.querySelector('[data-close]').onclick = () => dialog.close();
      } catch (e) {
        button.disabled = false;
        error.textContent = {pdf_required: 'Le fichier choisi n’est pas un PDF.', no_link: 'Projet non lié à M-Files.', read_only: 'Tu es lecteur de ce projet.'}[e.code] ?? 'M-Files : ' + e.message;
      }
    };
    dialog.showModal();
  };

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
#hub-mail-task .hub-error{color:#8a2a1e;margin:6px 0 0;min-height:1em}
#hub-mfiles .hub-team{display:grid;gap:6px;margin:8px 0 12px}#hub-mfiles .hub-team div{display:grid;grid-template-columns:minmax(150px,220px) 1fr;gap:10px}
#hub-mfiles dt{color:#4a5960}#hub-mfiles dd{margin:0}#hub-mfiles .hub-mfiles-search ul{list-style:none;padding:0;margin:6px 0}
#hub-mfiles .hub-mfiles-search li button{width:100%;text-align:left;margin:2px 0}#hub-mfiles .hub-error,#hub-mfiles-save .hub-error{color:#8a2a1e;min-height:1em}
#hub-mfiles-save{width:min(560px,calc(100vw - 24px));border:1px solid #cad3d8;border-radius:8px;padding:20px;font:14px/1.45 system-ui,sans-serif}
#hub-mfiles-save h2{margin:0 0 10px;font-size:18px}#hub-mfiles-save label{display:grid;gap:4px;margin:0 0 10px;font-weight:600}
#hub-mfiles-save .hub-actions{display:flex;justify-content:flex-end;gap:8px;align-items:center}.hub-steps{padding-left:20px}
#hub-mfiles-pick{border:1px solid #cad3d8;border-radius:8px;padding:10px 12px;margin:6px 0 14px;background:#f6f9fa}
#hub-mfiles-pick input{width:100%}#hub-mfiles-pick ul{list-style:none;margin:8px 0 0;padding:0;max-height:220px;overflow:auto}
#hub-mfiles-pick li button{display:block;width:100%;text-align:left;margin:2px 0;padding:6px 8px;font-weight:400}
#hub-mfiles-pick li button.selected{outline:2px solid #16687b;background:#e6f0f2}#hub-mfiles-pick small{color:#4a5960;display:block}
#hub-mfiles-pick .hub-pick-title{margin:0 0 6px}
@media(max-width:700px){#hub-mfiles .hub-team div{grid-template-columns:1fr;gap:0}}`;
  document.head.append(style);

  function start() {
    if (!mountBell()) { setTimeout(start, 200); return; }
    loadPeople();
    watch(document);
    mailTask();
    window.addEventListener('hashchange', mailTask);
    // Fiche du projet : panneau M-Files (la page est redessinée à chaque navigation).
    new MutationObserver(() => { if (document.getElementById('project-form') && !document.getElementById('hub-mfiles')) mountMFilesPanel(); })
      .observe(document.getElementById('main') ?? document.body, {childList: true, subtree: true});
    const editor = document.getElementById('editor');
    if (editor) new MutationObserver(() => mountNewProjectPicker()).observe(editor, {childList: true, subtree: true, attributes: true, attributeFilter: ['open']});
    mountMFilesPanel();
    document.getElementById('project')?.addEventListener('change', () => setTimeout(loadPeople, 50));
    window.addEventListener('hashchange', () => setTimeout(() => { loadPeople(); for (const d of documents()) watch(d); }, 300));
    document.addEventListener('load', e => { if (e.target.tagName === 'IFRAME') setTimeout(() => { for (const d of documents()) { watch(d); fillList(d); decorate(d); } }, 100); }, true);
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', start, {once: true}) : start();
})();
