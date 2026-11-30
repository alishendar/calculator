# Comptes, enregistrement sur le serveur et partage (phase 1)

## Ce qui change

- **La base SQL Server `Calculator` (SOTDATA01\outsystems) est la référence.** Projets de l'accueil, membres, données des outils (Atelier poutres, assemblages, tôles…) et réglages de chaque personne y sont enregistrés. Sans `DATABASE_URL`, SQLite prend le relais (développement, tests).
- Le navigateur n'en garde qu'une **copie de travail** : les pages et les outils continuent de lire et d'écrire `localStorage` comme avant. `frontend/hub-sync.js` remplit cette copie depuis la base à chaque ouverture et envoie chaque modification au serveur un quart de seconde après. Si le serveur ne répond pas, un bandeau rouge le dit après 5 s, et le navigateur demande confirmation avant de fermer la page.
- Pourquoi une copie dans le navigateur : les outils (plus de 100 endroits du code) lisent leurs données directement et sans attendre dans `localStorage`. Les réécrire tous pour interroger le serveur prendrait des semaines ; la copie de travail garde ces outils intacts. Effacer le navigateur ne perd rien : tout est rechargé depuis la base.
- **Import automatique** : à la première ouverture après la mise en service, les projets déjà présents dans le navigateur sont envoyés au compte de la personne.
- **Partage** : bouton « Partager » dans l'en-tête, pour le projet actif. Le propriétaire ajoute un collègue comme **éditeur** (modifie) ou **lecteur** (consulte). Seul le propriétaire partage et supprime.
- **Conflit** : si un collègue a modifié la même donnée entre-temps, sa version est gardée ; la nôtre est mise de côté sur le serveur (réglage `#conflit:…`) et un bandeau propose de recharger.
- **Hors ligne** : les modifications restent dans le navigateur et partent à la prochaine ouverture.
- Un autre compte sur le même navigateur ne voit pas la copie du précédent (elle est effacée).

| Élément | Où |
|---|---|
| Synchronisation (navigateur) | `frontend/hub-sync.js`, chargé avant le script principal de `index.html` |
| API | `backend/src/routes/hub.mjs` : `GET /api/hub`, `POST /api/hub/sync`, `/api/hub/projects/:id/members`, `/api/hub/users` |
| Connexion Microsoft | `backend/src/auth.mjs` : `/auth/login`, `/auth/session` (SPA), `/auth/callback` (Web), `/auth/logout` |
| Stockage | `backend/src/hub-store/mssql.mjs` (SQL Server) · `backend/src/hub-store/sqlite.mjs` (développement) |
| Tables SQL Server | `T_User`, `T_Project` (+ `HubId`, `HubData`, `DeletedAt`), `T_ProjectMember` (owner/editor/viewer), `T_ProjectData`, `T_UserData`, `T_AuditEvent` ; vue `V_HubProject`. Migration `backend/migrations/mssql/0002_hub.sql`, appliquée au démarrage |
| Tests | `npm test` (API, + SQL Server avec `TEST_DATABASE_URL`) · `npm run test:e2e:hub` (Chromium, 3 utilisateurs) · `npm run test:e2e:entra` (Chromium, faux Microsoft) |

Une clé du navigateur est rattachée à un projet quand elle contient l'identifiant du projet (ex. `atelier-poutres-v2:<projet>:<élément>`) : elle est alors partagée avec les membres. Les autres clés sont personnelles.

## Base SQL Server

Dans `/opt/calculator-v2/app/backend/.env` :

```bash
DATABASE_URL=mssql://calculator_app:<mot de passe encodé>@sotdata01.sottas.ch/Calculator?instanceName=outsystems&trustServerCertificate=true
```

Au démarrage, le serveur crée ce qui manque (`0002_hub`) et le note dans `T_SchemaVersion`. Le compte `calculator_app` doit pouvoir modifier le schéma (comme pour l'ancienne plateforme) ; sinon exécuter `backend/migrations/mssql/0002_hub.sql` une fois dans SSMS.

Contrôle d'abord sur la base de test, sur le serveur :

```bash
cd /opt/calculator-v2/app/backend
TEST_DATABASE_URL='mssql://calculator_app:<mot de passe encodé>@sotdata01.sottas.ch/Calculator_Test?instanceName=outsystems&trustServerCertificate=true' \
  /home/administrator/.nvm/versions/node/v22.23.4/bin/node --disable-warning=ExperimentalWarning --test test/hub.test.mjs
```

La suite « SQL Server » doit passer (les identifiants de test portent un suffixe propre à chaque passage).

Dans SSMS : `SELECT * FROM dbo.V_HubProject` liste les projets du site, leur propriétaire, le nombre de membres et de données.

## Connexion Microsoft

**Aucune demande à l'IT** : l'inscription Entra créée pour l'ancienne plateforme sert telle quelle.

| Valeur | |
|---|---|
| Annuaire (tenant) | `d5cd0993-a4b8-4b29-8d76-f5492baa55ce` |
| Application (client) | `13e2558c-1977-4e85-a184-29ade29d3bcf` (une seule inscription, API et portail) |
| Type | application monopage (SPA), redirection `https://calculator.sottas.ch/`, pas de secret |

Déroulement : sans session, `hub-sync.js` envoie vers `/auth/login`, qui prépare le PKCE dans le navigateur et part chez Microsoft. Microsoft revient sur `https://calculator.sottas.ch/?code=…` ; `hub-sync.js` échange le code contre un jeton d'identité et l'envoie à `POST /auth/session`. Le serveur vérifie la signature avec les clés publiques Microsoft (`…/discovery/v2.0/keys`), l'annuaire, l'application, le nonce et l'expiration, puis pose le cookie de session (12 h). Les personnes déjà présentes dans `T_User` sont reconnues par leur identifiant Entra (`oid`).

Le serveur doit joindre `https://login.microsoftonline.com` (déjà le cas pour l'ancienne plateforme).

## Mise en service sur le serveur

Avec les scripts (après avoir déployé la version) :

```bash
bash /opt/calculator-v2/app/deploy/tester-sqlserver.sh     # tests sur Calculator_Test, rien ne change
bash /opt/calculator-v2/app/deploy/activer-connexion.sh    # .env : entra + SQL Server, redémarrage, contrôle
bash /opt/calculator-v2/app/deploy/revenir-dev.sh          # retour arrière
```

Les scripts reprennent `DATABASE_URL` (et le mot de passe) dans `/etc/calculator/calculator.env`, sans l'afficher. À la main :

Dans `/opt/calculator-v2/app/backend/.env`, remplacer `AUTH_MODE=dev` et `DEV_USER=…` par :

```bash
AUTH_MODE=entra
ENTRA_TENANT_ID=d5cd0993-a4b8-4b29-8d76-f5492baa55ce
ENTRA_CLIENT_ID=13e2558c-1977-4e85-a184-29ade29d3bcf
PUBLIC_URL=https://calculator.sottas.ch
PUBLIC_ORIGINS=https://calculator.sottas.ch
SESSION_SECRET=<résultat de : openssl rand -hex 32>
DATABASE_URL=mssql://calculator_app:<mot de passe encodé>@sotdata01.sottas.ch/Calculator?instanceName=outsystems&trustServerCertificate=true
```

Puis `sudo systemctl restart calculator-v2`. Contrôle : ouvrir le site, se connecter avec Microsoft, vérifier le nom en haut à droite et l'état « Enregistré » ; dans SSMS, `SELECT * FROM dbo.V_HubProject`.

Retour arrière : remettre `AUTH_MODE=dev` et redémarrer (les données restent dans la base).

Variante : inscription « Web » avec secret (`ENTRA_CLIENT_SECRET`), redirection `<PUBLIC_URL>/auth/callback` ; le serveur échange alors le code lui-même.

## Sauvegarde de la base

```bash
cd /opt/calculator-v2/app/backend && /home/administrator/.nvm/versions/node/v22.23.4/bin/node --disable-warning=ExperimentalWarning scripts/backup.mjs
```

Copie cohérente sans arrêter le service, dans `/var/lib/calculator-v2/sauvegardes/` ; les 30 dernières sont gardées. Chaque nuit (`crontab -e` de `administrator`) :

```
17 2 * * * cd /opt/calculator-v2/app/backend && /home/administrator/.nvm/versions/node/v22.23.4/bin/node --disable-warning=ExperimentalWarning scripts/backup.mjs >> /var/lib/calculator-v2/sauvegarde.log 2>&1
```

## Limites connues

- Le navigateur garde environ 5 Mo par site : avec beaucoup de projets partagés contenant des images, la copie de travail peut se remplir.
- Une page déjà ouverte n'affiche pas d'elle-même les changements d'un collègue : un bandeau propose de recharger (vérification toutes les 2 minutes).
- Un lecteur peut taper dans les champs ; ses changements sont refusés et la valeur du serveur est rétablie.
