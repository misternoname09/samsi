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
npm run dev     # lance l'API (port 4000) et le frontend (port 5173)
```

Ouvrez ensuite http://localhost:5173.

Au premier `npm run dev`, le fichier `backend/.env` est créé automatiquement à partir de `backend/.env.example` avec un secret JWT aléatoire. **Ne versionnez jamais `.env`.**

## Scripts utiles (à la racine)

| Commande | Rôle |
|---|---|
| `npm run dev` | Développement : API + frontend avec rechargement automatique |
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
