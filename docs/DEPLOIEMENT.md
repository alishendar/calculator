# Déployer sur le serveur Sottas

Comment mettre une nouvelle version de Calculator en ligne sur **https://calculator.sottas.ch/** (réseau interne).

## Le serveur en bref

| Élément | Valeur |
|---|---|
| Machine | `sotexpress01.sottas.ch` (Ubuntu 22.04), compte `administrator` |
| Code | `/opt/calculator-v2/app` |
| Configuration | `/opt/calculator-v2/app/backend/.env` (jamais écrasée par une mise à jour) |
| Base de données | `/var/lib/calculator-v2/calculator.db` (SQLite) |
| Service | `calculator-v2` (systemd), port **8080** |
| Node | `/home/administrator/.nvm/versions/node/v22.23.4/bin/node` (nvm, Node 22) |
| Routage | `fqdn-router` (port 443) envoie `calculator.sottas.ch` vers `127.0.0.1:8080` |
| Ancienne plateforme | service `calculator-api`, arrêté et désactivé (sert au retour arrière) |

## Mettre à jour (cas habituel)

> **Coller un bloc à la fois.** Ne jamais coller `ssh` et les commandes du serveur dans le même bloc :
> PowerShell ouvre la session et les lignes suivantes ne partent pas sur le serveur.

### 1. Sur le poste (PowerShell)

Seul ce qui est **commité** part sur le serveur (`git archive` ignore les modifications en cours).

```powershell
cd C:\Calculator
git status                       # rien d'important en attente ?
npm test                         # doit être vert
git archive --format=tar.gz -o calculator.tar.gz HEAD
scp calculator.tar.gz administrator@sotexpress01.sottas.ch:/tmp/
```

### 2. Se connecter au serveur

```powershell
ssh administrator@sotexpress01.sottas.ch
```

### 3. Sur le serveur : installer et redémarrer

```bash
cd /opt/calculator-v2/app
tar -xzf /tmp/calculator.tar.gz
nvm use 22
npm ci --omit=dev
```

```bash
sudo systemctl restart calculator-v2
sleep 5
curl -s http://127.0.0.1:8080/api/health
```

Réponse attendue : `{"status":"ok"}`. Ouvrir ensuite https://calculator.sottas.ch/ et faire **Ctrl+F5**.

Si `backend/.env.example` a reçu de nouvelles variables, les reporter dans `backend/.env` sur le serveur
(`nano /opt/calculator-v2/app/backend/.env`), puis redémarrer le service.

## En cas de problème

Voir les messages du service :

```bash
journalctl -u calculator-v2 -n 50 --no-pager
```

| Symptôme | Cause probable |
|---|---|
| `status=203/EXEC` | chemin de Node faux dans `/etc/systemd/system/calculator-v2.service` (`ExecStart`) |
| `curl` ne répond rien | service pas encore démarré (attendre) ou en échec (voir le journal) |
| `udo: command not found` | première lettre perdue au collage : recoller la ligne seule |
| `No such file or directory` sur `/opt/calculator-v2/app` | commandes lancées sur le poste au lieu du serveur |
| page ancienne dans le navigateur | cache : Ctrl+F5 |

**Revenir à la version précédente du code** : refaire le déploiement depuis le commit précédent
(`git archive … <commit>` au lieu de `HEAD`).

**Revenir à l'ancienne plateforme** (calculator-platform) :

```bash
sudo systemctl stop calculator-v2
sudo systemctl enable --now calculator-api
```

## Tester sans toucher au site en ligne

Lancer une copie sur le port 8081 et l'ouvrir par un tunnel :

```bash
# serveur : dans un autre dossier, avec PORT=8081 dans son backend/.env
cd /opt/calculator-test/app && npm start
```

```powershell
# poste : laisser la fenêtre ouverte, puis http://localhost:8081/
ssh -N -L 8081:127.0.0.1:8081 administrator@sotexpress01.sottas.ch
```

## Sauvegarde

Copier régulièrement `/var/lib/calculator-v2/` (base SQLite des projets enregistrés sur le serveur).
Les projets du hub restent dans le navigateur de chaque utilisateur : export JSON depuis l'interface.

## Première installation (déjà faite le 20.11.2026)

1. Dossiers : `sudo mkdir -p /opt/calculator-v2/app /var/lib/calculator-v2`, puis
   `sudo chown -R administrator:administrator /opt/calculator-v2 /var/lib/calculator-v2`.
2. Extraire l'archive et `npm ci --omit=dev` comme ci-dessus.
3. `backend/.env` :

   ```
   HOST=127.0.0.1
   PORT=8080
   DATABASE_FILE=/var/lib/calculator-v2/calculator.db
   AUTH_MODE=dev
   DEV_USER=sottas
   LOG_LEVEL=info
   ```

4. `/etc/systemd/system/calculator-v2.service` :

   ```ini
   [Unit]
   Description=Calculator v2 (frontend + backend)
   After=network.target

   [Service]
   User=administrator
   WorkingDirectory=/opt/calculator-v2/app/backend
   ExecStart=/home/administrator/.nvm/versions/node/v22.23.4/bin/node --disable-warning=ExperimentalWarning src/server.mjs
   Restart=on-failure
   RestartSec=5

   [Install]
   WantedBy=multi-user.target
   ```

5. `sudo systemctl daemon-reload && sudo systemctl enable --now calculator-v2`.

## Assistant Arès – Normes (depuis le 20.11.2026)

Page Normes et bulle « 💬 Normes » : le backend relaie les questions vers le pipeline Arès (`sottas-ia:9099`).
Sans ces lignes dans `backend/.env`, l'assistant est simplement masqué (la recherche locale reste).

```
ARES_PIPELINES_URL=http://sottas-ia:9099
ARES_PIPELINES_KEY=<PIPELINES_API_KEY de /opt/ares/compose/.env sur sottas-ia>
NORMES_USERS=
NORMES_RATE_LIMIT=200
PUBLIC_ORIGINS=https://calculator.sottas.ch
```

- `PUBLIC_ORIGINS` est **obligatoire** ici : `fqdn-router` transmet `Host: 127.0.0.1:8080`, et sans ce réglage
  toutes les écritures venant du navigateur sont refusées (`403 origin`) : questions Arès **et** enregistrement des projets.

- Avec `AUTH_MODE=dev`, tout le monde est l'utilisateur `DEV_USER` (`sottas`) : `NORMES_USERS` reste **vide**
  (sinon refus) et la limite de questions est partagée par tous, d'où `200` / 10 min.
  Dans le journal Arès, les questions apparaissent au nom `sottas`. Avec la connexion Entra, mettre `@sottas.ch`.
- Contrôle depuis le serveur : `curl -s -m 5 -o /dev/null -w "%{http_code}\n" http://sottas-ia:9099/v1/models` → `401` ou `200`
  (`000` = port bloqué entre `sotexpress01` et `sottas-ia`).
- Après redémarrage : `curl -s http://127.0.0.1:8080/api/normes/status` → `"enabled":true,"allowed":true`.

## À savoir

- `AUTH_MODE=dev` : pas de connexion, tous les utilisateurs partagent les projets enregistrés sur le serveur.
  Acceptable en interne ; ajouter la connexion Microsoft (Entra) avant toute ouverture sur Internet.
- Si Node est mis à jour avec nvm, corriger le chemin dans `ExecStart`, puis `sudo systemctl daemon-reload`.
