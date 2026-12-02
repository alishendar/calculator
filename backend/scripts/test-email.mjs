// Envoie un e-mail de test avec les réglages MAIL_* du .env (ou de l'environnement).
// Usage : node scripts/test-email.mjs destinataire@sottas.ch
import fs from 'node:fs';
import {loadConfig} from '../src/config.mjs';
import {createMailer} from '../src/mailer.mjs';

const envFile = new URL('../.env', import.meta.url);
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
const to = process.argv[2];
if (!to) { console.error('Usage : node scripts/test-email.mjs destinataire@sottas.ch'); process.exit(2); }
const config = loadConfig();
const mailer = await createMailer(config, {info() {}});
if (!mailer.enabled) { console.error('MAIL_SMTP_HOST n’est pas réglé.'); process.exit(1); }
try {
  const info = await mailer.send({to, subject: 'Calculator : e-mail de test', text: 'Si tu lis ce message, les rappels et notifications par e-mail fonctionnent.\n\n— Calculator Sottas'});
  console.log('Envoyé :', info.response ?? info.messageId);
} catch (e) {
  console.error('Échec :', e.message);
  if (/auth/i.test(e.message)) console.error('→ Le serveur demande un compte : régler MAIL_SMTP_USER et MAIL_SMTP_PASSWORD.');
  if (/certificate|self.signed/i.test(e.message)) console.error('→ Certificat interne : essayer MAIL_SMTP_INSECURE_TLS=1.');
  if (/sender|from|relay/i.test(e.message)) console.error('→ Adresse d’expéditeur refusée : changer MAIL_FROM (ex. ta propre adresse).');
  process.exit(1);
}
