# SAMSI — Plateforme de communication de classe (Master IA)

Application web responsive (ordinateur et téléphone, interface en français, mode clair/sombre) réunissant au même endroit :
- **Salons de discussion en temps réel** (`Général`, par matière ou par projet) : messages instantanés Socket.IO, réponses citées, mentions `@nom` avec autocomplétion, historique paginé par curseur, **mode anonyme**.
- **Messages privés 1-à-1 en temps réel** : indicateur et compteur de messages non lus, accusé de lecture (« Lu »), cloisonnement strict entre participants.
- **Partage de fichiers** : dépôt dans les salons (PDF, Word, PowerPoint, images — **20 Mo max**), validation stricte (extension + MIME + signature binaire), couche d'abstraction stockage disque (`DiskStorage`) / S3 (`S3Storage`), page dédiée par salon, téléchargement authentifié.
- **Flammes éphémères** : partage d'images ou de vidéos courtes (15 s max, 20 Mo max) dans les salons ou en message privé, ouvertes une seule fois par utilisateur avec expiration de secours à 24 h.
- **Annonces, publications anonymes et agenda** : annonces officielles épinglées en haut de l'accueil (délégué/admin), mur de **publications ouvert à tous (mode normal ou anonyme)**, agenda des échéances en **vue liste** et **vue mois** avec rappels la veille et affichage des **3 prochaines échéances** à l'accueil.
- **Administration, supervision et RGPD** : gestion et création directe de comptes, attribution des rôles, **supervision complète par l'administrateur** (auteurs réels des contenus anonymes + modération), minimisation des données (nom et e-mail uniquement), page de confidentialité et **suppression autonome de son compte, de ses messages et de ses fichiers**.

---

## Stack technique

| Couche | Technologies |
|---|---|
| Frontend (`frontend/`) | React 19, Vite 8, Tailwind CSS 4, React Router, Lucide Icons |
| Backend (`backend/`) | Node.js (ESM), Express 5, Socket.IO 4, Zod, Multer, Helmet, Rate Limit |
| Base de données | Prisma 6 — SQLite en développement local, PostgreSQL en production |
| Authentification | E-mail + mot de passe haché (`bcryptjs`), session JWT (`HS256`) |
| Stockage fichiers | Couche `StorageProvider` (`DiskStorage` en dev, `S3Storage` prêt pour S3 / R2) |
| Tests | Vitest + Supertest + `socket.io-client` (**46 tests automatiques**) |

---

## Prérequis

- **Node.js 20.12+** (testé avec Node 24) et **npm 10+**.

---

## Installation et lancement en une commande

```bash
npm install
npm run dev
```

Ouvrez ensuite **http://localhost:5173**.

Au premier lancement de `npm run dev`, le projet configure tout automatiquement :
1. Crée `backend/.env` à partir de `backend/.env.example` avec un `JWT_SECRET` aléatoire (**ne jamais versionner `.env`**).
2. Génère le client Prisma, applique les migrations sur la base locale SQLite (`backend/prisma/dev.db`) et injecte les données de démonstration.
3. Démarre simultanément l'API + Socket.IO (`http://localhost:4000`) et le frontend Vite (`http://localhost:5173`).

---

## Données de démonstration (seed)

Le script `backend/prisma/seed.js` peuple :
- **1 classe** : *Master 2 Intelligence Artificielle* — code d'invitation : **`MASTER-IA-2026`**
- **10 comptes fictifs** *(mot de passe commun de démo : **`Samsi2026!`**)* :
  - **Administrateur** : `samba@samsi.com` (Samba Sow)
  - **Délégué** : `lucas@samsi.com` (Lucas Moreau)
  - **8 étudiants** : `ines@samsi.com`, `thomas@samsi.com`, `camille@samsi.com`, `youssef@samsi.com`, `chloe@samsi.com`, `mehdi@samsi.com`, `lea@samsi.com`, `antoine@samsi.com`
- **3 salons** : `Général`, `Apprentissage Profond`, `Projet NLP`
- **10 messages** (réponses, mentions `@nom`, 1 message anonyme, 2 messages privés dont 1 non lu)
- **2 annonces** (1 épinglée, 1 standard) + **2 publications** (dont 1 anonyme)
- **4 échéances** dans le futur (dont 1 demain pour activer le rappel de la veille)

Pour réinitialiser la base de démonstration à tout moment :
```bash
npm run db:seed -- --force
```

---

## Rôles et anonymat

| Rôle | Droits |
|---|---|
| **Étudiant** | Lire/écrire dans les salons (mode normal ou anonyme), publier sur le mur de publications (normal ou anonyme), envoyer des messages privés, partager/télécharger des fichiers, consulter les annonces et l'agenda, gérer et supprimer son compte. |
| **Délégué** | Tous les droits de l'étudiant + créer des salons, publier/épingler des annonces, ajouter/gérer les échéances de l'agenda, voir le code d'invitation. |
| **Administrateur** | Tous les droits + créer/supprimer des comptes, modifier les rôles, modifier la classe/code d'invitation, modérer tout contenu, **voir l'auteur réel de chaque message/publication anonyme** et accéder au tableau de supervision. Le premier compte créé dans une nouvelle classe devient automatiquement Administrateur. |

---

## Commandes utiles (à la racine)

| Commande | Action |
|---|---|
| `npm run dev` | Initialise l'environnement/BDD si besoin et lance API + frontend |
| `npm run setup` | Force l'initialisation complète (`.env`, Prisma, migrations, seed) |
| `npm test` | Exécute les **46 tests automatiques** sur une base SQLite dédiée (`test.db`) |
| `npm run lint` | Analyse statique ESLint (backend + frontend) |
| `npm run build` | Compile le frontend dans `frontend/dist` |
| `npm run db:studio` | Ouvre Prisma Studio pour explorer la base |
| `npm run build:prod` | Génère le client Prisma PostgreSQL + compile le frontend |
| `npm run start:prod` | Pousse le schéma PostgreSQL, initialise la classe et démarre le serveur |

---

## Structure du projet

```text
SAMSI/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma              # Schéma SQLite (développement)
│   │   ├── schema.postgresql.prisma   # Schéma PostgreSQL (synchronisé auto)
│   │   ├── migrations/
│   │   └── seed.js                    # Données de démonstration
│   ├── scripts/
│   │   ├── sync-pg-schema.mjs         # Synchronise SQLite -> PostgreSQL
│   │   └── init-prod-db.mjs           # Initialisation propre en production
│   ├── src/
│   │   ├── config/env.js              # Validation stricte des variables .env
│   │   ├── db/                        # PrismaClient + constantes rôles/salons
│   │   ├── middleware/                # auth JWT, requireRole, rateLimit, errors
│   │   ├── routes/                    # auth, classe, admin, salons, directMessages, fichiers, annonces, publications, evenements, health
│   │   ├── services/                  # logique métier partagée REST / Socket.IO
│   │   ├── socket/index.js            # temps réel authentifié + rooms par classe/salon/rôle
│   │   ├── storage/                   # validation (MIME + signature binaire), DiskStorage, S3Storage
│   │   └── utils/                     # AppError, jwt, serializers (étanchéité anonymat)
│   └── tests/                         # 9 suites Vitest (46 tests)
├── frontend/
│   └── src/
│       ├── components/                # Header, RouteGuards, MessageText, CreateUserForm
│       ├── context/AuthContext.jsx    # Session JWT + cycle de vie Socket.IO
│       ├── hooks/                     # useAuth, useTheme, useUnreadDms
│       ├── lib/                       # api, socket, token, roles, files
│       └── pages/                     # Login, Register, Dashboard, Salons, Messages, Fichiers, Annonces, Agenda, Admin, Compte, Privacy
├── scripts/                           # ensure-env.mjs, ensure-db.mjs
├── render.yaml                        # Blueprint Render (Web Service + PostgreSQL)
├── DEPLOIEMENT.md                     # Guide de déploiement pas à pas (Render & Railway)
└── README.md
```

---

## Déploiement

Consultez le guide complet pas à pas dans **[DEPLOIEMENT.md](./DEPLOIEMENT.md)** (Render avec `render.yaml`, Railway et passage optionnel à S3 / Cloudflare R2).
