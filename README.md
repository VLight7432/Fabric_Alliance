# Fabric'alliance — MVP Plateforme B2B Industrielle

## 🚀 Lancement rapide

```bash
# Ouvrir dans le navigateur directement
open index.html

# Ou avec un serveur local (recommandé)
npx serve .
# → http://localhost:3000
```

## 📁 Structure du projet

```
industrialflex/
├── index.html              # Point d'entrée
├── css/
│   ├── base.css            # Variables CSS, reset, typographie
│   ├── layout.css          # Topnav, sidebar, layout principal
│   ├── components.css      # Composants partagés (boutons, cards, tables…)
│   ├── auth.css            # Pages login / register
│   ├── marketplace.css     # Module marketplace & fiches produit
│   ├── capacity.css        # Module capacités de production
│   └── expertise.css       # Module mise en relation expertise
├── js/
│   ├── data.js             # Base de données locale (listings, experts, capacités…)
│   ├── utils.js            # Fonctions utilitaires (toast, modal, formatage)
│   ├── router.js           # Gestionnaire de navigation entre vues
│   ├── app.js              # Bootstrap, shell (topnav + sidebar)
│   └── views/
│       ├── auth.js         # Login / Register
│       ├── dashboard.js    # Tableau de bord (buyer & supplier)
│       ├── marketplace.js  # Marketplace + détail produit + commande
│       │                     + OrdersView, ListingsView, PostForms
│       ├── capacity.js     # Capacités de production + besoins + matching
│       └── expertise.js    # Experts techniques + missions + mise en relation
└── README.md
```

## 🎯 Modules disponibles

### 🛒 Marketplace
- Catalogue produits industriels avec filtres et recherche
- Fiches produits avec spécifications techniques
- Tunnel de commande avec calcul commission 17% en temps réel
- Suivi des commandes avec statuts

### ⚙️ Capacités de Production *(nouveau)*
- Publication de capacités disponibles (tournage, découpe, injection…)
- Publication de besoins de production
- **Matching automatique** entre besoins et capacités par procédé/matière
- Calendrier de disponibilité par capacité
- Formulaire de mise en relation (devis)

### 🔬 Expertise Technique *(nouveau)*
- Annuaire d'experts certifiés (mécanique, qualité, automatismes, lean…)
- Profils détaillés avec compétences, certifications et avis
- Publication de missions d'expertise
- Mise en relation directe sécurisée
- Contact et appel découverte

## 🔌 Prochaines étapes pour la production

| Priorité | Fonctionnalité | Outil recommandé |
|----------|---------------|-----------------|
| 🔴 P1 | Backend API | **Supabase** (PostgreSQL + Auth) |
| 🔴 P1 | Paiements réels | **Stripe Connect** |
| 🟠 P2 | Authentification | Supabase Auth ou Auth0 |
| 🟠 P2 | Messagerie temps réel | Supabase Realtime |
| 🟡 P3 | Moteur de matching IA | OpenAI Embeddings |
| 🟡 P3 | Emails transactionnels | SendGrid |
| 🟢 P4 | Analytics | Mixpanel ou PostHog |

## 💻 Stack technique

- **Frontend** : HTML/CSS/JS vanilla (aucune dépendance)
- **Design** : CSS custom properties, Google Fonts (Syne + IBM Plex)
- **Prêt pour** : React/Vue migration, Tailwind, TypeScript

## 🎨 Design System

```css
/* Couleurs principales */
--orange: #f59e0b    /* Actions, prix, accents */
--teal:   #0ea5c8    /* Module capacités */
--purple: #8b5cf6    /* Module expertise */
--green:  #10b981    /* Succès, disponibilité */

/* Polices */
Syne        → Titres, logos, montants (display)
IBM Plex Mono → Labels, codes, KPIs (mono)
IBM Plex Sans → Corps de texte (body)
```

---

*Fabric'alliance MVP — Janvier 2026 — v1.0*
