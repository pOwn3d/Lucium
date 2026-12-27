# Fonctionnalités qui manquent à Lucium face aux autres navigateurs (novembre 2026)

Ce document est une liste, rien d'autre : aucune de ces fonctions n'est codée, et aucune n'est recommandée ni écartée. Il a été établi le 21 novembre 2026 en comparant `docs/fonctions.md` et `src/shared/features.ts` (point de départ) avec Arc, Zen, Vivaldi, Opera, Edge, Chrome, Firefox, Safari, Brave, Orion, SigmaOS, DuckDuckGo, Mullvad, Tor, Floorp (carte 737).
Chaque ligne cite au moins une source (page officielle, documentation, notes de version ou presse). Les lignes déjà présentes dans Lucium ont été retirées après recherche dans `src/` et dans `docs/fonctions.md` (voir « Ce qui a été écarté »).
Une mention « **heurte un principe : …** » signale une idée qui touche un principe de `AGENTS.md` et `GOVERNANCE.md` (pas de télémétrie, de compte, de synchronisation par serveur, de service d'IA en ligne, d'offre payante, rien qui sorte de la machine sans choix explicite). La fonction reste listée, sans jugement.

## Comment lire les tableaux

- « *(à confirmer)* » ou « à vérifier » : la fonction existe chez le navigateur cité, mais la page n'a pas été relue mot pour mot, ou la recherche dans `src/` ne prouve pas à elle seule l'absence dans Lucium (un mot-clé introuvable n'est pas une preuve). À rouvrir avant toute décision.
- ✓ : page citée lue pendant la recherche. ○ : adresse officielle connue, page non relue.
- « état : `docs/…` » renvoie au document du dépôt qui décrit déjà l'écart.
- Arc n'est plus développé activement ; ses fonctions sont citées pour comparaison.

## Sommaire

1. [Onglets : disposition et structure](#1-onglets--disposition-et-structure)
2. [Espaces, page de démarrage, barre latérale et fenêtres](#2-espaces-page-de-démarrage-barre-latérale-et-fenêtres)
3. [Historique et signets](#3-historique-et-signets)
4. [Barre de commandes et recherche dans la page](#4-barre-de-commandes-et-recherche-dans-la-page)
5. [Gestes, clavier et personnalisation de l'interface](#5-gestes-clavier-et-personnalisation-de-linterface)
6. [Mode lecture, média et traduction](#6-mode-lecture-média-et-traduction)
7. [Vie privée : blocage, empreinte, navigation privée](#7-vie-privée--blocage-empreinte-navigation-privée)
8. [Réseau](#8-réseau)
9. [Mots de passe, identité et paiements](#9-mots-de-passe-identité-et-paiements)
10. [Sécurité, permissions, mises à jour, contrôle parental](#10-sécurité-permissions-mises-à-jour-contrôle-parental)
11. [Extensions et magasins](#11-extensions-et-magasins)
12. [Productivité : PDF, captures, notes, téléchargements, import et export](#12-productivité--pdf-captures-notes-téléchargements-import-et-export)
13. [Développeurs et automatisation](#13-développeurs-et-automatisation)
14. [Accessibilité et langues](#14-accessibilité-et-langues)
15. [Intégrations macOS](#15-intégrations-macos)
16. [Plate-forme web](#16-plate-forme-web)
17. [Performances et batterie](#17-performances-et-batterie)
18. [Entreprise et administration](#18-entreprise-et-administration)
19. [Ce qui a été écarté (déjà dans Lucium)](#19-ce-qui-a-été-écarté-déjà-dans-lucium)
20. [À mesurer avant décision](#20-à-mesurer-avant-décision)
21. [Les 15 plus courantes](#21-les-15-plus-courantes)

## 1. Onglets : disposition et structure

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Barre d'onglets horizontale (en option) | Vivaldi, Edge, Chrome, Brave, Firefox, Safari, Opera, Floorp, Orion | Les onglets en rangée au-dessus de la page, au lieu de la seule colonne latérale de Lucium. | https://help.vivaldi.com/page/23/?term=sync ; https://microsoft.com/en-us/edge/features/vertical-tabs (bascule vertical/horizontal) |
| Barre d'onglets sur n'importe quel bord (haut, bas, côtés) | Vivaldi | Réglage « Position de la barre d'onglets » : haut, bas, gauche ou droite. | https://help.vivaldi.com/page/23/?term=sync |
| Barre d'onglets sur plusieurs rangées | Floorp | Les onglets passent à la ligne au lieu de rétrécir ou de défiler. | https://docs.floorp.app/docs/features/ |
| Défilement horizontal de la barre d'onglets (onglets de largeur fixe) | Vivaldi | Les onglets gardent leur taille et la barre défile à la molette ou par flèches. | https://vivaldi.com/blog/tips/desktop-tips/page/38/ |
| Groupes d'onglets natifs : nom, couleur, repliable, dans la barre elle-même | Chrome, Edge, Firefox (141), Safari, Brave, Opera (îlots) | Regrouper des onglets sous une étiquette colorée qu'on replie ; Lucium a des dossiers et n'a « aucun groupe d'onglets » (hors extensions). | https://support.mozilla.org/kb/tab-groups ; https://developer.chrome.com/docs/extensions/reference/api/tabGroups |
| Enregistrer un groupe, le fermer puis le rouvrir plus tard | Chrome (Brave, Firefox selon un fil Opera) | Un groupe fermé reste rangé et se rouvre d'un clic ; proche des dossiers et sessions de Lucium, sans le groupe lui-même. | https://9to5google.com/2021/08/23/chrome-tab-group-save-option/ ; https://forums.opera.com/post/319034 |
| Piles d'onglets à deux niveaux (Tab Stacks) | Vivaldi, Floorp 12.17 | Des onglets empilés sur une seule place, la pile s'ouvre sur une seconde rangée. | https://help.vivaldi.com/?p=1108 ; https://vivaldi.com/blog/desktop/desktop-releases/vivaldi-tabs-two-level/ ; https://alternativeto.net/news/2026/8/floorp-12-17-adds-tab-stacks-container-choice-workspace-icon-picker-and-improved-zen-mode/ |
| Piles en accordéon | Vivaldi | Une pile se déplie à droite sur la même rangée, se referme au clic ailleurs. | https://vivaldi.com/blog/vivaldi-introduces-accordion-tabs-and-command-chains/ |
| Îlots d'onglets créés automatiquement selon le contexte (Tab Islands) | Opera | Les onglets ouverts depuis une page sont regroupés seuls en îlot coloré, avec un réglage pour couper la création automatique. | https://opera.com/features/tab-islands ; https://forums.opera.com/post/319034 |
| Rangement automatique des onglets en groupes nommés | Edge (« Organiser les onglets »), Arc (Tidy Tabs) | Une commande regroupe les onglets ouverts par thème et nomme les groupes. **heurte un principe : service d'IA en ligne** (si le regroupement passe par un modèle hébergé ; faisable par règles locales). | https://www.microsoft.com/edge/features/vertical-tabs?form=M ; https://www.howtogeek.com/888738/ways-arc-transforms-your-web-browser-experience/ |
| Vue d'ensemble des onglets en grille de vignettes | Safari (« Afficher la vue d'ensemble des onglets »), Chrome et Opera (recherche d'onglets avec aperçus) | Un écran avec toutes les pages en vignettes, pour choisir ou fermer ; Lucium a le panneau de ⌃Tab et la recherche, pas la grille. | https://support.apple.com/guide/safari/welcome/mac *(page exacte à confirmer)* |
| Menu d'actions d'onglets dans la barre d'outils (onglets ouverts et récemment fermés, avec recherche) | Edge | Un bouton unique qui liste les onglets ouverts et fermés récemment. | https://www.microsoft.com/edge/features/vertical-tabs?form=M |
| Rouvrir une fenêtre fermée (liste des fenêtres récemment fermées, raccourci) | Firefox (Historique › Fenêtres récemment fermées), Vivaldi (corbeille des onglets et fenêtres) | Rouvre une fenêtre entière avec tous ses onglets ; Lucium rouvre le dernier onglet, les espaces mis de côté et la session au lancement. Le raccourci de Firefox est à confirmer. | https://support.mozilla.org/en-US/questions/1256608 ; https://forum.vivaldi.net/post/310861 |
| Corbeille d'onglets fermés au bout de la barre (clic du milieu = rouvrir le dernier) | Vivaldi | Bouton en fin de barre qui liste jusqu'à 25 onglets et fenêtres fermés. | https://forum.vivaldi.net/post/310861 |

## 2. Espaces, page de démarrage, barre latérale et fenêtres

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Page de démarrage / de nouvel onglet à tuiles (Speed Dial) | Vivaldi, Opera, Safari (Page de démarrage), Chrome (raccourcis), Firefox (Accueil) | Un nouvel onglet affiche des tuiles de sites, signets, sites fréquents ; Lucium ouvre la barre de commandes à la place. | https://help.vivaldi.com/page/4/?term=sync ; https://blog.google/products/chrome/new-ways-to-customize-chrome-on-your-desktop/ ; https://support.apple.com/en-us/guide/safari/ibrw01514823/16.0/mac/11.0 |
| Sections réglables de la page de démarrage (favoris, liste de lecture, onglets récemment fermés) | Safari | L'utilisateur choisit les sections montrées ; Safari propose aussi « onglets iCloud » (**heurte un principe : synchronisation par serveur** pour cette section seulement). | https://support.apple.com/en-us/guide/safari/ibrw01514823/16.0/mac/11.0 |
| Fond d'écran du nouvel onglet (catalogue, image perso, sélecteur de couleur) | Chrome, Firefox (138+), Vivaldi, Safari (une image par groupe d'onglets) | Image ou couleur derrière la page de nouvel onglet, avec rafraîchissement quotidien possible. | https://blog.google/products/chrome/new-ways-to-customize-chrome-on-your-desktop/ ; https://support.mozilla.org/en-US/kb/customize-your-wallpapers/revision/293207 |
| Page d'accueil réglée par l'utilisateur (URL fixe pour un nouvel onglet ou au lancement) | Chrome, Firefox, Edge, Vivaldi, Safari | Choisir l'adresse chargée par un nouvel onglet. *(Lucium a « Au lancement » mais pas d'adresse de nouvel onglet : à confirmer.)* | https://support.mozilla.org/en-US/kb/customize-your-wallpapers/revision/293207 *(page Accueil Firefox, à confirmer)* |
| Barre d'état en bas de la fenêtre (zoom, actions de page, pause, état du chargement) | Vivaldi | Une rangée basse avec zoom, actions de page, bouton « Faire une pause ». | https://betanews.com/2020/09/07/vivaldi-3-3/ ; https://help.vivaldi.com/article/edit-toolbars/ |
| Mode pause (« Break Mode ») | Vivaldi | Masque la page, montre le fond de la page de démarrage ; un bouton rend la page. | https://betanews.com/2020/09/07/vivaldi-3-3/ ; https://alternativeto.net/news/2020/9/version-3-3-of-vivaldi-web-browser-implements-new-break-mode-and-more |
| Partager un espace ou un dossier par lien | Arc | Un lien ouvre l'espace ou le dossier chez un tiers, même sans Arc. **heurte un principe : synchronisation / service par serveur** | https://techcrunch.com/2023/10/27/startup-browser-maker-arc-now-lets-you-share-spaces-folders-and-split-views-with-non-arc-users/ |
| Espaces de travail partageables avec d'autres (Workspaces) | Edge | Un ensemble d'onglets que d'autres personnes rejoignent. **heurte un principe : compte et synchronisation par serveur** | https://support.microsoft.com/en-us/edge/getting-started-with-microsoft-edge-workspaces |
| Toile libre de rassemblement (Easel) | Arc | Une surface pour poser captures, pages, notes, ouvrable en vue scindée ; Lucium a notes et annotations, pas de toile. | https://tidbits.com/2023/05/01/arc-will-change-the-way-you-work-on-the-web/ |
| Barre latérale d'applications fixes (messageries, lecteur, services) avec catalogue | Opera | Une colonne d'icônes d'applications épinglées ; Lucium a les volets web, sans catalogue de services prêts à l'emploi. | https://opera.com/features/workspaces |
| Fenêtre normale flottante, toujours au premier plan | Orion (fenêtres flottantes) | Garder une fenêtre de navigation au-dessus des autres applications ; Lucium ne le fait que pour la mini-fenêtre et l'image dans l'image. | https://blog.kagi.com/orion-features |
| Mode focus : retire toutes les barres, ne laisse que la page | Orion, SigmaOS | Un raccourci masque barres et colonnes ; SigmaOS bloque en plus ses raccourcis tant qu'il est actif. Lucium a le mode compact et le plein écran. | https://blog.kagi.com/orion-features ; https://www.laptopmag.com/features/this-radical-new-browser-wants-to-take-down-chrome-but-will-you-pay-to-use-it |
| Écran scindé à l'intérieur d'un îlot d'onglets | Opera | Une vue scindée vit dans un îlot, entre deux onglets du même îlot. | https://opera.com/features/splitscreen |

## 3. Historique et signets

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Boutons « Retour au début » et « Avance rapide » | Vivaldi | Rewind ramène à la première page d'une série paginée, Fast Forward saute à la page suivante d'une pagination. | https://help.vivaldi.com/article/fast-forward-rewind/ |
| Liste des pages visitées d'un onglet (clic long ou droit sur Précédent/Suivant) | Vivaldi, Chrome, Firefox, Safari, Edge | Un menu des pages de l'onglet pour sauter de plusieurs pages en arrière. Lucium a « Aucune page précédente/suivante » mais aucun menu de liste n'a été trouvé dans le code *(à confirmer)*. | https://help.vivaldi.com/article/fast-forward-rewind/ |
| Historique regroupé par parcours ou par thème (Journeys) | Chrome | Les visites sont regroupées en grappes thématiques, avec recherche. | https://9to5google.com/2022/09/27/chrome-search-history-bookmarks/ *(page sur la recherche d'historique, Journeys à confirmer)* |
| Historique par calendrier ou en visualisation | Vivaldi | Vue de l'historique par jour avec statistiques. *(à confirmer : aucune page officielle consultée)* | https://vivaldi.com/features/tab-management/ *(page générale)* |
| Barre de favoris sous la barre d'outils | Chrome, Firefox, Edge, Safari, Vivaldi, Brave | Une rangée de signets toujours visible sous l'adresse ; Lucium a des favoris en tuiles dans la barre latérale. | https://help.vivaldi.com/article/edit-toolbars/ ; https://chromeunboxed.com/saved-tab-groups-begin-appearing-on-chromes-bookmark-bar/ |
| Mots-clés de signets (taper un mot pour ouvrir un signet) | Firefox, Vivaldi (surnoms) | Un signet porte un mot court qui l'ouvre depuis la barre d'adresse ; Lucium a des mots-clés de recherche, pas de mots-clés de signet *(à confirmer)*. | https://forum.vivaldi.net/post/299472 |
| Signets intelligents / requêtes enregistrées | Firefox | Un dossier dont le contenu vient d'une requête (les plus visités, récents). *(à confirmer : aucune page consultée)* | https://support.mozilla.org/kb/awesome-bar-keyboard-shortcuts *(étiquettes seulement)* |
| Dossier de signets montré comme page de démarrage (Speed Dial) | Vivaldi | Cocher « Speed Dial » sur un dossier en fait une page de tuiles. | https://help.vivaldi.com/page/4/?term=sync |

## 4. Barre de commandes et recherche dans la page

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Préfixes dédiés pour les signets et l'historique (`*`, `^`, `@bookmarks`, `@history`) | Firefox, Chrome, Edge | Taper un symbole restreint la liste aux signets ou à l'historique ; Lucium a `>` (commandes) et `@` (onglets) seulement. | https://support.mozilla.org/kb/search-firefox-address-bar ; https://blog.google/products/chrome/search-your-tabs-bookmarks-and-history-in-the-chrome-address-bar/ |
| Filtre par étiquette dans l'adresse (`+` pour les pages étiquetées) | Firefox | Restreint la liste aux pages portant une étiquette. | https://support.mozilla.org/kb/awesome-bar-keyboard-shortcuts |
| Bouton de recherche unifié : choisir le moteur ou la source avant de taper | Firefox | Un bouton dans la barre d'adresse ouvre la liste des moteurs, signets, onglets, historique. | https://blog.mozilla.org/en/firefox/address-bar/ ; https://support.mozilla.org/kb/search-firefox-address-bar |
| Moteur de recherche distinct pour les fenêtres privées | Firefox, Brave, Vivaldi (DuckDuckGo par défaut) | Un autre moteur par défaut quand on navigue en privé. Lucium a des moteurs par profil, pas un moteur propre à la fenêtre privée *(à vérifier : `private-window.ts`)*. | https://support.mozilla.org/kb/search-firefox-address-bar ; https://vivaldi.com/blog/private-windows-now-more-private/ |
| Chaînes de commandes (enchaîner plusieurs commandes sous un seul nom) | Vivaldi | On compose une suite de commandes du navigateur, lancée par raccourci, geste ou barre de commandes. | https://vivaldi.com/blog/vivaldi-introduces-accordion-tabs-and-command-chains/ |
| Actions de page appelables comme commandes (Page Actions : filtres CSS, effets, zoom par page) | Vivaldi | Appliquer un filtre d'affichage à la page depuis la barre, un raccourci ou un geste ; proche des Retouches de Lucium, sans l'appel comme commande. | https://vivaldi.com/?p=218330 ; https://help.vivaldi.com/page/23/?term=sync ; https://help.vivaldi.com/desktop/tools/ |
| Recherche par catégorie dans la barre de commandes (`note: gâteau`) | Vivaldi | Un mot-clé de catégorie restreint la recherche aux Notes, signets, onglets. *(Lucium a notes et filtres : à confirmer.)* | https://vivaldi.com/it/blog/quick-commands-guide/ |
| Actions du navigateur à taper dans la barre (« effacer l'historique », « vider le cache ») | Chrome (Actions) | L'adresse propose un bouton d'action pour des tâches de réglages. *(Lucium a des commandes : surtout une question de couverture, à confirmer.)* | https://techradar.com/news/chrome-87-has-hidden-actions-that-make-the-address-bar-even-more-useful |
| Recherche dans la page : mots entiers, accents distingués, « tout surligner » | Firefox | Trois cases de la barre de recherche en page ; Lucium a la casse, l'expression régulière et le remplacement. *(à confirmer dans la barre de Lucium)* | https://support.mozilla.org/en-US/kb/search-contents-current-page-text-or-links |

## 5. Gestes, clavier et personnalisation de l'interface

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Gestes de souris personnalisables (créer ses formes, choisir l'action) | Vivaldi | Tracer sa propre forme et la lier à n'importe quelle commande ; Lucium a six gestes fixes. | https://help.vivaldi.com/?p=85 |
| Plus d'actions par geste (fermer les autres, épingler, recherche…) | Vivaldi | La liste d'actions des gestes couvre toutes les commandes, pas six. | https://help.vivaldi.com/?p=85 |
| Gestes à bascule (« rocker ») : gauche puis droite, droite puis gauche | Vivaldi | Les deux boutons de la souris pressés l'un après l'autre naviguent ; réglable depuis 5.4. | https://help.vivaldi.com/scorciatoie/rocker-gestures/ |
| Gestes à la molette (bouton droit + molette = changer d'onglet) | Vivaldi | Tenir le bouton droit et faire défiler change d'onglet. | https://forum.vivaldi.net/post/290620 |
| Gestes avec la touche Alt (pour pavé tactile) | Vivaldi | Tracer le geste en tenant Alt, pour ne pas le confondre avec le clic droit. | https://help.vivaldi.com/?p=85 |
| Sensibilité des gestes réglable | Vivaldi | Un curseur pour la longueur du trait avant que le geste compte. | https://help.vivaldi.com/?p=85 |
| Navigation au curseur (caret browsing, F7) | Firefox, Chrome, Edge | Un curseur de texte dans les pages pour sélectionner au clavier. | https://support.mozilla.org/kb/Keyboard+shortcuts ; ○ https://support.mozilla.org/kb/use-caret-browsing-navigate-web-pages |
| Navigation par Tab dans la barre d'outils, touches d'accès rapide d'une lettre | Vivaldi, Firefox | Parcours complet de l'interface au clavier (documenté en partie dans `docs/accessibilite.md`). | ○ https://help.vivaldi.com/desktop/shortcuts/keyboard-shortcuts/ |
| Feuille de style pour l'interface du navigateur (userChrome.css) | Firefox, Zen, Floorp | Un fichier CSS modifie l'apparence des barres et menus ; Lucium a des Retouches pour les pages et des thèmes d'espace, pas de CSS d'interface. | https://docs.zen-browser.app/guides/live-editing |
| Mods d'interface partageables (catalogue de thèmes et de réglages) | Zen (Mods), Vivaldi (CSS de l'interface) | Des paquets CSS, avec leurs réglages, qu'on installe depuis un registre. | https://docs.zen-browser.app/themes-store/themes-marketplace-preferences ; ✓ https://docs.zen-browser.app/user-manual ; ○ https://help.vivaldi.com/desktop/appearance-customization/custom-ui-modifications/ |
| Thèmes du navigateur installables (hors thèmes d'espace) | Chrome, Edge, Brave, Firefox, Opera | Un thème pour tout le navigateur. | ○ https://support.google.com/chrome/answer/6196234 |
| Barres d'outils modifiables : glisser, ajouter, retirer les boutons | Vivaldi, Firefox, Chrome | « Personnaliser la barre d'outils » : l'utilisateur place les boutons et les commandes. | https://help.vivaldi.com/article/edit-toolbars/ |
| Placer les panneaux à gauche ou à droite indépendamment des onglets | Vivaldi | Panneau latéral et barre d'onglets se placent séparément (Lucium met la barre à gauche ou à droite d'une seule pièce). | https://help.vivaldi.com/article/edit-toolbars/ |
| Thème programmé par heure | Vivaldi | Un thème différent le jour et la nuit selon une heure. *(à confirmer : aucune page consultée)* | https://help.vivaldi.com/page/23/?term=sync *(thèmes, non vérifié)* |
| Menu « Personnaliser Chrome » (volet latéral de thèmes, couleurs, raccourcis) | Chrome | Un volet latéral rassemble couleurs, fond et raccourcis du nouvel onglet. | https://blog.google/products/chrome/new-ways-to-customize-chrome-on-your-desktop/ |

## 6. Mode lecture, média et traduction

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Thèmes de lecture supplémentaires : Auto, Contraste, Gris, thème personnalisé | Firefox | Six fonds au choix plus un thème fabriqué ; Lucium offre clair, sépia, sombre. | https://support.mozilla.org/kb/firefox-reader-view-clutter-free-web-pages |
| Interligne, espacement des lettres, plus de polices dans le mode lecture | Chrome, Edge (préférences de texte) | Des réglages d'interligne, d'espacement et de police ; Lucium a deux polices, la taille et la largeur de colonne. | https://support.google.com/chrome/answer/14218244 ; https://support.microsoft.com/education/use-immersive-reader-in-microsoft-edge-1 |
| Lecture dans un volet latéral à côté de la page | Chrome | Le texte épuré s'ouvre à droite pendant que la page reste affichée. | https://support.google.com/chrome/answer/14218244 |
| Focus de ligne (une, trois ou cinq lignes) | Edge (Lecteur immersif) | Assombrit tout sauf quelques lignes pour guider la lecture. | https://support.microsoft.com/education/use-immersive-reader-in-microsoft-edge-1 |
| Dictionnaire illustré dans le lecteur | Edge (Lecteur immersif) | Un clic sur un mot montre une image qui l'illustre. | https://support.microsoft.com/education/use-immersive-reader-in-microsoft-edge-1 |
| Outils de grammaire du lecteur (syllabes, nature des mots) | Edge | Découpe les mots en syllabes et colore noms, verbes, adjectifs. Microsoft la marque comme retirée (page de stratégie) : à relire avant décision. | https://learn.microsoft.com/fil-ph/DeployEdge/microsoft-edge-browser-policies/immersivereadergrammartoolsenabled |
| Traduction d'un texte sélectionné, d'un mot, d'une zone (pas seulement la page entière) | Safari (sélection), Chrome, Edge, Vivaldi (mot ou page) | Traduire un extrait par le menu contextuel. | ✓ https://help.vivaldi.com/desktop/tools/ ; ○ https://support.apple.com/guide/safari/welcome/mac |
| Traduction des sous-titres / de l'audio d'une vidéo | Chrome (Live Caption traduit), Safari 26 (Live Translation côté système) | Sous-titres générés et traduits. | ✓ https://support.google.com/chrome/answer/10538231 (traitement local ; langues à télécharger) |
| Traduction automatique à l'arrivée sur un site d'une langue choisie | Chrome, Edge, Firefox 150+ | Proposer ou lancer la traduction sans clic. À vérifier : Lucium a « Langues et sites » dans ses réglages. | ✓ https://www.firefox.com/firefox/150.0/releasenotes/ |
| Page about:translations (traduire du texte libre hors page) | Firefox 150 | Zone de saisie de traduction locale. | ✓ https://www.firefox.com/firefox/150.0/releasenotes/ |
| Envoi de l'onglet vers un téléviseur ou une enceinte (Cast) | Chrome, Edge, Opera, Vivaldi | « Diffuser » un onglet ; Lucium le dit impossible (routeur Cast absent d'Electron). | ○ https://support.google.com/chrome/answer/3228345 ; état : `docs/limites-web.md`, `docs/roadmap.md` |
| AirPlay vers un appareil depuis le navigateur | Safari, DuckDuckGo (moteur Apple), Orion | Lecture sur Apple TV / HomePod sans recopier l'écran. | ○ https://support.apple.com/guide/safari/welcome/mac |
| Sous-titres en direct (Live Caption) pour tout son joué par le navigateur | Chrome, Edge (`LiveCaptionsAllowed`) | Transcrire en local l'audio d'un onglet, sans sous-titres fournis par le site. | ✓ https://support.google.com/chrome/answer/10538231 ; ✓ https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies |
| Lecteur vidéo épuré (Duck Player) | DuckDuckGo | Une page de lecteur vidéo sans suivi publicitaire. | ✓ https://duckduckgo.com/duckduckgo-help-pages/privacy/web-tracking-protections |
| Playlist hors ligne (vidéos, podcasts, audio enregistrés) | Brave | Garder des médias dans une liste lisible sans réseau. | ✓ https://support.brave.app/hc/en-us/articles/15872271230221 |
| Lecteur de musique et services audio dans la barre latérale (Spotify, Apple Music, Discord…) | Opera, Opera GX, Vivaldi | Lucium a les volets web et le lecteur multimédia de page ; pas de lecteur musical dédié. | ✓ https://www.opera.com/gx/features/gx-control ; ✓ https://www.notebookcheck.net/Opera-GX-gaming-browser-gets-update-with-new-features.1018495.0.html |
| Vidéo « pop-out » (pastille sur la vidéo pour la détacher) | Opera | Lucium a l'image dans l'image par menu et automatique, pas la pastille. | ○ https://www.opera.com/features/video-pop-out |
| Lecture en vitesse variable, égaliseur, amplificateur de son d'un onglet | Opera (égaliseur), Vivaldi (vitesse) | Réglages audio de la page. | ○ https://help.vivaldi.com/desktop/tools/ |
| Intégration à « Lecture en cours » du Centre de contrôle et touches média | Safari, Chrome, Firefox | Lucium a son lecteur ; l'intégration au Centre de contrôle est à vérifier. | ○ https://developer.mozilla.org/docs/Web/API/Media_Session_API |
| Limite de plage dynamique vidéo (SDR/HDR côte à côte) | Safari 26 (`dynamic-range-limit`), Chrome | Choisir comment SDR et HDR s'affichent ensemble. | ✓ https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ |

## 7. Vie privée : blocage, empreinte, navigation privée

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Dévoilement des alias CNAME (« CNAME uncloaking ») dans le blocage | Brave | Le bloqueur résout le vrai nom derrière un sous-domaine déguisé en première partie. Lucium n'en parle que dans `custom-filter-lists.ts` (aucune résolution). | https://github.com/brave/brave-browser/wiki/Blocking-goals-and-policy |
| Contournement des redirections de suivi (« debouncing ») | Brave | Saute l'étape intermédiaire d'un lien de redirection de suivi et va droit à la page cible. | https://brave.com/privacy-updates/15-grab-bag-3/ |
| Blocage du chargement de traqueurs tiers avant la requête | DuckDuckGo | Bloque le chargement de scripts de traqueurs tiers, au-delà des listes de domaines. | https://duckduckgo.com/duckduckgo-help-pages/company/how-does-duckduckgo-protect-privacy |
| Nettoyage des liens reçus d'autres applications (Mail, Messages) | Safari | Retire les paramètres de suivi aussi des liens venus d'ailleurs. Lucium nettoie les adresses ouvertes et copiées *(à vérifier pour les liens externes)*. | https://www.apple.com/uk/safari/privacy/ |
| Contournement de AMP (« De-AMP ») | Brave | Ouvre la page de l'éditeur au lieu de la copie AMP hébergée par Google. | https://brave.com/en-in/tag/ (page d'étiquette de Brave) |
| Niveaux Basique / Équilibré / Strict avec liste des traqueurs bloqués par site | Edge | Trois niveaux, un compteur et une liste de traqueurs par site. Lucium a 3 niveaux mais pas la liste détaillée par site *(à vérifier dans le panneau du site)*. | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |
| Blocage des cookies tiers comme réglage propre (désactivable par site) | Chrome, Edge, Firefox, Safari, Brave | Un interrupteur « bloquer les cookies tiers » distinct du bloqueur de listes ; à vérifier si le moteur partitionne déjà. | https://privacysandbox.google.com/blog/privacy-sandbox-next-steps |
| Partitionnement total des cookies par site (Total Cookie Protection) | Firefox | Chaque site garde ses cookies dans un coffre séparé. Lucium n'expose pas ce choix (le moteur le fait peut-être seul : à vérifier). | https://www.mozilla.org/en-US/firefox/119.0beta/releasenotes |
| Rognage du « Referer » comme réglage | Firefox, Safari, Brave (par défaut) | Réduit ce que le site précédent apprend du lien suivi. Aucun réglage Lucium trouvé (grep `referrer`). | https://github.com/brave/brave-browser/wiki/Fingerprinting-Protections *(source indirecte : à compléter)* |
| Désactivation de l'audit d'hyperliens (`ping=`) et des `sendBeacon` de suivi | Firefox, Safari, Brave | Coupe les envois qui suivent un clic. Aucun réglage Lucium trouvé. | https://www.apple.com/uk/safari/privacy/ *(page générale : à vérifier)* |
| Gestion des sources de listes de filtres, par catégorie (traqueurs, pop-ups, annoyances, régionales) | Brave, Vivaldi (« Manage Sources ») | Un écran de listes cochables avec descriptions. Lucium a « Listes de filtres » et listes personnalisées, sans cette gestion. | https://help.vivaldi.com/article/privacy-settings/ |
| Niveau « bloquer les traqueurs » sans les pubs, distinct par site | Vivaldi | Trois niveaux : aucun, traqueurs, traqueurs et pubs. Lucium regroupe pubs et traqueurs dans un seul interrupteur. | https://help.vivaldi.com/tr/desktop/privacy/tracking-and-ad-blocking/ |
| Fenêtre de taille arrondie (« letterboxing ») | Mullvad, Tor, Firefox (`privacy.resistFingerprinting`) | La fenêtre s'ouvre à un multiple de 200×100 px, les marges cachent la vraie taille. | https://mullvad.net/en/browser/hard-facts ; ✓ https://support.torproject.org/tor-browser/features/fingerprinting-protections/ |
| Niveaux de sécurité Standard / Plus sûr / Très sûr (JavaScript coupé, médias au clic) | Tor, Mullvad, Brave (Boucliers), Safari (mode Isolement) | Un curseur qui coupe des fonctions web dangereuses d'un coup, JavaScript compris au niveau le plus haut. | https://support.torproject.org/mullvad-browser/what-is-difference-mullvad-browser-tor-browser/ ; ✓ https://blog.torproject.org/new-release-tor-browser-135/ |
| Interrupteur JavaScript par site | Chrome, Firefox (via NoScript), Brave, Safari, Vivaldi | Désactiver JavaScript pour un seul site depuis le panneau du site. Aucun réglage trouvé dans Lucium. | https://mullvad.net/en/browser/hard-facts (NoScript) *(source indirecte : à compléter)* |
| Fuseau horaire et langue uniformisés | Tor, Mullvad | Les pages voient un fuseau et des langues génériques (UTC, `en-US`). Lucium ne touche ni l'un ni l'autre. | https://mullvad.net/en/browser/hard-facts |
| Nouvelle identité en un geste (efface tout, ferme les onglets, change de circuit) | Tor | Coupe le lien entre la navigation passée et la suivante ; Lucium a « Effacer en quittant » et le bouton de mode privé. | https://support.torproject.org/tbb/tbb-39 ; ✓ https://blog.torproject.org/new-release-tor-browser-135/ |
| Protection d'empreinte active par défaut pour tous les sites, avec un seul curseur | Safari | Protection avancée pour tous (pas seulement les fenêtres privées). Chez Lucium, l'empreinte est désactivée par défaut. | https://9to5mac.com/2025/07/29/with-ios-26-safari-will-counter-one-of-the-webs-most-invasive-tracking-methods/ |
| Bruit sur les signaux GPU (WebGL et WebGPU) | Brave | Le bruit de Brave 1.93 couvre aussi WebGPU ; Lucium couvre WebGL et masque le fabricant en Strict, aucune règle WebGPU trouvée. | https://brave.com/privacy-updates/38-webgl-webgpu-fingerprinting-protections |
| Liste de polices limitée aux polices du système | Firefox, Zen | Les pages ne voient que les polices du système et de la langue, en mode strict ou privé. | https://www.firefox.com/firefox/128.0esr/releasenotes/ |
| Choix de la force du « farbling » (aléatoire par session) | Brave | Standard (bruit) ou Strict (blocage) ; Brave a retiré son mode strict en 2023 pour la compatibilité. | https://brave.com/privacy-updates/28-sunsetting-strict-fingerprinting-mode/ |
| Rapport de vie privée consultable par site (traqueurs vus, 30 jours) | Safari | Liste des traqueurs rencontrés par site et de leurs domaines. Lucium a un tableau de bord, sans ce détail historique *(à vérifier)*. | https://www.apple.com/uk/safari/privacy/ |
| Bouton « tout effacer » en un clic avec sites exclus (Fire Button) | DuckDuckGo | Efface onglet, fenêtre ou tout, avec exclusions mémorisées. Lucium a ⇧⌘X par site, pas de bouton global *(à vérifier)*. | https://duckduckgo.com/duckduckgo-help-pages/company/how-does-duckduckgo-protect-privacy ; ✓ https://spreadprivacy.com/introducing-duckduckgo-for-mac/ |
| Verrouillage des fenêtres privées (Touch ID pour les rouvrir) | Safari | Les fenêtres privées se verrouillent quand on s'éloigne ; Touch ID les rouvre. | https://support.apple.com/105028 |
| Protection renforcée des fenêtres privées (traqueurs en plus, liens nettoyés) | Safari | Blocage de traqueurs et nettoyage des liens propres au mode privé (« Private Browsing 2.0 »). | https://webkit.org/?p=15697 |
| Effacement de l'historique par plage de temps (dernière heure, jour, semaine) | Chrome, Firefox, Safari, Edge | « Effacer les données de navigation » avec une durée. Aucune plage trouvée dans l'interface. | https://support.google.com/chrome/answer/95606 *(page voisine : à compléter)* |
| Suppression automatique des cookies à la sortie, pour tous les sites | Firefox | **Déjà là**, vérifié le 26 décembre 2026 : Réglages › Vie privée et sécurité › « Effacer certains sites en partant » : les trois cases « Effacer à la fermeture du dernier onglet du site », « Aussi à la fermeture de Lucium » et « Tous les sites », éteintes par défaut (`siteDataClearOnQuitAll`). | https://support.mozilla.org/bs/kb/recommended-firefox-privacy-and-security-settings-families |
| Durée de conservation de l'historique (purge auto à 30/90 jours) | Chrome (Activity Controls), Vivaldi, Firefox | L'historique se vide seul après un délai. Lucium a `history-days.ts` (affichage) ; aucune purge par délai trouvée. | https://vivaldi.com/features/privacy-security/ |

## 8. Réseau

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| VPN intégré | Opera (gratuit), Edge (Secure Network, 5 Go/mois), Vivaldi (Proton), Brave VPN | Tunnel chiffré fourni dans le navigateur. **heurte un principe : compte (Edge, Vivaldi), service tiers, parfois offre payante** | https://support.microsoft.com/en-us/topic/885472e2-7847-4d89-befb-c80d3dda6318 ; https://www.opera.com/secure-private-browser ; https://www.theregister.com/2025/03/27/vivaldi_proton_vpn/ ; ✓ https://support.brave.app/hc/en-us/articles/15872271230221 |
| Relais de navigation à deux sauts (iCloud Private Relay) | Safari | Cache l'adresse IP aux sites et à l'opérateur. **heurte un principe : compte, service tiers, offre payante** | https://www.apple.com/uk/safari/privacy/ |
| Protection de l'adresse IP en navigation privée | Chrome | Fait passer certains domaines de suivi par un proxy en navigation privée (annoncée en 2025 ; une source indique son retrait : à vérifier). **heurte un principe : service tiers** | https://thehackernews.com/2025/04/google-drops-cookie-prompt-in-chrome.html |
| Fenêtre privée qui passe par Tor | Brave, Tor Browser | Une fenêtre privée dont le trafic part par trois relais ; Brave dit que ce n'est pas l'anonymat du navigateur Tor. | https://support.brave.app/hc/en-us/articles/360018121491 ; ✓ https://support.torproject.org/tor-browser/features/fingerprinting-protections/ |
| Nouveau circuit pour ce site | Tor | Recharge l'onglet avec une autre sortie réseau. | https://support.torproject.org/tbb/tbb-39 |
| Affichage du circuit de l'onglet | Tor | Le menu du site montre le chemin des relais. | https://support.torproject.org/tbb/tbb-39 |
| Isolation des circuits par site | Tor | Chaque site a son propre chemin. **heurte un principe : une dépendance réseau nouvelle, hors du choix par défaut** | https://support.torproject.org/mullvad-browser/what-is-difference-mullvad-browser-tor-browser/ |
| Ponts Tor (contournement de la censure) | Brave, Tor | Entrées non publiques pour atteindre Tor dans les pays qui le bloquent. | https://brave.com/blog/tor-bridges/ |
| Sites en .onion | Brave, Tor | Ouvrir des services onion (et proposer l'adresse onion d'un site quand il l'annonce). | https://brave.com/blog/new-onion-service/ |
| IPFS (`ipfs://`, `ipns://`) | Brave | Ouvrir des contenus du réseau IPFS. | ✓ https://support.brave.app/hc/en-us/articles/15872271230221 |
| Encrypted Client Hello (ECH) | Firefox, Chrome | Cache le nom du site visité dans la poignée de main TLS ; demande un enregistrement DNS HTTPS. Fait par le moteur (Chromium), pas par Lucium : rien à coder tant qu'une mesure ne montre pas qu'il manque. Activité sur une vraie connexion non mesurée ([limites-web.md](limites-web.md), ligne 39). | https://blog.mozilla.org/products/firefox/encrypted-hello/ |
| Mode « HTTPS seul » sans repli, avec exceptions temporaires/permanentes | Firefox | Une page « site sécurisé indisponible » au lieu d'un repli en HTTP (Lucium retombe en HTTP avec un avis après 5 s). | https://support.mozilla.org/kb/https-only-mode-firefox |
| Avertissement sur contenu mixte et formulaire non sécurisé | Chrome, Firefox, Edge | Alerte avant d'envoyer un mot de passe sur une page non chiffrée (Lucium : bandeau « non sécurisé » seulement ; à vérifier). | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |
| Niveaux de protection DoH (décider, repli, refus de repli) et choix de résolveurs | Firefox | Lucium a un DNS chiffré personnalisé, sans niveaux ni refus de repli *(à vérifier)*. | https://blog.mozilla.org/products/firefox/encrypted-hello/ |
| Protection contre la faute de frappe d'adresse (« typosquatting ») | Edge | Avertit quand l'adresse tapée ressemble à un site connu. | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |
| Certificats client (mTLS), cartes à puce | Chrome, Edge, Safari, Firefox | Lucium n'en envoie aucun et le dit ; choix du certificat dans une boîte. | ○ https://support.mozilla.org/kb/certificate-authentication ; état : `docs/limites-web.md` |
| Mandataire par script PAC, en plus du mandataire de Lucium | Chrome, Edge, Firefox | Réglage de mandataire par script PAC. À vérifier côté Lucium (`proxy`). | ○ https://support.mozilla.org/kb/connection-settings-firefox |
| Page « hors ligne » ludique (dinosaure, surf) | Chrome, Edge | Page d'erreur avec un jeu quand le réseau est coupé. | ○ https://support.google.com/chrome/answer/95669 |
| Protection des applications contre les pisteurs (réseau global) | DuckDuckGo (Android) | Bloquer les pisteurs des autres applications ; Android seulement. | ✓ https://duckduckgo.com/duckduckgo-help-pages/privacy/web-tracking-protections |

## 9. Mots de passe, identité et paiements

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Codes à usage unique (TOTP) dans le coffre, remplis comme un mot de passe | Safari (Mots de passe), Chrome (via compte Google) | Le coffre génère le code à six chiffres. Aucune trace dans Lucium (grep `totp`). | https://support.apple.com/guide/safari/ibrwf71ba236 *(source indirecte : à compléter)* |
| Remplissage automatique du code reçu par SMS ou courriel | Safari | Propose le code reçu quand le champ s'affiche. | https://support.apple.com/guide/safari/ibrwf71ba236 |
| Contrôle des mots de passe (fuites, faibles, réutilisés) | Chrome, Edge (Password Monitor), Firefox | Alerte sur les mots de passe compromis, faibles ou réutilisés. Lucium n'a rien de cela. « Faibles/réutilisés » se fait sur la machine ; « fuites » demande une requête (**heurte un principe : réseau sans choix explicite**). | https://support.google.com/chrome/answer/95606 ; https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |
| Clés d'accès dans un gestionnaire (trousseau iCloud, Google, 1Password…) | Chrome, Safari, Edge | Sauvegarde et synchronise les clés d'accès. Lucium n'a pas le droit Apple réservé aux navigateurs ; **heurte un principe : synchronisation par serveur**. | https://support.google.com/chrome/answer/13168025 ; état : `docs/cles-d-acces.md` |
| Clés d'accès dans le coffre local de Lucium (créées et stockées sans le système) | Chrome (gestionnaire Google), Edge, Firefox (par le système) | Un authentificateur de plateforme propre au navigateur. Lucium s'en remet à macOS. | https://support.google.com/chrome/answer/13168025 |
| Proposition « conditionnelle » des clés d'accès dans le champ de connexion | Chrome, Safari | Le champ propose la clé d'accès au clic. Annoncé par le moteur, non vérifié sur de vrais comptes (`docs/cles-d-acces.md`). | https://support.google.com/chrome/answer/13168025 |
| Clé de sécurité matérielle (FIDO2 USB/NFC) vérifiée de bout en bout | Chrome, Edge, Firefox, Safari | Lucium a WebHID ; la connexion par clé FIDO2 n'est pas documentée comme essayée (`docs/cles-d-acces.md`). | https://support.google.com/chrome/answer/13168025 |
| Remplissage automatique des adresses | Chrome, Edge, Firefox, Safari | Enregistre et remplit nom, adresse, téléphone, courriel. Aucune trace dans Lucium. | https://support.google.com/chrome/answer/14271924 |
| Cartes de paiement enregistrées et remplies | Chrome, Edge, Firefox, Safari | Remplit numéro, date, nom ; code de sécurité demandé à chaque fois. Aucune trace dans Lucium. | https://support.google.com/chrome/answer/14271924 |
| Authentification (biométrie ou code Mac) avant chaque remplissage | Chrome | Demande Touch ID avant qu'un mot de passe ou une carte soit rempli ; Lucium la demande pour ouvrir le coffre, pas pour chaque remplissage. | https://blog.google/products-and-platforms/products/chrome/google-chrome-password-manager-new-features/ |
| Partage d'un mot de passe avec un proche | Chrome, Safari | Envoie une entrée à une personne de confiance. **heurte un principe : compte, serveur** | https://support.google.com/chrome/answer/95606 |
| Copier le mot de passe dans le presse-papiers (avec effacement automatique) | Tous les gestionnaires | Écarté pour l'instant dans `docs/gestionnaire-mots-de-passe.md` (§5) : « à décider ». | https://support.google.com/chrome/answer/95606 |
| Remplissage dans les iframes, enregistrement pour formulaires 100 % JavaScript | Chrome, Safari, Firefox | Écarté pour l'instant (§5 du même document). L'identifiant seul à la première étape d'une connexion est fait (22 décembre 2026). | https://support.google.com/chrome/answer/14271924 |
| « Ne jamais enregistrer pour ce site » et fusion `www.` / sans `www.` | Chrome, Firefox, Safari | Listé comme non fait dans le même document. | https://support.google.com/chrome/answer/95606 |
| Notes sécurisées et pièces d'identité dans le coffre | Safari (Mots de passe), Chrome (via compte) | Le coffre garde aussi notes chiffrées, documents, codes Wi-Fi. Lucium garde des identifiants seulement. | https://support.apple.com/guide/safari/ibrwf71ba236 *(source indirecte : à compléter)* |
| Export des mots de passe en CSV | Chrome, Edge, Firefox, Safari (Mots de passe), Brave | Sortir ses identifiants. Lucium l'a écarté (« Ancien coffre abandonné »). | ○ https://support.google.com/chrome/answer/95606 |
| Adresse de courriel masquée à la volée (et retrait des pixels de suivi des courriels) | Safari (Hide My Email), DuckDuckGo (@duck.com), Firefox (Relay) | Crée une adresse relais par site à l'inscription. **heurte un principe : compte, serveur** | https://support.apple.com/guide/safari/ibrw3238d57f ; https://duckduckgo.com/duckduckgo-help-pages/company/how-does-duckduckgo-protect-privacy ; ✓ https://duckduckgo.com/email/ |
| Protection contre le vol de cookies de session (DBSC) | Chrome | Lie la session à une clé matérielle : un cookie volé ne sert plus. Le site doit l'adopter ; macOS « plus tard ». | https://security.googleblog.com/2026/04/protecting-cookies-with-device-bound.html |

## 10. Sécurité, permissions, mises à jour, contrôle parental

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Permission « cette fois seulement » | Chrome | Autoriser la caméra, le micro ou la position jusqu'à la fermeture de la page. Lucium ne propose que autoriser/refuser, mémorisé. | https://developer.chrome.com/blog/one-time-permissions |
| Retrait automatique des permissions des sites non visités | Chrome (Safety Check) | Après une longue absence, position ou micro d'un site sont retirés avec une notice. | https://blog.google/products-and-platforms/products/chrome/google-chrome-safety-update-september-2024/ |
| Notifications silencieuses automatiques pour les sites qui abusent | Chrome | Demande de désactiver les notifications des sites trop bavards ou trompeurs. | https://blog.google/products-and-platforms/products/chrome/google-chrome-safety-update-september-2024/ |
| Vérification de sécurité (« Safety Check ») : une page qui relit extensions, permissions, mots de passe, protection | Chrome | Une liste de ce qui est à corriger. Lucium a « État de Lucium » et des réglages, pas cette liste de contrôle. | https://blog.google/products-and-platforms/products/chrome/google-chrome-safety-update-september-2024/ |
| Navigation sûre (liste d'adresses dangereuses : hameçonnage, logiciels malveillants) | Chrome, Firefox, Safari, Edge (SmartScreen), Opera, Brave | Page d'alerte avant d'ouvrir un site connu comme dangereux. Aucune trace dans Lucium. La version locale (liste téléchargée, vérifiée sur la machine) est la seule compatible ; la version « temps réel » envoie les adresses : **heurte un principe : réseau sans choix explicite**. | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge ; https://techcrunch.com/2024/03/14/googles-safe-browsing-protection-in-chrome-goes-real-time/ |
| Mode de protection « amélioré » (pages visitées et presse-papiers envoyés pour détecter les arnaques) | Chrome | Détection d'arnaques sur serveur. **heurte un principe : envoi de données, service en ligne, IA en ligne** | https://9to5google.com/2026/10/20/safe-browsing-enhanced-protection-updates/ |
| Détection d'arnaque au « support technique » / fausses alertes plein écran | Chrome, Edge | Détection par un modèle (sur l'appareil ou serveur) des pages d'arnaque ; Edge à vérifier. | https://9to5google.com/2026/10/20/safe-browsing-enhanced-protection-updates/ |
| Mode de sécurité renforcé sur les sites peu connus (JIT coupé, etc.) | Edge (Enhanced Security Mode) | Réduit la surface d'attaque du moteur sur les sites inconnus. | https://www.microsoft.com/en-us/edge/features/enhanced-security-mode |
| Mode de blocage extrême (Lockdown) | Safari (via macOS) | Coupe de nombreuses fonctions web pour les personnes à risque. Mode du système, non du navigateur ; à vérifier. | https://www.apple.com/uk/safari/privacy/ |
| Analyse des archives protégées par mot de passe avant ouverture | Chrome | Demande le mot de passe d'une archive suspecte pour la vérifier. En mode amélioré, le fichier part chez Google (**heurte un principe : envoi de données**) ; en mode standard, la vérification reste locale. | https://security.googleblog.com/2024/07/building-security-into-redesigned.html ; https://support.google.com/chrome/answer/6261569 |
| Avertissement « ce fichier peut être dangereux » avant l'enregistrement, par type | Chrome, Edge, Firefox, Safari | Avertissement et confirmation pour exécutables et archives. Lucium pose la quarantaine macOS mais n'avertit pas à l'enregistrement *(à vérifier : `DownloadSettings.tsx`)*. | https://support.google.com/chrome/answer/6261569 |
| Analyse d'un fichier téléchargé (antivirus, signature) | Chrome (Safe Browsing), Edge (SmartScreen) | Avertir avant d'ouvrir un fichier dangereux. **heurte un principe : requêtes réseau vers un service (liste de hachages)** | ○ https://support.google.com/chrome/answer/9890866 |
| Liste de blocage des extensions malveillantes, mise à jour | Chrome, Edge, Firefox | Une liste d'extensions retirées de force. Lucium a la feuille d'examen des permissions, pas de liste de révocation ; **heurte un principe : requête réseau régulière si non facultative**. | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge *(à vérifier pour l'extension)* |
| Écran d'isolation de site (quels processus isolent quels sites) | Chrome, Edge | Un écran du bac à sable du moteur. Lucium a le gestionnaire de tâches et « État de Lucium » ; aucune mention d'isolation de site. | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge *(à vérifier)* |
| Contrôle parental / profil supervisé | Chrome (Family Link), Edge (Family Safety), Safari (Temps d'écran du système) | Filtre de sites, durée d'usage, profil enfant géré par un adulte. **heurte un principe : compte (Family Link, Family Safety)** ; la version système ne demande rien au navigateur. | https://support.google.com/families/answer/7087030 ; https://mediasmarts.ca/using-parental-controls-tip-sheet ; ○ https://support.apple.com/guide/mac-help/use-screen-time-mchl1b4d7b5c |
| Liste de sites interdits protégée par code (filtre local) | Safari (Temps d'écran), Chrome (Family Link) | Une liste « bloquer ces sites » que seul l'adulte peut changer. Lucium a le verrou de l'app, aucune liste de sites interdits. | https://mediasmarts.ca/using-parental-controls-tip-sheet |
| Recherche sécurisée forcée (SafeSearch) | Chrome (supervisé), Edge | Impose le filtre du moteur de recherche. Aucune trace. | https://support.google.com/families/answer/7087030 |
| Mises à jour du moteur sans mise à jour de l'app | Chrome, Edge, Firefox | Correctifs de sécurité du seul moteur, rapides. Lucium suit Electron : mise à jour de l'app entière (`docs/mise-a-jour-chromium.md`). | https://security.googleblog.com/2024/07/building-security-into-redesigned.html *(source indirecte : à compléter)* ; ○ https://support.google.com/chrome/answer/95414 |
| Mise à jour urgente signalée ou imposée quand une faille est exploitée | Chrome, Edge, Firefox | Redémarrage conseillé ou imposé. Lucium vérifie une fois par jour. | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge *(à vérifier)* |

## 11. Extensions et magasins

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Extensions Manifest V2 installables depuis un magasin, avec blocage réseau bloquant complet | Firefox, Brave (liste limitée), Vivaldi/Opera (selon version) | Lucium n'applique le blocage MV2 que pour un dossier chargé à la main ; un MV3 installé normalement n'a pas `webRequestBlocking`. | ○ https://extensionworkshop.com/documentation/develop/porting-a-google-chrome-extension/ ; état : `docs/extensions-compatibilite.md` |
| Extensions au format Firefox (`.xpi`) et magasin Firefox Add-ons | Firefox, Zen, Floorp, Orion | Installer un module depuis addons.mozilla.org. | ✓ https://kagi.com/orion/ ; ○ https://addons.mozilla.org |
| Magasin d'extensions Edge Add-ons / Opera add-ons | Edge, Opera | Magasin propre au navigateur, avec fiche et avis. | ○ https://microsoftedge.microsoft.com/addons ; ○ https://addons.opera.com |
| `chrome.sessions` (rouvrir un onglet fermé depuis une extension) | Chrome, Edge, Brave, Vivaldi, Opera | Lister et restaurer les onglets récemment fermés ; documenté « absent » par Lucium (Vimium). | ○ https://developer.chrome.com/docs/extensions/reference/api/sessions ; état : `docs/extensions-compatibilite.md` |
| `chrome.desktopCapture` | Chrome, Edge, Brave, Opera, Vivaldi | Capture d'écran par une extension (Loom) ; documenté « absent ». | ○ https://developer.chrome.com/docs/extensions/reference/api/desktopCapture ; état : `docs/extensions-compatibilite.md` |
| `chrome_url_overrides` (une extension remplace la page « Nouvel onglet ») | Chrome, Edge, Brave, Firefox, Vivaldi, Opera | Momentum, Toby, etc. | ○ https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages ; état : `docs/extensions-compatibilite.md` |
| `chrome.storage.managed` et `chrome.management.getAll` | Chrome, Edge, Brave | Réglages poussés par une politique ; lister les autres extensions. | ○ https://developer.chrome.com/docs/extensions/reference/api/storage ; ○ https://developer.chrome.com/docs/extensions/reference/api/management ; état : `docs/extensions-compatibilite.md` |
| Extensions dans les onglets privés / dans un conteneur | Chrome, Edge, Brave, Firefox (« Autoriser en navigation privée »), Zen | Choisir une extension qui fonctionne en privé ; Lucium n'en charge aucune dans un onglet privé ni un conteneur. | ○ https://support.mozilla.org/kb/extensions-private-browsing |
| `onAuthRequired` d'un proxy, `requestBody` de `onBeforeRequest`, `getMatchedRules` | Chrome, Edge | API réseau d'extension non fournies ou muettes. | ○ https://developer.chrome.com/docs/extensions/reference/api/webRequest ; état : `docs/extensions-compatibilite.md` |
| Extensions dans une application web installée (PWA) / dans la mini-fenêtre | Chrome (PWA, extensions limitées) | Utiliser un gestionnaire de mots de passe dans une fenêtre d'application web. | ○ https://web.dev/learn/pwa/installation |

## 12. Productivité : PDF, captures, notes, téléchargements, import et export

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Commentaires et annotations dans le PDF (surligner, texte, dessin), avec liste latérale | Firefox 145+, Edge, Chrome (main levée) | Écrire sur le PDF ouvert dans le navigateur. À vérifier : la visionneuse de Lucium est celle du moteur, aucune annotation PDF n'est écrite dans `src/`. | ✓ https://heise.de/-11073569 ; ✓ https://www.microsoft.com/edge/features |
| Remplir et signer un formulaire PDF, valider une signature numérique | Edge, Safari, Firefox | Remplir un PDF puis le renvoyer, ou vérifier une signature. | ✓ https://www.microsoft.com/edge/features ; ○ https://support.mozilla.org/kb/view-pdf-files-firefox-or-choose-another-viewer |
| Réorganiser, fusionner, faire pivoter les pages d'un PDF | Firefox 150 (réordonner), 153 (fusion par glisser-déposer) | Manipuler les pages dans la visionneuse. | ✓ https://www.firefox.com/firefox/150.0/releasenotes/ ; ✓ https://www.firefox.com/firefox/153.0/releasenotes/ |
| Reconnaissance de texte (OCR, Live Text) dans une image ou un PDF numérisé | Safari, Chrome (Lens), Edge | Sélectionner, copier ou chercher du texte dans une image. Chrome/Lens : **heurte un principe : service en ligne**. | ○ https://support.apple.com/guide/safari/welcome/mac ; ✓ https://www.macrumors.com/2024/08/01/google-lens-ai-chrome-desktop/ |
| Notes jointes à une page avec capture dans la note, notes qui suivent le site | Vivaldi (Notes + Capture), Edge | Lucium a des notes ; le lien note ↔ page affichée et la capture dans la note sont à vérifier. | ✓ https://vivaldi.com/desktop/ |
| Historique du presse-papiers intégré au navigateur | Edge (via Windows) | Retrouver ce qu'on a copié dans le navigateur ; aucun équivalent sur macOS. | ○ https://support.microsoft.com/windows/clipboard-in-windows |
| Collections (rassembler pages, textes, images, exporter vers Word/Excel) | Edge | Cartons de recherche. Un rapport de 2026 dit que Collections est retirée d'Edge 149 : à revérifier. | ✓ https://www.ncbar.org/2026/04/07/whats-new-in-microsoft-edge/ |
| Lien vers un fragment de texte (`#:~:text=`) généré par un menu | Chrome, Edge, Safari 16.1+ (Highlights), Firefox | Copier le lien vers un texte surligné. | ○ https://developer.mozilla.org/docs/Web/URI/Reference/Fragment/Text_fragments |
| Téléchargements multi-segments (parallèles) | Opera, Chrome (par drapeau) | Fractionner un fichier en parties. | ○ https://chromeenterprise.google/policies/ (drapeau `enable-parallel-downloading`) |
| Page enregistrée en `.mhtml` ou `.webarchive`, PDF avec options (marges, en-têtes, fond) | Safari (`.webarchive`), Chrome (MHTML par drapeau), Firefox (PDF) | Lucium a l'enregistrement PDF avec adresse ; formats d'archive et options d'impression sont à vérifier. | ○ https://support.apple.com/guide/safari/welcome/mac |
| Aperçu avant impression propre au navigateur (mise en page, échelle, pages, en-têtes) | Chrome, Edge, Firefox | Fenêtre d'aperçu et de réglages. À vérifier : Lucium utilise la boîte du système. | ○ https://support.google.com/chrome/answer/1069693 |
| Assistant d'import des signets, historique, mots de passe, cartes depuis les autres navigateurs | Chrome, Edge, Firefox, Vivaldi, Opera | Lucium importe signets et historique ; l'import des **cookies et mots de passe** est documenté « impossible dans Electron ». | ○ https://support.mozilla.org/kb/import-data-another-browser ; état : `docs/roadmap.md` |
| Gestionnaire de profils nommés hors du navigateur (`about:profiles`) | Firefox | Gérer des profils nommés ; Lucium a des copies datées et un export chiffré. | ○ https://support.mozilla.org/kb/profile-manager-create-remove-switch-firefox-profiles |
| Reprise de session après plantage avec choix des onglets à rouvrir | Firefox, Chrome, Vivaldi | Page « Restaurer » avec cases. | ○ https://support.mozilla.org/kb/restore-previous-session |

## 13. Développeurs et automatisation

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Mode appareil (émulation de téléphone, tablette, rotation, tactile) | Chrome, Edge, Firefox (mode adaptatif), Safari | Voir un site à la taille d'un téléphone. À vérifier : les DevTools d'Electron l'ont, l'accès et le raccourci sont à confirmer. | ✓ https://developer.chrome.com/docs/devtools/device-mode ; ✓ https://firefox-source-docs.mozilla.org/devtools-user/responsive_design_mode/ |
| Remplacement de l'agent utilisateur par site (déjà jugé « à écarter ») | Vivaldi, Opera, Edge (DevTools), Safari (menu Développement), Brave | Se faire passer pour un autre navigateur sur un site. Lucium se présente comme Chrome, sans choix par site. | ○ https://help.vivaldi.com/desktop/tools/  ; le document `docs/competitive-gap-analysis.md` cité à l'origine n'est pas dans le dépôt |
| Audit Lighthouse intégré | Chrome, Edge | Note de performance, accessibilité, SEO d'une page. | ✓ https://developer.chrome.com/docs/devtools/lighthouse |
| Inspecteur d'accessibilité (arbre, contrastes, daltonisme) | Firefox, Chrome, Edge, Safari | Voir la page comme un lecteur d'écran. | ✓ https://developer.chrome.com/docs/devtools/accessibility/reference ; ✓ https://developer.mozilla.org/en-US/docs/Tools/Accessibility_inspector |
| Panneau Performance, trace et profileur | Chrome, Edge, Firefox (Firefox Profiler) | Analyser le temps de rendu et le CPU d'une page. | ✓ https://developer.chrome.com/docs/devtools/performance/reference |
| Limitation réseau et CPU, simulation hors ligne | Chrome, Edge, Firefox, Safari | Reproduire un mauvais réseau. | ✓ https://developer.chrome.com/docs/devtools/settings/throttling |
| Capteurs : géolocalisation, orientation, niveau de performance CPU | Chrome (novembre 2026) | Simuler la position et l'appareil. | ✓ https://developer.chrome.com/blog/new-in-devtools-november-2026 |
| Panneau Rendu : forcer `prefers-color-scheme`, `prefers-reduced-motion`, daltonisme, `forced-colors` | Chrome, Edge, Firefox, Safari | Émuler des préférences d'affichage. | ○ https://developer.chrome.com/docs/devtools/rendering/emulate-css |
| Enregistreur de parcours (Recorder), exports Puppeteer / Playwright | Chrome, Edge | Enregistrer une suite de clics en test. | ○ https://developer.chrome.com/docs/devtools/recorder |
| Authentificateur virtuel WebAuthn dans les outils | Chrome, Edge | Tester les clés d'accès sans appareil ; refusé par la politique du débogueur de Lucium (`debugger-policy.ts`). | ○ https://developer.chrome.com/docs/devtools/webauthn |
| Débogage d'un autre appareil (`chrome://inspect`, `about:debugging`, Web Inspector iPhone) | Chrome, Edge, Safari, Firefox | Déboguer un téléphone relié. | ○ https://developer.chrome.com/docs/devtools/remote-debugging |
| Visionneuse de JSON / XML mise en forme à l'ouverture | Firefox (JSON viewer), Vivaldi, Brave (extensions) | Afficher un JSON replié et filtrable. Lucium : aucune trace dans `src/`. | ○ https://firefox-source-docs.mozilla.org/devtools-user/json_viewer/ |
| Page des fonctions expérimentales (`chrome://flags`, `about:config`) | Chrome, Edge, Brave, Firefox, Vivaldi | Activer des fonctions cachées. | ○ https://support.mozilla.org/kb/about-config-editor-firefox |
| Pages dédiées Sécurité et Application (contenu mixte, politique de sécurité, Network Error Logging) | Chrome, Edge | Panneaux d'analyse de la page. | ○ https://developer.chrome.com/docs/devtools/security |
| Pilotage par un protocole standard (WebDriver, WebDriver BiDi, `--remote-debugging-port`) | Chrome, Edge, Firefox, Safari (`safaridriver`) | Piloter le navigateur depuis Selenium/Playwright. Lucium : drapeau de débogage refusé par politique. | ○ https://developer.chrome.com/docs/chromedriver ; ○ https://developer.mozilla.org/docs/Web/WebDriver |
| Ligne de commande documentée (`--new-window`, `--incognito`, plusieurs adresses, `--headless`) | Chrome, Edge, Firefox, Brave, Vivaldi | Options de lancement. Lucium accepte `lucium://open-url` et `new-tab` (AppleScript) ; le reste est à vérifier. | ○ https://support.mozilla.org/kb/command-line-options-firefox |
| Mode sans fenêtre (headless) pour la capture et le test | Chrome, Edge, Firefox | Fonction de produit à part (le dépôt s'interdit d'ouvrir une fenêtre sans accord). | ○ https://developer.chrome.com/docs/chromium/headless |
| Macros / agents qui suivent un lien et remplissent des pages | Opera (Aria, agents), Edge (Copilot Mode) | Agents qui agissent sur les pages. **heurte un principe : service d'IA en ligne** | ○ https://www.opera.com/browser/neon |

## 14. Accessibilité et langues

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Suivi du mode contraste élevé du système (`forced-colors`) par l'interface et les pages | Edge, Chrome, Firefox | L'interface reprend les couleurs de contraste du système. | ○ https://developer.mozilla.org/docs/Web/CSS/@media/forced-colors |
| Taille minimale de police et polices imposées pour les pages | Chrome, Firefox, Safari, Edge, Vivaldi | Forcer une police et une taille lisibles. À vérifier : Lucium a le zoom par site. | ○ https://support.mozilla.org/kb/change-fonts-and-colors-websites-use |
| Rendu « dyslexie » / lecture assistée (police, espacement, règle de lecture) | Edge (outils de lecture), Firefox Reader View | Réglages d'affichage pour la lecture ; le mode lecture de Lucium en couvre une partie. | ✓ https://www.microsoft.com/edge/features/accessibility |
| Rotor VoiceOver et navigation par liste de liens | Safari, Chrome | À valider avec VoiceOver (`docs/accessibilite.md`, « Non vérifiable sans VoiceOver »). | ○ https://support.apple.com/guide/voiceover/welcome/mac |
| Commande vocale (Voice Control) et dictée dans la barre d'adresse | Safari/macOS, Chrome (saisie vocale), Edge | Utiliser la voix pour piloter. | ○ https://support.apple.com/guide/mac-help/use-voice-control-mh40719 |
| Préférence de langue des sous-titres (système) | Safari, Chrome | Choisir les sous-titres par défaut. | ○ https://support.apple.com/guide/safari/welcome/mac |
| Suivi de « réduire les transparences » / « différencier sans la couleur » | Safari (suit macOS) | Suivre les préférences d'accessibilité macOS. Lucium suit « moins d'animations » ; le reste est à vérifier. | ○ https://developer.mozilla.org/docs/Web/CSS/@media/prefers-reduced-transparency |
| Plus de langues d'interface que le français et l'anglais | Chrome, Firefox, Edge, Vivaldi, Opera (50 à 100 langues) | Lucium n'a que deux catalogues. | ○ https://support.mozilla.org/kb/use-firefox-another-language |
| Langue annoncée aux sites (`Accept-Language`) réglable par site | Firefox, Chrome, Vivaldi | Choisir quelle langue le navigateur annonce. | ○ https://support.mozilla.org/kb/choose-display-language-multilingual-web-pages |
| Disposition de droite à gauche de l'interface (arabe, hébreu) | Chrome, Firefox, Safari | Interface miroir. | ○ https://developer.mozilla.org/docs/Web/CSS/CSS_logical_properties_and_values |

## 15. Intégrations macOS

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Handoff (reprendre sur iPhone l'onglet ouvert sur le Mac) | Safari, Chrome (Mac ↔ iOS) | Continuité : la page suit d'un appareil Apple à l'autre. | ○ https://support.apple.com/guide/mac-help/use-continuity-handoff-mchl732d3c0a |
| Actions pour l'app Raccourcis (Shortcuts) : ouvrir une adresse, lire les onglets, ajouter à la liste de lecture | Safari | Piloter le navigateur depuis un raccourci ou Siri. Lucium a AppleScript, pas d'actions Raccourcis. | ○ https://support.apple.com/guide/shortcuts-mac/welcome/mac |
| Widgets du Bureau et du Centre de notifications (onglets, signets, recherche) | Safari (widgets système), Chrome (widget de recherche, iOS) | Voir l'état du navigateur sans l'ouvrir. | ○ https://support.apple.com/guide/mac-help/add-and-customize-widgets-mchl52be5da5 |
| Indexation Spotlight des signets, de l'historique, des onglets | Safari | Retrouver une page depuis Spotlight. | ○ https://support.apple.com/guide/mac-help/spotlight-mchlp1008 |
| Filtres de concentration (Focus) : un Focus « Travail » n'ouvre que les onglets du travail | Safari | Associer un profil ou un espace à un mode Concentration. | ○ https://support.apple.com/guide/mac-help/set-up-a-focus-to-stay-on-task-mchl613dc43f |
| Caméra de l'iPhone comme webcam, numériser un document (Continuity Camera) | Safari, Chrome (via macOS) | Prendre une photo avec l'iPhone dans un champ de fichier. | ○ https://support.apple.com/guide/mac-help/use-continuity-camera-iphone-mac-mchl3b6c3720 |
| Trousseau iCloud / app Mots de passe de macOS | Safari | Lucium a son coffre local ; l'ouverture au trousseau système n'existe pas (`AGENTS.md` interdit de le lire). **heurte un principe : compte (iCloud)** | ○ https://support.apple.com/guide/safari/welcome/mac |
| Apple Pay et cartes du Portefeuille (`PaymentRequest`) | Safari | Payer en un geste avec Touch ID. `PaymentRequest` introuvable dans le code. | ○ https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ |
| Notifications cliquables qui rouvrent l'onglet de la page | Safari, Chrome, Firefox | Lucium : « un clic ne montre pas forcément son onglet » (`docs/limites-web.md`). | ○ https://developer.mozilla.org/docs/Web/API/Notification |
| Notifications Web Push (page fermée) et pastille (Badging API) d'une PWA | Chrome, Edge, Firefox, Safari 16.4+ | Recevoir une notification d'un site quand sa page n'est pas ouverte ; documenté « non fourni ». **heurte un principe : serveur tiers (service de push du fournisseur)** | ○ https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ ; état : `docs/limites-web.md` |
| Pastille de notification sur l'icône d'une application web ajoutée au Dock | Safari 17+ (« Ajouter au Dock »), Chrome, Edge | Lucium a les PWA ; la pastille de l'icône du Dock est à vérifier. | ○ https://support.apple.com/guide/safari/add-a-website-to-the-dock-ibrw1105/mac |

## 16. Plate-forme web

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| WebGPU en production | Chrome, Edge, Safari 26 (macOS 26), Firefox (Windows) | API de calcul graphique. Aucune mention dans `src/` ; le moteur d'Electron peut l'activer (à mesurer). | ✓ https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ |
| Web Bluetooth (choix d'un appareil) | Chrome, Edge, Opera, Brave | Lucium annule les demandes Bluetooth (USB/HID/série sont disponibles sur demande, `docs/api-materielles.md`). | ○ https://developer.chrome.com/docs/capabilities/bluetooth ; état : `docs/limites-web.md` |
| API Gamepad, Web Share, Contact Picker, File System Access (sélecteur de dossier) | Chrome, Edge | Accès aux manettes et fichiers. À mesurer : certaines sont du moteur. | ○ https://developer.chrome.com/docs/capabilities |
| Partage d'un onglet seul avec son son (`getDisplayMedia`) | Chrome, Edge, Firefox | Partager un onglet plutôt qu'un écran ; Lucium propose « écran ou fenêtre » et pas de son partagé sur macOS. | ○ https://developer.chrome.com/docs/web-platform/screen-sharing-controls ; état : `docs/limites-web.md` |
| Fonctions CSS de WebKit (transitions de vues, Grid Lanes) | Safari 26.4 | Fonctions du moteur Safari que Chromium n'a pas encore. | ✓ https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ ; ✓ https://9to5mac.com/2026/03/24/apple-details-safari-26-4-with-44-new-features-191-bug-fixes-more/ |
| Moteur de rendu autre que Chromium (WebKit ou Gecko), au choix par site | Orion (WebKit), Zen/Floorp (Gecko), Safari | Hors de portée d'Electron. | ✓ https://kagi.com/orion/ ; ✓ https://docs.zen-browser.app/user-manual |

## 17. Performances et batterie

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Économiseur d'énergie qui baisse la cadence d'images et d'animations sur batterie | Chrome (Energy Saver), Edge, Safari | Lucium a l'économiseur de batterie (20 %) ; la cadence d'images réduite est à vérifier. | ✓ https://developer.chrome.com/blog/memory-and-energy-saver-mode |
| Limiteurs de CPU, de RAM et de réseau (GX Control) | Opera GX | Plafonner les ressources du navigateur. | ✓ https://www.opera.com/gx/features/gx-control |
| Préchargement des pages probables (Preload pages) | Chrome, Edge, Firefox | Charger d'avance la page suivante. **heurte un principe : requêtes réseau non demandées** | ○ https://support.google.com/chrome/answer/1385029 |
| Accélération matérielle réglable, choix du GPU, rendu ANGLE (Metal) | Chrome, Edge, Firefox | Interrupteur et moteur de rendu. | ○ https://support.google.com/chrome/answer/95759 |
| Page de diagnostic du décodage matériel et de la lecture basse consommation | Chrome (`chrome://gpu`, `chrome://media-internals`), Safari | Voir ce que le moteur utilise. | ○ https://developer.chrome.com/docs/web-platform/chrome-gpu |

## 18. Entreprise et administration

| Fonction manquante | Navigateur(s) qui l'ont | Ce que c'est | Source |
|---|---|---|---|
| Politiques gérées par l'administrateur (profil macOS `.mobileconfig`, `policies.json`) | Chrome, Edge, Firefox, Brave, Vivaldi, Opera | Un administrateur impose des réglages à toute la flotte. | ✓ https://learn.microsoft.com/en-us/deployedge/microsoft-edge-policies ; ✓ https://support.google.com/chrome/a/answer/7679408 ; ○ https://mozilla.github.io/policy-templates/ |
| Liste de sites autorisés/interdits poussée par l'organisation | Chrome, Edge (`URLBlocklist`), Firefox | Filtrage d'adresses imposé. | ✓ https://learn.microsoft.com/en-us/deployedge/per-site-configuration-by-policy |
| Mode « entreprise » avec ouverture des anciens sites dans un moteur hérité (IE mode) | Edge | Liste de sites ouverts en compatibilité. | ✓ https://learn.microsoft.com/en-us/deployedge/microsoft-edge-browser-policies/enterprisemodesitelistmanagerallowed |
| Gestion des extensions par politique (liste d'autorisation, installation forcée) | Chrome, Edge, Firefox | Installer ou interdire des extensions pour toute une organisation. | ○ https://support.google.com/chrome/a/answer/9867568 |
| Installateur `.pkg` signé, déploiement MDM (Jamf, Intune), réglages verrouillés | Chrome, Edge, Firefox, Brave | Distribution à une flotte. Lucium distribue un `.dmg`. | ○ https://learn.microsoft.com/en-us/deployedge/deploy-edge-with-jamf-pro |
| Rapport d'audit des événements du navigateur vers un serveur de l'administrateur | Chrome Enterprise, Edge for Business | Journal de sécurité envoyé à l'organisation. **heurte un principe : télémétrie** | ○ https://support.google.com/chrome/a/answer/9805337 |

## 19. Ce qui a été écarté (déjà dans Lucium)

Contrôle par grep dans `src/` et `docs/fonctions.md` le 21 novembre 2026. Ces lignes proposées par les chercheurs ont été retirées parce que la fonction existe :

- **Capture de la page entière et d'une zone** : `captureFullPage` (`src/renderer/Panels.tsx`), commande « Capturer la page entière », messages « capture de la zone ».
- **Affichage du code source (`view-source:`)** : géré par `src/shared/url.ts` et le menu Affichage › Développeur.
- **Menu du Dock** : `src/main/shell/app-menu-wiring.ts` installe le menu du Dock (vues de travail).
- **Export des signets en HTML** : la bibliothèque a un bouton d'import et d'export (`src/renderer/Bookmarks.tsx`, `src/main/shell/bookmarks-library.ts`).
- **Gestionnaire de tâches** (avec « Fermer l'onglet ») : `src/main/shell/task-manager.ts`.
- **Correcteur orthographique** : `src/main/shell/spell-checking.test.ts`, `page-commands.ts`.
- **Panneau de signets à côté de la page** : « Signets » fait partie des panneaux qui s'ouvrent sur la fenêtre (`docs/fonctions.md`).
- **Résumé de page et suivi de changements** : `page-watch` et le résumé local par Ollama existent.
- **Icônes d'espace** (emoji et icône) : déjà couvertes.
- **Sélecteur d'émojis dans la barre d'adresse** : fourni par macOS, pas une fonction du navigateur.
- **Gestion des cookies tiers par site (« Do Not Track »)** : couverte par le gestionnaire de cookies et la ligne « cookies tiers » du §7.
- **Appels WebRTC qui survivent au changement d'onglet** : limite du moteur, sans navigateur qui la résolve, et sans source.

Déjà présents aussi (listés par les chercheurs comme point de départ) : indices de liens façon Vim, fermeture des doublons, vue scindée en grille, Coup d'œil, mini-fenêtre, conteneurs, profil invité, onglets privés, arbre d'onglets, espaces, mise en veille, archivage, signets avec étiquettes, mots-clés de recherche `!`, complétion en ligne, recherche d'onglets, mode compact, volets web, lecteur multimédia, annotation, mode lisible, bloqueur de publicités et de traqueurs, DoH, proxy, coffre de mots de passe, clés d'accès de plateforme, PWA, traduction locale, AppleScript.

## 20. À mesurer avant décision

Les lignes marquées « à vérifier » sont des manques probables, pas établis : annotations et formulaires PDF de la visionneuse, mode appareil des DevTools, aperçu d'impression, pastille du Dock, WebGPU, menu de la liste des pages visitées, mots-clés de signets, URL de nouvel onglet, moteur propre à la fenêtre privée, purge de l'historique par délai, liste détaillée des traqueurs par site. Elles demandent un essai sur l'application, à lancer par la personne (`AGENTS.md` §1). Lignes à source indirecte ou partielle : Referer, `ping=`, JavaScript par site, TOTP, notes dans le coffre, mises à jour du moteur, liste de révocation d'extensions, isolation de site.

## 21. Les 15 plus courantes

À titre indicatif, sans recommandation de priorité. Classement par le nombre de navigateurs majeurs (Chrome, Edge, Firefox, Safari, Brave, Opera, Vivaldi) cités sur la ligne du tableau ; à départager, l'ordre est celui du document. Le compte vaut ce que valent les sources des lignes.

| Rang | Fonction | Navigateurs majeurs qui l'ont (nombre) | Section |
|---|---|---|---|
| 1 | Barre d'onglets horizontale | Chrome, Edge, Firefox, Safari, Brave, Opera, Vivaldi (7) | §1 |
| 2 | Groupes d'onglets natifs | Chrome, Edge, Firefox, Safari, Brave, Opera (6) | §1 |
| 3 | Barre de favoris sous la barre d'outils | Chrome, Edge, Firefox, Safari, Brave, Vivaldi (6) | §3 |
| 4 | Navigation sûre (liste d'adresses dangereuses) | Chrome, Edge, Firefox, Safari, Brave, Opera (6) | §10 |
| 5 | Politiques gérées par l'administrateur | Chrome, Edge, Firefox, Brave, Vivaldi, Opera (6) | §18 |
| 6 | Page de démarrage à tuiles | Chrome, Firefox, Safari, Opera, Vivaldi (5) | §2 |
| 7 | Blocage des cookies tiers comme réglage propre | Chrome, Edge, Firefox, Safari, Brave (5) | §7 |
| 8 | Interrupteur JavaScript par site | Chrome, Firefox, Safari, Brave, Vivaldi (5) | §7 |
| 9 | Liste des pages visitées au clic long sur Précédent | Chrome, Edge, Firefox, Safari, Vivaldi (5) | §3 |
| 10 | Thèmes du navigateur installables | Chrome, Edge, Firefox, Brave, Opera (5) | §5 |
| 11 | Taille minimale de police et polices imposées | Chrome, Edge, Firefox, Safari, Vivaldi (5) | §14 |
| 12 | Export des mots de passe en CSV | Chrome, Edge, Firefox, Safari, Brave (5) | §9 |
| 13 | Assistant d'import depuis les autres navigateurs | Chrome, Edge, Firefox, Opera, Vivaldi (5) | §12 |
| 14 | Plus de langues d'interface | Chrome, Edge, Firefox, Opera, Vivaldi (5) | §14 |
| 15 | Ligne de commande documentée | Chrome, Edge, Firefox, Brave, Vivaldi (5) | §13 |

Non retenues faute de place (4 navigateurs majeurs) : extensions dans les onglets privés (§11), remplissage des adresses et des cartes (§9), VPN intégré (§8).

## 22. Top 20 des fonctions manquantes (synthèse de l'orchestrateur, 21 nov. 2026)

Choix fait à partir du tableau §21 (nombre de navigateurs majeurs qui l'ont), en laissant de côté la barre d'onglets horizontale (7/7, mais elle change l'identité de la colonne latérale) et l'export CSV des mots de passe (décision du chef : abandonné). Avis indicatif, rien n'est codé.

| # | Fonction manquante | Pourquoi elle compte | Navigateurs |
|---|---|---|---|
| 1 | Page de démarrage à tuiles (Speed Dial) | Ce que voit un nouvel onglet : la première impression de tout navigateur | Chrome, Firefox, Safari, Opera, Vivaldi |
| 2 | Groupes d'onglets natifs (nom, couleur, repliable) | Organisation attendue de tous | Chrome, Edge, Firefox, Safari, Brave, Opera |
| 3 | Navigation sûre (liste d'adresses dangereuses) | Protection hameçonnage/logiciels malveillants ; à vérifier : peut heurter « rien ne sort sans choix » | Chrome, Edge, Firefox, Safari, Brave, Opera |
| 4 | Blocage des cookies tiers comme réglage propre | Réglage de vie privée le plus connu | Chrome, Edge, Firefox, Safari, Brave |
| 5 | Interrupteur JavaScript par site | Contrôle fin, simple à comprendre | Chrome, Firefox, Safari, Brave, Vivaldi |
| 6 | Liste des pages visitées au clic long sur Précédent | Geste de tous les jours | Chrome, Edge, Firefox, Safari, Vivaldi |
| 7 | Assistant d'import depuis les autres navigateurs | Passage facile pour les nouveaux utilisateurs | Chrome, Edge, Firefox, Opera, Vivaldi |
| 8 | Thèmes du navigateur installables | Personnalisation partageable | Chrome, Edge, Firefox, Brave, Opera |
| 9 | Taille minimale de police et polices imposées | Accessibilité de lecture | Chrome, Edge, Firefox, Safari, Vivaldi |
| 10 | Plus de langues d'interface | Public plus large que FR/EN | Chrome, Edge, Firefox, Opera, Vivaldi |
| 11 | Barre de favoris sous la barre d'outils | Accès direct aux sites, habitude de tous | Chrome, Edge, Firefox, Safari, Brave, Vivaldi |
| 12 | Politiques gérées par l'administrateur | Déploiement en entreprise ou en famille | Chrome, Edge, Firefox, Brave, Vivaldi, Opera |
| 13 | Ligne de commande documentée | Automatisation, scripts, essais | Chrome, Edge, Firefox, Brave, Vivaldi |
| 14 | Extensions dans les onglets privés | Choix par extension, déjà courant | 4 navigateurs majeurs (§11) |
| 15 | Remplissage des adresses et des cartes | Formulaires et achats plus rapides ; à vérifier : cartes = données sensibles | 4 navigateurs majeurs (§9) |
| 16 | VPN intégré | Vie privée réseau sans autre outil ; à vérifier : heurte « pas de service en ligne » selon le fournisseur | 4 navigateurs majeurs (§8) |
| 17 | Vue d'ensemble des onglets en grille de vignettes | Retrouver une page visuellement | Safari, Chrome, Opera (§1) |
| 18 | Rouvrir une fenêtre récemment fermée (liste, raccourci) | Récupérer un travail fermé par erreur | Firefox, Vivaldi (§1) |
| 19 | Fond d'écran du nouvel onglet (image, couleur) | Personnalisation visible | Chrome, Firefox, Vivaldi, Safari (§2) |
| 20 | Menu d'actions d'onglets (ouverts et fermés récemment, avec recherche) | Un seul bouton pour naviguer entre onglets | Edge (§1) |

Sources : celles des lignes correspondantes des sections §1 à §14.

## 23. Ma propre liste, vérifiée (21 nov. 2026)

Huit idées de l'orchestrateur, vérifiées par lecture de `src/` et par recherche web. « Non trouvé ailleurs » veut dire : pas de fonction native trouvée par recherche, pas démontré (surtout des extensions). Détails et URL : `~/Downloads/Lucium/c737/verif-23-a.md` et `verif-23-b.md`.

| # | Idée | Dans Lucium ? | Ailleurs ? | Verdict |
|---|---|---|---|---|
| 1 | Rappel d'onglet (« me le remontrer demain ») | Non (« Lire plus tard » n'a pas d'heure ; `src/shared/model.ts:214`) | Extensions seulement (Snooze Tabs…) | **Manque bien** ; sans équivalent natif trouvé |
| 2 | Mode concentration (sites bloqués, plage horaire ou minuteur) | Non (le bloqueur ne traite que pubs et traqueurs ; `src/shared/blocker.ts`) | Extensions seulement (BlockSite, Focus Mode) | **Manque bien** ; sans équivalent natif trouvé |
| 3 | Statistiques d'usage locales (temps par site et par espace) | Non (rien ne compte le temps ; `src/shared/privacy-dashboard.ts:1-3`) | Non trouvé | **Manque bien**, mais **heurte un affichage public** : « Aucune statistique collectée » (`src/shared/i18n-fr.ts:661`) |
| 4 | Export/import d'un espace ou du profil | **Existe déjà** : « Exporter les données » / « Restaurer les données… », fichier en clair ou chiffré (`src/main/export-file.ts`, `src/renderer/ExportData.tsx`) | Courant | **Retiré** : n'existe pas comme manque. Écart possible : exporter **un seul espace** |
| 5 | Recherche plein texte dans le contenu des pages visitées | Non (l'historique garde adresse, titre, visites ; `src/main/history.ts:27`) | Extensions (Full Text Tabs Forever, History Content Search) ; Chrome a une recherche d'historique par contenu (non confirmé) | **Manque bien** ; coût disque à mesurer |
| 6 | Notes attachées à un site ou à une page | **Existe déjà** pour une page ou un espace (`src/shared/notes.ts:32`, `src/renderer/NotesPanel.tsx`) | Vivaldi (notes avec lien de page) | **Retiré** ; écarts : lien au **site entier**, rappel automatique sur la page |
| 7 | Restauration de la position de défilement après redémarrage | Non : un onglet repart de sa seule adresse (`docs/fonctions.md:355`) | Firefox la restaure ; Chrome non confirmé | **Manque bien** |
| 8 | Passer un onglet ou un espace à un autre Mac sans serveur | **En partie** : « Partager » d'un onglet (AirDrop pour l'adresse ; `src/main/shell/context-menu-kit.ts:78`), export de toutes les données, sessions nommées | Non trouvé | **Partiel** : manque le transfert d'un espace seul avec ses onglets |

Retenues comme manquantes : 1, 2, 3 (avec réserve), 5, 7 ; partielles : 8 ; déjà présentes : 4, 6.
