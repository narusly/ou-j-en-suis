# Où j'en suis

Appli mobile pour suivre où j'en suis dans mes **animés**, mes **séries** et mes **scans** (mangas, manhwas, manhuas).
Elle s'installe sur l'écran d'accueil de l'iPhone comme une vraie appli, marche hors ligne et reste gratuite :
pas de compte, pas de serveur, pas de publicité.

**Appli en ligne : https://narusly.github.io/ou-j-en-suis/**

## Fonctionnalités

- **Ajout par recherche** : on tape un titre, l'appli récupère l'affiche, le nombre d'épisodes ou de chapitres et les saisons
  (AniList pour les animés et les scans, TVmaze pour les séries). Ajout à la main possible si un titre est introuvable.
- **Bouton +1** sur chaque titre en cours, avec annulation. Pour les séries, passage automatique à la saison suivante.
- **Statuts** : en cours, à voir (ou à lire), terminé, en pause, abandonné. Une fenêtre propose de noter le titre quand on arrive au bout.
- **Sorties** : prochains épisodes des animés et des séries suivis (jour et heure, à l'heure locale) et épisodes déjà sortis
  pas encore vus, avec un badge sur l'onglet.
- **Notes et avis** : note sur 10 et commentaire libre par titre ; titre affiché modifiable (pour mettre le titre français).
- **Stats** : temps estimé passé devant les écrans, épisodes et chapitres, activité des 7 derniers jours, répartition par statut, mieux notés.
- **Sauvegarde** : export dans un fichier (partage iOS → « Enregistrer dans Fichiers ») et réimport, en remplaçant ou en fusionnant.
- Mode clair et mode sombre selon le réglage du téléphone.

## Installer sur iPhone

1. Ouvrir l'adresse de l'appli dans **Safari**.
2. Toucher **Partager**, puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Ouvrir l'appli depuis sa nouvelle icône.

Sur iPhone, l'appli installée et Safari ne partagent pas leurs données : il vaut mieux installer l'appli avant d'ajouter des titres.

## Données et confidentialité

La liste, les notes et les avis sont stockés **uniquement sur le téléphone** (`localStorage`). L'appli demande au navigateur
un stockage persistant, et un rappel invite à exporter une sauvegarde tous les 30 jours.

Seules deux choses quittent le téléphone : les recherches de titres et les identifiants des titres à mettre à jour, envoyés à
[AniList](https://anilist.co) et [TVmaze](https://www.tvmaze.com). Les données de TVmaze sont sous licence
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Technique

- HTML, CSS et JavaScript sans framework ni étape de compilation, aucune dépendance.
- **PWA** : manifeste et service worker. Les fichiers de l'appli sont servis depuis le cache puis mis à jour en arrière-plan ;
  les affiches déjà vues restent en cache (400 au plus) ; les API passent toujours par le réseau.
- **AniList** (GraphQL) : recherche, puis mise à jour groupée par lots de 50 titres (`id_in`), avec le prochain épisode diffusé.
- **TVmaze** (REST) : recherche, puis fiche complète avec épisodes et prochain épisode (`embed[]=episodes&embed[]=nextepisode`),
  appels espacés pour respecter la limite de 20 requêtes par 10 secondes.
- Mise à jour automatique à l'ouverture de l'appli, au plus toutes les 3 heures.
- Hébergement gratuit sur GitHub Pages.

```
index.html             structure de la page
style.css              styles (mobile d'abord, clair et sombre)
app.js                 logique : données, API, vues, sauvegarde
sw.js                  service worker (hors ligne)
manifest.webmanifest   installation sur l'écran d'accueil
icons/                 icônes (générées par tools/make_icons.py)
tests/e2e.py           test de bout en bout (Playwright)
```

## Lancer en local

```bash
python -m http.server 8000
```

puis ouvrir http://localhost:8000.

## Tests

`tests/e2e.py` joue un parcours complet dans Chrome en émulation iPhone 13, avec les vraies API : ajouts (recherche et à la main),
+1 et annulation, passage de saison, fin d'un titre et note, fiche, filtres, sorties, stats, export puis réimport, rechargement,
ouverture hors ligne, mode sombre, remise à zéro. Les captures d'écran vont dans `tests/captures/`.

```bash
pip install playwright
python tests/e2e.py
```
