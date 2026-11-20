// Point d'entrée : npm start (ou npm run dev).
import fs from 'node:fs';
import {loadConfig} from './config.mjs';
import {buildApp} from './app.mjs';

const envFile = new URL('../.env', import.meta.url);
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();
const app = await buildApp(config);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.close().then(() => process.exit(0)));
await app.listen({host: config.host, port: config.port});
app.log.info(`Calculator : http://${config.host}:${config.port}/ (authentification : ${config.authMode})`);
