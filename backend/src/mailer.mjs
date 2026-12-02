// Envoi d'e-mails (rappels et notifications). Désactivé tant que MAIL_SMTP_HOST n'est pas réglé :
// les notifications restent alors dans le site (cloche).
export async function createMailer(config, log = console) {
  const m = config.mail ?? {};
  if (!m.host) return {enabled: false, async send() { throw Error('envoi d’e-mails non configuré'); }};
  const nodemailer = (await import('nodemailer')).default;
  const transport = nodemailer.createTransport({
    host: m.host, port: m.port, secure: m.secure,
    ...(m.user ? {auth: {user: m.user, pass: m.password}} : {}),
    tls: {rejectUnauthorized: !m.insecureTls},
  });
  log.info?.(`E-mails : ${m.host}:${m.port}, expéditeur ${m.from}`);
  return {
    enabled: true,
    send: ({to, subject, text}) => transport.sendMail({from: m.from, to, subject, text}),
  };
}
