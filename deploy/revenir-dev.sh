#!/usr/bin/env bash
# Retour arrière : remet le .env d'avant activer-connexion.sh (mode dev) et redémarre.
set -euo pipefail
ENV=/opt/calculator-v2/app/backend/.env
LAST=$(ls -1t "$ENV".avant-connexion-* 2>/dev/null | head -1)
[ -n "$LAST" ] || { echo "Aucune copie $ENV.avant-connexion-* trouvée."; exit 1; }
sudo cp "$LAST" "$ENV"
sudo systemctl restart calculator-v2
sleep 3
curl -s http://127.0.0.1:8080/api/health; echo
echo "Remis : $LAST"
