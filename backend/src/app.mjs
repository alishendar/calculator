// Application Fastify : API + service du frontend statique.
import fs from 'node:fs';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import {openDatabase} from './db.mjs';
import {authRoutes} from './auth.mjs';
import {chargesRoutes} from './routes/charges.mjs';
import {facadeRoutes} from './routes/facade.mjs';
import {normesRoutes} from './routes/normes.mjs';
import {calcRoutes} from './routes/calc.mjs';
import {hubRoutes} from './routes/hub.mjs';
import {sqliteHubStore} from './hub-store/sqlite.mjs';
import {createMailer} from './mailer.mjs';
import {createNotifier} from './collab/notifier.mjs';
import {createMFiles} from './mfiles/client.mjs';
import {createMFilesService} from './mfiles/service.mjs';
import {mfilesRoutes} from './routes/mfiles.mjs';

export async function buildApp(config) {
  const app = Fastify({
    logger: config.logLevel === 'silent' ? false : {level: config.logLevel},
    trustProxy: config.authMode === 'header',
  });
  const db = openDatabase(config.database);
  app.addHook('onClose', async () => db.close());
  // Espace de travail : SQL Server si DATABASE_URL, sinon SQLite.
  const store = config.databaseUrl
    ? await (await import('./hub-store/mssql.mjs')).mssqlHubStore(config.databaseUrl, app.log)
    : sqliteHubStore(db);
  app.addHook('onClose', async () => store.close());
  // Notifications (cloche, e-mails) et rappels d'échéance.
  const mailer = await createMailer(config, app.log);
  const mfiles = createMFiles(config, app.log);
  const mfilesService = createMFilesService({mfiles, store, log: app.log});
  const notifier = createNotifier({store, mailer, config, log: app.log, teamOf: mfiles.enabled ? mfilesService.teamPeople : null});
  if (config.hubSync && config.reminderMinutes > 0) {
    const tick = () => notifier.reminders().then(n => n && app.log.info(`Rappels envoyés : ${n}`)).catch(e => app.log.error({err: String(e)}, 'Rappels : erreur'));
    const timer = setInterval(tick, config.reminderMinutes * 60_000);
    timer.unref();
    setTimeout(tick, 30_000).unref();
    app.addHook('onClose', async () => clearInterval(timer));
  }
  app.decorate('notifier', notifier);
  app.decorate('hubStore', store);

  app.addHook('onSend', async (request, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (request.url.startsWith('/api/') && !reply.getHeader('cache-control')) reply.header('Cache-Control', 'no-store');
  });

  // Erreurs au format attendu par les interfaces : {error: code}.
  app.setErrorHandler((error, request, reply) => {
    if (error.code === 'FST_ERR_CTP_BODY_TOO_LARGE') return reply.code(413).send({error: 'payload_too_large'});
    if (error.statusCode === 415) return reply.code(415).send({error: 'json_required'});
    if (error.statusCode === 400) return reply.code(400).send({error: 'invalid_project'});
    request.log.error(error);
    return reply.code(500).send({error: 'storage_error'});
  });

  app.get('/api/health', async () => {
    db.prepare('SELECT 1').get();
    await store.ping?.();
    return {status: 'ok', storage: store.kind};
  });
  authRoutes(app, config, store);
  hubRoutes(app, config, store, notifier);
  mfilesRoutes(app, config, {store, mfiles, service: mfilesService, notifier});
  chargesRoutes(app, config, db);
  facadeRoutes(app, config, db);
  normesRoutes(app, config);
  await calcRoutes(app, config);

  app.setNotFoundHandler((request, reply) => request.url.startsWith('/api/')
    ? reply.code(404).send({error: 'not_found'})
    : reply.code(404).type('text/plain; charset=utf-8').send('Page introuvable'));

  if (!fs.existsSync(config.frontendDir)) throw Error(`Dossier frontend introuvable : ${config.frontendDir}`);
  await app.register(fastifyStatic, {
    root: config.frontendDir,
    index: 'index.html',
    // Les fichiers changent à chaque version : le navigateur revalide (ETag) au lieu de garder une ancienne copie.
    cacheControl: false,
    // @fastify/static 11 donne la réponse Fastify (reply.header), les versions précédentes la réponse Node (setHeader).
    setHeaders: res => (res.header ? res.header('Cache-Control', 'no-cache') : res.setHeader('Cache-Control', 'no-cache')),
  });
  return app;
}
