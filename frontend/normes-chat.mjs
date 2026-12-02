// Assistant « Arès – Normes » dans le Calculator : conversation avec le modèle ares.NORMES via /api/normes/chat.
// Le backend relaie vers le pipeline Arès ; la réponse arrive en texte (Markdown) au fil de l'eau.

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);

function inline(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s).,;:!?]|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => '<a href="' + url + '" target="_blank" rel="noopener">' + label + '</a>');
}

/** Markdown limité et sûr (le texte est échappé avant toute mise en forme). */
export function renderMarkdown(source) {
  const lines = String(source ?? '').replace(/\r/g, '').split('\n');
  const out = [];
  let list = null, code = null;
  const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (code !== null) {
      if (/^```/.test(line)) { out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>'); code = null; } else code.push(line);
      continue;
    }
    if (/^```/.test(line)) { closeList(); code = []; continue; }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      closeList();
      const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(cell => inline(cell.trim()));
      const head = cells(line);
      const body = [];
      i += 2;
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) body.push(cells(lines[i++]));
      i--;
      out.push('<div class="ares-table"><table><thead><tr>' + head.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' +
        body.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { closeList(); out.push('<h' + (m[1].length + 3 > 6 ? 6 : m[1].length + 3) + '>' + inline(m[2]) + '</h' + (m[1].length + 3 > 6 ? 6 : m[1].length + 3) + '>'); continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { closeList(); out.push('<hr>'); continue; }
    if ((m = line.match(/^\s*>\s?(.*)$/))) { closeList(); out.push('<blockquote>' + inline(m[1]) + '</blockquote>'); continue; }
    if ((m = line.match(/^\s*[-*•]\s+(.*)$/)) || (m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      const kind = /^\s*\d/.test(line) ? 'ol' : 'ul';
      if (list !== kind) { closeList(); out.push('<' + kind + '>'); list = kind; }
      out.push('<li>' + inline(m[1]) + '</li>');
      continue;
    }
    closeList();
    if (line.trim()) out.push('<p>' + inline(line) + '</p>');
  }
  if (code !== null) out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>');
  closeList();
  return out.join('');
}

const ERRORS = {
  authentication_required: 'Connectez-vous pour utiliser l’assistant Arès.',
  normes_disabled: 'L’assistant Arès n’est pas configuré sur ce serveur (ARES_PIPELINES_URL).',
  normes_forbidden: 'Votre compte n’a pas accès à l’assistant Arès – Normes.',
  admin_in_openwebui: 'L’administration des normes (/norme-…) se fait dans Open WebUI, modèle « Arès – Normes ».',
  too_many_questions: 'Trop de questions en peu de temps. Réessayez dans quelques minutes.',
  ares_unreachable: 'Arès est injoignable pour le moment.',
  ares_error: 'Arès a renvoyé une erreur. Réessayez.',
  invalid_messages: 'Question trop longue ou vide.',
  invalid_model: 'Ce modèle Arès n’est plus disponible. Choisis-en un autre dans la liste.',
  origin: 'Requête refusée par le serveur (adresse du site non reconnue : réglage PUBLIC_ORIGINS).',
};

const EXAMPLES = [
  'Quelle est la charge utile horizontale sur un garde-corps de balcon selon la SIA 261 ?',
  'Hauteur minimale d’un garde-corps selon la SIA 358 ?',
  'Coefficient de réduction de la charge de neige pour une toiture à 30° ?',
  'Flèche admissible d’une panne en acier selon la SIA 260 ?',
];

/** Styles de l'assistant (aussi utilisés hors du hub, dans les outils autonomes). */
export function loadAresStyles() {
  if (document.querySelector('link[data-ares-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./ares-chat.css', import.meta.url).href;
  link.dataset.aresCss = '';
  document.head.append(link);
}

/** Monte l'assistant dans host. Renvoie {available} (false si l'assistant est désactivé ou refusé). */
export async function mountNormesChat(host, translate = value => value) {
  loadAresStyles();
  const t = value => translate(value);
  const tr = value => esc(translate(value));
  let status;
  try {
    const response = await fetch('/api/normes/status', {credentials: 'same-origin'});
    status = response.ok ? await response.json() : {enabled: false, error: (await response.json().catch(() => ({}))).error};
  } catch {
    status = {enabled: false, error: 'offline'};
  }
  if (!host.isConnected) return {available: false};
  if (!status.enabled || !status.allowed) {
    host.innerHTML = '<p class="muted">' + tr(status.error === 'authentication_required' ? ERRORS.authentication_required
      : status.enabled && !status.allowed ? ERRORS.normes_forbidden
      : status.error === 'offline' ? 'Assistant Arès indisponible (site ouvert sans serveur).' : ERRORS.normes_disabled) + '</p>';
    return {available: false};
  }

  host.innerHTML = '<div class="ares-chat">' +
    '<div class="ares-chat-head"><p>' + tr('Arès – Normes répond à partir du texte des normes de la bibliothèque Sottas, avec la norme, l’édition, l’article et la page. Vérifiez toujours la citation dans le document original.') + '</p>' +
    '<button type="button" data-ares-reset>' + tr('Nouvelle conversation') + '</button></div>' +
    '<div class="ares-thread" data-ares-thread role="log" aria-live="polite"><div class="ares-examples">' +
    EXAMPLES.map(q => '<button type="button" data-ares-example>' + tr(q) + '</button>').join('') + '</div></div>' +
    '<label class="field ares-model">' + tr('Modèle Arès') + '<select data-ares-model><option value="">' + tr('Arès – Normes') + '</option></select></label>' +
    '<form data-ares-form><label class="field">' + tr('Votre question à Arès') +
    '<textarea name="question" rows="2" maxlength="4000" required placeholder="' + tr('Ex. Valeur de qp0 pour Bulle selon la SIA 261 ? · /normes garde-corps · /aide') + '"></textarea></label>' +
    '<div class="ares-actions"><button type="submit" class="primary">' + tr('Envoyer') + '</button>' +
    '<button type="button" data-ares-stop hidden>' + tr('Arrêter') + '</button><span data-ares-status role="status"></span></div></form></div>';

  const thread = host.querySelector('[data-ares-thread]');
  const form = host.querySelector('[data-ares-form]');
  const input = form.elements.namedItem('question');
  const send = form.querySelector('[type=submit]');
  const stop = host.querySelector('[data-ares-stop]');
  const state = host.querySelector('[data-ares-status]');
  let messages = [], controller = null;

  // Modèle : un par dossier de projet dans Arès ; par défaut celui du projet ouvert, sinon les normes.
  // Le choix fait à la main est retenu pour le projet.
  const modelSelect = host.querySelector('[data-ares-model]');
  const activeProject = () => { try { const h = JSON.parse(localStorage.getItem('sottas-statique-v1')); return h?.projects?.find(p => p.id === h.active) ?? null; } catch { return null; } };
  const choiceKey = () => 'sottas-ares-model:' + (activeProject()?.id ?? '');
  async function loadModels() {
    const project = activeProject();
    try {
      const r = await fetch('/api/normes/models?project=' + encodeURIComponent(project?.number ?? ''), {credentials: 'same-origin'});
      if (!r.ok) return;
      const {models, default: fallback} = await r.json();
      if (!models.length) { modelSelect.closest('label').hidden = true; return; }
      const saved = localStorage.getItem(choiceKey());
      const chosen = models.some(m => m.id === saved) ? saved : fallback;
      modelSelect.replaceChildren(...models.map(m => Object.assign(document.createElement('option'), {value: m.id, textContent: m.name || m.id})));
      modelSelect.value = chosen;
      modelSelect.closest('label').hidden = models.length < 2;
    } catch { /* liste indisponible : modèle par défaut */ }
  }
  modelSelect.addEventListener('change', () => {
    try { localStorage.setItem(choiceKey(), modelSelect.value); } catch { /* choix non retenu */ }
    host.querySelector('[data-ares-reset]')?.click(); // nouveau modèle, nouvelle conversation
  });
  loadModels();
  window.addEventListener('hashchange', loadModels);
  document.getElementById('project')?.addEventListener('change', () => setTimeout(loadModels, 50));

  const scroll = () => { thread.scrollTop = thread.scrollHeight; };
  const bubble = (role, html) => {
    thread.querySelector('.ares-examples')?.remove();
    thread.insertAdjacentHTML('beforeend', '<div class="ares-msg ares-' + role + '">' + html + '</div>');
    scroll();
    return thread.lastElementChild;
  };

  async function ask(question) {
    if (controller || !question) return;
    messages.push({role: 'user', content: question});
    bubble('user', '<p>' + esc(question) + '</p>');
    const answer = bubble('assistant', '<p class="muted">' + tr('Arès cherche dans les normes…') + '</p>');
    controller = new AbortController();
    send.disabled = true; stop.hidden = false; state.textContent = '';
    let text = '';
    try {
      const response = await fetch('/api/normes/chat', {
        method: 'POST', credentials: 'same-origin', signal: controller.signal,
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({messages, ...(modelSelect.value ? {model: modelSelect.value} : {})}),
      });
      if (!response.ok) {
        const code = (await response.json().catch(() => ({}))).error;
        throw Error(t(ERRORS[code] ?? 'Erreur ' + response.status));
      }
      const reader = response.body.getReader(), decoder = new TextDecoder();
      let last = 0;
      for (;;) {
        const {done, value} = await reader.read();
        if (done) break;
        text += decoder.decode(value, {stream: true});
        if (Date.now() - last > 80) { answer.innerHTML = renderMarkdown(text); scroll(); last = Date.now(); }
      }
      answer.innerHTML = renderMarkdown(text) || '<p class="muted">' + tr('Réponse vide.') + '</p>';
      // L'historique garde la réponse sans le bloc des sources (le pipeline le retire aussi).
      messages.push({role: 'assistant', content: text.split('\n---\n**Sources')[0].slice(0, 3900) || '…'});
      answer.insertAdjacentHTML('beforeend', '<div class="ares-tools"><button type="button" data-ares-copy>' + tr('Copier') + '</button></div>');
      answer.querySelector('[data-ares-copy]').onclick = event => navigator.clipboard?.writeText(text).then(() => { event.target.textContent = t('Copié'); });
    } catch (error) {
      messages.pop();
      if (error.name === 'AbortError') {
        answer.innerHTML = (text ? renderMarkdown(text) : '') + '<p class="muted">' + tr('Réponse arrêtée.') + '</p>';
      } else {
        answer.innerHTML = '<p class="ares-error">' + esc(error.message) + '</p>';
        input.value = question;
      }
    } finally {
      controller = null; send.disabled = false; stop.hidden = true; scroll(); input.focus();
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    const question = input.value.trim();
    if (!question) return;
    input.value = '';
    ask(question);
  };
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); form.requestSubmit(); }
  };
  stop.onclick = () => controller?.abort();
  thread.onclick = event => {
    const example = event.target.closest('[data-ares-example]');
    if (example) ask(example.textContent);
  };
  host.querySelector('[data-ares-reset]').onclick = () => {
    controller?.abort();
    messages = [];
    thread.innerHTML = '<div class="ares-examples">' + EXAMPLES.map(q => '<button type="button" data-ares-example>' + tr(q) + '</button>').join('') + '</div>';
    input.focus();
  };
  return {available: true};
}
