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
| Connexion Microsoft | `backend/src/auth.mjs` : `/auth/login`, `/auth/callback`, `/auth/logout` |
| Stockage | `backend/src/hub-store/mssql.mjs` (SQL Server) · `backend/src/hub-store/sqlite.mjs` (développement) |
| Tables SQL Server | `T_User`, `T_Project` (+ `HubId`, `HubData`, `DeletedAt`), `T_ProjectMember` (owner/editor/viewer), `T_ProjectData`, `T_UserData`, `T_AuditEvent` ; vue `V_HubProject`. Migration `backend/migrations/mssql/0002_hub.sql`, appliquée au démarrage |
| Tests | `npm test` (API) · `npm run test:e2e:hub` (Chromium, 3 utilisateurs) |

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

## Activation

La synchronisation est **désactivée en `AUTH_MODE=dev`** (aujourd'hui sur le serveur) : tous les postes partageraient le compte `DEV_USER`. La mise à jour peut donc être déployée sans rien changer pour les utilisateurs. Elle s'active avec la connexion Microsoft.

## Demande à l'IT (inscription d'application Entra)

> Bonjour,
>
> Pour l'outil interne Calculator (https://calculator.sottas.ch), nous avons besoin d'une inscription d'application dans Entra ID :
>
> - Nom : **Calculator**
> - Types de comptes : **comptes de cet annuaire uniquement** (locataire unique)
> - Plateforme : **Web**, URI de redirection : `https://calculator.sottas.ch/auth/callback`
> - URL de déconnexion frontale : `https://calculator.sottas.ch/`
> - **Secret client** (validité 24 mois), à me transmettre par un canal sûr
> - Autorisations déléguées Microsoft Graph : `openid`, `profile`, `email` (et `User.Read` par défaut), avec consentement administrateur
> - Optionnel : « Affectation requise » avec le groupe des personnes autorisées
>
> Merci de me renvoyer l'**ID de l'annuaire (tenant)**, l'**ID d'application (client)** et le **secret**.
> Le serveur `sotexpress01` doit aussi pouvoir joindre `https://login.microsoftonline.com` (port 443).

## Mise en service sur le serveur

Quand l'IT a répondu, dans `/opt/calculator-v2/app/backend/.env` :

```bash
AUTH_MODE=entra
ENTRA_TENANT_ID=<ID annuaire>
ENTRA_CLIENT_ID=<ID application>
ENTRA_CLIENT_SECRET=<secret>
PUBLIC_URL=https://calculator.sottas.ch
SESSION_SECRET=<résultat de : openssl rand -hex 32>
```

Supprimer la ligne `DEV_USER`, puis `sudo systemctl restart calculator-v2`. Contrôle : ouvrir le site, se connecter, vérifier le nom en haut à droite et l'état « Enregistré ».

Retour arrière : remettre `AUTH_MODE=dev` et redémarrer (les données restent dans la base).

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
