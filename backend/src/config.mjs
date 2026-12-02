// Configuration lue dans les variables d'environnement (voir backend/.env.example).
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');

export function loadConfig(env = process.env) {
  const authMode = env.AUTH_MODE ?? 'dev';
  if (!['dev', 'header', 'entra'].includes(authMode)) throw Error(`AUTH_MODE invalide : « ${authMode} » (dev, header ou entra).`);
  // Inscription Entra existante (ancienne plateforme) : ENTRA_PORTAL_CLIENT_ID accepté comme ENTRA_CLIENT_ID.
  //  - sans ENTRA_CLIENT_SECRET : application monopage (SPA), redirection https://calculator.sottas.ch/ ;
  //    le navigateur obtient le jeton d'identité, le serveur en vérifie la signature (clés publiques Microsoft) ;
  //  - avec ENTRA_CLIENT_SECRET : application « Web », le serveur échange lui-même le code (/auth/callback).
  const entra = {
    tenantId: env.ENTRA_TENANT_ID ?? '',
    clientId: env.ENTRA_CLIENT_ID || env.ENTRA_PORTAL_CLIENT_ID || '',
    clientSecret: env.ENTRA_CLIENT_SECRET ?? '',
    authority: (env.ENTRA_AUTHORITY ?? 'https://login.microsoftonline.com').replace(/\/+$/, ''),
  };
  entra.flow = entra.clientSecret ? 'web' : 'spa';
  // Autorisations demandées : les mêmes que l'ancienne plateforme (accord administrateur déjà donné pour
  // l'API « access_as_user »). « email » n'est pas demandé : il exige un accord administrateur chez Sottas ;
  // l'adresse vient de preferred_username.
  entra.scopes = env.ENTRA_SCOPES || `openid profile ${env.ENTRA_API_SCOPE_URI || `api://${entra.clientId}/access_as_user`}`;
  const publicUrl = (env.PUBLIC_URL ?? '').replace(/\/+$/, '');
  const sessionSecret = env.SESSION_SECRET ?? '';
  if (authMode === 'entra') {
    const missing = [['ENTRA_TENANT_ID', entra.tenantId], ['ENTRA_CLIENT_ID', entra.clientId], ['PUBLIC_URL', publicUrl]].filter(([, v]) => !v).map(([k]) => k);
    if (missing.length) throw Error(`AUTH_MODE=entra : variable(s) manquante(s) ${missing.join(', ')}.`);
    if (sessionSecret.length < 32) throw Error('AUTH_MODE=entra : SESSION_SECRET doit compter au moins 32 caractères (openssl rand -hex 32).');
  }
  return {
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 3000),
    frontendDir: path.resolve(backendDir, env.FRONTEND_DIR ?? '../frontend'),
    // Fichier SQLite ; « :memory: » pour les tests.
    database: env.DATABASE_FILE === ':memory:' ? ':memory:' : path.resolve(backendDir, env.DATABASE_FILE ?? 'data/calculator.db'),
    // SQL Server (base Calculator) pour l'espace de travail : mssql://utilisateur:motdepasse@serveur/Calculator?instanceName=…
    // Vide = SQLite (DATABASE_FILE), pour le développement et les tests.
    databaseUrl: env.DATABASE_URL ?? '',
    // dev : utilisateur fixe (poste de développement).
    // header : identité transmise par le proxy d'authentification (SSO) dans l'en-tête AUTH_HEADER.
    // entra : connexion Microsoft (ENTRA_*), session dans un cookie signé.
    authMode,
    authHeader: (env.AUTH_HEADER ?? 'x-remote-user').toLowerCase(),
    devUser: env.DEV_USER ?? 'dev@sottas.local',
    // Page de connexion du proxy SSO (mode header). {return_to} est remplacé par l'adresse de retour.
    loginUrl: env.LOGIN_URL ?? '',
    logLevel: env.LOG_LEVEL ?? 'info',
    // entra : connexion Microsoft (voir ENTRA_* ci-dessus).
    entra,
    publicUrl,
    sessionSecret,
    sessionHours: Number(env.SESSION_HOURS ?? 12),
    // Projets de l'accueil, données des outils et réglages enregistrés dans la base.
    // Actif par défaut avec une vraie identification ; en mode dev seulement avec HUB_SYNC=1
    // (sinon tous les postes partageraient le même compte DEV_USER).
    hubSync: env.HUB_SYNC ? env.HUB_SYNC === '1' : authMode !== 'dev',
    // E-mails (rappels, notifications) : serveur SMTP. Sans MAIL_SMTP_HOST, les notifications restent dans le site.
    mail: {
      host: env.MAIL_SMTP_HOST ?? '',
      port: Number(env.MAIL_SMTP_PORT ?? 587),
      secure: env.MAIL_SMTP_SECURE === '1',
      user: env.MAIL_SMTP_USER ?? '',
      password: env.MAIL_SMTP_PASSWORD ?? '',
      from: env.MAIL_FROM ?? 'Calculator Sottas <calculator@sottas.ch>',
      insecureTls: env.MAIL_SMTP_INSECURE_TLS === '1',
    },
    // M-Files (https://mfiles.sottas.ch) : lien des projets, équipe projet, enregistrement des rapports.
    // Sans MFILES_VAULT_GUID / MFILES_USER / MFILES_PASSWORD : fonctions M-Files masquées.
    mfiles: {
      url: env.MFILES_URL ?? 'https://mfiles.sottas.ch',
      vaultGuid: env.MFILES_VAULT_GUID ?? '',
      user: env.MFILES_USER ?? '',
      password: env.MFILES_PASSWORD ?? '',
      projectType: Number(env.MFILES_PROJECT_TYPE) || 0,
      affaireProp: Number(env.MFILES_PD_AFFAIRE) || 1162,
      projectProp: Number(env.MFILES_PD_PROJECT) || 0,
      dateProp: Number(env.MFILES_PD_DATE) || 1236,
      defaultClass: Number(env.MFILES_DEFAULT_CLASS) || 67,
      peopleList: Number(env.MFILES_PEOPLE_LIST) || 0,
      teamProps: {chefs: Number(env.MFILES_PD_CHEFS) || 0, assistants: Number(env.MFILES_PD_ASSISTANTS) || 0,
        techniciens: Number(env.MFILES_PD_TECHNICIENS) || 0, responsablesBT: Number(env.MFILES_PD_RESPONSABLES_BT) || 0,
        vente: Number(env.MFILES_PD_VENTE) || 0, directeurs: Number(env.MFILES_PD_DIRECTEUR) || 0},
    },
    // Rappels d'échéance : toutes les N minutes (0 = désactivé).
    reminderMinutes: Number(env.REMINDER_MINUTES ?? 15),
    // Adresses publiques du site (séparées par des virgules) acceptées pour les écritures, quand le routeur
    // placé devant l'API ne transmet pas le nom du site (Host: 127.0.0.1:8080). Ex. https://calculator.sottas.ch
    publicOrigins: (env.PUBLIC_ORIGINS ?? '').split(',').map(v => v.trim().replace(/\/+$/, '').toLowerCase()).filter(Boolean),
    // Assistant « Arès – Normes » : pipeline Arès (Open WebUI Pipelines). Vide = assistant désactivé.
    aresPipelinesUrl: env.ARES_PIPELINES_URL ?? '',
    aresPipelinesKey: env.ARES_PIPELINES_KEY ?? '',
    aresModel: env.ARES_NORMES_MODEL ?? 'ares.NORMES',
    // Modèles d'Arès à ne pas proposer dans le site (identifiants ou noms, séparés par des virgules ; * = n'importe quels caractères).
    aresHiddenModels: (env.ARES_HIDDEN_MODELS ?? 'pipelineGLPI-IT').split(',').map(v => v.trim()).filter(Boolean),
    // E-mails ou domaines (« @sottas.ch ») autorisés, séparés par des virgules ; vide = tout utilisateur identifié.
    normesUsers: (env.NORMES_USERS ?? '').split(',').map(v => v.trim().toLowerCase()).filter(Boolean),
    // Questions par utilisateur et par 10 minutes (appels payants).
    normesRateLimit: Number(env.NORMES_RATE_LIMIT ?? 30),
    // API de calcul (/api/calc) : clé de service pour Arès (« Authorization: Bearer … »). Vide = navigateur seulement.
    calcApiKey: env.CALC_API_KEY ?? '',
  };
}
