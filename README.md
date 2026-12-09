# FabPlan — plans de site événementiel

Application web pour dessiner des **plans d'implantation d'événements à l'échelle réelle** (1 unité = 1 m), dans l'esprit de Vectorworks / Capture / WYSIWYG, mais simple : glisser-déposer, tracés automatiques de barrières, contrôle sécurité et sortie PDF pour le dossier pompiers.

> Version 2 — réécriture complète. Aucune installation, aucun framework : ouvrez `index.html` dans un navigateur récent (ou publiez le dossier sur GitHub Pages).

```bash
python3 -m http.server 8000   # puis http://localhost:8000
```

Cliquez **Exemple** pour voir un plan complet.

## Flux de travail

1. **🗺 Fond de plan**
   - **Carte en ligne géoréférencée** : cherchez l'adresse. Le plan est à l'échelle du terrain et le point 0,0 correspond à l'adresse.
     - **Fond vectoriel OSM** (par défaut, tuiles vectorielles OpenFreeMap, monde entier, sans clé) : bâtiments, voiries à leur largeur réelle, eau, parcs, noms de rues, numéros. Net à toutes les échelles et **vectoriel dans le PDF**. Styles « Plan couleur » et « Plan N&B (pompiers / impression) ».
     - **Import OSM détaillé (figé)** : télécharge la zone visible (bâtiments, voiries, trottoirs, clôtures, arbres, bornes incendie, éclairage, bancs, potelets) et l'enregistre dans le projet : utilisable hors-ligne, et les outils **s'accrochent aux coins et façades des bâtiments**.
     - Fonds images sans clé (tous testés) :
       - **Monde** : OpenStreetMap, CARTO clair / couleur / sombre, satellite Esri, plan Esri, topo Esri, OpenTopoMap (relief), CyclOSM (chemins), Sentinel-2 sans nuages (grands sites).
       - **🇧🇪 Belgique** : orthophotos Flandre/Bruxelles (15 cm) et Wallonie, plan GRB, **plan UrbIS Bruxelles** (couleur ou gris), topo NGI.
       - **Pays voisins** : 🇫🇷 IGN ortho + plan · 🇳🇱 luchtfoto PDOK (8 cm) + BRT · 🇩🇪 basemap.de + orthophoto NRW (10 cm) · 🇨🇭 SWISSIMAGE (10 cm) + carte nationale · 🇱🇺 orthophoto + fond de plan · 🇪🇸 PNOA + IGN Base.
     - **Surcouches** (cochées par-dessus le fond, ex. satellite + rues) : rues et routes, noms de lieux, **cadastre France**, rues NGI, **PICC Wallonie** (bordures, bâtiments, mobilier urbain).
     - **Cartes à clé API** (🔑 dans la boîte « Fond de plan ») : Google satellite / plan (Map Tiles API), Mapbox satellite / Streets, MapTiler, Azure Maps (imagerie Bing), Stadia, Thunderforest, Ordnance Survey (UK). Chaque service a une offre gratuite limitée ; la clé est gardée **uniquement dans le navigateur** (jamais dans le projet, le PDF ni le lien de partage — un destinataire sans clé voit le plan sans ce fond). Restreignez la clé à votre domaine dans la console du fournisseur.
   - **Plan DAO (DXF)** : plan d'architecte, levé de géomètre, plans officiels GRB (Flandre), PICC (Wallonie), UrbIS (Bruxelles)… Import **vectoriel** (lignes, polylignes avec arcs, cercles, ellipses, splines, textes, blocs, cotations), **choix des calques**, gris lisible ou couleurs du DAO, traits nets à tous les zooms. Unités lues dans le fichier (mm, cm, m…).
     - **Géoréférencé automatiquement** s'il est en **Lambert belge 72**, **Lambert 2008**, **Lambert 93** ou **UTM 31/32** : le plan se pose exactement à sa place sur la carte (conversion vérifiée au millimètre près contre PROJ).
     - Plan local (sans coordonnées) : posé à l'échelle au centre de l'écran, à déplacer / tourner / calibrer.
     - Les outils **s'accrochent aux traits du DAO** (murs, bordures…).
     - **DWG** (AutoCAD, exports Capture, Vectorworks…) : lu directement dans le navigateur, puis importé comme un DXF (calques, unités, géoréférencement).
       - Le lecteur (LibreDWG en WebAssembly, ≈ 8 Mo, licence GPL-3.0) est téléchargé depuis jsDelivr la première fois qu'on ouvre un DWG. Il faut donc une connexion internet ce jour-là.
       - Si la lecture échoue (DWG trop récent ou abîmé, hors ligne), FabPlan explique comment le convertir en DXF.
       - Les volumes 3D ACIS (3DSOLID) ne sont pas dessinés. Les faces 3D (3DFACE), les lignes et les polylignes le sont, vues de dessus.
     - **Importer comme élément ★ Mes éléments** (dans la fenêtre d'import) : un modèle DWG/DXF (scène, structure, objet exporté de Capture…) devient un élément de bibliothèque. Il est vu de dessus à l'échelle, réutilisable dans tous les plans et posé au centre de l'écran.
   - **Plan fourni (PDF ou image)** : PDF d'architecte, export DWG, scan… Si l'échelle du PDF est connue (1:200…), le calage est automatique. Sinon, **Calibrer** : 2 clics + la distance réelle. Glisser-déposer du fichier sur le plan accepté.
   - **🧭 Orienter la carte** : fait tourner toute la carte (carte en ligne, fond vectoriel, import OSM figé, plans importés) pour **aligner les rues et bâtiments sur la grille**. Curseur et pas de ±0,1° / 1° / 15°, ou **📐 Aligner sur 2 points** : cliquez le long d'une rue ou d'une façade, ce trait devient horizontal / vertical. Les objets déjà posés tournent avec (ils restent au même endroit sur le terrain, coordonnées GPS inchangées), la flèche du nord du PDF suit, l'accroche aux bâtiments OSM fonctionne toujours. « N ↑ » remet le nord en haut.
   - **Ajuster le fond importé** (automatique après l'import, ou double-clic sur le fond, ou ✥ dans Calques) : glisser = déplacer, **coins = redimensionner** (proportions gardées, coin opposé fixe), **rond = tourner** (0/90/180/270° prioritaires, Maj = pas de 15°, Alt = libre), barre avec largeur / hauteur / angle exacts, ±90°, opacité, calibrage.
   - **Caler un fond sur un autre (3 points)** : bouton 🎯 (dans Calques, dans « Fond de plan » ou dans la barre d'ajustement du fond). Étape 1 : cliquez 3 repères sur le fond à caler (angles de bâtiment, carrefours… bien écartés). Étape 2 : ce fond devient transparent, cliquez les 3 mêmes repères sur l'autre fond, dans le même ordre. Le fond est déplacé, tourné et mis à l'échelle pour que les repères se superposent au mieux ; l'écart restant est affiché. Une carte géoréférencée (OSM, ortho) est seulement déplacée. Retour arrière = annuler un point, Échap = quitter, Ctrl+Z = annuler le calage.
2. **Glisser-déposer** les éléments depuis la bibliothèque (ou clic = placé au centre). Plus de 70 éléments à leurs dimensions réelles :
   - scènes, ailes, régie FOH, tours delay, écrans LED
   - tentes 3×3 → chapiteaux 20×30, stands, containers, **pieds / lestages**
   - bars, food trucks, cuisines, frigos, caisses
   - tables, mange-debout, chaises
   - **★ Mes éléments** : vos propres objets (nom, taille, couleur, forme, image vue de dessus), gardés dans le navigateur, copiés dans le plan, exportables / importables
   - armoires 16 → 400 A, groupes électrogènes, raccordement, mâts d'éclairage, **éclairage de secours (BAES)**
   - **sorties de secours**, extincteurs, poteaux incendie, poste de secours, DAE, point de rassemblement, stewards
   - **sanitaires, eau & déchets** : WC, WC PMR, urinoirs, bloc sanitaire, lave-mains, douches, **points d'eau potable**, raccordement eau / égout, poubelles, conteneurs
   - entrées / contrôles, sorties, **accès pompiers**, parkings, point de référence, textes
- **Épaisseur des traits** (barre d'outils) : curseur « Traits » de 20 % à 150 %, touches **[** et **]**. Avec « suivant le zoom », les traits s'affinent quand on zoome au-delà de 1:190, sinon ils grossiront avec le plan. C'est un réglage d'affichage, mémorisé dans le navigateur. Les PDF et PNG gardent les épaisseurs réelles. Les largeurs physiques ne changent jamais : bande d'un chemin, d'une allée, d'une voie pompiers ou véhicules, épaisseur d'un mur.
- **Déplacer le texte d'un élément** : sélectionnez l'objet ou la zone, puis glissez son texte. Le décalage est gardé quand on déplace l'objet. « ↺ Remettre le texte à sa place » dans les propriétés.
- **Menus repliés au démarrage** : les catégories de la bibliothèque et de l'onglet Objets s'ouvrent d'un clic, et une recherche les ouvre toutes.

3. **Tracés automatiques** : cliquez l'outil, puis les points sur le plan (double-clic, Entrée ou clic droit pour terminer, clic sur le 1er point pour fermer, Maj pour des angles de 15°).
   - **Alignements prioritaires 0° / 90° / 180° / 270°** : dès que le segment est à moins de 8° de l'horizontale ou de la verticale, il s'y cale (même avec « Aimanter » décoché), même si le curseur est accroché à un objet ou à la grille (l'autre coordonnée de l'accroche est gardée). Un trait violet pointillé le signale. C'est aussi vrai quand on déplace un sommet : il s'aligne sur ses voisins, et entre deux voisins on obtient l'angle droit. La poignée de rotation des objets et des fonds se cale sur 0/90/180/270° à ±5°. **Alt** = tracé ou rotation libre.
   - **Repérage « en face » (carrés et rectangles faciles)** : le point se cale sur le même X ou le même Y qu'un sommet déjà posé du tracé (le 1er point en priorité) ou qu'un coin d'objet voisin. Des guides bleus pointillés le montrent. Pour fermer un rectangle, il suffit de viser à peu près le 4e coin. Une ligne de grille plus proche que l'objet reste prioritaire.
   - **Supprimer un point** d'un polygone, d'une zone ou d'un tracé sélectionné : **clic droit** ou **Alt+clic** sur le sommet, ou cliquer le sommet (il passe en bleu) puis **Suppr**. Il reste au moins 3 points pour une forme fermée, 2 pour un tracé. Ctrl+Z annule. Pour ajouter un point, glisser le rond au milieu d'un côté.
   - **Références officielles Global Truss des coins** dans la nomenclature, selon la série (F34 : F34C21 ; F44P : F44C21P…) :

     | Jonction | Référence |
     |---|---|
     | Coin 2 directions 45° / 60° / 90° / 120° / 135° | C19 / C20 / C21 / C22 / C23 |
     | Coin 3 directions 90° | C30 |
     | T 3 directions | T35 |
     | T 4 directions | T40 |
     | Croix 4 directions | C41 |
     | Croix 5 directions | C55 |

     La référence est écrite **sur le plan** à côté de chaque coin, pour tous les éléments truss (lignes, tours, portiques, grills, et jonctions entre éléments fusionnées). Elle est lisible quel que soit le zoom et reprise dans le PDF. Elle est aussi listée dans les propriétés de la ligne (« Coins / jonctions »). Il n'y a pas de cube aux extrémités libres ni aux jonctions droites d'une ligne : ce ne sont pas des pièces.
   - **Coins de truss** : en traçant une ligne de truss, chaque changement de direction se cale sur un coin du catalogue (45°, 60°, 90°, 120°, 135° ou droit). L'info-bulle affiche « coin 90° ✔ ». Même chose en déplaçant un sommet. Alt = libre (coin hors catalogue signalé).
   - **Heras** (panneaux 3,5 m, plots, colliers), **Nadar** (2,5 m), **crash barrière** (modules 1 m, semelle côté public), ganivelle. Le nombre d'éléments est compté en direct.
   - **Longueurs fixes** : un panneau Heras fait 3,5 m, point. Le tracé s'adapte aux panneaux (et pas l'inverse) : chaque segment est recalé sur un nombre **entier** d'éléments, en dessinant comme en déplaçant un sommet.
   - **Chevauchement uniquement manuel** : maintenir **Alt** en dessinant / en déplaçant un sommet donne une longueur libre ; le dernier panneau chevauche alors le précédent (dessiné décalé, « chevauch. x m », plot supplémentaire compté). Un chevauchement non autorisé est signalé en rouge et dans le contrôle ; bouton **« Ajuster en éléments entiers »** : il recale tous les segments, y compris celui de fermeture d'un tracé fermé, sans créer d'autre chevauchement (le dernier sommet est replacé pour que ses deux segments tombent juste). En déplaçant un sommet entre deux voisins, les deux segments restent aussi en éléments entiers.
   - **Barrièrage automatique** autour d'une sélection (rectangle avec marge, côtés en panneaux entiers), **crash barrière en front de scène** en un clic (modules entiers).
   - **Zones** : zone public (surface × densité = effectif), périmètre, backstage, zone interdite, technique.
   - **Circulations** : allées, **voie pompiers 4 m**, chemins d'évacuation (largeur réelle dessinée), câbles électriques (longueur + mou).
3 bis. **Places assises** (catégorie Places assises) :
   - **Bloc de chaises / gradin** : nombre de places par rang et de rangs, **largeur de siège, espacement entre sièges, profondeur et pas des rangs**, **allée centrale**, **allée tous les N sièges**, **allées transversales tous les N rangs**, quinconce, lettres de rang et numéros. Redimensionner le bloc à la souris recalcule places et rangs. Le total de places est compté (rapport, PDF) et le contrôle signale les rangs trop longs (> 16 sièges entre allées) et les passages trop étroits (< 35 cm).
   - **Tables en grille (banquet)** : rondes Ø1,5 / Ø1,8, rectangulaires, sets brasserie, mange-debout ; colonnes × rangées, espace entre tables, chaises dessinées autour, nombre de couverts.
   - **Chaises ou tables dans une zone (polygone)** : dessinez la zone point par point (forme libre, en L, triangle…). Les chaises ou les tables la remplissent au maximum : chaque rang prend toute la largeur libre, à la marge près.
     - **Tourner le remplissage** dans la zone : boutons ±1° / ±15°, touche **R** (+15°, Maj+R = −15°), champ « Orientation des rangs », ou « Plus long côté » pour des rangs parallèles au plus long côté.
     - **Retourner** : les chaises regardent de l'autre côté, avec le même nombre de places.
     - **Allées dessinées** : tracez une « Allée dans les chaises » (bouton ✏ Tracer une allée, ou bibliothèque Mobilier, largeur 1,2 m réglable) en travers, en long ou en biais. Les places dessous sont retirées et se recalculent quand on déplace l'allée. Une allée ou un couloir d'évacuation normal marche aussi.
     - **Type de table** changeable à tout moment : rondes Ø1,2 / 1,5 / 1,8 / 2,1, carrées, rectangulaires, brasserie, table pliante (un côté), mange-debout, ou **sur mesure** (forme ronde ou rectangle, dimensions). Les places par table suivent le modèle choisi, et restent modifiables à la main. Même liste pour les tables en grille.
     - **Sets brasserie** (table + 2 bancs, 2,2 × 0,5 / 2,2 × 0,7 large / 2,0 / 1,8 m) : élément « Sets brasserie dans une zone », ou type de table dans une zone ou une grille. Les bancs sont dessinés le long de la table, les sets sont posés bout à bout dans la rangée (« Espace entre tables dans une rangée », 0,3 m par défaut) et le quantitatif compte tables, bancs et places. Le « Set brasserie (table + 2 bancs) » seul est aussi dessiné ainsi.
     - **Contenu** : une zone passe de chaises en rangs à tables (et inversement) sans redessiner le polygone.
     - **🎯 Optimiser** : essaie toutes les orientations et garde celle qui donne le plus de places.
     - Mêmes réglages que le gradin (siège, pas des rangs, allées tous les N sièges / N rangs, lettres de rang) ou que les tables (modèle, places, espace). Les places comptent dans le rapport et le PDF.
3 ter. **Plans intérieurs** : **murs** (tracé avec épaisseur), **portes**, **portes de secours** (simples / doubles, largeur comptée dans la capacité d'évacuation), fenêtres, poteaux, escaliers, **salle** (zone avec effectif). Les portes et fenêtres **s'accrochent sur le mur** le plus proche et s'orientent toutes seules.
3 quater. **Dessin & annotations** : flèches, traits, **main levée**, rectangles, ellipses ; **zone parking** (nombre de places estimé), **camping** (nombre de tentes et de personnes), **circulation véhicules** et **flux public** (flèches de sens).
4. **Mesurer** (📏 Coter, touche M) : les cotes s'accrochent aux coins, bords et centres des objets et **restent sur le plan**. Sélectionnez 2 objets pour voir la distance bord à bord et centre à centre.
5. **Cartes indicatives** : sur chaque élément, une bulle d'info (titre + lignes libres : responsable, téléphone, consignes…), reliée à l'objet et déplaçable.
6. **📋 Rapport**
   - **Capacité maximale selon les sorties de secours, par pays** (onglet Projet → Réglementation, plein air / salle) :
     | Pays | Règle appliquée |
     |---|---|
     | 🇧🇪 Belgique (défaut) | AR 7/7/1994 : 1 cm / pers., sortie ≥ 0,80 m, 2 sorties dès 100 pers., 2 + n au-delà de 500 |
     | 🇫🇷 France | ERP CO 36-38 : UP 0,90 / 1,40 / n × 0,60 m, 100 pers. / UP, + 1 sortie par 500 au-delà de 500 |
     | 🇩🇪 Allemagne | MVStättV § 7 : 1,20 m / 200 pers. (salle), 1,20 m / 600 pers. (plein air), ≥ 2 issues |
     | 🇨🇭 Suisse | AEAI / VKF : 0,60 m / 100 pers., sortie ≥ 0,90 m |
     | 🇬🇧 Royaume-Uni | Purple Guide : 82 pers. / m / min × temps d'évacuation, plus grande sortie supposée bloquée |
     | 🇪🇸 Espagne | CTE DB-SI 3 : P / 200 (plein air P / 600), plus grande sortie inutilisable |
     | 🇮🇹 Italie | DM 19/08/1996 : module 0,60 m, 50 pers. (salle) / 250 pers. (plein air) |
     | ⚙️ Personnalisée | personnes par mètre, largeur minimale, sortie bloquée… selon les prescriptions reçues |

     Le contrôle compare l'effectif de chaque zone public à la capacité de ses sorties et indique le nombre de sorties et la largeur manquants. Chaque sortie affiche sa contribution (ex. « 3 UP → 300 pers. »).
   - **Zones dans des zones / zones voisines** : une zone public sans sorties suffisantes s'évacue par ses **passages libres**. Exemples : un dancefloor au milieu de la plaine, un bar collé à une zone public. Un passage libre est un bord de la zone sans barrière ni mur, qui donne sur la zone qui l'entoure ou sur une zone voisine.
     - Chaque ouverture continue compte comme un passage, avec sa largeur. Une ouverture laissée dans des Heras donne un passage de la largeur de l'ouverture.
     - L'effectif de la zone intérieure s'ajoute à la charge de la zone qui la reçoit, dont les sorties doivent suffire.
     - La surface de la zone intérieure n'est pas comptée deux fois.
     - Sélectionnez une zone pour voir ses passages **en vert** sur le plan et le détail dans Propriétés → Évacuation.
   - **Sorties éloignées** : une sortie posée sur la clôture du site, loin du bord de la zone public (jusqu'à 60 m), compte pour la zone la plus proche si le chemin est libre, sans barrière ni mur à traverser. Le chemin s'affiche en pointillé vert quand la zone est sélectionnée.
   - **Heras en vue précise** :
     - Chaque plot est dessiné à ses vraies dimensions, perpendiculaire à la clôture, avec les trous, les tubes des panneaux (Ø 4 cm) et le **collier** aux jonctions. Il y a un seul plot par jonction, y compris aux angles.
     - De loin, un halo garde la clôture lisible.
     - **Plots (bases)** : béton 33 kg (72 × 23 cm), caoutchouc / PVC 25 kg (65 × 22 cm) ou plastique lesté 18 kg (60 × 20 cm). Le poids total des plots (lest au sol) est affiché.
     - **Étais (jambes de force)** : un tous les 3 panneaux, tous les 2, ou un par panneau, chacun avec son plot. Ils se placent côté intérieur, ou à gauche / à droite au choix. Ils sont comptés dans les propriétés et le rapport.
   - **Sorties et entrées dans les Heras / Nadar** : déposez une sortie de secours, une sortie, une entrée ou un accès secours sur une ligne de barrières.
     - Elle s'accroche à la ligne, se cale sur les panneaux et devient une **ouverture**.
     - Les panneaux en face sont retirés du quantitatif, et les plots et colliers sont recomptés.
     - **Passage libre réel** : l'ouverture est dessinée avec sa largeur libre au sol, entre les plots (le demi-plot de chaque côté mord sur le passage). Exemple : 1 panneau Heras de 3,5 m retiré donne 3,27 m libres. En vert si la sortie a sa largeur, en rouge « ⚠ trop étroit » sinon, avec une alerte au rapport. En posant une sortie, assez de panneaux sont retirés pour garantir la largeur demandée.
     - La **flèche traverse l'ouverture et pointe vers l'extérieur** : côté opposé à la zone public desservie, ou à l'intérieur d'une clôture fermée. Bouton « ⇅ Inverser le sens » dans les propriétés : seule la flèche s'inverse, le texte reste en place. Les textes des objets tournés de 180° restent toujours à l'endroit.
     - Une sortie dans l'axe de la clôture n'est pas « bloquée ». Une sortie posée en travers l'est toujours.
     - Les entrées ouvrent la clôture mais ne comptent pas comme sorties de secours.
   - **Sanitaires & eau** : WC (femmes / hommes), urinoirs, WC PMR, robinets d'eau potable, lave-mains requis selon l'effectif (repères Purple Guide, ratios modifiables) comparés à ce qui est sur le plan.
   - **Contrôle sécurité** (indicatif) : distance aux sorties, sorties bloquées par une barrière, extincteur à moins de 15 m des risques, groupes électrogènes, voie pompiers (largeur, obstacles), DAE, poste de secours, chevauchements.
   - **Quantitatif** : panneaux, plots, mètres linéaires, surfaces, nombre d'éléments (export CSV).
   - **Liste d'implantation** : coordonnées X/Y depuis un **point de référence** physique, + **GPS** si le plan est géoréférencé (CSV / Excel, GPX). C'est ce qui garantit qu'**on implante sur le terrain exactement ce qui est sur le plan**.
7. **🖨 Plan PDF** : A4 → A0, **échelle normalisée exacte** (1:100, 1:200, 1:250, 1:500…), cartouche (événement, client, auteur, date, indice), nord, échelle graphique, encadré sécurité, **légende avec quantités**, case **visa service prévention / pompiers**. Export en SVG vectoriel possible.

8. **Onglet Objets** : liste de tous les objets par catégorie et par groupe, recherche (réf., nom, fournisseur), clic = sélectionner et centrer, 👁 masquer et 🔒 verrouiller objet par objet. **Groupes** (Ctrl+G / Ctrl+Maj+G) : un clic sélectionne tout le groupe, nom de groupe modifiable.
9. **Aligner / répartir** (sélection de plusieurs éléments, onglet Propriétés) :
   - **Aligner** les bords gauches, droits, hauts, bas ou les centres. La référence est toute la sélection ou le 1er élément sélectionné ; s'il y a des éléments verrouillés 🔒, ce sont eux.
   - **Répartir** à espaces égaux ou à entraxes égaux, horizontalement ou verticalement, entre le 1er et le dernier.
   - **Sur une largeur** : répartir les éléments sur X m. Un message s'affiche s'ils ne tiennent pas.
   - **Espacement fixe** : X m entre chaque élément.
   - Un groupe entièrement sélectionné bouge d'un bloc. Tout est annulable (Ctrl+Z).
9. **Fiche par objet** (Propriétés → Notes) : fournisseur, contact, statut (à commander, confirmé, livré, installé…), notes, repris dans la liste d'implantation CSV.
10. **🔗 Partager** : lien de consultation **en lecture seule** (client, prestataires, pompiers). Le plan est compressé dans le lien lui-même, rien n'est envoyé à un serveur. La personne peut naviguer, voir les objets, le rapport, imprimer, et « Modifier une copie » si elle le souhaite. Les fonds importés (images, PDF, OSM figé) ne sont pas inclus ; les cartes en ligne oui.

11. **Truss & levage** (bibliothèque) : **uniquement les éléments du catalogue Global Truss**.

     | Série | Section | Éléments droits (m) |
     |---|---|---|
     | F32 | échelle 29 cm | 0,25 · 0,5 · 0,75 · 1 · 1,5 · 2 · 2,5 · 3 · 3,5 · 4 · 4,5 · 5 |
     | F33 | triangle 29 cm | 0,22 · 0,25 · 0,5 · 0,75 · 1 · 1,5 · 2 · 2,5 · 3 · 3,5 · 4 |
     | F34 | carré 29 cm | 0,21 · 0,29 · 0,5 · 0,65 · 0,75 · 1 · 1,5 · 2 · 2,5 · 3 · 3,5 · 4 |
     | F44P | carré 40 cm | 0,5 · 1 · 1,5 · 2 · 2,5 · 3 · 4 |

   - Un élément droit ne propose que les longueurs de sa série. Une valeur hors catalogue est ramenée à la plus proche.
   - Tours, portiques et grills : on coche les éléments utilisés (ex. pas de 0,5 m en stock). La hauteur et la longueur de poutre sont ramenées à la valeur réalisable la plus proche.
   - **Coins** : un coin Global Truss n'est pas un simple cube. C'est une pièce avec des **branches** qui sortent dans chaque direction, d'environ **50 cm hors tout** (ex. F34C21 = 500 × 500 mm ; 25 cm par branche quand deux branches sont opposées, comme dans un T). Le coin est dessiné comme une seule pièce : le cœur épouse l'angle (onglet, sans carré qui dépasse à 120° ou 135°) et les branches en partent, avec un contour d'ensemble ; idem en vue 3D et dans l'export Structure. Une ligne tracée avant ce modèle affiche « ⚠ Manque » dans ses propriétés, avec un bouton **↔ Recaler en coins + éléments entiers**. Chaque coin est identifié d'après les éléments qui s'y raccordent :
     - coin 2 directions à 45°, 60°, 90°, 120° ou 135° ;
     - T 3 directions, croix 4 directions ;
     - coins 3D en tête de tour : portique = coin 2 directions vertical, grill = coin 3 directions.
     - Les cubes communs à plusieurs éléments sont fusionnés et comptés une seule fois dans l'export Structure. C'est le cas d'une ligne qui part d'un sommet d'une autre (T) ou d'une ligne posée au niveau du cube d'une tour.
     - Un angle absent du catalogue (ex. 100°, ou un T qui n'est pas à 90°) est entouré en orange sur le plan et signalé dans le contrôle et la nomenclature.
   - Chaque pièce porte sa **référence Global Truss** (F34200 = F34, 2 m ; F44200P), reprise dans la nomenclature et le CSV de l'export Structure.
   - Les anciens plans (section + largeur libres) passent sur la série la plus proche (carré 29/30 → F34, carré 40 → F44P, triangle → F33, échelle → F32).
   - **Élément droit** (horizontal ou vertical), **cube / angle**, **tour** (embase 60 cm, embase lourde 80 cm, cube en tête), **portique** (goal-post), **grill sur 4 tours**, **ligne de truss** tracée au clic.
   - En traçant une ligne, chaque segment s'accroche sur « branche(s) de coin + éléments entiers ». Une extrémité libre se termine sur un élément droit, sans cube. Quand la ligne tourne, le sommet précédent devient un coin et le segment est recalculé pendant le tracé. **Alt** donne une longueur libre ; le manque est alors signalé en rouge.
   - Hypothèse : branches de 50 cm hors tout pour toutes les séries et tous les angles (valeur relevée pour F34C21) ; à vérifier sur la fiche du fabricant pour les coins à 45/60/120/135° et la série F44P.
   - Les longueurs sont décomposées avec **les éléments cochés de la série** et le moins de pièces possible : 9,5 m = 4 + 4 + 1,5.
   - Chaque élément a sa **hauteur** (« bas du truss à … m »). Le **code couleur** suit la longueur :

     | 0,25 m | 0,5 m | 0,75 m | 1 m | 1,5 m | 2 m | 2,5 m | 3 m | 4 m | cube | embase |
     |---|---|---|---|---|---|---|---|---|---|---|
     | gris | rose | violet | rouge | orange | bleu | turquoise | vert | jaune | noir | brun |

   - **🧊 3D** : vue 3D (orbite), **iso**, **dessus**, **face** et **côté** avec graduations de hauteur et contexte du plan (scène, tentes… à leur hauteur indicative).
     - En face, en côté ou de dessus, **glisser un truss le déplace, hauteur comprise**. L'aimant suit une grille de 5 cm et accroche les niveaux des autres truss (dessus de tour, dessous de cube) ; Alt désactive l'aimant.
     - **PgUp / PgDn** montent ou descendent l'élément de 25 cm (Maj : 1 m).
   - **🏗 Structure** : vues dessus / face / côté / iso **colorées par longueur**, niveaux cotés, repères des éléments.
     - **Nomenclature** par section, largeur et longueur, avec cubes, embases et **poids indicatif**.
     - Sorties : impression / PDF, SVG et CSV. Elles couvrent tout le plan ou la sélection.
   - ⚠ Les poids sont indicatifs. Les charges admissibles, l'élingage et le lestage se valident avec les tables du fabricant et, si besoin, un ingénieur structure.

12. **Passages de câble** (bibliothèque « Passages de câble (tracé) ») : **ils se dessinent comme les barrières**, avec un tracé par modèle.
   - **Modèles** : piéton 2 canaux (module 1 m), moyen 3 canaux pour véhicules légers, lourd 5 canaux pour camions et engins de secours, PMR à rampes douces (modules de 0,9 m).
   - **Tracé** : un clic par point, double-clic pour finir. Chaque segment s'accroche sur un nombre entier de modules ; **Alt** donne une longueur libre, et le dernier module chevauche alors le précédent (signalé). Le tracé peut faire des angles. Le bouton « Ajuster en éléments entiers » est disponible comme pour les barrières.
   - **Quantités** : modules, **embouts** aux deux bouts d'un tracé ouvert (sauf modèle piéton), longueur, poids indicatif.
   - **Croisements** : chaque câble posé au sol qui traverse une allée, une voie pompiers ou une circulation véhicules est détecté. Les câbles aériens ou enterrés sont ignorés.
     - **« Poser les passe-câbles manquants »**, dans les propriétés du câble (ou de l'allée) et dans le rapport, dessine un tracé dans l'axe du câble. Le modèle suit l'usage, et la longueur couvre la largeur, biais compris.
   - **Contrôle** : passage manquant, modèle piéton sur une voie véhicules, passe-câble trop court. Un passe-câble n'est ni une barrière ni un obstacle : il ne bloque pas une sortie, une voie pompiers ni un passage d'évacuation, et il n'apparaît pas dans le barrièrage automatique.
   - Dimensions et poids sont indicatifs ; la charge admissible se vérifie chez le fournisseur.

Également : utilisable au doigt sur tablette (**pincer pour zoomer**), calques (masquer / verrouiller), annuler / rétablir, copier / coller, sauvegarde automatique dans le navigateur, projet `.fabplan.json`, export PNG.

### Où trouver un plan DAO du site ?

Comme les architectes :
- **Le lieu / l'organisateur** : la salle, le parc ou la ville a presque toujours le DWG/DXF du site ou du bâtiment (service technique, régisseur).
- **Le géomètre** : un levé topographique (DWG en Lambert 72) pour les sites complexes ou les grands événements.
- **Données officielles gratuites (Belgique), déjà en Lambert 72** :
  - Flandre : **GRB** (bâtiments, voiries, parcelles) en DWG/DXF sur le « Download Loket » de Digitaal Vlaanderen.
  - Wallonie : **PICC** (bordures, bâtiments, mobilier urbain, très détaillé) en DXF/DWG sur le Géoportail de Wallonie.
  - Bruxelles : **UrbIS** en DXF/DWG sur le site de paradigm.brussels (UrbIS Download).
  - Cadastre : parcelles du SPF Finances (CadGIS).
- **France** : cadastre en DXF par commune (cadastre.data.gouv.fr), en Lambert 93.

## En ligne sur fabri.live/fabplan : comptes et plans sur le serveur

Hors ligne (fichier local, GitHub Pages), FabPlan marche comme avant : Enregistrer / Ouvrir des fichiers `.fabplan.json`. Sur un serveur PHP (OVH), un bouton **👤 Connexion** apparaît à côté de « Exemple ». Une fois connecté, il devient **☁ Mes plans** : enregistrer le plan actuel, le mettre à jour, l'ouvrir depuis n'importe quel ordinateur, le supprimer. Chaque compte ne voit que ses plans.

### Envoyer le site par FTP (action manuelle)

1. Une seule fois, dans GitHub : *Settings → Secrets and variables → Actions → New repository secret*. Créer `FTP_SERVER` (ex. `ftp.cluster0XX.hosting.ovh.net`), `FTP_USERNAME` et `FTP_PASSWORD`. On les trouve dans l'espace client OVH, *Hébergements → FTP-SSH*.
2. Pour publier : onglet **Actions → « Déploiement FTP — fabri.live/fabplan » → Run workflow**. Les tests tournent d'abord, puis seuls les fichiers modifiés sont envoyés dans `/www/fabplan/`.
   - Le dossier distant se change au lancement.
   - **ftps** chiffre le mot de passe ; choisir **ftp** seulement si l'hébergeur refuse ftps.
   - **Simulation** liste les fichiers sans rien envoyer.
3. Ne sont jamais envoyés : `tests/`, `.github/`, `api/config.php`, la base SQLite.

### Base de données

Sans configuration, l'API crée une base **SQLite** dans `fabplan/data/`, protégée par `.htaccess`. Pour utiliser MySQL OVH :
1. Créer la base dans *Hébergements → Bases de données*.
2. Par FTP, copier `api/config.sample.php` en **`api/config.php`** sur le serveur et remplir `dsn`, `db_user` et `db_pass`.

Les tables `fp_users`, `fp_plans` et `fp_attempts` se créent toutes seules. `config.php` reste sur le serveur : le déploiement ne l'écrase pas.

### Relier les comptes existants du site

Dans `api/config.php`, mettre `'auth' => 'external'` et décrire la table des utilisateurs de ton site dans `'external'` : nom de la table, colonnes identifiant/e-mail, nom, mot de passe haché. Si les utilisateurs sont dans une autre base, ajouter `ext_dsn`, `ext_user` et `ext_pass`.

FabPlan **lit** cette table pour vérifier le mot de passe, sans jamais la modifier. Formats reconnus :
- `password_hash` PHP (bcrypt, argon2) ;
- WordPress 6.8+ (`$wp$…`) ;
- anciens WordPress / phpBB (`$P$…`, `$H$…`).

L'inscription FabPlan est alors fermée ; `register_url` affiche un lien « Créer un compte sur le site ». Exemple WordPress : table `wp_users`, id `ID`, login `['user_email', 'user_login']`, nom `display_name`, hash `user_pass`.

### Sécurité

- Mots de passe hachés (`password_hash`).
- Session en cookie `HttpOnly` / `SameSite`, renouvelée à la connexion.
- Écritures uniquement en JSON (protection CSRF).
- 10 échecs de connexion par adresse IP → blocage de 15 minutes.
- `config.php` et `lib.php` ne sont pas servis.
- Plans limités à 25 Mo (réglable).

## Raccourcis

| Touche | Action |
|---|---|
| V / H / M / T | Sélection / main / coter / texte |
| Molette, Espace + glisser, clic droit + glisser | Zoom, déplacer la vue |
| Glisser un objet | Déplacer (aimantation : objets voisins puis grille 0,5 m ; Alt = libre) |
| Alt + glisser | Copier |
| Flèches (Maj) | Déplacer de 10 cm (1 m) |
| R / Maj+R | Rotation ±90° |
| [ / ] | Traits plus fins / plus épais (affichage) |
| Ctrl+Z / Ctrl+Y / Ctrl+D / Ctrl+C / Ctrl+V | Annuler / rétablir / dupliquer / copier / coller |
| F | Tout voir |
| Suppr | Supprimer |
| Ctrl+G / Ctrl+Maj+G | Grouper / dissocier |

## Structure

```
index.html            interface
css/app.css           styles + mise en page d'impression
js/geom.js            géométrie (distances, aires, enveloppes…)
js/catalog.js         bibliothèque d'éléments et leur dessin SVG, quantitatifs
js/store.js           document, historique, sauvegarde
js/view.js            rendu (zoom, grille, objets, cartes, poignées)
js/tools.js           souris, clavier, glisser-déposer, tracés, accroche
js/background.js      fonds : cartes en ligne (tuiles), images, PDF, calibrage
js/vector.js          fond vectoriel (décodeur de tuiles MVT → SVG) et import OSM détaillé (Overpass)
js/dwg.js             lecture des DWG (LibreDWG WebAssembly chargé à la demande) → DXF, puis import DAO
js/truss.js           truss : catalogue Global Truss (séries, longueurs, références), décomposition, géométrie 3D, nomenclature
js/cables.js          passages de câble : modèles, croisements câble × circulation, pose automatique
js/view3d.js          vue 3D / iso / dessus / face / côté (canvas), déplacement en hauteur
js/structure.js       export structure (vues colorées par longueur, nomenclature, PDF / SVG / CSV)
js/evac.js            évacuation entre zones (imbriquées / voisines) par les passages libres
js/rules.js           règles par pays (capacité des sorties) et ratios sanitaires
js/report.js          contrôle sécurité, quantitatif, implantation, PNG, feuille PDF
js/ui.js              panneaux (bibliothèque, propriétés, calques, projet)
js/demo.js            plan d'exemple
vendor/pdfjs/         lecteur PDF (pdf.js, Apache 2.0) pour l'import hors-ligne
tests/unit.test.js    tests unitaires (Node)
tests/e2e.test.js     tests dans un vrai navigateur (Playwright + Chromium)
```

## Tests

- Serveur (API PHP + interface « Mes plans », avec un vrai `php -S`) : `node tests/server.test.js`.

```bash
node tests/unit.test.js
npm install && npx playwright install chromium && node tests/e2e.test.js
```

Les vérifications de sécurité sont des aides : le service prévention et les pompiers restent seuls juges de la conformité.
