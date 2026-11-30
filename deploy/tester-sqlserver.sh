#!/usr/bin/env bash
# Teste le stockage SQL Server sur la base Calculator_Test, sans rien changer au service.
# Le mot de passe est repris de l'ancienne configuration (/etc/calculator/calculator.env), sans être affiché.
# Usage (sur sotexpress01) : bash /opt/calculator-v2/app/deploy/tester-sqlserver.sh
set -euo pipefail
cd "$(dirname "$0")/../backend"
NODE=/home/administrator/.nvm/versions/node/v22.23.4/bin/node
OLD=$(sudo grep -m1 '^DATABASE_URL=' /etc/calculator/calculator.env | cut -d= -f2-)
[ -n "$OLD" ] || { echo "DATABASE_URL introuvable dans /etc/calculator/calculator.env"; exit 1; }
OLD="${OLD/@SOTDATA01\//@sotdata01.sottas.ch/}"   # Linux ne résout que le nom complet
TEST="${OLD/\/Calculator\?/\/Calculator_Test?}"
[ "$TEST" != "$OLD" ] || { echo "Adresse inattendue : « /Calculator? » absent de DATABASE_URL."; exit 1; }
echo "Tests sur Calculator_Test…"
TEST_DATABASE_URL="$TEST" "$NODE" --disable-warning=ExperimentalWarning --test test/hub.test.mjs 2>&1 | tail -40
