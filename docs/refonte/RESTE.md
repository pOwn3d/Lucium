# Refonte : ce qui reste à faire

État au 15 décembre 2026, relevé sur la branche `travail/fix4-1215` (base `main` à `0ce544a0`) puis repris sur `travail/fin-1215` (base `main` à `59977d30`) pour les cartes 1697, 1699 et 1708, à partir des verdicts du vérificateur sur les cartes 1693, 1696, 1697, 1699, 1701, 1703, 1704 et 1708, et d'une relecture du code. La [SPEC](SPEC.md) fait foi. Cette page dit ce qui n'est **pas** dans le code ; elle ne dit pas quand ce sera fait.

Chaque point cite le paragraphe de la SPEC et, quand il existe, l'endroit du code où il se trouverait.

## Carte 1699 : vue scindée, mini-fenêtre, Coup d'œil (§ 18.5, § 18.6)

Fait : séparateur (trait 1 px, poignée 4 × 24 px), contours des panneaux sans accent. Le séparateur prend le clavier (←/→ ou ↑/↓ par 5 %, `SPLIT_KEY_STEP` de `src/shared/split.ts` ; Entrée ouvre le sélecteur), le sélecteur de proportions de 240 px (50/50 · 60/40 · 70/30 · 1/3, « Inverser les côtés » ; `SplitRatios.tsx`, `src/shared/split-bar.ts`) et la bulle « 62 / 38 » pendant un glisser existent. La largeur de 240 px est lue dans `ui/ui.css` par `split-ratios.test.ts` (le 15 décembre ; le test échoue si elle change). Mini-fenêtre : barre de 32 px (`LITTLE_HEADER_HEIGHT`, `src/shared/ipc-layout.ts`), boutons 24 px, « Ouvrir dans la fenêtre » en bouton principal, feux centrés sur la barre (`LITTLE_TRAFFIC_LIGHTS`). Coup d'œil : en-tête de 36 px (`PEEK_HEADER_HEIGHT`), rayon 12, « Ouvrir en onglet » en bouton principal (`Panels.tsx`).

Le 15 décembre, décision A du chef : la **barre de panneau** fait 28 px (`PANE_BAR_HEIGHT`, `src/shared/ipc-layout.ts`), fond `--fenetre` ou `--surface`, filet `--ligne`, icône 14 px, domaine 12/600 `--texte-2`, boutons 22 px « Agrandir ce volet », « Plus d’actions », « Fermer ce volet », visibles au survol, au clavier et toujours dans le volet actif (`PaneBar.tsx`, `pane-bar.css`). Toutes les autres fonctions de l’ancienne bande sont dans le menu de « Plus » pour le volet actif (`src/main/shell/context-menu-split.ts`, blocs « Page » et « Outils de la page ») : Précédent, Suivant, Pages précédentes › et Pages suivantes › (l’historique de l’appui long), Actualiser ou Arrêter, Modifier l’adresse…, Annoter cette page, Toutes les notes, Traduction de la page, Contraste de la page pour ce site, Infos et réglages du site, Extensions › (et Gérer les extensions…), Taille réelle quand la page est zoomée. « Non sécurisé » et la marque de capture du son restent sur la barre. Contrastes de la barre (jetons par défaut) : `--texte-2` sur `--fenetre` 8,23 : 1 (clair) et 10,57 : 1 (sombre), sur `--surface` 9,01 et 9,07 ; `--focus` 7,87 à 8,62 ; `--ligne-forte` 3,35 et 3,40.

Reste :

- **§ 18.5, à voir à l’écran** : la barre des volets de la rangée du haut est au pied de la rangée de 32 px que la fenêtre garde au-dessus de la scène (feux de macOS, boutons du système de Windows) : 4 px de fond au-dessus d’elle, et les feux, centrés sur 32 px, sont 2 px plus haut que le centre de la barre quand la barre latérale est à droite. Réduire cette rangée à 28 px en vue scindée toucherait `stageTop` (`src/shared/frame-layout.ts`), la hauteur des boutons de Windows (`src/shared/window-controls.ts`) et la place des feux : non fait.
- **§ 18.5, séparateur** : la zone de prise est l’écart entre deux volets, 10 px (`SPLIT_GAP`), donc au moins les 8 px de la SPEC ; elle n’a pas été réduite à 8 px.
- **Ancienne bande, ce qui a changé de forme** : l’historique d’un appui long sur Précédent ou Suivant est dans « Plus » (Pages précédentes ›, Pages suivantes ›) ; les icônes d’extension ne sont plus sur la barre, ni leur badge : une extension s’ouvre depuis Plus › Extensions, sans ancrage sur son icône ; le menu suit la règle des 12 entrées de `MENUS.md`, les dernières passent dans « Plus › ».
- **Contrôle moteur** `smoke-iso-toolbar.ts` (section 6) et `smoke-navigation.ts` adaptés à la barre de 28 px, **non lancés** (ils ouvrent une fenêtre).
- **§ 18.6, mini-fenêtre** : rayon 10 et `--ombre-grande` (`little.css` garde les couleurs fixes `--fixed-*`, et les coins et l'ombre restent ceux du système). La faisabilité du rayon et de l'ombre sur une fenêtre transparente d'Electron n'est pas établie.
- Le tableau des contrastes de `split-bar.css` et `little.css` n'existe pas (celui de la barre des volets est ci-dessus).

## Carte 1701 : avis et écrans du § 14

Fait : feuille de mise à jour, feuille « données d'une version plus récente », demande d'autorisations d'extension, en-tête 36 px du panneau latéral d'extension, avis « rendu sans carte graphique » de Linux avec « Ne plus me le dire », palette d'annotation sans cadre (15 décembre).

Reste :

- **§ 14, Extensions** : les icônes épinglées après un filet, avant « Toutes les extensions », dans une tuile 22 px `--accent-doux` pour une extension sans icône. Non vu dans le code de la barre d'outils.
- **§ 14, Partage d'écran** : retirer les touches dessinées de « Partager ». `SharePicker.tsx` dessine toujours `<kbd>↑ ↓ ← →</kbd>`, `<kbd>↵</kbd>` et `<kbd>Esc</kbd>` (lignes 228 à 234).
- **§ 14, Partage d'écran** : la palette d'annotation est un popover sans cadre de 280 px (`share-palette-window.ts`, `window-share.ts`) : déplaçable par son en-tête, bouton et Échap (canal `window-share:close`, relu côté principal), toujours au-dessus, hors Dock et sélecteurs de fenêtres, focus rendu à la fenêtre d'origine. À essayer à l'écran, jamais vu : le déplacement par l'en-tête sous Wayland, le maintien au-dessus sous Wayland (impossible à demander), la présence dans Alt+Tab sous Windows (`skipTaskbar` ne la retire que de la barre des tâches), le rendu de la bordure de 1 px et des coins sans cadre sous Windows 10 et Linux, le retour du focus à la page ou à la barre depuis macOS, et qu'un Échap pendant un partage termine bien le partage voulu. Aucun contrôle moteur (smoke) n'existe pour ce partage : l'application de test n'a pas d'accès à la palette.
- **§ 14, Linux** : la barre des menus dans la fenêtre, avec les mêmes menus que macOS (`MENUS.md` § 4). Le seul `autoHideMenuBar` du code est celui des fenêtres surgissantes (`src/main/engine/popup-windows.ts`).
- **§ 14, Windows** : bouton « ≡ » en tête de barre latérale qui ouvre les menus, boutons de fenêtre à droite de la barre d'outils, Ctrl/Alt/Maj écrits en toutes lettres. Non fait, et jamais vu sur un Windows réel.
- **§ 14, Appel** : l'état vide avec « Ramener l'appel ici » existe (`CallAway.tsx`) ; il n'a pas été revu par cette carte ni vu à l'écran.
- Non vérifié : que la préférence « Ne plus me le dire » passe par le réducteur (`src/shared/sidebar.ts`).

## Carte 1697 : Réglages (§ 8)

Fait : navigation 200 px sans points, « Réglages modifiés {n} » en texte, mention unique du profil, ⓘ et popover 300 px, étiquette « Modifié », curseur de taille d'interface. Le 15 décembre : fond `--surface` des champs (contour à 3,35 : 1), tests des Réglages réécrits sur le nouveau balisage.

Reste :

- **§ 8.3, menus déroulants natifs** : fait le 15 décembre. Les `<select>` natifs des 22 pages des Réglages, de `Choice` (`settings-parts.tsx`) et des 17 fichiers hors Réglages sont remplacés par le sélecteur dessiné `src/renderer/ui/Select.tsx` : bouton 28 px, liste au rendu du menu § 4.5 (coche sur la valeur, ligne choisie en `--accent`), qui s'ouvre au-dessus quand la place manque. Rôles : `combobox` (sélection seule, WAI-ARIA) et `listbox` / `option`, puisqu'il choisit une valeur ; le focus reste sur le bouton (`aria-activedescendant`). Clavier : ↓ ↑ Entrée Espace pour ouvrir, ↓ ↑ Début Fin Page↑ Page↓ et première lettre pour se déplacer, Entrée ou Espace pour choisir, Échap pour fermer sans fermer la feuille, Tab pour sortir sans rien changer. Les trois `<select>` qui servaient de menus d'actions (« Effacer une période… » de l'historique, « Préréglages… » de l'éditeur de Retouche, « Autre langue… » de la traduction rapide) deviennent un bouton qui ouvre un menu (`ui/MenuButton.tsx`, rôle `menu`). Aucune valeur ni aucun format de stockage ne change. La recherche des Réglages lit les options du nouveau sélecteur (`settings-filter.ts`). Les contrôles moteur (`src/main/smoke-*.ts`, aides `chooseInDropDown` et `dropDownValueOf` de `smoke-kit.ts`) et les tests e2e (`tests/e2e/helpers.ts`) pilotent le nouveau sélecteur ; ils n'ont pas été lancés.
- Reste du § 8.3 : la page `src/renderer/window-share-command.html` (fenêtre « Partager une fenêtre », HTML sans React) garde un `<select>` natif. Non vu à l'écran : le rendu du sélecteur et de sa liste dans chaque fenêtre (clair, sombre, contraste élevé), une liste dans un conteneur qui défile ou rogne (`.scc-scroll`, `.xp-main`, cartes des Réglages), la largeur des sélecteurs des formulaires `.pref-form` (ils ne prennent plus `flex: 1`), l'icône du dossier de téléchargement (couleur du bouton au lieu de `--accent-text`). Les captures de référence de `tests/e2e/settings.spec.ts-snapshots` sont à refaire.
- Le 15 décembre : `menu-button.test.ts` tient la fermeture du menu quand le focus quitte le bouton et son menu (il échoue sans le `onBlur` de `MenuButton.tsx`) ; `settings-more.test.ts` repasse (voir « Tests encore rouges »). La note de version des menus dessinés est `changelog.d/{fr,en}/drawn-drop-downs.md`.
- Non vérifié : rendu clair, sombre, contraste élevé et animations réduites ; ratios de « Modifié » et du surlignage de recherche ; lignes-liens avec chevron.

## Carte 1703 : couleurs d'espace et voile (§ 15.3, § 18.3)

Fait : les quatre jetons d'espace, le voile automatique, et depuis le 15 décembre des tests qui écrivent 40 %, 92 %, le pas de 5 % et le flou de 14 px.

Reste :

- **§ 18.3, aplat** : fait le 15 décembre (`2ad0f829`) : la fenêtre, le mode translucide et l'aperçu d'un thème peignent `--espace`, la première couleur de l'espace (le format enregistré ne change pas) ; les encres de la barre et les tests de contraste sont mesurés sur cet aplat. Reste : `sidebar.css` (barre flottante) et `little.css` (mini-fenêtre) lisent encore `--bg-gradient`, qui porte désormais le même aplat, à passer à `--espace` par leurs cartes ; l'éditeur de thème n'offre plus ses réglages de dégradé (deuxième et troisième couleurs, harmonie, angle, intensité : retirés le 15 décembre (`8e272e72`) ; les thèmes enregistrés gardent ces données, toujours lues et exportées à l'identique, le format du code ne change pas) ; les contrôles moteur `smoke-themes` et `smoke-iso-settings` adaptés n'ont pas été lancés ; rendu non vu.
- `sidebar.css` lit encore surtout les anciens jetons (relevé du vérificateur : 14 nouveaux, 96 anciens) ; seule la classe `.veil-auto` bascule ses variables.
- Non vérifié : mesure réelle du voile (canvas, vidéo une fois par seconde), lisibilité sur une photo claire ou sombre, « Réduire la transparence ».

## Carte 1704 : accessibilité (§ 16)

Fait : contours en `--ligne-forte`, pistes d'interrupteurs, rechargement automatique, dossier en direct au clavier, curseur de luminosité, grandes icônes au-delà de 125 %. Le 15 décembre : les champs des Réglages passent à 3,35 : 1 ; `a11y-source.test.ts` ne lit plus les commentaires.

Reste :

- Boutons dont le `title` diffère du nom accessible : corrigés le 15 décembre (`d175eadb`) hors des Réglages, des barres, de la vue scindée et de la mini-fenêtre ; `a11y-source.test.ts` lit maintenant tout bouton-icône, quel que soit son nom. Restent : les fichiers de ces quatre cartes (exclus du test par `OTHER_CARDS`) ; « Recharger » de la page des extensions, gardé avec sa raison ; les boutons à texte visible gardent leur `title` comme complément (description), ce que la SPEC permet.
- Écart carte / SPEC sur les icônes au-delà de 125 % (la carte disait « plafonnées », la SPEC § 2 dit 20 px) : appliqué selon la SPEC, à juger à l'écran.
- Non vérifié : rendu réel, lecteur d'écran.

## Carte 1693 : écrans ponctuels (§ 9)

Fait le 15 décembre : l'éditeur d'onglet ne garde que Nom et Icône ; `scripts/site-captures/labels.ts` cherche « Actions ».

Reste :

- Non vérifié : rendu réel (720, 560, 320 px), états du popover Téléchargements face à `MENUS.md` § 2.8, filtre de thèmes de Découvrir.
- `scripts/site-captures.mjs` lit aussi les titres de groupe de la barre de commandes par `.results li.group-title` : non rejoué sur la barre refaite.
- La commande `setTabAddress` (canal `lucium:tab-address`) n'a plus d'appelant dans l'interface ; les tests de bout en bout (`tests/e2e/tabs-effects.spec.ts`, `tests/e2e/tools.spec.ts`) l'appellent encore par le préchargement, `smoke-extensions-page.ts` par le processus principal. Le 15 décembre, `src/shared/ipc-policy.test.ts` la liste avec cette raison parmi les canaux que l'interface n'appelle pas.

## Carte 1698 : premier lancement, verrou, export, états (§ 11 à § 13)

Fait le 15 décembre : la case « Ensuite, régler le reste… » quitte l'étape 3 du premier lancement ; la fenêtre vide (§ 4.13, `EmptyWindow.tsx`) montre le nom de l'espace, « Rien d'ouvert pour l'instant. », « Nouvel onglet » avec son raccourci, « Importer depuis un navigateur », « Découvrir Lucium », puis le lien « Régler le reste en quelques questions… ».

Reste :

- Hypothèse : le lien est montré dans toute fenêtre vide, pas seulement celle qui suit le premier lancement (rien dans l'état ne retient que les questions ont été faites) ; à trancher à l'écran.
- **§ 13, glisser** : le délai d'apparition de 150 ms de la zone de dépôt (marqué « proposition » par la SPEC) n'est pas dans `SplitDrop.tsx`.
- `docs/refonte/textes/textes.csv` n'a pas les clés ajoutées par la carte.
- Non vu à l'écran : la fenêtre vide (clair, sombre, contraste élevé, fenêtre étroite où les trois boutons passent à la ligne).

## Carte 1696 : demandes de site, dialogues, page figée (§ 10)

Fait le 15 décembre : le test de la demande d'autorisation presse Échap et un clic dehors sur la demande montée.

Reste :

- Non vérifié : la demande ne doit pas prendre le clavier à la page (commentaire de `Panels.tsx`), alors que « Refuser » a le focus et que le popover garde le focus ; à essayer sur une build d'essai. Rendu à 150 %, lecteur d'écran, page figée réelle.

## Carte 1708 : relecture

- Le tableau clé / texte / verdict des clés espagnoles `cookie-manager.*` n'est pas dans le dépôt : la carte le demandait, la SPEC ne l'exige pas (elle ne parle des cookies qu'au § 9, ligne « Cookies par site »). Il n'est pas écrit ici ; ces clés restent sans relecteur hispanophone.
- Fonctions retirées sur toute la refonte 1 à 10 : seules les huit cartes ont été relues.

## Tests encore rouges

État au 15 décembre, branche `travail/fin-1215` (base `main` à `59977d30`), chaque fichier lancé seul (`pnpm vitest run <fichier>`), sans la suite complète.

- Les 13 tests rouges relevés par le premier verdict de la carte 1708 (11 fichiers : `ipc-policy`, `code-text-source`, `panel-text-source`, `shared-exports`, `ios-state-contract`, `fixed-waits`, `settings-paths`, `space-background-load` (2), `secondary-windows-wiring`, `title-bar-windows`) repassent. Les fichiers de l'ancien bloc (`docked-sidebar-window`, `seen-surfaces-contrast`, `sidebar-*`, `sleep-contrast`, `toolbar-*`) passaient déjà sur `main`.
- Les quatre rouges que ce lot avait laissés repassent le 15 décembre, et aucun n'était antérieur à la refonte (tous verts sur `origin/main`) :
  - `src/main/shared-exports.test.ts` : `siteRequest` n'avait plus d'appelant depuis la barre de volet de 28 px (carte 1699) ; elle est retirée, et les cas de `paneRightInset` passent dans `src/shared/frame-layout.test.ts`.
  - `src/main/engine-test-cuts.test.ts` : la lecture de `--smoke` de `own-windows-wiring.ts` (menus de page dessinés, refonte 4/10) est listée, et nommée dans `docs/architecture.md` (« Ce que le mode `--smoke` débranche »).
  - `src/main/changelog-fragments.test.ts` : les lignes françaises de la palette d'annotation et de la barre de volet sont raccourcies pour tenir dans la feuille « Nouveautés » (le fragment `split-mini-contrast.md` l'est aussi, ajouté ensuite).
  - `src/renderer/settings-more.test.ts` : la mesure lit le titre d'un thème de « Fonctions en option » dans la tête de son repli (§ 18.10), comme `settings-paths.test.ts` ; elle échoue toujours si ce titre disparaît.
- Non vérifié : les autres lecteurs de sources hors des fichiers lancés ; la suite complète n'a pas tourné.
