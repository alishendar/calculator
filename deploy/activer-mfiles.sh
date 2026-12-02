#!/usr/bin/env bash
# Relie le site à M-Files : demande le GUID du coffre, le compte et le mot de passe (non affiché),
# teste la connexion et la recherche d'un projet, puis écrit le .env et redémarre.
# Usage : bash deploy/activer-mfiles.sh [numéro de projet pour le test, ex. 11397]
set -euo pipefail
APP=/opt/calculator-v2/app
ENV=$APP/backend/.env
NODE=/home/administrator/.nvm/versions/node/v22.23.4/bin/node
read -rp "GUID du coffre M-Files (ex. {12345678-…}) : " MFILES_VAULT_GUID
read -rp "Compte M-Files (ex. SOTTAS\\svc-calculator ou svc-calculator) : " MFILES_USER
read -rsp "Mot de passe : " MFILES_PASSWORD; echo
export MFILES_URL="${MFILES_URL:-https://mfiles.sottas.ch}" MFILES_VAULT_GUID MFILES_USER MFILES_PASSWORD
cd "$APP/backend"
"$NODE" --disable-warning=ExperimentalWarning scripts/mfiles-decouvrir.mjs "${1:-}"
read -rp "Tout est correct ? Écrire dans le .env et redémarrer (o/N) : " OK
[ "$OK" = "o" ] || { echo "Rien n'a été écrit."; exit 0; }
cp "$ENV" "$ENV.avant-mfiles-$(date +%Y%m%d-%H%M%S)"
TMP=$(mktemp)
grep -vE '^(MFILES_URL|MFILES_VAULT_GUID|MFILES_USER|MFILES_PASSWORD)=' "$ENV" > "$TMP" || true
{ cat "$TMP"; echo "MFILES_URL=$MFILES_URL"; echo "MFILES_VAULT_GUID=$MFILES_VAULT_GUID"; echo "MFILES_USER=$MFILES_USER"; echo "MFILES_PASSWORD=$MFILES_PASSWORD"; } > "$ENV"
rm -f "$TMP"; chmod 600 "$ENV"
sudo systemctl restart calculator-v2
sleep 3
curl -sf http://127.0.0.1:8080/api/health && echo && echo "OK : M-Files relié. Ouvre la fiche d'un projet → « Projet M-Files »."
