# Guide de déploiement pas à pas — SAMSI

SAMSI est conçu pour fonctionner en production sur **un seul service web Node.js** : Express sert à la fois l'API (`/api`), le temps réel Socket.IO (`/socket.io`) et le frontend React compilé (`frontend/dist`), connecté à une base **PostgreSQL**.

---

## Option 1 (Recommandée) : Déploiement gratuit sur Render

### Étape 1 — Mettre le code sur GitHub
1. Créez un dépôt privé ou public sur GitHub (ex. `samsi`).
2. Depuis la racine `c:\SAMSI` :
   ```bash
   git remote add origin https://github.com/<votre-compte>/samsi.git
   git push -u origin main
   ```
   > Vérifiez que `backend/.env` et `*.db` ne sont **pas** poussés (ils sont déjà dans `.gitignore`).

### Étape 2 — Déployer en un clic avec `render.yaml` (Blueprint)
1. Connectez-vous sur [dashboard.render.com](https://dashboard.render.com).
2. Cliquez sur **New + → Blueprint**.
3. Sélectionnez votre dépôt GitHub `samsi`. Render détecte automatiquement le fichier `render.yaml` à la racine :
   - Crée la base PostgreSQL gratuite **`samsi-db`**.
   - Crée le service web Node.js gratuit **`samsi`** avec `JWT_SECRET` généré automatiquement.
4. Cliquez sur **Apply** : Render détecte automatiquement l'URL publique (`RENDER_EXTERNAL_URL` est pris en compte automatiquement pour CORS et Socket.IO, aucune configuration manuelle supplémentaire n'est nécessaire).
5. Attendez la fin du build (`npm install --include=dev && npm run build:prod`) et du démarrage (`npm run start:prod`).
   - Le démarrage applique automatiquement le schéma PostgreSQL (`prisma/schema.postgresql.prisma`) et crée la classe initiale avec le code d'invitation `INIT_CLASSE_CODE` (par défaut `MASTER-IA-2026`, personnalisable dans les variables Render).

### Étape 2 bis — Configuration manuelle sur Render (si vous n'utilisez pas le Blueprint)
1. **New + → PostgreSQL** (plan *Free*, nom `samsi-db`). Copiez son **Internal Database URL**.
2. **New + → Web Service** relié au dépôt GitHub :
   - **Runtime** : Node
   - **Build Command** : `npm install --include=dev && npm run build:prod`
   - **Start Command** : `npm run start:prod`
   - **Health Check Path** : `/api/health`
3. Ajoutez ces **Environment Variables** :
   | Variable | Valeur recommandée |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | *Internal Database URL* de PostgreSQL |
   | `JWT_SECRET` | Chaîne aléatoire de 64 caractères (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
   | `CLIENT_ORIGIN` | `https://<votre-service>.onrender.com` |
   | `STORAGE_DRIVER` | `disk` (ou `s3`, voir ci-dessous) |
   | `MAX_FILE_SIZE_MB` | `20` |
   | `INIT_CLASSE_NOM` | `Master 2 Intelligence Artificielle` |
   | `INIT_CLASSE_CODE` | Un code d'invitation secret pour la promotion |
   | `DEMO_SEED` | `false` (`true` uniquement pour une démo avec les 10 comptes fictifs) |

### Étape 3 — Premier compte administrateur
1. Ouvrez `https://<votre-service>.onrender.com/inscription`.
2. Inscrivez-vous avec le code défini dans `INIT_CLASSE_CODE`.
3. **Ce tout premier compte devient automatiquement Administrateur.** Vous pouvez ensuite partager le lien d'invitation aux 9 autres étudiants ou créer leurs comptes depuis l'onglet **Admin**.

---

## Option 2 : Déploiement sur Railway

1. Connectez-vous sur [railway.app](https://railway.app) et cliquez sur **New Project → Deploy from GitHub repo**.
2. Railway détecte automatiquement le fichier **`railway.json`** à la racine (`buildCommand`, `startCommand`, `healthcheckPath: /api/health`).
3. Ajoutez une base de données : **+ New → Database → PostgreSQL**.
4. Dans **Variables** du service web, ajoutez :
   - `NODE_ENV=production`
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - `JWT_SECRET` (chaîne aléatoire 64+ caractères)
   - `STORAGE_DRIVER=disk`
   - `INIT_CLASSE_NOM=Master 2 Intelligence Artificielle`
   - `INIT_CLASSE_CODE=<votre-code-secret>`
5. Dans **Settings → Networking**, cliquez sur **Generate Domain** pour activer le HTTPS automatique (`RAILWAY_PUBLIC_DOMAIN` est automatiquement autorisé pour CORS et Socket.IO).

---

## Passer au stockage objet S3 / Cloudflare R2 (recommandé en production)

> ⚠️ Sur les offres gratuites Render / Railway, le disque local est **éphémère** (les photos et fichiers uploadés sur disque sont perdus à chaque redéploiement). **Le SDK `@aws-sdk/client-s3` et `S3Storage` sont déjà installés et prêts dans SAMSI** : aucune ligne de code à modifier !

### Configuration gratuite Cloudflare R2 (10 Go gratuits, sans frais de bande passante)
1. Créez un compte gratuit sur [dash.cloudflare.com](https://dash.cloudflare.com), allez dans **R2 Object Storage → Create bucket** et créez un bucket nommé **`samsi-fichiers`**.
2. Sur la page R2, cliquez sur **Manage R2 API Tokens → Create API Token** :
   - Permissions : **Object Read & Write** sur le bucket `samsi-fichiers`.
   - Notez **Access Key ID**, **Secret Access Key** et l'URL **Jurisdiction / S3 API Endpoint** (`https://<account-id>.r2.cloudflarestorage.com`).
3. Dans votre tableau de bord **Render → Service `samsi` → Environment**, modifiez `STORAGE_DRIVER` et ajoutez ces 5 variables :
   | Variable | Valeur |
   |---|---|
   | `STORAGE_DRIVER` | `s3` |
   | `S3_BUCKET` | `samsi-fichiers` |
   | `S3_REGION` | `auto` |
   | `S3_ENDPOINT` | `https://<votre-account-id>.r2.cloudflarestorage.com` |
   | `S3_ACCESS_KEY_ID` | *Access Key ID généré* |
   | `S3_SECRET_ACCESS_KEY` | *Secret Access Key généré* |
4. Cliquez sur **Save Changes** : Render redémarre automatiquement et toutes les photos, PDF, Word et PowerPoint (salons + messages privés) sont désormais stockés de façon permanente sur Cloudflare R2 !

---

## Checklist avant mise en service pour la classe
- [ ] Vérifier `GET https://<domaine>/api/health` → répond `{"status":"ok","service":"SAMSI","db":"ok"}`.
- [ ] Vérifier que le cadenas **HTTPS** est actif (fourni automatiquement par Render et Railway).
- [ ] Choisir un `INIT_CLASSE_CODE` différent du code de démo et laisser `DEMO_SEED=false`.
- [ ] Activer la sauvegarde périodique de la base PostgreSQL (`pg_dump` hebdomadaire recommandé sur offre gratuite).
