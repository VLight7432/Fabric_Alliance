# Fabric'alliance — Guide d'intégration Supabase + Stripe Connect

## Architecture complète

```
NAVIGATEUR                    SUPABASE                      STRIPE
──────────                    ────────                      ──────
js/api/supabase.js  ─────▶   PostgreSQL (RLS)
js/api/api.js       ─────▶   Auth (JWT)
js/api/stripe.js    ─────▶   Edge Functions  ─────────────▶ Payment Intents
                              Realtime                       Connect Accounts
                              Storage                        Webhooks → BDD
```

---

## ① Prérequis

```bash
# Node.js 18+, Supabase CLI, Stripe CLI
npm install -g supabase
npm install -g stripe

# Vérifier
supabase --version   # >= 1.136
stripe --version     # >= 1.19
```

---

## ② Supabase — Setup en 10 minutes

### Créer le projet

1. Aller sur **[supabase.com](https://supabase.com)** → New project
2. Nommer le projet `industrialflex`, choisir région `eu-west-3` (Paris)
3. Générer un mot de passe fort, noter la **DB password**

### Initialiser localement

```bash
cd industrialflex/

# Lier au projet distant
supabase login
supabase link --project-ref YOUR_PROJECT_REF

# Appliquer le schéma
supabase db push
# → Exécute supabase/migrations/001_schema.sql
# → Crée toutes les tables, RLS, triggers, vues
```

### Récupérer les clés

Dans **Supabase Dashboard → Settings → API** :

```
SUPABASE_URL          = https://xxx.supabase.co
SUPABASE_ANON_KEY     = replace_with_supabase_anon_key         ← clé publique (ok côté client)
SUPABASE_SERVICE_ROLE = replace_with_supabase_service_role_key ← clé secrète (Edge Functions ONLY)
```

### Configurer l'authentification

**Supabase Dashboard → Authentication → Providers :**

| Provider | Config |
|----------|--------|
| Email    | ✅ Activé (par défaut) |
| LinkedIn | Activer → entrer Client ID + Secret de [LinkedIn Developers](https://developer.linkedin.com) |

**Supabase Dashboard → Authentication → Email Templates :**
Personnaliser les emails de confirmation avec le branding Fabric'alliance.

### Déployer les Edge Functions

```bash
# Configurer les secrets (une seule fois)
supabase secrets set STRIPE_SECRET_KEY=replace_with_stripe_secret_key
supabase secrets set STRIPE_WEBHOOK_SECRET=replace_with_stripe_webhook_secret

# Déployer toutes les fonctions
supabase functions deploy stripe-webhook
supabase functions deploy create-payment-intent
supabase functions deploy create-connect-account

# Vérifier
supabase functions list
```

---

## ③ Stripe — Setup en 15 minutes

### Créer le compte plateforme

1. Créer un compte sur **[stripe.com](https://stripe.com)**
2. Activer **Stripe Connect** : Dashboard → Connect → Get started
3. Choisir le type : **Express** (recommandé pour les fournisseurs)

### Récupérer les clés

**Stripe Dashboard → Developers → API keys :**

```
STRIPE_PUBLISHABLE_KEY = replace_with_stripe_publishable_key   ← côté client uniquement
STRIPE_SECRET_KEY      = replace_with_stripe_secret_key         ← JAMAIS côté client
```

### Configurer le webhook

```bash
# En développement : écoute locale
stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook

# Le CLI affiche :
# > Ready! Your webhook signing secret is returned by the CLI
# → Copier cette valeur dans .env comme STRIPE_WEBHOOK_SECRET
```

**En production**, créer le webhook dans **Stripe Dashboard → Webhooks → Add endpoint :**

```
URL : https://YOUR_PROJECT.supabase.co/functions/v1/stripe-webhook

Événements à écouter :
✅ payment_intent.succeeded
✅ payment_intent.payment_failed
✅ account.updated
✅ charge.dispute.created
```

### Créer les prix d'abonnement

**Stripe Dashboard → Products → Add product :**

| Produit | Prix | ID à copier |
|---------|------|-------------|
| Fabric'alliance Pro | 299€/mois | `replace_with_stripe_price_pro` → `STRIPE_PRICE_PRO` |
| Fabric'alliance Enterprise | 999€/mois | `replace_with_stripe_price_enterprise` → `STRIPE_PRICE_ENTERPRISE` |

---

## ④ Configuration locale

```bash
# Copier le fichier d'exemple
cp .env.example .env

# Remplir .env avec vos vraies valeurs :
nano .env
```

```env
SUPABASE_URL=https://votre-projet.supabase.co
SUPABASE_ANON_KEY=replace_with_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=replace_with_supabase_service_role_key

STRIPE_PUBLISHABLE_KEY=replace_with_stripe_publishable_key
STRIPE_SECRET_KEY=replace_with_stripe_secret_key
STRIPE_WEBHOOK_SECRET=replace_with_stripe_webhook_secret
STRIPE_PLATFORM_ACCOUNT_ID=replace_with_stripe_platform_account_id
STRIPE_PRICE_PRO=replace_with_stripe_price_pro
STRIPE_PRICE_ENTERPRISE=replace_with_stripe_price_enterprise
```

**Mettre à jour `js/env.js`** (clés publiques seulement) :

```javascript
window.ENV = {
  SUPABASE_URL:           "https://votre-projet.supabase.co",
  SUPABASE_ANON_KEY:      "replace_with_supabase_anon_key",
  STRIPE_PUBLISHABLE_KEY: "replace_with_stripe_publishable_key",
};
```

---

## ⑤ Lancer en développement

```bash
# Terminal 1 — App frontend
npx serve . -p 3000

# Terminal 2 — Supabase local (optionnel, ou utiliser le projet distant)
supabase start
supabase studio   # → http://localhost:54323

# Terminal 3 — Écoute des webhooks Stripe
stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook

# Terminal 4 — Logs des Edge Functions
supabase functions serve --debug
```

Ouvrir **http://localhost:3000**

---

## ⑥ Flux de paiement complet (Option A)

```
Acheteur clique "Commander"
        │
        ▼
API.createOrder()
  ├─ Récupère listing (prix, compte Connect fournisseur)
  ├─ Appelle Edge Function create-payment-intent
  │     └─ Stripe crée PaymentIntent (amount, application_fee=17%)
  └─ Enregistre commande en BDD (status=pending, payment=pending)
        │
        ▼
StripeAPI.showPaymentModal()
  └─ Monte Stripe Elements (carte CB, SEPA, Apple Pay…)
        │
        ▼ (acheteur saisit sa carte)
stripe.confirmPayment()
        │
        ▼
Webhook: payment_intent.succeeded
  ├─ orders.payment_status = "released" ← paiement confirmé
  ├─ orders.status = "accepted"
  └─ Notification push → fournisseur
        │
        ▼ (fournisseur expédie, acheteur confirme la réception)
(Option A) Livraison confirmée dans l’app (statut commande), le payout fournisseur est géré par Stripe Connect selon les délais/payouts Stripe.
```

---

## ⑦ Onboarding fournisseur (Stripe Connect)

```
Fournisseur s'inscrit sur Fabric'alliance
        │
        ▼
Profil → Bannière "Activez votre compte"
        │
        ▼
StripeAPI.startConnectOnboarding()
  └─ Edge Function create-connect-account
        ├─ stripe.accounts.create({ type: "express", country: "FR" })
        ├─ Sauvegarde stripe_account_id dans profiles
        └─ Retourne lien Stripe hébergé
              │
              ▼
        Stripe hosted form (IBAN, pièce d'identité, SIRET…)
              │
              ▼
        Webhook: account.updated (charges_enabled=true)
              └─ profiles.stripe_onboarded = true
                    │
                    ▼
              ✅ Fournisseur peut recevoir des paiements
```

---

## ⑧ Déploiement en production

### Option A — Vercel (recommandé)

```bash
# Installer la CLI Vercel
npm i -g vercel

# Déployer
vercel --prod

# Variables d'environnement (Vercel Dashboard → Settings → Env Vars)
# Ajouter toutes les variables de .env.example
# ⚠️ Ne mettre QUE les clés publiques dans le code frontend
```

### Option B — Netlify

```bash
netlify deploy --prod --dir .
# Configurer les env vars dans Netlify Dashboard
```

### Mettre en mode production Stripe

1. **Stripe Dashboard** → Basculer en mode Live (toggle en haut à gauche)
2. Remplacer `pk_test_` par `pk_live_` et `sk_test_` par `sk_live_`
3. Recréer le webhook en production avec l'URL de prod
4. Mettre à jour les secrets Supabase : `supabase secrets set STRIPE_SECRET_KEY=sk_live_...`

---

## ⑨ Monitoring

| Outil | Usage | URL |
|-------|-------|-----|
| Supabase Studio | Tables, logs, requêtes | `supabase studio` |
| Stripe Dashboard | Paiements, virements, litiges | dashboard.stripe.com |
| Supabase Logs | Logs Edge Functions | Dashboard → Edge Functions |
| `stripe logs tail` | Logs webhooks temps réel | CLI |

---

## Checklist avant mise en ligne

- [ ] Schéma BDD appliqué (`supabase db push`)
- [ ] RLS activé sur toutes les tables (vérifié dans Studio)
- [ ] Edge Functions déployées et testées
- [ ] Webhook Stripe configuré en prod avec les bons événements
- [ ] Clés Live Stripe dans les secrets Supabase
- [ ] `js/env.js` mis à jour avec les URLs de prod
- [ ] Test paiement end-to-end avec carte `4242 4242 4242 4242`
- [ ] Test onboarding Connect avec un compte fournisseur test
- [ ] Variables d'environnement dans Vercel/Netlify

---

*Fabric'alliance — v1.1 avec Supabase + Stripe Connect*
