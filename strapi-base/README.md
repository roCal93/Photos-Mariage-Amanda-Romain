# Template Strapi – Hakuna Mataweb

Template backend pour les projets clients.

## Stack
- Strapi 5
- PostgreSQL (production)
- SQLite (local)
- TypeScript

## Hébergement
- Railway ou VPS

## Utilisation

### 1. Initialisation
```bash
# Copier ce template
cp -r templates/strapi-base projects/clients/mon-projet-backend

# Installer les dépendances
npm install

# Configurer l'environnement
cp .env.example .env
```

### 2. Développement
```bash
# Lancer le serveur de développement
npm run dev

# Le serveur démarre sur http://localhost:1337
# Admin panel: http://localhost:1337/admin
```

### 3. Types TypeScript

#### Génération automatique
Les types TypeScript sont générés automatiquement à partir de vos Content-Types et Components Strapi.

```bash
# Générer les types uniquement
npm run generate:types

# Générer ET synchroniser avec Next.js
npm run types

# Synchroniser seulement (si déjà générés)
npm run sync:types
```

#### Après modification d'un Content-Type
Chaque fois que vous créez ou modifiez un Content-Type dans Strapi :
1. Sauvegardez les modifications dans le Content-Type Builder
2. Exécutez `npm run types`
3. Les types sont mis à jour dans `/types/strapi-types.d.ts`
4. Les types sont automatiquement copiés vers le projet Next.js

#### Structure des fichiers
```
strapi-base/
├── types/
│   └── strapi-types.d.ts          # Types générés (NE PAS MODIFIER)
├── scripts/
│   ├── generate-types.js          # Génération des types
│   └── sync-types.js              # Synchronisation vers Next.js
└── src/
    └── api/                        # Vos Content-Types (source des types)
```

### 4. Déploiement
```bash
# Build de production
npm run build

# Lancer en production
npm start
```

## Configuration

### Variables d'environnement
Créez un fichier `.env` avec :
```env
# Server
HOST=0.0.0.0
PORT=1337

# Database
DATABASE_CLIENT=better-sqlite3
DATABASE_FILENAME=.tmp/data.db

# Production: PostgreSQL
# DATABASE_CLIENT=postgres
# DATABASE_URL=postgresql://user:pass@host:5432/dbname

# Admin JWT
ADMIN_JWT_SECRET=votre-secret
JWT_SECRET=votre-secret

# API Tokens (optionnel)
API_TOKEN_SALT=votre-salt

# Bunny CDN for media published through the Next.js upload flow
# BUNNY_CDN_URL=https://your-cdn.b-cdn.net
# BUNNY_STORAGE_ZONE=your-storage-zone
# BUNNY_API_KEY=your-storage-access-key
```

### Vérifications manuelles (Bunny)
Vérifiez que les variables Bunny sont présentes côté environnement et que les URLs CDN renvoyées par le front sont bien accessibles publiquement.

## Bonnes pratiques

### Content-Types
- Utilisez des noms en anglais (page, article, product)
- Activez Draft & Publish pour le contenu éditorial
- Configurez les permissions API appropriées

### Components
- Regroupez par catégorie (sections, blocks, ui)
- Réutilisez au maximum
- Documentez dans le displayName

### Gestion et paiement des événements photo
- Chaque événement appartient à un organisateur Strapi. La date d'expiration est déterminée par le webhook de paiement confirmé (90 jours après paiement); elle ne peut pas être définie par l'organisateur.
- Un jeton aléatoire privé est généré pour le lien de partage de l'événement.
- Les photos peuvent être rattachées à un événement; les photos existantes sans événement restent compatibles.
- Les routes `GET/POST /api/events`, `GET/PATCH /api/events/:id` et `POST /api/events/:id/close` exigent une session utilisateur Strapi et filtrent les lectures/modifications par propriétaire.
- Au démarrage, Strapi attribue au rôle authentifié Users & Permissions les droits nécessaires aux routes organisateur; redéployez Strapi après cette modification pour éliminer les réponses 403 dues aux permissions manquantes.
- L'activation n'est possible que via `POST /api/events/payment/fulfill`, protégé par `PHOTO_SHARE_INTERNAL_API_SECRET` et appelé après vérification de la signature et du paiement Stripe côté Next.js. L'ID de Checkout doit correspondre à celui enregistré pour l'événement; les notifications répétées sont traitées de manière idempotente.
- `POST /api/events/:id/checkout-session` enregistre côté Strapi l'ID d'une session Checkout après vérification de l'événement et de son propriétaire.
- Les invités consultent `/api/events/share/:token`; les photos sont listées uniquement pour cet événement.
- Les uploads invités sont contrôlés par jeton, limités aux images JPEG/PNG/WebP de 30 Mo et stockés sous un chemin propre à l'événement.
- Configurez `PHOTO_SHARE_INTERNAL_API_SECRET` avec le même secret aléatoire (32 caractères minimum) que dans Next.js. Les routes de lecture et de publication des galeries ne répondent pas sans cet en-tête serveur-à-serveur.
- L'espace organisateur utilise les routes authentifiées Strapi Users & Permissions. Le front doit appeler les routes via son proxy Next.js; ne stockez pas le JWT dans `localStorage`.
- Configurez `BUNNY_CDN_URL`, `BUNNY_STORAGE_ZONE` et `BUNNY_API_KEY`. Le domaine Next.js doit figurer dans `ALLOWED_ORIGINS` pour permettre les uploads directs navigateur vers Strapi.
- Configurez Upstash Redis (`UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`) pour distribuer la limite de dépôts entre plusieurs instances; sans Redis, le fallback en mémoire est local à chaque instance.
- Le CDN Bunny utilisé ici sert des URLs publiques : l'accès par lien protège la découverte de la galerie, mais ne rend pas les fichiers eux-mêmes privés si leur URL directe est connue.
- Le plafond de stockage de 10 Go est enregistré sur l'événement mais n'est pas encore appliqué aux dépôts. La modération et la suppression automatisée restent à construire.
- N'ajoutez pas de routes CRUD publiques génériques pour les événements : les contrôles de propriété sont appliqués par ces contrôleurs personnalisés.

### Types TypeScript
- Ne modifiez JAMAIS les fichiers générés
- Régénérez après chaque changement de schema
- Vérifiez la synchronisation avec Next.js

## Scripts disponibles
```bash
npm run dev              # Développement avec auto-reload
npm run build            # Build de production
npm run start            # Démarrer en production
npm run generate:types   # Générer les types TypeScript
npm run sync:types       # Synchroniser avec Next.js
npm run types            # Générer + Synchroniser
```

## Troubleshooting

### Types non à jour
```bash
# Depuis strapi-base
npm run types

# Vérifier que le fichier existe
cat types/strapi-types.d.ts
```

### Erreurs de synchronisation
Assurez-vous que le projet Next.js est au bon emplacement :
```
templates/
├── strapi-base/      # Ici
└── nextjs-base/      # Là
```

⚠️ **Ne jamais modifier ce template directement**  
Pour un nouveau projet : copiez le dossier complet dans `/projects/clients/`
