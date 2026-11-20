// Configuration lue dans les variables d'environnement (voir backend/.env.example).
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');

export function loadConfig(env = process.env) {
  const authMode = env.AUTH_MODE ?? 'dev';
  if (!['dev', 'header'].includes(authMode)) throw Error(`AUTH_MODE invalide : « ${authMode} » (dev ou header).`);
  return {
    host: env.HOST ?? '127.0.0.1',
    port: Number(env.PORT ?? 3000),
    frontendDir: path.resolve(backendDir, env.FRONTEND_DIR ?? '../frontend'),
    // Fichier SQLite ; « :memory: » pour les tests.
    database: env.DATABASE_FILE === ':memory:' ? ':memory:' : path.resolve(backendDir, env.DATABASE_FILE ?? 'data/calculator.db'),
    // dev : utilisateur fixe (poste de développement).
    // header : identité transmise par le proxy d'authentification (SSO) dans l'en-tête AUTH_HEADER.
    authMode,
    authHeader: (env.AUTH_HEADER ?? 'x-remote-user').toLowerCase(),
    devUser: env.DEV_USER ?? 'dev@sottas.local',
    // Page de connexion du proxy SSO (mode header). {return_to} est remplacé par l'adresse de retour.
    loginUrl: env.LOGIN_URL ?? '',
    logLevel: env.LOG_LEVEL ?? 'info',
  };
}
