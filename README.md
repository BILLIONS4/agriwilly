# Project Performance Manager (PPM)

Application de pilotage des projets de terrain de **Yapithe & Partners · Performance Solutions**.
Elle reprend le style visuel de Chronos.

## Le principe : un profil = un secteur

Chaque entreprise crée son profil avec la **clé d'activation** que lui remet le cabinet. Le préfixe de la clé fixe le secteur du profil :

| Clé | Profil | Vocabulaire |
| --- | --- | --- |
| `BTP-XXXX-XXXX-XXXX` | BTP | Chantiers, lots, décomptes, avancement des travaux |
| `AGR-XXXX-XXXX-XXXX` | Agriculture | Campagnes, parcelles, stades culturaux, ventes, récoltes et pertes |

Le BTP et l'Agriculture ne se mélangent jamais. Une entreprise active dans les deux secteurs crée deux profils, avec deux clés. Le même appareil peut porter plusieurs profils ; on passe de l'un à l'autre depuis l'écran de connexion.

- **Clés de démonstration :** `BTP-DEMO-2026-PPMB` et `AGR-DEMO-2026-PPMA`. On peut aussi utiliser les boutons « Démonstration BTP » et « Démonstration Agriculture ».
- **Générer une clé client :** utiliser `genererCle("BTP")` ou `genererCle("AGRI")` dans `src/lib/cles.ts`, ou une console navigateur qui importe ce module. En production, les clés sont créées dans la table `cles_activation`.

## Structure (même logique que les autres applications du cabinet)

- **Page de garde :** photos animées. On entre en cliquant sur le logo Yapithe, avec une transition en cercle. La mention « Powered by Yapithe & Partners · Performance Solutions » est présente. Le logo du menu ramène à la page de garde.
- **Menu :**
  - *Pilotage* : vue d'ensemble, chantiers ou campagnes ;
  - *Faits suivis* : chacun a un « Registre & suivi qualitatif » et des « Analyses » ;
  - *Outils* : saisie terrain, validations, journal d'audit, paramètres et accès.
- **Faits suivis :**
  - dépenses ;
  - avancement (travaux pour le BTP, stades culturaux pour l'Agriculture) ;
  - recettes (décomptes pour le BTP, ventes pour l'Agriculture) ;
  - récoltes et pertes (Agriculture uniquement).
- **Analyses (démarche Yapithe) :**
  - axes à plusieurs niveaux : chantier ou campagne → lot ou parcelle → poste. Au niveau N, les listes déroulantes des niveaux précédents filtrent le tableau ;
  - questions quantitatives (nombre, montant, quantité) et qualitatives ;
  - chaque « nombre de … » ouvre sa « liste de … » ;
  - questions des cas particuliers : débuts à temps, en retard, en avance, ou date de début dépassée sans démarrage ; fins à temps, après, avant, ou date de fin dépassée sans fin ; jours de retard à date ; état par étape ; parcours de chaque lot ou parcelle ; délais de paiement.
- **Ruban :** filtre de période, heure, impression, centre de notifications (alertes et saisies à valider), profil.

## Contrôle de gestion et contrôle interne

- **Indicateurs :**
  - valeur acquise = budget × avancement validé ;
  - IPC = valeur acquise ÷ dépenses validées ;
  - coût à terminaison = dépensé + reste à faire ÷ IPC ;
  - marge à terminaison ;
  - coût de production au kilo ;
  - seuil de rentabilité ;
  - taux de pertes ;
  - trésorerie par projet.
- **Contrôle interne :**
  - personne ne valide sa propre saisie ;
  - au-delà du seuil fixé, le contrôleur pré-valide et le DG valide ;
  - photo du justificatif obligatoire, avec date et position ;
  - journal d'audit non modifiable ;
  - révision de budget versionnée et motivée ;
  - lecture seule à l'expiration de la licence.

## Lancer

```
npm install
npm run dev                 # http://localhost:5173
npm run build               # site classique dans dist/ (Vercel, Cloudflare Pages, cPanel…)
npm run build:unfichier     # une seule page HTML autonome dans dist-unfichier/
```

## Héberger sur Vercel

Tout est prêt : `vercel.json` (à la racine) indique à Vercel comment construire le site (Vite, `npm ci`, `npm run build`, dossier `dist`), avec Node 22. Il applique aussi les mêmes protections que sur Cloudflare : HTTPS, règles de sécurité du contenu, interdiction d'affichage dans une autre page, micro et caméra limités au site. Enfin, il fixe le cache de l'application installable : le service worker toujours relu, les fichiers `/assets/` gardés un an.

**Méthode 1, depuis GitHub (recommandée)**
1. Déposer le contenu de `Project-Performance-Manager-source.zip` dans un dépôt GitHub.
2. Sur vercel.com : *Add New… → Project*, choisir le dépôt, puis *Deploy*. Les réglages sont lus dans `vercel.json`, rien à saisir.
3. Chaque modification poussée sur GitHub est remise en ligne automatiquement ; l'application installée affiche alors « Mettre à jour ».

**Méthode 2, le site déjà construit, avec la ligne de commande**
1. Dézipper `Project-Performance-Manager-site.zip` (il contient son propre `vercel.json`, réduit aux en-têtes).
2. Dans ce dossier : `npm i -g vercel`, puis `vercel deploy --prod`.

**Nom de domaine** : dans le projet Vercel, *Settings → Domains*, ajouter par exemple `app.yapithepartners.com`, puis créer chez le registraire l'enregistrement DNS indiqué par Vercel.

**Offre Vercel** : l'offre gratuite Hobby est réservée à un usage personnel et non commercial. Une application vendue à des entreprises relève de l'offre Pro (ou Enterprise).

Les données sont enregistrées sur l'appareil, ce qui permet de travailler hors connexion. Pour la version serveur avec plusieurs entreprises, exécuter `supabase/schema.sql` dans Supabase, puis remplacer les écritures de `src/lib/store.tsx` (le seul fichier à modifier) par des appels à Supabase.

## Mise à jour du 9 décembre 2026

### Style de l'entreprise
À la création du profil (BTP ou Agriculture), l'entreprise choisit son logo et sa couleur principale (nuancier ou couleur de sa charte, refusée si trop claire). Modifiable dans Paramètres.

### Sécurité
- Codes personnels hachés (PBKDF2-SHA-256, sel par utilisateur, 210 000 itérations), jamais stockés en clair ; codes trop simples refusés ; 4 à 6 chiffres.
- Blocage après 5 codes faux (5, puis 15, puis 60 minutes) ; essais de clés d'activation limités.
- Fermeture automatique de session après 15 minutes d'inactivité.
- Changement / réinitialisation des codes dans Paramètres, tracés au journal.
- En-têtes HTTP de sécurité fournis : `vercel.json` (Vercel), `public/_headers` (Cloudflare Pages) — HTTPS forcé, CSP (fond de carte OpenStreetMap autorisé), anti-iframe, etc.
- Production : Supabase Auth + RLS (supabase/schema.sql).

### Console Yapithe (intranet) — `#/console`
Gestion des abonnements : génération des clés, essai de 7 jours, encaissements (MTN MoMo, Orange Money, virement, espèces) avec référence obligatoire, prolongation automatique, suspension/résiliation (l'application passe en lecture seule), relances WhatsApp, formules et tarifs, journal. Tables Supabase correspondantes en fin de schema.sql (fonction `encaisser`).
Sur un même appareil, une clé générée dans la console fixe la formule (nombre d'utilisateurs) et l'échéance du profil activé.

### Informations légales
Pied de page du cabinet, mentions légales, politique de confidentialité (loi n° 2024/017 et RGPD), conditions d'utilisation, page Sécurité. Compléter RCCM, NIU et e-mail dans `src/components/legal.tsx` (constante CABINET).

## Mise à jour du 9 décembre 2026 (2)

### Création de profil sans clé
- Parcours : domaine (BTP ou Agriculture) → formulaire court (entreprise, ville, nom du dirigeant, code, devise ; logo et couleur facultatifs) → le dirigeant entre directement dans son espace.
- Essai gratuit de 7 jours (5 utilisateurs). Bandeau « Saisir ma clé d'activation » ; aussi dans Paramètres › Licence.
- À la fin de l'essai sans clé : lecture seule, données conservées.
- La clé doit correspondre au domaine du profil, ne sert qu'une fois ; si elle a été générée dans la console, elle applique la formule (nombre d'utilisateurs) et l'échéance de l'abonnement.

### Acteurs agricoles (profils Agriculture)
- Rôles : exploitant, contrôleur de gestion, comptable, chef d'exploitation, chef d'équipe, magasinier, vétérinaire/conseiller externe, auditeur (voir src/lib/perm.ts).
- Modules : main-d'œuvre (pointage, paie au jour/tâche/sac, relevé WhatsApp, contrats prestataires), magasin (intrants, récolte, alertes), cahier de culture (météo, maladies, traitements, visites), rapports externes (offre acheteur sans coût, rapport bailleur anonymisé, déclaration de campagne, état de la main-d'œuvre).
- L'exploitant peut masquer la marge au chef d'exploitation (Paramètres › Confidentialité).
