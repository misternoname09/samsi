# SAMSI

Plateforme web de communication pour la classe du Master IA : salons de discussion, messages privés, partage de fichiers, annonces et agenda.

> 🚧 Projet en construction, étape par étape. Ce README sera complété à chaque étape.

## Stack

| Partie | Technologies |
|---|---|
| Frontend (`frontend/`) | React, Vite, Tailwind CSS |
| Backend (`backend/`) | Node.js, Express, Socket.IO |
| Base de données | Prisma — SQLite en local, PostgreSQL en production |
| Authentification | e-mail + mot de passe (bcrypt), JWT |

## Prérequis

- Node.js **20.12 ou plus récent** (testé avec Node 24)
- npm 10+

## Installation et lancement

```bash
npm install     # installe frontend + backend (workspaces npm)
npm run dev     # crée .env, initialise la base SQLite + démo, puis lance API (4000) et frontend (5173)
```

Ouvrez ensuite http://localhost:5173.

Au premier `npm run dev` :
1. `backend/.env` est créé automatiquement à partir de `backend/.env.example` avec un secret JWT aléatoire (**ne versionnez jamais `.env`**).
2. La base SQLite locale (`backend/prisma/dev.db`) est migrée et peuplée avec les données de démonstration.

## Comptes de démonstration (seed)

- **Classe** : Master 2 Intelligence Artificielle — code d'invitation : `MASTER-IA-2026`
- **Mot de passe commun (démo uniquement)** : `Samsi2026!`
- **Administrateur** : `nadia.benali@samsi.local`
- **Délégué** : `lucas.moreau@samsi.local`
- **Étudiants (8 comptes)** : `ines.haddad@samsi.local`, `thomas.girard@samsi.local`, `camille.laurent@samsi.local`, `youssef.amrani@samsi.local`, `chloe.petit@samsi.local`, `mehdi.khelifi@samsi.local`, `lea.bernard@samsi.local`, `antoine.roux@samsi.local`

## Scripts utiles (à la racine)

| Commande | Rôle |
|---|---|
| `npm run setup` | Crée `.env`, génère Prisma, applique les migrations et lance le seed |
| `npm run dev` | Développement : initialise la base si besoin, puis lance API + frontend |
| `npm run db:seed` | Peuple la base de démonstration (ajouter `-- --force` pour réinitialiser) |
| `npm run db:migrate` | Crée/applique une migration Prisma en local |
| `npm run db:studio` | Ouvre Prisma Studio pour inspecter la base |
| `npm test` | Tests automatiques du backend (Vitest + Supertest) |
| `npm run lint` | Analyse statique (ESLint) |
| `npm run build` | Compile le frontend dans `frontend/dist` |
| `npm start` | Production : l'API sert aussi le frontend compilé |

## Structure

```
SAMSI/
├── backend/
│   ├── src/
│   │   ├── config/     # lecture et validation des variables d'environnement
│   │   ├── middleware/ # erreurs, (plus tard) authentification, rôles
│   │   ├── routes/     # routes REST /api/...
│   │   ├── socket/     # temps réel Socket.IO
│   │   ├── app.js      # application Express
│   │   ├── server.js   # serveur HTTP + Socket.IO
│   │   └── index.js    # point d'entrée
│   └── tests/
├── frontend/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── hooks/
│       └── lib/        # client API, client Socket.IO
└── scripts/            # outils (création du .env…)
```
