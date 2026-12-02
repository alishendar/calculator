// Assistant « Arès – Normes » : relais entre le Calculator et le pipeline Arès (Open WebUI Pipelines, :9099).
// Le texte des normes, la recherche (Qdrant) et le modèle restent côté Arès ; ce module ne fait que transmettre
// la conversation avec l'identité de l'utilisateur connecté (pour le journal Arès) et renvoyer la réponse en texte.
import {Readable} from 'node:stream';
import {sameOrigin, userOf} from '../auth.mjs';

const MAX_MESSAGES = 20;
const MAX_CHARS = 4000;
const WINDOW_MS = 10 * 60_000;

/** Utilisateur autorisé : liste vide = tout utilisateur identifié ; sinon e-mails exacts ou domaines « @sottas.ch ». */
export function allowedUser(config, user) {
  if (!user) return false;
  const list = config.normesUsers;
  if (!list.length) return true;
  return list.some(entry => entry.startsWith('@') ? user.endsWith(entry) : user === entry);
}

/** Conversation propre : rôles user / assistant, textes bornés, dernière entrée = question. */
export function cleanMessages(value) {
  if (!Array.isArray(value) || !value.length) return null;
  const rows = value.slice(-MAX_MESSAGES).map(m => ({role: m?.role, content: typeof m?.content === 'string' ? m.content.trim() : ''}));
  if (rows.some(m => !['user', 'assistant'].includes(m.role) || !m.content || m.content.length > MAX_CHARS)) return null;
  return rows.at(-1).role === 'user' ? rows : null;
}

/** Extrait le texte des événements SSE d'OpenAI (data: {...choices[].delta.content}). */
export async function* sseText(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer += decoder.decode(chunk, {stream: true});
    let cut;
    while ((cut = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        for (const choice of JSON.parse(data).choices ?? []) {
          const piece = choice.delta?.content ?? choice.message?.content;
          if (piece) yield piece;
        }
      } catch { /* ligne incomplète ou hors format : ignorée */ }
    }
  }
}

/** Modèle Arès proposé par défaut pour un projet : celui dont l'identifiant ou le nom contient le numéro d'affaire
 *  (un modèle par dossier dans Arès), sinon le modèle des normes. */
export function defaultModel(models, projectNumber, fallback) {
  const number = String(projectNumber ?? '').trim();
  if (number) {
    const re = new RegExp('(^|[^0-9A-Za-z])' + number.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^0-9A-Za-z])', 'i');
    const found = models.filter(m => re.test(m.id) || re.test(m.name));
    if (found.length === 1) return found[0].id;
  }
  return fallback;
}

export function normesRoutes(app, config) {
  const recent = new Map(); // limite simple par utilisateur (questions payantes)
  const doFetch = config.fetch ?? globalThis.fetch;
  let models = null, modelsAt = 0;
  /** Modèles d'Arès (un par dossier de projet + normes), lus sur le serveur Pipelines ; gardés 5 minutes. */
  async function aresModels() {
    if (models && Date.now() - modelsAt < 300_000) return models;
    const fallback = [{id: config.aresModel, name: 'Arès – Normes'}];
    try {
      const r = await doFetch(config.aresPipelinesUrl.replace(/\/+$/, '') + '/v1/models', {
        headers: {authorization: 'Bearer ' + config.aresPipelinesKey}, signal: AbortSignal.timeout(10_000)});
      if (!r.ok) throw Error(String(r.status));
      const body = await r.json();
      // Modèles masqués (ex. pipelineGLPI-IT : assistant informatique, sans rapport avec les projets).
      const hidden = config.aresHiddenModels.map(p => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i'));
      const list = (body.data ?? body.models ?? []).map(m => ({id: String(m.id ?? ''), name: String(m.name ?? m.id ?? '')}))
        .filter(m => m.id && !hidden.some(re => re.test(m.id) || re.test(m.name)));
      models = list.some(m => m.id === config.aresModel) ? list : [...fallback, ...list];
      modelsAt = Date.now();
    } catch (e) {
      app.log.warn({err: String(e?.message ?? e)}, 'Arès : liste des modèles indisponible');
      return models ?? fallback;
    }
    return models;
  }

  app.get('/api/normes/models', async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'authentication_required'});
    if (!config.aresPipelinesUrl || !allowedUser(config, user)) return {models: [], default: config.aresModel};
    const list = await aresModels();
    return {models: list, default: defaultModel(list, request.query.project, config.aresModel)};
  });

  app.get('/api/normes/status', async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'authentication_required'});
    return {enabled: Boolean(config.aresPipelinesUrl), allowed: allowedUser(config, user), model: config.aresModel};
  });

  app.post('/api/normes/chat', {bodyLimit: 200_000}, async (request, reply) => {
    const user = userOf(config, request);
    if (!user) return reply.code(401).send({error: 'authentication_required'});
    if (!sameOrigin(request, config)) return reply.code(403).send({error: 'origin'});
    if (!config.aresPipelinesUrl) return reply.code(503).send({error: 'normes_disabled'});
    if (!allowedUser(config, user)) return reply.code(403).send({error: 'normes_forbidden'});
    const messages = cleanMessages(request.body?.messages);
    if (!messages) return reply.code(400).send({error: 'invalid_messages'});
    // Modèle choisi (Arès du projet ou autre dossier) : seulement parmi ceux que publie Arès.
    let model = config.aresModel;
    if (request.body?.model && request.body.model !== config.aresModel) {
      if (!(await aresModels()).some(m => m.id === request.body.model)) return reply.code(400).send({error: 'invalid_model'});
      model = request.body.model;
    }
    // L'administration des normes (ajout de PDF, édition qui fait foi…) reste dans Open WebUI.
    if (/^\/norme-/i.test(messages.at(-1).content)) return reply.code(400).send({error: 'admin_in_openwebui'});

    const now = Date.now();
    const times = (recent.get(user) ?? []).filter(t => now - t < WINDOW_MS);
    if (times.length >= config.normesRateLimit) return reply.code(429).send({error: 'too_many_questions'});
    times.push(now);
    recent.set(user, times);

    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 200_000);
    // Client parti avant la fin de la réponse → on coupe l'appel à Arès. (Pas request.raw « close » :
    // Node l'émet dès que le corps de la requête est lu, ce qui annulait chaque question.)
    reply.raw.on('close', () => { if (!reply.raw.writableFinished) abort.abort(); });
    let upstream;
    try {
      upstream = await fetch(config.aresPipelinesUrl.replace(/\/+$/, '') + '/v1/chat/completions', {
        method: 'POST',
        signal: abort.signal,
        headers: {'content-type': 'application/json', authorization: 'Bearer ' + config.aresPipelinesKey},
        body: JSON.stringify({
          model,
          stream: true,
          messages,
          // Lu par le pipeline Arès (journal_envois, droits) comme l'utilisateur d'Open WebUI.
          user: {email: user, name: user, role: 'user'},
          metadata: {source: 'calculator'},
        }),
      });
    } catch (error) {
      clearTimeout(timer);
      request.log.warn({err: error, cause: error.cause?.message}, 'pipeline Arès injoignable');
      return reply.code(502).send({error: 'ares_unreachable'});
    }
    if (!upstream.ok || !upstream.body) {
      clearTimeout(timer);
      request.log.warn({status: upstream.status, body: (await upstream.text().catch(() => '')).slice(0, 300)}, 'pipeline Arès en erreur');
      return reply.code(502).send({error: 'ares_error'});
    }
    request.log.info({user, model, chars: messages.at(-1).content.length}, 'question Arès');
    const text = Readable.from((async function* () {
      try {
        for await (const piece of sseText(upstream.body)) yield piece;
      } catch (error) {
        if (!abort.signal.aborted) yield '\n\n⚠ Réponse interrompue (' + error.message + ').';
      } finally {
        clearTimeout(timer);
      }
    })());
    return reply
      .header('Cache-Control', 'no-store')
      .header('X-Accel-Buffering', 'no') // nginx : pas de mise en tampon, le texte arrive au fil de l'eau
      .type('text/plain; charset=utf-8')
      .send(text);
  });
}
