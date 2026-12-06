# FabPlan — Plan de site festival & scène

Application web (zéro dépendance, fonctionne hors-ligne) pour dessiner des **plans de site de festival / plans de scène** à l'échelle réelle, dans l'esprit d'AutoCAD / VectorWorks, et inspirée de traffic-chart / oneplan : le plan produit est directement utilisable par les **pompiers (dossier de sécurité)**, les **techniciens** et l'**installation**.

## Lancer l'application

Ouvrir `index.html` dans un navigateur, ou servir le dossier :

```bash
cd fabplan
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Cliquez sur **Exemple** pour charger un plan de festival complet de démonstration.

## Ce qu'on peut placer (bibliothèque)

Tous les blocs sont dessinés à **l'échelle réelle (1 unité = 1 mètre)** et redimensionnables :

- **Scènes & backstage** : scène (dimensions, hauteur de podium, charge kg/m², issues), régie FOH, loges
- **Électricité** : coffret 16A, armoires 32A / 63A / 125A / 250A / 400A, tableau divisionnaire, bornes CEE 16A / 32A / 63A, raccordement réseau / transfo HT-BT, groupe électrogène, tracé de câble
- **Barrières & clôtures** : barrière **Heras**, barrière **Nadar**, **crash barrière**, clôture de site, portail
- **Chapiteaux & tentes** : 3×3, 5×5, chapiteau 10×10 (effectif, issues, ERP)
- **Restauration** : bars, food trucks
- **Mobilier** : tables rondes / rectangulaires
- **Éclairage** : mâts d'éclairage, projecteurs / lyres
- **Secours & sanitaire** : extincteurs, issues de secours, point de rassemblement, poste de secours, DAE, sanitaires
- **Accès & signalétique** : entrées, parkings, flèche nord, annotations texte

## Étiquetage normalisé

Chaque objet reçoit une **référence automatique** (`SC-01`, `ELEC-03`, `HER-12`, `EXT-02`…) et une **étiquette conforme** avec codes couleur usuels des plans de sécurité :

- électricité jaune/noir — tension, intensité, différentiel 30 mA, section câble, **NFC 15-100**
- extincteur rouge — type, **NF EN 3**, date de contrôle
- issue de secours verte — n°, largeur libre, **BAES**, éclairage de sécurité
- point de rassemblement bleu — capacité, balisage

Les étiquettes sont dessinées à l'échelle sur le plan (activables via « Étiquettes »).

## Fonctions

- **Double mode Vectorworks / SketchUp** : le plan 2D à l'échelle réelle (style Vectorworks) + bouton **🎲 3D** = vue isométrique avec **volumes extrudés** (scènes, chapiteaux, mâts d'éclairage selon leur hauteur…) façon SketchUp, fond de carte projeté au sol, déplacement toujours possible dans la 3D

- Glisser-déposer depuis la bibliothèque : **l'objet est placé au centre de l'écran**, déplacement avec **aimantation** sur grille métrique (0,5 m, `Alt` = libre, **flèches du clavier** = déplacement fin), rotation (poignée ronde, `Maj` = pas de 15°), redimensionnement par les poignées ; tous les objets ont une zone de clic élargie
- **Fond de carte géoréférencé** (bouton 🗺) autour d'une adresse géocodée, placé à **l'échelle réelle** (1 px = x m calculé automatiquement depuis lat/zoom) sur le calque « Fond de carte » avec attribution © :
  - **OpenStreetMap** (plan vectoriel, monde entier — couvre la Belgique)
  - 🇧🇪 **NGI / geo.be** — carte topo fédérale belge (toute la Belgique)
  - 🇧🇪 **Flandre — orthophoto la plus récente** (Digitaal Vlaanderen, 15 cm) et **plan de base GRB** (topographie / cadastral)
  - 🇧🇪 **Wallonie — orthophotos les plus récentes** (SPW, 25 cm, WMS EPSG:3857)
  - 🇫🇷 **Orthophoto IGN Géoportail** (France)
  - **13 bases de cartes** organisées par région : 🇧🇪 Belgique (NGI geo.be, Flandre ortho 15 cm + GRB, Wallonie SPW 25 cm), 🇫🇷 France (IGN orthophoto + Plan IGN v2), 🌍 monde (OpenStreetMap, ESRI satellite & plan, CARTO Voyager/Positron, OpenTopoMap, OSM Humanitaire)
  - **Fonds tuilés multi-résolution (live)** : plus d'image figée — le moteur recharge les **tuiles natives au zoom courant** (jusqu'au z21 selon la source), les lignes restent **nettes à tous les zooms** ; idem en export SVG/PDF (tuiles à la résolution d'impression)
  - **Galerie de prévisualisation** : à l'ouverture du formulaire (ou bouton 🔍), chaque carte est **testée à l'endroit choisi** (vraie tuile) et affichée en **vignette cliquable** avec ✓/✗ ; si la source choisie ne répond pas, **repli automatique** vers une carte qui marche
  - URL tuilée perso (`{z}/{x}/{y}`), image depuis une URL, ou fichier local — **DXF / KML / GeoJSON importés restent vectoriels dans le plan** (SVG natif, net à tous les zooms, export SVG/PDF vectoriel)
- **Import de fond en (presque) tout format** (bouton 🗺 → « Fichier », ou **glisser-déposer directement sur le plan**) : images (png/jpg/svg…), **DXF AutoCAD** (avec choix de l'unité : m/cm/mm), **KML / GeoJSON**, **CSV de points levés GPS** (lat;lon ou x;y → points nommés PT-xx)
- **Mise à l'échelle d'un fond importé** : outil **📐 (touche G)** → 2 clics sur le fond + distance réelle entre les 2 points → le fond passe automatiquement à l'échelle réelle (1 px = x m), ou champ « m/pixel » dans les propriétés
- **Calques** avec visibilité par couche (scènes, élec, barrières, secours…)
- **Zoom au mètre près** : molette autour du curseur + menu déroulant **1:20 → 1:2000** (zoom à l'échelle exacte, 96 dpi) + échelle courante affichée en permanence (1:N et 1 m = X px)
- Zoom molette, panoramique (outil main / clic droit / espace), règles graduées en mètres, ajuster à la vue
- Outil **cotation** (distances en mètres), sélection multiple (Shift / rectangle)
- Annuler / rétablir, dupliquer, supprimer (raccourcis clavier)
- Panneau de propriétés complet par objet + aperçu de l'étiquette normée
- **Tests automatisés** : `tests/smoke.test.js` (27 tests unitaires) + `tests/app.test.js` (12 tests d'intégration qui bottent l'app avec un DOM simulé et simulent souris/clavier : placement, déplacement, rotation, redimensionnement, marquee, zoom, démos, exports) — exécutés par la CI à chaque push
- **Enregistrement / ouverture** du projet en `.json`

## Export pour le dossier sécurité (pompiers) et les prestataires

- **SVG** et **PNG** haute résolution du plan
- **PDF / impression** avec mise en page professionnelle : échelle au choix (**1:100 à 1:1000**), formats **A3 → A0 paysage**, **cartouche** (événement, titre, échelle, date, dessinateur, **visa SDIS**, indice), **légende automatique** des symboles utilisés, **flèche nord** et **échelle graphique**

## Structure

```
index.html          interface
css/app.css         thème
js/library.js       bibliothèque des 32 blocs à échelle réelle
js/store.js         état, historique, refs, sauvegarde JSON
js/labels.js        étiquetage normé
js/render.js        moteur de rendu SVG (grille, règles, sélection)
js/interact.js      outils et interactions souris/clavier
js/panel.js         bibliothèque, calques, propriétés
js/export.js        SVG / PNG / JSON / feuille d'impression
js/fond.js          fond de carte Internet (OSM / IGN / image perso) géoréférencé
js/demo.js          plan de démonstration
js/main.js          amorçage
```
