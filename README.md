# Calculator — Sottas

Outils de calcul pour la construction métallique et les façades (normes SIA) réunis dans un seul site :
charges SIA 261, atelier poutres, façade ventilée (Trame), atelier profilés et DXF, sections, châssis,
assemblages, transport et levage, index des normes.

## Organisation

```
frontend/   l'application dans le navigateur (HTML, CSS, JavaScript, sans build)
  index.html          hub : projets, navigation entre les outils
  atelier/            charges SIA 261 (vent, neige, séisme, façade)
  atelier-poutres/    statique d'une poutre (SIA 263)
  facade-ventilee/    Trame · sous-construction de façade ventilée
  profile-studio/     atelier profilés (DXF, statique)
  profile-dxf/        lecture DXF et géométrie (partagé avec profile-studio)
  sections/           catalogue, géométrie et matières (partagés par plusieurs outils)
  chassis-plans/ normes-index/ transport-levage/   données et outils associés
  vendor/             bibliothèques tierces (pdf.js, Paged.js)
backend/    l'API Node.js (Fastify) qui sert aussi le frontend
  src/app.mjs         serveur, en-têtes, erreurs
  src/auth.mjs        identification (dev ou proxy SSO)
  src/db.mjs          base SQLite et migrations
  src/routes/         API des projets par outil
  test/               tests de l'API
scripts/    contrôles (check-frontend.mjs)
tests/e2e/  tests dans Chromium (pages, projets)
```

Les calculs restent dans le navigateur : ils sont instantanés et fonctionnent sans réseau. Le backend s'occupe
de ce qui doit être partagé ou conservé : l'identité de l'utilisateur et ses projets enregistrés.

## Démarrer sur le poste

Prérequis : Node.js 22.12 ou plus récent.

```bash
npm install
npm run dev          # http://127.0.0.1:3000
```

Sans fichier `backend/.env`, l'API tourne en mode `dev` (utilisateur fixe) avec la base `backend/data/calculator.db`.
Les réglages possibles sont dans [`backend/.env.example`](backend/.env.example).

Le frontend peut toujours s'ouvrir seul (hébergement statique) : seuls l'enregistrement des projets sur le serveur
est alors indisponible, le reste fonctionne avec le stockage du navigateur comme avant.

## API

| Route | Rôle |
|---|---|
| `GET /api/health` | état du service |
| `GET /api/me` | utilisateur connecté |
| `/api/charges/projects` | projets de l'Atelier charge SIA 261 (`GET` liste ou `?id=`, `POST` enregistre, `DELETE ?id=`) |
| `/api/facade/projects` | projets de Trame (`GET`, `POST`, `GET/PUT/DELETE /:id`, révision obligatoire contre les écrasements) |
| `GET /auth/login?return_to=…` | renvoie vers la connexion (mode `header`) puis vers la page d'origine |

Chaque utilisateur ne voit que ses projets. Les écritures venant d'un autre site sont refusées.

## Tests

| Commande | Contrôle |
|---|---|
| `npm test` | API (base en mémoire) et frontend : syntaxe de chaque script, chaque import et fichier référencé existe |
| `npm run test:e2e` | dans Chromium, backend lancé : chaque page et chaque route du hub sans erreur, puis enregistrement, révision, rechargement et suppression de projets depuis les interfaces (`npx playwright install chromium` une fois) |

## Mise en production

Procédure complète pour le serveur Sottas (mise à jour, retour arrière, dépannage) : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md).

1. `npm ci --omit=dev`, puis `backend/.env` avec `AUTH_MODE=header`, `HOST=127.0.0.1` et le nom de l'en-tête
   transmis par le proxy SSO (`AUTH_HEADER`).
2. Lancer `npm start` comme service (systemd), derrière le proxy HTTPS qui authentifie les utilisateurs.
3. Sauvegarder `backend/data/` (fichier SQLite).

En mode `header`, l'API fait confiance à l'en-tête d'identité : elle ne doit être joignable que par le proxy.
