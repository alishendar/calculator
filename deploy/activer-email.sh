#!/usr/bin/env bash
# Active l'envoi d'e-mails par smtp.sottas.ch:587 : test d'abord, puis écriture dans le .env et redémarrage.
# Usage : bash deploy/activer-email.sh destinataire-du-test@sottas.ch ["Calculator Sottas <expediteur@sottas.ch>"]
# Si le serveur SMTP demande un compte : MAIL_SMTP_USER=… MAIL_SMTP_PASSWORD=… bash deploy/activer-email.sh …
# Certificat interne (auto-signé) de smtp.sottas.ch : accepté par défaut (MAIL_SMTP_INSECURE_TLS=0 pour l'exiger valide).
set -euo pipefail
TO="${1:?Adresse de test manquante}"
FROM="${2:-Calculator Sottas <calculator@sottas.ch>}"
APP=/opt/calculator-v2/app
ENV=$APP/backend/.env
NODE=/home/administrator/.nvm/versions/node/v22.23.4/bin/node
export MAIL_SMTP_HOST=smtp.sottas.ch MAIL_SMTP_PORT=587 MAIL_FROM="$FROM" MAIL_SMTP_INSECURE_TLS="${MAIL_SMTP_INSECURE_TLS:-1}"
cd "$APP/backend"
echo "Test d'envoi vers $TO (expéditeur : $FROM)…"
"$NODE" --disable-warning=ExperimentalWarning scripts/test-email.mjs "$TO"
cp "$ENV" "$ENV.avant-email-$(date +%Y%m%d-%H%M%S)"
TMP=$(mktemp)
grep -vE '^(MAIL_SMTP_HOST|MAIL_SMTP_PORT|MAIL_FROM|MAIL_SMTP_USER|MAIL_SMTP_PASSWORD|MAIL_SMTP_INSECURE_TLS)=' "$ENV" > "$TMP" || true
{
  cat "$TMP"
  echo "MAIL_SMTP_HOST=smtp.sottas.ch"
  echo "MAIL_SMTP_PORT=587"
  echo "MAIL_FROM=$FROM"
  echo "MAIL_SMTP_INSECURE_TLS=$MAIL_SMTP_INSECURE_TLS"
  [ -n "${MAIL_SMTP_USER:-}" ] && echo "MAIL_SMTP_USER=$MAIL_SMTP_USER"
  [ -n "${MAIL_SMTP_PASSWORD:-}" ] && echo "MAIL_SMTP_PASSWORD=$MAIL_SMTP_PASSWORD"
  true
} > "$ENV"
rm -f "$TMP"
chmod 600 "$ENV"
chown administrator: "$ENV" 2>/dev/null || sudo chown administrator: "$ENV"
sudo systemctl restart calculator-v2
sleep 3
curl -sf http://127.0.0.1:8080/api/health && echo && echo "OK : e-mails activés. Chacun choisit ses e-mails dans la cloche → Réglages des e-mails."
