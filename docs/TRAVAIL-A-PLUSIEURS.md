# Travail à plusieurs : notifications, tâches, PV, double contrôle, chantier, Outlook, Arès

Demandes de Baptiste (mail du 26.11.2026) réalisées sans aide extérieure. Tout repose sur l'enregistrement
dans la base (docs/CONNEXION-PARTAGE.md) : rien de ceci n'est actif en `AUTH_MODE=dev`.

## Notifications (cloche) — demandes 5, 10, 12, 6

Le **serveur** compare chaque enregistrement à la version précédente (`backend/src/collab/notifier.mjs`) :

| Événement | Qui est prévenu | Accès donné automatiquement |
|---|---|---|
| Tâche dont le « Responsable » change (`administration.taches`) | le responsable | éditeur |
| PV : participant coché « Présent » (`administration['pv-seances']`) | chaque participant | lecteur |
| Double contrôle demandé (clé `sottas-double-review:…`) | la personne chargée du contrôle | éditeur |
| Double contrôle confirmé par le contrôleur | l'auteur de la demande | — |
| Échéance demain (tâche non terminée), vérifié toutes les 15 min | le responsable (ou le propriétaire si vide) | — |

- Une personne est reconnue par son adresse, ou par son nom complet dans n'importe quel ordre (« Baptiste Spicher » = « Spicher Baptiste »), sans accents ni majuscules. Les initiales seules (« BSP ») ne suffisent pas. Les champs proposent la liste des collègues (membres du projet + personnes déjà connectées).
- Pas de notification pour soi-même, ni à l'import d'un projet existant ; chaque notification n'est envoyée qu'une fois (clé de dédoublonnage).
- Cloche dans l'en-tête : non lues, clic = ouvre le projet et la page concernée, « Tout marquer comme lu ».
- Tables : `T_Notification` (SQL Server, migration `0003`), `notifications` (SQLite). API : `GET /api/notifications`, `POST /api/notifications/read`.

### E-mails

Chacun choisit dans la cloche → « Réglages des e-mails » : rappel 24 h avant l'échéance, et/ou un e-mail pour chaque notification (réglage personnel `sottas-notifications`). Envoi par `smtp.sottas.ch:587`, activé sur le serveur avec :

```bash
bash /opt/calculator-v2/app/deploy/activer-email.sh ton.adresse@sottas.ch "Calculator Sottas <adresse-expediteur@sottas.ch>"
```

Le script envoie d'abord un e-mail de test ; il n'écrit le `.env` que si l'envoi réussit. Variables : `MAIL_SMTP_HOST`, `MAIL_SMTP_PORT`, `MAIL_FROM`, et si besoin `MAIL_SMTP_USER`, `MAIL_SMTP_PASSWORD`, `MAIL_SMTP_INSECURE_TLS=1`.

## Double contrôle — demande 10

Le formulaire existant (« Demander un double contrôle ») enregistre aussi qui demande, l'objet du calcul et la page. Chez la personne désignée, le contrôle affiche « Double contrôle demandé à toi » et un bouton **Confirmer le double contrôle effectué** ; l'auteur est alors prévenu. Fichier : `frontend/report-workflow.mjs`.

## Téléphone et tablette — demande 2

- `frontend/mobile.css` : en-tête compact, boutons flottants réduits (Arès en icône, « Expliquer une commande » masqué sur écran tactile), champs en 16 px (pas de zoom iOS), grands boutons « Prendre une photo » / « Ajouter des photos ».
- Photos du contrôle de chantier enregistrées sur le serveur (`POST /api/files`, lues par les membres du projet seulement) au lieu du navigateur ; les anciennes photos sont transférées à l'ouverture de la visite. Tables `T_ProjectFile` (migration `0004`) / `project_files`.
- La dictée (reconnaissance vocale du navigateur) et la prise de photo existaient déjà.
- Hors du bureau : le site n'est joignable que sur le réseau interne (VPN sur le téléphone, ou publication Internet à décider).

## Tâche depuis Outlook — demande 4

Complément Outlook : bouton **Créer une tâche** sur un e-mail ouvert → Calculator s'ouvre avec la tâche « Traiter mail de XXX », échéance dans 3 jours, responsable = la personne qui clique ; elle choisit le projet et peut ajouter un commentaire.

- Fichiers : `frontend/outlook/manifest.xml`, `taskpane.html`, icônes. Page du site : `#tache-mail?de=…&email=…&objet=…&recu=…` (`frontend/hub-collab.js`).
- **Installer pour soi** : Outlook → *Obtenir des compléments* → *Mes compléments* → *Ajouter un complément personnalisé* → *À partir d'une URL* : `https://calculator.sottas.ch/outlook/manifest.xml`.
- **Pour toute l'entreprise** : un administrateur Microsoft 365 l'ajoute dans *Applications intégrées*.

## Outils de Florian — demande 14

`npm run maj:florian -- nouvelle-version.html` (aperçu), puis `… --appliquer`. Fusion à trois versions :
base = version de Florian sur laquelle l'outil FPI a été construit (dans `outil-original.html`), nouvelle version, outil FPI (`transport-levage/index.html`).

- Données (`CRANES`, `CATS`, `LIM`…) : reprises automatiquement ; pour les grues, grue par grue et champ par champ (les fiches techniques ajoutées par FPI restent). Ce que FPI a aussi modifié est signalé, jamais écrasé.
- Code (calculs, mise en page) changé par Florian : listé dans `transport-levage/maj-florian-rapport.txt`, à reporter à la main.
- Avec `--appliquer`, la nouvelle version devient la base pour la fois suivante.

## Arès : un modèle par dossier — demande 15

La fenêtre Arès (bulle et page Normes) propose la liste des modèles publiés par Arès (`GET /api/normes/models`, lue sur le serveur Pipelines). Par défaut : le modèle dont l'identifiant ou le nom contient le numéro d'affaire du projet ouvert (ex. `12000`), sinon Arès – Normes. Le choix fait à la main est retenu par projet. Le serveur refuse un modèle qui n'est pas dans la liste.

## M-Files — demandes 8, 9, 11

Repris de la bibliothèque .NET « Sottas.MFiles.ExternalLogic » (OutSystems) : `backend/src/mfiles/client.mjs`.

- **Nouveau projet** : la fenêtre propose « mes projets M-Files » (ceux où la personne connectée est dans l'équipe : fiche collaborateur trouvée par son nom) et une recherche ; un choix remplit le nom et le numéro et lie le projet créé. Un projet absent de M-Files se saisit comme avant.
- **Lien du projet** (fiche du projet → « Projet M-Files ») : recherche par numéro ou nom dans le type d'objet « Projets », puis équipe affichée (directeur, responsables, chefs de projet, assistants, techniciens), avec les initiales. Le lien est une donnée du projet (`sottas-mfiles:<projet>`), partagée avec les membres.
- **Initiales** : dans un projet lié, « BSP » dans le champ Responsable est reconnu (équipe M-Files → nom → compte du site).
- **Enregistrer dans M-Files** (bouton des rapports) : imprimer en PDF, choisir le fichier, la classe ; le document est créé avec >Affaire (1162), >Projets, Date (1236), Classe (100). Même rapport enregistré à nouveau = nouvelle version du même document (extraction, remplacement du fichier, archivage).
- **Chefs de projet prévenus** (notification « Nouveau rapport / Nouvelle version dans M-Files », lien vers le PDF).
- Le site n'a pas de générateur de PDF : le PDF vient de l'impression du navigateur. Un PDF généré par le serveur demanderait Chromium sur sotexpress01.

Mise en service : `bash deploy/activer-mfiles.sh 11397` (demande le GUID du coffre, le compte et le mot de passe ; teste avec `scripts/mfiles-decouvrir.mjs` avant d'écrire le `.env`).

## Tests

`npm test` (serveur, + SQL Server avec `TEST_DATABASE_URL`) · `node --test tests/*.test.mjs` · `npm run test:e2e:collab` · `npm run test:e2e:mfiles` · `npm run test:e2e:hub` · `npm run test:e2e:entra`.
