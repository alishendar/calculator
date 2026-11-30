#!/usr/bin/env bash
# Active la connexion Microsoft (inscription Entra existante) et le stockage SQL Server (base Calculator).
# Garde une copie du .env actuel ; retour arrière : bash deploy/revenir-dev.sh
# Usage (sur sotexpress01) : bash /opt/calculator-v2/app/deploy/activer-connexion.sh
set -euo pipefail
ENV=/opt/calculator-v2/app/backend/.env
OLD=$(sudo grep -m1 '^DATABASE_URL=' /etc/calculator/calculator.env | cut -d= -f2-)
[ -n "$OLD" ] || { echo "DATABASE_URL introuvable dans /etc/calculator/calculator.env"; exit 1; }
OLD="${OLD/@SOTDATA01\//@sotdata01.sottas.ch/}"
BACKUP="$ENV.avant-connexion-$(date +%Y%m%d-%H%M%S)"
sudo cp "$ENV" "$BACKUP"
echo "Copie de l'ancien .env : $BACKUP"
TMP=$(mktemp)
sudo grep -vE '^(AUTH_MODE|DEV_USER|ENTRA_TENANT_ID|ENTRA_CLIENT_ID|ENTRA_PORTAL_CLIENT_ID|PUBLIC_URL|SESSION_SECRET|DATABASE_URL)=' "$ENV" > "$TMP" || true
{
  cat "$TMP"
  echo "AUTH_MODE=entra"
  echo "ENTRA_TENANT_ID=d5cd0993-a4b8-4b29-8d76-f5492baa55ce"
  echo "ENTRA_CLIENT_ID=13e2558c-1977-4e85-a184-29ade29d3bcf"
  echo "PUBLIC_URL=https://calculator.sottas.ch"
  echo "SESSION_SECRET=$(openssl rand -hex 32)"
  echo "DATABASE_URL=$OLD"
} | sudo tee "$ENV" > /dev/null
rm -f "$TMP"
sudo chown administrator: "$ENV"
sudo chmod 600 "$ENV"
sudo systemctl restart calculator-v2
sleep 4
if systemctl is-active --quiet calculator-v2 && curl -sf http://127.0.0.1:8080/api/health; then
  echo
  echo "OK : service démarré. Ouvre https://calculator.sottas.ch (connexion Microsoft)."
else
  echo "Le service ne démarre pas. Dernières lignes du journal :"
  sudo journalctl -u calculator-v2 -n 30 --no-pager
  echo "Retour arrière : bash $(dirname "$0")/revenir-dev.sh"
  exit 1
fi
