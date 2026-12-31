# Lucium — spécification de l'interface

Version 1 · 13 décembre 2026 · base : Lucium 1.1.20 (macOS, Linux bêta).
Destinataire : la personne qui code l'interface. Ce document est la référence. Le canvas (artifact Claude « Lucium — barre latérale », partagé à part) illustre une partie des règles ; il ne couvre pas tous les écrans en clair et en sombre (§ 18.1). En cas d'écart, ce document l'emporte.

## 0. À lire d'abord

### Décisions prises
| Sujet | Décision |
|---|---|
| Barre du bas de la barre latérale | **Piste B** : l'espace nommé au-dessus, les outils dessous. L'en-tête « Perso ⌄ » du haut est retiré. |
| Menus contextuels | **Dessinés par Lucium, opaques**, partout : barre latérale, page, liens, champs, sur les trois systèmes. |
| Thèmes | **Les 20 thèmes sont gardés.** Chacun est remappé sur les nouveaux jetons et passe le contrôle de contraste (§ 15). |
| Accent indigo | **Réservé à l'action principale, au lien, à la ligne choisie et au focus.** L'identité visuelle vient de la couleur de l'espace. |

### Contenu du dossier
| Fichier | Contenu |
|---|---|
| `SPEC.md` | Ce document. |
| `MENUS.md` | Structure finale de tous les menus contextuels et de la barre des menus. |
| `jetons/tokens.css` | Jetons prêts à l'emploi (`light-dark()`), échelle, rayons, ombres, mouvement, 10 couleurs d'espace. |
| `jetons/tokens.json` | Les mêmes valeurs pour un script ou un autre outil. |
| `jetons/contrastes.txt` | 138 paires vérifiées, toutes conformes. |
| `textes/textes.csv`, `fr.json`, `en.json` | 247 textes nouveaux ou modifiés, avec contexte et longueur maximale. |
| `icones/*.svg` | 136 icônes, 16 × 16, trait 1,5, `currentColor`. |
| `outils/` | Scripts qui régénèrent jetons, icônes et textes. |

### Ordre de travail conseillé
1. Jetons (§ 1–2) · 2. Icônes (§ 3) · 3. Composants (§ 4) · 4. Menus (`MENUS.md`) · 5. Barre latérale (§ 5) · 6. Barre d'outils et barre de commandes (§ 6–7) · 7. Réglages (§ 8) · 8. Panneaux, erreurs, écrans ponctuels (§ 9–14) · 9. Thèmes (§ 15) · 10. Contrôle d'accessibilité (§ 16).

Chaque étape s'appuie sur la précédente. Les étapes 1 à 3 ne changent presque rien à l'écran tant que les composants ne les utilisent pas : elles peuvent partir dans une version sans risque.

---

## 1. Couleurs

### 1.1 Jetons de rôle
29 jetons de couleur au lieu de 38, nommés par rôle. Valeurs claires et sombres dans `jetons/tokens.css`.

| Famille | Jetons |
|---|---|
| Surfaces | `--fenetre`, `--surface`, `--surface-2`, `--ligne`, `--ligne-forte`, `--voile`, `--survol`, `--presse` |
| Texte | `--texte`, `--texte-2`, `--texte-3`, `--texte-inverse`, `--inverse` |
| Intention | `--accent`, `--sur-accent`, `--accent-doux`, `--focus`, `--danger`, `--sur-danger`, `--danger-doux`, `--attention`, `--attention-doux`, `--succes`, `--succes-doux`, `--info`, `--info-doux` |
| Espace | `--espace`, `--espace-glyphe`, `--espace-plein`, `--sur-espace-plein` |

Règles :
- Texte : `--texte`, `--texte-2`, `--texte-3` passent tous 4,5:1 sur `--fenetre` et `--surface`. Aucun texte en dessous de `--texte-3`.
- `--ligne` est décorative (séparateurs). Tout contour qui fait comprendre un contrôle (champ, interrupteur éteint, case) utilise `--ligne-forte` (≥ 3:1).
- L'accent ne sert plus de décor : pas de fond indigo pour une section, un en-tête ou une pastille de compteur.
- Les intentions ne s'utilisent jamais seules : chacune est doublée d'une icône (§ 4.11) ou d'un mot.

### 1.2 Couleur d'espace
La fenêtre reçoit la classe `.espace-<nom>`, qui pose quatre jetons calculés par `outils/tokens.py` :
- `--espace` : teinte de la barre latérale et du fond de fenêtre = couleur choisie à 22 % sur `#F7F6FB` (clair) ou à 16 % sur `#1A1A24` (sombre).
- `--espace-glyphe` : icône d'un espace inactif, ajustée en luminosité jusqu'à 3:1 sur `--espace`.
- `--espace-plein` : fond de l'espace actif (tuile de la piste B, point actif).
- `--sur-espace-plein` : blanc ou `#1B1A24`, celui qui atteint 3:1 en déformant le moins la couleur.

Pour une couleur personnalisée (« Personnaliser… »), le même calcul tourne à l'enregistrement. Le fond de la barre est un **aplat** `--espace` ; le dégradé actuel (`--space-a` → `--space-b`) est retiré (§ 18.3).

### 1.3 Table de passage des 38 anciens jetons
| Ancien | Nouveau | Remarque |
|---|---|---|
| `--surface` | `--surface` | |
| `--surface-2` | `--surface-2` | |
| `--surface-3` | `--fenetre` | |
| `--overlay` | `--surface` | popovers et menus : même surface que les feuilles |
| `--line` | `--ligne` | |
| `--line-strong` | `--ligne-forte` | |
| `--tile` | `--surface-2` | tuile de favori au repos |
| `--tile-hover` | `--survol` | |
| `--tile-active` | `--presse` | |
| `--scrim` | `--voile` | |
| `--veil-light`, `--veil-dark` | voile automatique (§ 15.2) | plus de valeur fixe |
| `--tone-on-dark`, `--tone-on-light` | `--texte` | sur la barre, le texte suit le thème calculé |
| `--tone-on-dark-2`, `--tone-on-light-2` | `--texte-2` | |
| `--text-halo` | supprimé | remplacé par le voile automatique |
| `--text` | `--texte` | |
| `--text-2` | `--texte-2` | |
| `--text-3` | `--texte-3` | valeur assombrie pour 4,5:1 |
| `--text-on-space` | `--texte` | |
| `--text-on-space-2` | `--texte-2` | |
| `--text-on-tile-hover-2` | `--texte-2` | |
| `--on-accent` | `--sur-accent` | |
| `--accent` | `--accent` | usages réduits (§ 1.1) |
| `--accent-strong` | `--accent` + `--presse` | l'état enfoncé est une surcouche |
| `--accent-text` | `--accent` | |
| `--accent-soft` | `--accent-doux` | |
| `--ok`, `--ok-ink` | `--succes` | une seule valeur, conforme sur `--succes-doux` |
| `--warn`, `--warn-ink` | `--attention` | |
| `--danger`, `--danger-ink` | `--danger` | |
| `--info`, `--info-ink` | `--info` | |
| `--space-a`, `--space-b` | `--espace` (deux calculs) | |
| `--hue`, `--accent-l` | supprimés | l'accent est fixe ; la teinte vient de l'espace |

---

## 2. Texte, espacements, formes, mouvement

| Jeton | Valeur | Usage |
|---|---|---|
| `--t-etiquette` | 11 px, 600 | étiquettes (« Modifié », « Sensible »), touches |
| `--t-aide` | 12 px, 400 ou 600 | aide sous un libellé (400), titre de groupe (600) |
| `--t-texte` | 13 px, 400 ou 600 | **tout texte lu** : lignes, menus, réglages, boutons |
| `--t-dialogue` | 15 px, 600 | titre de feuille et de dialogue |
| `--t-section` | 17 px, 600 | titre de section |
| `--t-page` | 22 px, 600 | titre de page (Réglages) |

- Plus de capitales espacées (« AUJOURD'HUI ») : un titre de groupe est en 12 px semi-gras, casse normale.
- Polices : celle du système (`--police`), `--police-code` pour les adresses et le code.
- Interligne : 1,45 pour les paragraphes, hauteur de ligne fixe pour les lignes de liste.
- Espacements : `--e-1` 4 · `--e-2` 8 · `--e-3` 12 · `--e-4` 16 · `--e-5` 20 · `--e-6` 24 px. Rien en dehors de cette échelle.
- Rayons : `--r-petit` 6 (bouton-icône, étiquette, ligne de menu) · `--r-moyen` 8 (ligne de barre, champ, bouton) · `--r-grand` 12 (popover, menu, carte) · `--r-feuille` 14.
- Ombres : `--ombre-petite` (relief d'une ligne active), `--ombre` (feuille, popover, menu).
- Mouvement : `--duree-courte` 120 ms (survol, presse), `--duree` 180 ms (ouverture d'un menu ou d'un popover), `--duree-longue` 240 ms (feuille). Courbe `--courbe`. Avec « Réduire les animations » : 0 ms partout, apparitions en fondu seul.
- Taille de l'interface (réglage existant 100–150 %) : multiplie toutes les tailles en px ci-dessus ; les icônes passent à 20 px au-delà de 125 %.

---

## 3. Icônes

- Une seule famille : grille 16 × 16, marge 1,75 px, trait 1,5 px, bouts et angles arrondis, `currentColor`. 136 fichiers dans `icones/`, nommés `lucium-<nom>.svg`, avec un `<title>` français.
- **Pleine seulement pour un état actif** : `star-filled` (favori ajouté), `theme-auto`. Partout ailleurs, au trait.
- Couleur : `--texte-2` au repos, `--texte` au survol, `--accent` pour l'état « en cours » d'une action, couleur d'intention pour un état (succès, échec).
- Tailles : 16 px partout, 20 px dans les en-têtes d'état vide et de dialogue, 24 px sur l'écran de verrouillage. Jamais de mise à l'échelle non entière d'un trait : à 20 et 24 px, garder `stroke-width="1.5"`.
- **Emojis** : seulement là où l'utilisateur les choisit (icône d'espace, d'onglet, de dossier, de vue de travail). Jamais dans un menu, un libellé, une étiquette du système. Dans un menu, un espace se désigne par une pastille de 8 px de sa couleur suivie de son nom ; la liste des espaces y ajoute l'icône que la personne a choisie (16 px, avant le nom, pastille après le nom).

### Correspondance par zone (les 188 icônes actuelles)
| Zone actuelle | Remplacées par |
|---|---|
| Barre latérale (29) | `archive`, `download` (+ 3 états), `chevron`, `chevron-right`, `close`, `space-new`, `pip`, `folder`, `folder-open`, `freeze`, `sleep`, `pause`, `play`, `plus`, `book`, `history`, `check`, `reload`, `shield`, `muted`, `sound`, `rss`, `warning` |
| Barre d'outils, panneaux, fenêtres (70) | `sidebar`, `back`, `forward`, `reload`, `shield`, `brush`, `share`, `more`, `trash`, `search`, `lock`, `key`, `document`, `grip`, `rename`, `pin`, `link`, `mask`, `split`, `columns`, `grid`, `info`, `arrow-*`, `zoom-out`, `capture`, `translate`, `eye-off`, `bolt`, `puzzle`, `user` |
| Barre de commandes (20) | `bolt`, `archive`, `star`, `calculator`, `work`, `tab`, `globe`, `sliders`, `bookmark`, `copy`, `search`, `window`, `split` |
| Réglages (11) | `download`, `home`, `info`, `keyboard`, `palette`, `user`, `puzzle`, `search`, `shield`, `sparkle`, `window` |
| Feuilles (7) | `reload`, `check`, `close`, `plus`, `sliders`, `trash`, `warning` |
| Menus (43) | voir `MENUS.md` : une icône par entrée du premier niveau, prise dans la famille |

Une icône par idée : les trois coches, deux croix et deux boucliers différents de la barre latérale actuelle n'en font plus qu'un chacun.

---

## 4. Composants

Chaque composant décrit son anatomie, ses tailles, ses états et son accessibilité. Les états visuels communs :

| État | Rendu |
|---|---|
| Repos | — |
| Survol | fond `--survol` (rien sur un lien de texte : soulignement) |
| Enfoncé | fond `--presse` |
| Clavier (focus visible) | contour 2 px `--focus`, à l'intérieur pour une ligne, à 2 px à l'extérieur pour un bouton |
| Actif / choisi | selon le composant (relief, accent doux, coche) |
| Désactivé | opacité 45 %, pas de survol, curseur par défaut, `aria-disabled="true"` ; une info-bulle dit pourquoi si ce n'est pas évident |
| Chargement | indicateur à la place de l'icône, libellé inchangé, `aria-busy="true"` |

### 4.1 Boutons
| Variante | Hauteur | Rembourrage | Fond | Texte |
|---|---|---|---|---|
| Principal | 28 px | 0 12 px | `--accent` | `--sur-accent`, 13/600 |
| Secondaire | 28 px | 0 12 px | `--surface-2` + contour 1 px `--ligne` | `--texte`, 13/400 |
| Danger (principal destructif) | 28 px | 0 12 px | `--danger` | `--sur-danger`, 13/600 |
| Texte | 24 px | 0 6 px | aucun | `--texte-2` (ou `--danger`), 13/400 |
| Icône | 24 ou 26 px carré | — | aucun | icône 16 px `--texte-2` |
| Grand (écran de verrouillage, état vide) | 32 px | 0 14 px | comme principal | |

- Les quatre premières variantes ont les mêmes jetons dans les trois familles de classes (`.lu-btn`, `.button`, `.tk-btn`) ; aucune autre feuille ne les repeint (`src/renderer/button-styles.test.ts`). `.link-button` est le lien d'une phrase : `--accent-text`, 12 px, souligné au survol.
- **Un seul bouton principal par surface.** Il est à droite, nommé par son action (« Renommer », « Supprimer l'espace »). Jamais « OK », sauf dans un dialogue écrit par une page web.
- « Annuler » est à gauche du principal. Échap déclenche toujours « Annuler » (ou « Fermer »).
- Pas de touche dessinée dans un bouton (« ESC », « ↵ »). Les raccourcis apparaissent dans l'info-bulle.
- Texte d'un bouton : une ligne, `white-space: nowrap` ; si le libellé ne tient pas, c'est le libellé qui change, pas le bouton.
- Bouton-icône : `aria-label` obligatoire, info-bulle identique.

### 4.2 Champs
- Hauteur 30 px, rayon `--r-moyen`, fond `--surface`, contour 1 px `--ligne-forte`, rembourrage 0 10 px, texte 13 px.
- Focus : contour 2 px `--accent` (pas d'anneau orange). Erreur : contour 2 px `--danger` + message 12 px `--danger` sous le champ, relié par `aria-describedby`.
- Libellé au-dessus, 12/600 `--texte-2`, toujours présent (visible ou masqué pour les lecteurs d'écran). Le texte d'exemple n'est jamais le seul libellé.
- Champ de recherche d'en-tête : 26 px de haut, icône `search` 14 px, largeur 130–200 px.
- **Phrase secrète** : deux champs (« Nouvelle phrase », « La même, encore une fois »), jauge de force en 4 segments (`--ligne` / `--succes`), règle « 12 caractères au moins » affichée en direct avec `check` vert quand elle est remplie, et « Les deux phrases sont identiques / différentes ». Le bouton principal reste désactivé tant que les deux règles ne sont pas remplies.

### 4.3 Sélecteur segmenté
- Rail `--surface-2`, rayon 8, rembourrage 2 px, écart 2 px. Segments de 26 px de haut.
- **Segment choisi : en relief** (fond `--surface`, ombre `--ombre-petite`, texte 600). Le contour reste réservé au focus clavier : c'est l'erreur actuelle (« Renforcée » entourée, confondue avec le focus).
- `role="radiogroup"`, chaque segment `role="radio"` ; flèches gauche/droite pour changer.
- 2 à 5 segments. Au-delà : menu déroulant.

### 4.4 Interrupteur, case, bouton radio
- Interrupteur : 36 × 22 px, bouton de 18 px. Allumé : `--accent`. Éteint : `--ligne-forte` (≥ 3:1). `role="switch"`, `aria-checked`. Il s'applique tout de suite, sans bouton « Enregistrer ».
- Case : 16 px, rayon 4, cochée `--accent` + coche blanche ; contour `--ligne-forte`.
- Radio : 16 px ; choisi = anneau de 5 px `--accent`.
- Dans une liste à cocher (« Sites qui ne répondent plus »), la case est le seul contrôle de la ligne ; l'action secondaire (« Afficher ») n'apparaît que sur la ligne choisie.

### 4.5 Menu
- Surface `--surface`, opaque (plus de flou laissant voir la page), rayon `--r-grand`, rembourrage 5 px, ombre `--ombre`. Largeur 220–320 px.
- Ligne : 26 px, rembourrage 0 10 px, rayon 6, texte 13 px. Icône 16 px facultative à gauche (si une ligne du groupe en a une, toutes en ont). Raccourci à droite en `--texte-3` 12 px. Sous-menu : `chevron-right` à droite.
- Choisie (survol ou clavier) : fond `--accent`, texte `--sur-accent`.
- Danger : texte `--danger` ; choisie : fond `--danger`.
- Séparateur : 1 px `--ligne`, marge 4 px 8 px. Pas de titre de groupe.
- Coche (option active) : `check` 16 px à gauche, à la place de l'icône.
- Apparition : fondu + 4 px de glissement depuis le point d'ancrage, `--duree`. Sous-menu après 150 ms.
- Un menu plus haut que l'écran défile, avec deux flèches en haut et en bas ; il n'est jamais coupé.
- `role="menu"`, `menuitem`, `menuitemcheckbox`, `menuitemradio`. Focus sur la première entrée à l'ouverture au clavier.
- Contenu : `MENUS.md`.

### 4.6 Feuille
- Centrée sur la fenêtre, voile `--voile` derrière. Largeurs : 400 (saisie, confirmation riche), 560 (liste), 720 (outil avec aperçu). Hauteur max : 80 % de la fenêtre ; seul le corps défile.
- En-tête 52–56 px : icône 16 px `--texte-2`, titre 15/600, compteur 13 px `--texte-3` (« 13 pages »), puis à droite : recherche (26 px) et/ou bouton ⓘ. Pas de bouton de fermeture « × » : le pied et Échap suffisent.
- Filtres : sélecteur segmenté sous l'en-tête, marge 10 px 16 px.
- Corps : lignes de liste (§ 4.12), groupes titrés en 12/600.
- Pied 52–56 px, filet en haut : **à gauche** une action secondaire en bouton texte (rouge si elle efface) ; **à droite** « Annuler » + principal, ou « Fermer » seul si rien n'est à valider.
- Le paragraphe d'explication qui était en pied (Bibliothèque, Cookies, Sessions) passe derrière le bouton ⓘ de l'en-tête.
- Ouverture : fondu + échelle 0,98 → 1, `--duree-longue`. Focus initial : premier champ, sinon recherche, sinon bouton principal. Focus piégé dans la feuille ; retour au déclencheur à la fermeture. `role="dialog"`, `aria-modal="true"`, `aria-labelledby` sur le titre.

### 4.7 Popover
- Ancré sous son déclencheur, décalé de 6 px, sans flèche. Largeur 320 px (340 pour une demande de site). Rayon `--r-grand`. Hauteur max : 60 % de la fenêtre.
- En-tête léger de 44 px (titre 13/600, lien à droite), pas de pied sauf pour une demande (Refuser / Autoriser).
- Se ferme au clic dehors et avec Échap. **Suit le thème** : le popover de téléchargements sombre sur thème clair disparaît.

### 4.8 Dialogue
- Pour une seule question avant une action qui compte. 400 px, centré, voile.
- Icône 20 px de la gravité, titre = la question (15/600), une ou deux phrases (13 px `--texte-2`), boutons à droite.
- Niveau destruction : bouton principal `--danger`, **focus initial sur « Annuler »**.
- Les alertes natives de macOS ne servent plus que là où le système les impose (« Quitter Lucium ? » peut rester native). Toutes les autres (supprimer un espace, effacer, mise à jour, version des données, chiffrer l'export) passent sur ce gabarit.
- Dialogue d'une page web (`alert`, `confirm`, `prompt`) : même gabarit, avec « {site} demande : » en 12 px au-dessus du texte de la page. Ici les libellés « OK » / « Annuler » sont ceux du web.

### 4.9 Message
- En bas à gauche de la zone de page (jamais sur la barre latérale), 12 px du bord. Hauteur 40 px, rayon 10, fond `--inverse`, texte `--texte-inverse` 13 px, sur **une ligne** (60 caractères au plus).
- Bouton d'action facultatif (« Annuler », « Voir ») et croix de fermeture.
- Durée : 5 s ; 8 s s'il porte une action ; ne disparaît pas tant que le pointeur est dessus ou que le focus y est.
- Trois messages au plus empilés, le plus récent en bas.
- `role="status"` (`role="alert"` pour un échec).
- Remplace : l'alerte « Lucium est à jour », la bulle « Page surveillée », l'avis Linux « carte graphique ».

### 4.10 Info-bulle
- Après 500 ms de survol, ou immédiatement au focus clavier. Fond `--inverse`, texte 12 px, rayon 6, rembourrage 4 px 8 px, une ligne, décalée de 6 px.
- Contient le libellé et, s'il existe, le raccourci : « Archiver l'onglet  ⌘W ».
- Jamais la seule façon d'atteindre une information ou une action.

### 4.11 Bannière de gravité
| Niveau | Fond | Icône | Usage |
|---|---|---|---|
| Information | `--info-doux` | `info` `--info` | conseil, état neutre |
| Attention | `--attention-doux` | `warning` `--attention` | risque réversible, fichier exécutable, langue absente |
| Destruction | `--danger-doux` | `danger` `--danger` | perte définitive |
| Réussite | `--succes-doux` | `check` `--succes` | confirmation durable (rare : préférer un message) |

Rayon 10, rembourrage 10 px 12 px, texte 13 px `--texte`. Les trois niveaux sont les mêmes dans les feuilles, les Réglages, la vérification de sécurité et les pages d'erreur.

### 4.12 Ligne de liste (panneaux)
- 38–40 px (48 avec deux lignes de texte). Rembourrage 0 16 px. Icône du site 18 px, rayon 5. Titre 13 px, sous-titre ou domaine 12 px `--texte-3`. Méta à droite (heure, taille) 12 px `--texte-3`.
- Ligne choisie : fond `--survol` (clair) ; elle seule montre son action (bouton 24 px « Ouvrir », « Rouvrir »…).
- Clic droit : menu de ligne (`MENUS.md` § 2.9).

### 4.13 État vide
- Centré dans son conteneur. Icône 20 px dans une tuile 40 px `--accent-doux` à rayon 12, titre 15/600, une phrase 13 px `--texte-2` (largeur max 300 px), une action facultative en bouton secondaire.
- S'applique à : Historique, Archive, Lire plus tard, Signets, Notes, Bibliothèque, Téléchargements, fenêtre sans onglet, onglet dont l'appel est sorti.

### 4.14 Étiquettes et compteurs
- Étiquette : 11/600, rayon 4, rembourrage 1 px 6 px. Neutre `--surface-2`/`--texte-2` ; état : fond doux de l'intention + texte de l'intention.
- Compteur : texte simple 12–13 px `--texte-3` après le titre (« Historique  13 pages »). Plus de pastille indigo à côté des titres de section des Réglages.

---

## 5. Barre latérale (piste B)

### 5.1 Cotes
| Élément | Valeur |
|---|---|
| Largeur courante / étroite / minimum | 280 / 220 / 200 px ; redimensionnable |
| Rembourrage | 10 px en haut, 8 px sur les côtés |
| Tuiles de favoris | 4 par rangée, 36 px de haut, écart 6 px, rayon 8, fond `--surface-2` |
| Ligne d'onglet | 32 px (28 en mode compact), rayon 8, rembourrage 0 4 px 0 8 px, icône du site 16 px, écart 8 px, texte 13 px |
| Dossier ouvert | aucun bloc : la ligne et son contenu sur le fond de la barre (retour d'avant la refonte, carte 1729), enfants décalés de 26 px |
| Séparateur épinglés / Aujourd'hui | 1 px `--ligne`, marge 10 px 4px 6px |
| En-tête « Aujourd'hui » | 28 px : titre 12/600, compteur 12/400 `--texte-2`, lien « Tout archiver » 12 px à droite |
| Barre du bas | filet en haut, rembourrage 6 px 8 px, deux rangées de 32 px, écart 4 px (76 px en tout) |

### 5.2 Lignes : états
| État | Rendu |
|---|---|
| Repos | — |
| Survol | `--survol` ; boutons d'action visibles |
| Clavier | contour intérieur 2 px `--focus` ; boutons visibles et atteignables avec Tab |
| Actif (onglet affiché) | relief : fond `--surface` (clair) / `#3A3A60` (sombre), contour 1 px, `--ombre-petite` ; boutons visibles |
| En veille | icône du site à 55 % + pastille lune 12 px en bas à droite ; **titre en couleur normale** ; info-bulle « En veille : se recharge à l'ouverture » |
| Gelé | même chose avec `freeze` |
| Chargement | l'icône du site est remplacée par un anneau 14 px |
| Erreur | pastille `!` `--attention` 11 px sur l'icône |
| Désactivé (espace verrouillé) | 45 %, pas d'action |

### 5.3 Actions d'une ligne
- Ordre fixe, de gauche à droite : **vidéo flottante** (si une vidéo joue) · **son** (si l'onglet a joué du son) · **fermer**.
- Au repos, seule l'icône de son reste visible (c'est l'état, et le bouton) : `sound` en `--espace-glyphe` quand le son joue, `muted` en `--texte-2` quand il est coupé.
- Boutons 24 px, info-bulles « Vidéo flottante », « Couper le son » / « Réactiver le son », « Fermer l'onglet ».
- VoiceOver : « Direct — Atelier musique, joue du son, bouton », puis rotor Actions : Couper le son, Vidéo flottante, Fermer l'onglet.

### 5.4 Section « Aujourd'hui »
- Compteur : « {n} onglets », **dossiers compris** (un dossier de 2 onglets compte 2). Info-bulle sur le compteur : « dont 2 dans des dossiers ».
- Sous 240 px de large, « Tout archiver » devient un bouton-icône `archive` avec le même libellé.
- La ligne « Nouvel onglet » garde son `+` et ⌘T ; c'est le seul `+` d'onglet de la barre.

### 5.5 Barre du bas
Rangée 1, l'espace :
- Bouton du nom de l'espace : flexible, 32 px, rayon 8, fond `--espace-plein` à 24 %, tuile 24 px `--espace-plein` avec l'icône de l'espace en `--sur-espace-plein`, nom 13/600, `chevron`. Ouvre la liste des espaces (popover-menu : icône 16 px de l'espace (pastille de sa couleur s'il n'en a pas), nom, raccourci ⌃n, coche sur l'actif, puis « Nouvel espace… », « Gérer les espaces… »).
- À droite : un point par espace (8 px, couleur `--espace-glyphe` de chaque espace), cible 14 × 28 px ; le point actif est une capsule de 18 × 8 en `--espace-plein`. Au-delà de **6 espaces**, les points sont remplacés par un compteur « 1 / 10 » qui ouvre la même liste.
- Balayage à deux doigts, ⌃1…9 et ⌥⌘←/→ inchangés.

Rangée 2, les outils : Bibliothèque (menu : Archive, Historique, Liste de lecture, Fichiers ; quatre boutons jusqu'à la 1.1.30) · Téléchargements (boutons 26 px), un espace flexible, puis **Nouvel espace** (`space-new`, carré en pointillés, distinct du `+` d'onglet).

### 5.6 Téléchargements, quatre états de l'icône
| État | Icône | Couleur | Libellé VoiceOver |
|---|---|---|---|
| Repos | `download` | `--texte-2` | « Téléchargements » |
| En cours | flèche + ligne de base qui se remplit (`download-progress`, le segment de progression en `--espace-glyphe`) | | « Téléchargements : 1 en cours, 62 % » |
| Taille inconnue | flèche + segment de 3 px qui glisse sur la ligne de base (immobile si animations réduites) | | « Téléchargements : 1 en cours » |
| Terminé | `download-done` | `--succes` jusqu'à l'ouverture du panneau | « Téléchargements : terminé » |
| Échec | `download-failed` | `--danger` | « Téléchargements : échec » |

L'anneau actuel est supprimé.

### 5.7 Barre à droite, mode compact, fenêtre étroite
- Barre à droite : rien ne s'inverse dans la barre du bas. Les menus et popovers de la barre s'ouvrent vers la page (à gauche).
- Mode compact : lignes de 28 px, tuile d'espace 22 px ; l'adresse remonte en tête de barre (§ 6.3).
- Barre en icônes seules : 52 px de large, une icône par ligne, info-bulle à droite avec le titre ; la barre du bas devient une colonne : tuile de l'espace, puis outils empilés.

### 5.8 Clavier
Tab entre zones (favoris → épinglés → Aujourd'hui → barre du bas). ↑↓ dans une liste, Entrée ouvre, → / ← ouvre / ferme un dossier. Menu contextuel au clavier : VO-⇧-M avec VoiceOver sur macOS, ⇧F10 ou la touche Menu sous Windows et Linux. Les raccourcis existants (⌘1…9, ⌥⌘↑↓, ⌥⇧⌘↑↓) sont inchangés.

---

## 6. Barre d'outils

### 6.1 Composition, de gauche à droite
Barre latérale (`sidebar`) · Précédent · Suivant (`--texte-3` à 60 % s'il n'y a pas de page) · Actualiser (devient `close` pendant le chargement) · **adresse** (flexible) · Infos et protection du site (`shield`) · Retoucher ce site (`brush`) · Partager (`share`) · filet · icônes d'extensions épinglées · Extensions (`puzzle`) · Plus d'actions (`more`).

Boutons 28 px, rayon 7, écart 4 px. Chaque bouton a une info-bulle.

### 6.2 Adresse
- Champ 30 px, rayon 8, fond `--surface`, contour `--ligne`, **aligné à gauche**.
- `lock` 16 px (ou `warning` en `--danger` pour une connexion non sûre), puis le **domaine en 13/600 `--texte`**, puis le chemin en 13/400 `--texte-3`, coupé avec « … ».
- Repère de zoom « 125 % » à droite dans le champ quand la page n'est pas à 100 % (bouton, remet à 100 %).
- Clic : ouvre la barre de commandes sur l'adresse.
- À droite dans le champ, boutons de 24 px : la clé (`key`, en `--accent`, trois minutes après une saisie de mot de passe, sur l'onglet de la saisie), l'étoile (favori : vide en `--texte-2`, pleine en `--accent` ; elle se masque dans « Personnaliser la barre d'outils »), puis Copier. Absents pendant la saisie.
- La ligne qui affiche l'adresse d'un lien survolé, fixée en bas de fenêtre, est supprimée (il ne s'agit pas de la bande des sites locaux, voir § 18.7). L'adresse d'un lien survolé s'affiche dans une bulle (§ 4.9, mais `--surface` + `--ombre`) en bas à gauche de la page, pendant le survol seulement.

### 6.3 Variantes
- Fenêtre privée : barre d'outils sur fond `#24203F`, étiquette « Navigation privée » avec `mask` avant l'adresse (pas seulement une pastille « PRIVÉ »).
- Mode compact : l'adresse s'affiche en tête de la barre latérale (champ 28 px), avec Précédent et Actualiser.
- Fenêtre étroite (< 900 px) : Retoucher et Partager passent dans « … ».

---

## 7. Barre de commandes

- Largeur selon le réglage existant (S 560, M 640, L 760), centrée en haut de la page, rayon 14, `--ombre`.
- Champ 52 px, texte 16 px, icône `search` 18 px.
- Sous le champ, une rangée de filtres (sélecteur sans rail, boutons texte 26 px) : **Tout · Onglets · Signets · Historique · Actions**. ⇥ passe au filtre suivant.
- Les boutons « Notifications », « Copier », « Coller » et « Raccourcis ⌘/ » disparaissent de la barre : ce sont des actions qu'on tape (« copier », « notifications »).
- Résultats : groupes titrés en 12/600 (Onglets ouverts, Rechercher sur le web, Actions, Calcul…), lignes de 36 px. **Seule la ligne choisie** montre son action à droite (« Aller à l'onglet  ↵ »). Plus d'emoji d'espace sur chaque ligne : le nom de l'espace en `--texte-3` seulement s'il diffère de l'espace actuel.
- Colonne d'aperçu : **seulement pour un calcul, une conversion ou une page** (vignette). Pour une simple suggestion de recherche, pas d'aperçu.
- Pied 36 px : trois rappels au plus, selon le contexte (« ↵ ouvrir · ⌘↵ nouvel onglet · ⇥ filtre suivant »).
- Aucun résultat : la ligne « Rechercher « … » sur {moteur} » reste en tête, suivie de « Aucun onglet, signet ni page de l'historique ne correspond » en 13 px `--texte-3`.

---

## 8. Réglages

### 8.1 Fenêtre
- Navigation à gauche 200 px : recherche, puis les catégories avec icône (`home`, `palette`, `window`, `search`, `shield`, `download`, `puzzle`, `keyboard`, `user`, `sparkle`, `info`). Catégorie choisie : fond `--accent-doux`, texte `--accent` 600.
- **Plus de points** à côté des catégories. En bas : « Réglages modifiés  {n} » (texte simple, pas de pastille indigo).
- Contenu : titre 22/600, une phrase de sous-titre, puis groupes. Largeur de lecture max 640 px.

### 8.2 Anatomie d'une ligne
```
[Libellé 13/600]  [ⓘ si une aide longue existe]  [Modifié] [Rétablir]          [contrôle]
[Aide 12/400 --texte-3, une ligne, 90 caractères au plus]
```
- Hauteur minimale 60 px, rembourrage 10 px 16 px, filet entre lignes, groupe dans une carte `--surface` rayon 12.
- Le contrôle est à droite, aligné verticalement au centre.

### 8.3 Règles de conversion (toutes les pages)
Ces règles s'appliquent mécaniquement aux 11 pages et aux sections « Plus de réglages ». Aucune page n'a besoin d'une maquette propre.

| Élément actuel | Devient |
|---|---|
| « Voir l'effet » sur une ligne | supprimé ; la page « Mon Lucium » (l'apparence) gagne en tête une carte « Aperçu en direct » (vignette de la fenêtre, 168 × 96, détail § 18.9), qui reste en haut pendant le défilement et change avec les réglages qu'elle dessine ; les autres pages n'en ont pas |
| « En savoir plus » | bouton ⓘ 20 px à droite du libellé ; ouvre l'aide dans un popover (300 px) avec un lien vers la documentation |
| Point bleu + « Rétablir » | étiquette « Modifié » (`--accent-doux`/`--accent`) + bouton texte « Rétablir », visibles sans survol |
| `profil « Profil par défaut »` sous un libellé | une seule mention en tête de page : « Pour le profil « {profil} » » avec un menu pour en changer |
| Compteur à côté d'un titre de section (« Langue 2 ») | supprimé |
| Note sous un groupe (« Les pages web… ne sont jamais traduites ») | gardée si elle change une décision, en 12 px `--texte-3` sous la carte ; sinon passe dans le ⓘ de la ligne concernée |
| Ligne lien « Aucun site › » | ligne : libellé + valeur en `--texte-3` + `chevron-right` ; toute la ligne est cliquable |
| Sélecteur segmenté | § 4.3, segment choisi en relief |
| Menu déroulant natif | menu Lucium (même rendu que § 4.5), bouton 28 px |
| Curseur (taille de l'interface) | 220 px, valeur à droite en 13 px ; crans 100, 110, 125, 150 % |
| Interrupteur | § 4.4 ; plus de bouton « Enregistrer » |
| Deux champs + boutons sur une ligne (phrase du verrou) | une feuille dédiée (§ 12.2) ouverte par un bouton « Choisir une phrase… » |
| « Plus de réglages · Contient : … » | section repliable « Plus de réglages », titre 15/600 + nombre en `--texte-3` ; « Contient » devient la liste des titres de groupe en 12 px, sur une ligne coupée avec « … » |
| Pied « 1 réglage modifié dans cette catégorie · Rétablir les valeurs par défaut » | gardé, en 12 px, bouton secondaire |
| Recherche : résultats surlignés | surlignage `--accent-doux` (au lieu du jaune), fil d'Ariane cliquable en 12 px |

### 8.4 Fonctions en option
- En tête : « {n} allumées sur {total} », filtres en sélecteur segmenté **Toutes · Allumées · Coupées**, puis des étiquettes de coût cliquables qui filtrent : Sans coût · Mémoire · Réseau · Disque · Minuteur · Programme · Événements.
- Une phrase une seule fois : « Une fonction coupée ne coûte rien. »
- Ligne : libellé, une ligne de description, puis les étiquettes de coût (au lieu de « Allumée : garde des données en mémoire. Coupée : rien. »). Les sous-options d'une fonction (« Bouton Toutes les notes ») sont décalées de 24 px et masquées quand la fonction est coupée.
- Correspondance des phrases actuelles → étiquettes : « Ne coûte rien, même allumée » → Sans coût ; « garde des données en mémoire » → Mémoire ; « utilise le réseau » → Réseau ; « écrit sur le disque » → Disque ; « fait tourner un minuteur » → Minuteur ; « lance un programme » → Programme ; « écoute des événements » → Événements.

---

## 9. Panneaux
Tous en feuille (§ 4.6), sauf Téléchargements (popover) et Infos du site (popover).

| Panneau | Largeur | En-tête | Filtres | Action de ligne choisie | Pied gauche | Pied droite |
|---|---|---|---|---|---|---|
| Historique | 560 | `history` · Historique · {n} pages · recherche | Aujourd'hui · Tout (segmenté) | Ouvrir | Effacer une période… (danger) | Fermer |
| Archive | 560 | `archive` · Archive · {n} · recherche | Tout · Automatique · Manuel · Mini-fenêtre · Synchronisation | Rouvrir | Vider l'archive… (danger) | Fermer |
| Lire plus tard | 560 | `book` · Lire plus tard · {n} · recherche | — | Ouvrir | Tout effacer… (danger) | Fermer |
| Signets | 720 | `bookmark` · Signets · {n} · recherche · « Ajouter la page » (secondaire) | étiquettes (#design…) | Ouvrir | Importer… · Exporter… | Fermer |
| Notes | 560 | `document` · Notes · {n} · recherche | — | Ouvrir | — | Fermer · **Nouvelle note** |
| Sessions | 560 | `window` · Sessions · {n} · ⓘ | — | Rouvrir | Copies automatiques… | Fermer |
| Bibliothèque | 560 | `library` · Bibliothèque · {n} · ⓘ · recherche | Tout · Téléchargés · Captures · Exports | Ouvrir | Ouvrir le dossier des captures | Fermer |
| Cookies par site | 560 | `cookie` · Cookies · {n} sites · filtre | — | Supprimer | Nettoyer… (danger) | Fermer |
| Gérer les espaces | 560 | `space` · Espaces · {n} | — | Personnaliser… | Nouvel espace… | Fermer |
| Aide des raccourcis | 720 | `keyboard` · Raccourcis · recherche | — | — | Modifier… | Fermer |
| Découvrir Lucium | 720 | `sparkle` · Découvrir Lucium · recherche | thèmes (segmenté défilant) | Essayer | — | Fermer |
| Nouveautés | 720 | `update` · Nouveautés de Lucium {version} | Ajouts · Changements · Corrections | — | Voir dans Découvrir Lucium | Fermer |
| Signaler un problème | 560 | `bug` · Signaler un problème | — | — | Copier · Enregistrer… | Fermer · **Ouvrir la page Communauté** |
| Téléchargements (popover) | 320 | Téléchargements · lien Bibliothèque | — | selon l'état (MENUS.md § 2.8) | — | — |

Les états vides suivent § 4.13 (textes dans `textes.csv`, préfixe `empty.`).

Infos du site (popover) : 420 px, bornée à la fenêtre (`max-width: calc(100vw - 26px)`), pour qu'aucun libellé des listes (« Réglage général », « Comme partout », « Igual que en todas partes ») ne soit coupé en français, en anglais ni en espagnol. Son pied ne porte que l'état de la connexion : les réglages du site sont dans les sections du panneau (Autorisations, Cookies et données) et dans Réglages › Protection ; l'effacement passe par « Effacer les données » (section Cookies et données) et la commande « Effacer les données du site » (⇧⌘X).

Le « Modifier l'onglet » (éditeur d'onglet) ne garde que **Nom** et **Icône** ; « Nommer la fenêtre », « Code QR », « Traduire » et « Dossier en direct » restent dans le menu de l'onglet. La grille d'icônes montre 24 emojis puis « Tous les emojis… » et « Choisir une image… ».

---

## 10. Pages d'erreur et demandes

Gabarit : colonne de 440 px centrée, icône 20 px dans une tuile 40 px (neutre `--surface-2`, ou douce de la gravité), titre 22/600, adresse en `--police-code` 12 px `--texte-3`, une phrase, un bouton principal + un secondaire + « Plus d'options » (texte), puis « ▸ Détails techniques » replié.

| Cas | Icône / niveau | Principal | Secondaire | Plus d'options |
|---|---|---|---|---|
| Adresse introuvable (DNS) | `offline`, neutre | Réessayer | Copier l'adresse | Ouvrir dans une mini-fenêtre |
| Connexion refusée | `offline`, neutre | Réessayer | Copier l'adresse | Ouvrir dans une mini-fenêtre |
| Bloqué par le bloqueur | `shield`, attention | Désactiver le bloqueur pour ce site | Retour | — |
| Certificat non valide | `danger`, destruction | Retour en lieu sûr | Continuer quand même… (texte `--danger`) | Détails du certificat |
| HTTPS seulement (site sans HTTPS) | `lock`, attention | Retour | Continuer en HTTP… | — |
| Site dangereux | `danger`, destruction | Retour en lieu sûr | Continuer quand même… | — |
| Faute de frappe probable | `warning`, attention | Aller sur {site connu} | Continuer vers {site tapé} | — |
| Hors connexion | `offline`, neutre | Réessayer | — | — |
| Page qui ne répond plus | `warning`, attention | Recharger | Attendre | — (état à construire, non capturé) |

« Désactiver le bloqueur pour ce site » n'apparaît **que** si le bloqueur est la cause.

Demandes d'un site (position, caméra, micro, notifications, partage d'écran, identifiant HTTP) : popover ancré sous l'adresse (§ 4.7), icône 18 px, titre « {site} veut… », une ligne d'aide, case « Se souvenir pour ce site », pied Refuser / Autoriser.

Lecteurs (PDF, JSON) : inchangés ; leur barre suit les jetons (§ 1).

---

## 11. Premier lancement
- Feuille 440 px posée sur la vraie fenêtre, qui se teinte en direct avec les choix.
- Indicateur « Étape {i} sur {n} » avec trois segments (18 × 4 px, `--accent` pour les étapes faites).
- Pied : « Plus tard » (bouton texte) à gauche ; « Retour » + « Suivant » à droite ; dernière étape « Commencer ». Aucun bouton sur deux lignes.
- Étape 1 « Reprendre vos données ? » : options en cartes (contour `--ligne`, choisie : contour 2 px `--accent` + fond `--accent-doux`).
- Étape 2 « Votre apparence » : sélecteur segmenté Automatique / Clair / Sombre ; pastilles de couleur 26 px avec nom (libellé VoiceOver et texte sous les pastilles : nom de la couleur choisie).
- Étape 3 « Protection » : deux interrupteurs.
- La case « Ensuite, régler le reste en quelques questions » devient un lien « Régler le reste en quelques questions… » dans la fenêtre vide qui suit.
- Fenêtre vide (§ 4.13) : nom de l'espace, « Rien d'ouvert pour l'instant. », trois actions : Nouvel onglet ⌘T, Importer depuis un navigateur, Découvrir Lucium.

---

## 12. Verrou, export chiffré, dialogues de page

### 12.1 Écran de verrouillage
Centré sur `--espace`, carte 320 px `--surface` à 88 % + flou 20 px (opaque si « Réduire la transparence »), rayon 16. Tuile 48 px `--espace-plein` avec `lock` 24 px, « Lucium est verrouillé » 17/600, « Espace « {nom} » et {n} autres », bouton principal 32 px « Déverrouiller avec Touch ID » (si disponible), champ « ou saisir la phrase du verrou ». Sans Touch ID : le champ a le focus et Entrée déverrouille. Erreur : le champ tremble 2 fois (désactivé si animations réduites) et le message « Phrase incorrecte » s'affiche dessous.

### 12.2 Phrase du verrou
Feuille 420 px : deux champs (§ 4.2), bannière attention « Le verrou cache l'interface ; vos fichiers ne sont pas chiffrés. », Annuler / Activer le verrou.

### 12.3 Exporter un espace
Une seule feuille (au lieu d'une alerte native puis d'une feuille) : ce que contient le fichier, segmenté **Chiffré / Sans chiffrement**, deux champs de phrase si chiffré, bannière attention « Sans cette phrase, le fichier ne s'ouvre plus. », Annuler / Exporter… (désactivé tant que les phrases ne correspondent pas). Puis le sélecteur de fichier du système.

### 12.4 Dialogue d'une page
§ 4.8, avec « {site} demande : ».

---

## 13. Sites sans réponse, dossier en direct, glisser, traduction
- **Sites sans réponse** : message « {n} sites ne répondent plus · Voir » ; feuille 560 px, une case par onglet (cochée par défaut), étiquette de la cause (`--danger-doux`), « Afficher » sur la ligne choisie ; pied « Tout garder » (texte) à gauche, « Archiver {n} onglets » à droite. Le nombre suit les cases.
- **Dossier en direct en erreur** : pastille `!` `--attention` sur l'icône du dossier, mot « Erreur » à droite en 12/600 `--attention`, info-bulle avec la cause ; dans son menu, « Réessayer » en premier, « Modifier la source… » ensuite.
- **Glisser un onglet sur la page** (proposition : l'existant n'a pas été vu) : pendant le glisser, la moitié ou le coin visé se colore (`--accent` à 8 % + contour 2 px `--accent`, rayon 8) et affiche « Scinder à droite / à gauche / en bas » ou « Passer en grille » ; l'onglet suit le pointeur en vignette (titre + icône) ; Échap annule. Délai d'apparition de la zone : 150 ms après l'entrée sur la page.
- **Traduire la page** : feuille 300 px ; « de » → « vers » en deux menus, « Langue reconnue : {langue}. Traduit sur ce Mac. », Annuler / Traduire. Si la paire manque au système : bannière attention, et **« Ouvrir Réglages Système » devient le bouton principal** ; « Autre moteur (Bergamot) » replié dessous.

---

## 14. Mise à jour, extensions, appel, systèmes

- **Mise à jour disponible** : feuille 460 px, `update`, « Lucium {version} est disponible », « Vous avez la {version}. Téléchargement de {taille}. », trois points des nouveautés au plus ; pied : « Toutes les nouveautés » (texte), Plus tard / Télécharger et installer. Pendant le téléchargement (non capturé, proposition) : barre de progression dans la feuille ; à la fin : « Redémarrer maintenant » / « Au prochain lancement ».
- **Données d'une version plus récente** : feuille attention 460 px ; deux phrases ; bannière information sur la copie ; « Afficher la copie dans le Finder » (texte, pied gauche), « Compris ». Le chemin du fichier n'est plus écrit dans le texte.
- **Extensions** : les icônes épinglées vont après un filet, avant « Toutes les extensions » (`puzzle`), dans une tuile 22 px `--accent-doux` si l'extension n'a pas d'icône. Panneau latéral : en-tête 36 px `--surface` (suit le thème), icône, nom de l'extension, `close`. Demande d'autorisations : feuille 460 px, lignes de droits avec étiquette « Sensible » (`--attention-doux`), « Pour le profil… », Refuser / Autoriser.
- **Appel** : la fenêtre d'appel flottante garde son bandeau d'avertissement (niveau attention). L'onglet dont l'appel est sorti affiche l'état vide § 4.13 avec « Ramener l'appel ici » (principal) et « Montrer la mini-fenêtre ».
- **Partage d'écran** : le sélecteur existant est conforme au gabarit (feuille 560) ; retirer les touches dessinées dans « Partager ». La palette d'annotation passe en popover Lucium 280 px, contrôles 26 px minimum, texte 12 px minimum.
- **Linux** : barre des menus dans la fenêtre, mêmes menus que macOS (`MENUS.md` § 4). L'avis « rendu sans carte graphique » devient un message (§ 4.9) avec « Relancer » et une croix « Ne plus me le dire ».
- **Windows** (jamais vu) : bouton « ≡ » en tête de barre latérale qui ouvre les menus, boutons de fenêtre à droite de la barre d'outils, Ctrl/Alt/Maj écrits en toutes lettres, police `Segoe UI Variable` (déjà dans `--police`). À vérifier sur la première bêta.

---

## 15. Thèmes (les 20 gardés)

### 15.1 Remappage
Chaque thème fournit des valeurs pour les jetons de rôle (§ 1.1) en remplacement des anciens noms (table § 1.3). Un thème peut ne fournir que `--fenetre`, `--surface`, `--texte` et `--accent` : les autres sont dérivés (mêmes écarts de luminosité que le thème par défaut).

### 15.2 Contrôle à l'enregistrement et au chargement
Pour chaque thème (et pour un thème personnalisé dans l'éditeur), Lucium vérifie les mêmes paires que `outils/tokens.py` (texte ≥ 4,5:1, focus et contours ≥ 3:1). Si une paire échoue :
- dans l'éditeur, un message « Ce texte manque de contraste » sous la couleur, et le bouton « Corriger » propose la teinte la plus proche qui passe (même calcul que la couleur d'espace) ;
- pour un thème importé (code collé ou fichier), la correction est appliquée automatiquement à l’affichage (le thème enregistré garde sa couleur) et signalée une fois, dans la notice de l’import : « Thème collé, ajusté pour rester lisible » ; un des 20 thèmes prêts n’est jamais signalé.

### 15.3 Fond image ou vidéo de la barre latérale : aucun voile automatique
Décision du chef, 15 décembre 2026, carte 1763 : la barre latérale sur une image ou une vidéo montre l'image nette, comme avant la refonte. Le voile automatique mesuré (couleur de `--fenetre`, opacité de 40 % à 92 %), qui remplaçait le voile du panneau Fond, est retiré ; la mesure sur la vignette de 32 px, la classe `.veil-auto` et le fichier `shared/sidebar-veil.ts` n'existent plus.
1. Aucun flou, aucune saturation, aucun dégradé ni masque sombre par-dessus l'image dans la barre latérale (`sidebar-bare-background.test.ts` le garde pour toute la feuille `sidebar.css`).
2. Par-dessus l'image : la teinte uniforme légère qu'elle a toujours eue (`--scrim` à 20 %), et le voile que l'utilisateur règle dans le panneau Fond (uniforme, ou « Côté texte », seul dégradé permis), y compris celui que la mesure du fichier y écrit à l'ajout (`shared/auto-veil.ts`).
3. Le texte lit l'ombre du texte (`--text-halo`) ou la couleur choisie dans le panneau Fond ; sans réglage, c'est la couleur du thème.

---

## 16. Accessibilité, contrôle avant livraison
- [ ] Toutes les paires de `jetons/contrastes.txt` passent, dans les deux thèmes et pour les 10 couleurs d'espace.
- [ ] Les 20 thèmes passent § 15.2.
- [ ] Tout bouton-icône a un `aria-label` et une info-bulle identiques.
- [ ] Aucune action n'est visible au survol seulement : chaque bouton de ligne est atteignable au clavier et listé dans le rotor VoiceOver.
- [ ] Le focus clavier est visible partout (2 px `--focus`) et ne se confond pas avec un état choisi.
- [ ] Échap ferme toute surface ; le focus revient au déclencheur.
- [ ] Aucune information portée par la couleur seule (gravité, état de téléchargement, son).
- [ ] « Réduire les animations », « Réduire la transparence » et « Augmenter le contraste » du système sont suivis (avec « Augmenter le contraste » : `--ligne` prend la valeur de `--ligne-forte`, `--texte-3` celle de `--texte-2`).
- [ ] Taille de l'interface à 150 % : rien ne se coupe dans la barre latérale à 280 px, ni dans les feuilles de 400 px.
- [ ] Textes anglais (`en.json`) : aucun ne dépasse sa longueur maximale.

## 17. Ce qui reste à valider (honnêtement)
- **Jamais vu, donc spécifié par règle** : Windows ; synchronisation ; traduction réussie ; résumé par modèle local ; installation d'une mise à jour ; partage en cours ; la vraie zone de dépôt ; une page qui ne répond plus.
- **Supposé, à mesurer** : l'ordre des 12 entrées des menus (usage réel), le seuil de 6 espaces avant le compteur, les durées d'animation.
- **À arbitrer à l'usage** : si « Fermer l'onglet » manque dans le menu d'onglet (il est dans « Plus » côté barre de commandes et sur la croix), le remettre au premier niveau à la place de « Fermer les autres onglets du jour ».


---

## 18. Réponses aux questions du dev (13 décembre)

### 18.1 Canvas
Le canvas est un artifact Claude privé : Christophe le partage avec l'équipe. Ce qu'il montre en clair **et** en sombre : barre latérale (pistes A/B, états, modes), composants. En clair seulement : barre d'outils, barre de commandes, Réglages, feuilles. Pour ces quatre-là, le sombre s'obtient en appliquant les jetons sombres (§ 1) sans autre changement ; des planches sombres sont prévues, voir § 18.12.

### 18.2 Fenêtre translucide et opacité de la barre
Gardées, **en option, désactivées par défaut**.
- Pourquoi : sur un fond translucide, le contraste dépend de ce qu'il y a derrière la fenêtre. Calcul fait avec les jetons : pour tenir 4,5:1 avec `--texte-3` derrière un bureau tout noir ou tout blanc, il faut 99 % d'opacité. Le contraste ne peut donc pas être garanti, seulement rendu probable.
- Rendu : matériau système de barre latérale (`NSVisualEffectView`, matériau `.sidebar`) + teinte `--espace` (ou `--fenetre`) par-dessus. Curseur d'opacité de **85 à 100 %** (plancher 85 %, au lieu de la plage actuelle).
- Sous le réglage, aide en `--texte-3` : « Peut réduire la lisibilité selon le fond d'écran. »
- Opaque forcé, quel que soit le réglage, quand macOS a « Réduire la transparence » ou « Augmenter le contraste » activé, et sous Windows et Linux si le compositeur ne fournit pas de flou.
- La page web, les menus, popovers et feuilles restent opaques dans tous les cas.

### 18.3 Couleur d'espace : aplat
Aplat `--espace`. Le dégradé est retiré : avec deux couleurs, le contraste doit tenir sur toute la longueur et le calcul de `--espace-glyphe` n'a plus une seule couleur de référence. Migration : un espace qui avait un dégradé garde sa première couleur. Compromis : une signature visuelle en moins, au profit d'un contraste vérifiable.

### 18.4 Lecteur multimédia avec la piste B
- Place : entre la liste des onglets et la barre du bas, une rangée de **40 px**, visible seulement quand un média joue ou est en pause. Fond `--surface-2`, rayon 8, marge 0 8 px 6 px.
- Contenu : vignette 24 px rayon 4 (ou icône du site), titre 12/600 coupé, site 12 `--texte-3`, puis boutons 24 px : Précédent (si dispo), Lecture/Pause, Suivant (si dispo). Clic sur le titre : va à l'onglet.
- Petite fenêtre : si la zone d'onglets descend sous **3 lignes visibles** (environ 100 px), la rangée disparaît et devient un bouton 26 px dans la rangée 2, juste avant « Nouvel espace » (`play` ou `pause` en `--espace-glyphe`). Il ouvre un popover 280 px avec les mêmes contrôles. Hauteur du bas : 76 px sans lecteur, 122 px avec (76 + 40 + 6).
- Barre en icônes seules : bouton 26 px en haut de la colonne du bas.
- VoiceOver : « Lecteur : {titre}, {site} » ; Lecture/Pause annonce l'état.
- Seuil de 3 lignes à valider à l'usage.

### 18.5 Vue scindée
- **Barre de panneau** : 28 px, fond `--fenetre` (panneau inactif) ou `--surface` (actif), filet bas `--ligne`. Icône du site 14 px, domaine 12/600 `--texte-2` coupé, puis à droite boutons 22 px : Agrandir ce panneau, Plus (`more`, menu § MENUS 1.3), Fermer le panneau (`close`). Boutons visibles au survol **et** toujours dans le panneau actif ; atteignables avec Tab.
- Panneau actif : contour intérieur 1,5 px `--ligne-forte` ; inactif : 1 px `--ligne`. Pas d'accent (réservé à l'action principale et au focus).
- **Séparateur** : trait 1 px `--ligne`, zone de prise 8 px ; au survol, poignée 4 × 24 px rayon 2 `--ligne-forte`, curseur de redimensionnement. Au clavier : focusable, ←/→ (ou ↑/↓) par pas de 5 %, Entrée ouvre le sélecteur.
- **Sélecteur de proportions** : double-clic sur le séparateur ou Entrée → popover 240 px : sélecteur segmenté **50/50 · 60/40 · 70/30 · 1/3** (§ 4.3) et « Inverser les côtés ». Pendant un glisser, une bulle (§ 4.9) affiche « 62 / 38 ».

### 18.6 Autres écrans : jetons et composants, pas de redessin
| Écran | Règle |
|---|---|
| Mini-fenêtre | barre 32 px à la couleur de l'espace (`--fenetre` tant qu'aucun espace n'est connu), boutons 24 px ; choix de l'espace et plateau des téléchargements en `--surface`, `--ligne`, `--ombre` ; tout suit le thème clair ou sombre ; « Ouvrir dans la fenêtre » en bouton principal |
| Coup d'œil | gabarit de feuille (§ 4.6) sur `--voile`, rayon 12, barre 36 px : domaine, « Ouvrir en onglet » (principal), Fermer ; Échap ferme |
| Recherche dans la page (⌘F) | barre flottante en haut à droite de la page, `--surface` + `--ombre`, rayon 12 (`--r-grand`) ; champ § 4.2 28 px, compteur « 3 sur 12 » 12 `--texte-2`, boutons ↑ ↓ ×. Aucune correspondance : contour `--danger` + « Aucun résultat » (annoncé par VoiceOver) |
| Vue d'ensemble des onglets | cartes rayon 10 sur `--fenetre`, titre 12/600 sous la vignette ; carte choisie : fond `--accent-doux` + contour 2 px `--accent` ; clavier : flèches + contour `--focus` |
| Carte de survol | popover § 4.7, 280 px, délai 500 ms, fermée à la sortie ; jamais seule porteuse d'une action |
| Barre latérale flottante | même rendu que la barre (§ 5), opaque, à 8 px du bord, rayon 10, `--ombre-grande` |
| Volets web | en-tête 36 px comme le panneau d'extension (§ 14) : icône, titre, Recharger, Fermer |

### 18.7 Bande des sites locaux / mode développeur
Non couverte par la remise (le § 6.2 parlait de la ligne de survol de lien). Elle reste, en bas de la page : 28 px, `--surface-2`, filet haut `--ligne`, texte 12 `--texte-2` (« Site local · {adresse} »), puis les quatre boutons en bouton-icône 24 px avec info-bulle : Outils (`code`), Actualiser (`reload`), Vider (`trash`, libellé précis : « Vider le cache et les données du site »), Copier l'adresse (`copy`). Rien ne déménage.

### 18.8 Menus dessinés par Lucium : extensions et entrées système
- La limite de 12 vaut pour les entrées **de Lucium**. Les blocs ci-dessous s'ajoutent après, séparés par un filet.
- **Extensions** : un seul bloc à la fin du menu. Une extension avec une seule entrée : l'entrée directement, précédée de l'icône 16 px de l'extension. Deux entrées ou plus : un sous-menu au nom de l'extension. Plus de 3 extensions concernées : un seul sous-menu « Extensions › ». Ordre : celui des extensions épinglées, puis alphabétique.
- **Système (macOS)** sur une sélection : « Rechercher « {mot} » » (dictionnaire) compte parmi les 12, en tête du groupe Copier. « Services › » en dernière ligne du menu. Dans un champ éditable : « Saisie automatique › », « Orthographe et grammaire › », « Emoji et symboles » dans un bloc système après les extensions.
- **Risque à vérifier par le dev** : dessiner le menu soi-même oblige à reconstruire ces entrées système via les API (`NSServices`, panneau de saisie automatique, outils d'écriture). Si l'une n'est pas reproductible, la garder via un sous-menu natif plutôt que de la perdre. Je ne sais pas ce qui est faisable dans la pile actuelle.
- Windows et Linux : pas de bloc système (hors « Orthographe »).

### 18.9 Vignette « Aperçu en direct »
Carte de réglage (§ 8.2) avec, à gauche, une vignette 168 × 96 rayon 8, contour 1 px `--ligne` ; à droite le titre « Aperçu » 13/600 et une ligne d'aide. Dans la vignette, une fenêtre schématique dessinée avec les jetons réels du réglage en cours (pas une capture) :
- barre latérale 44 px (ou 12 px en icônes seules, côté gauche ou droit selon le réglage), fond `--espace` ; 4 tuiles de favoris 8 × 6, puis 5 lignes d'onglet 4 px de haut (`--texte-3` à 40 %), la ligne active en relief `--surface` ;
- bas de barre 12 px (deux rangées de 5 px) ;
- barre d'outils 10 px (masquée si le réglage la masque), avec un champ d'adresse 60 × 5 ;
- page : `--surface`, trois traits de texte gris ;
- mode compact : lignes de 3 px au lieu de 4 ; taille d'interface : la barre, la barre d'outils et les lignes grandissent avec elle ; bordure de la fenêtre, opacité (seulement avec une matière derrière) et contour de la carte : dessinés sur la page ; barre de commandes : une carte en haut de la page, large et haute comme le font sa taille, sa forme et sa largeur en pourcentage.
Changement animé en fondu 120 ms (aucun si animations réduites). VoiceOver : « Aperçu : barre à gauche, thème sombre, couleur Lavande, mode compact ». Planche prévue, § 18.12.

### 18.10 Fonctions en option : longueur
Pas de sommaire : la fenêtre de Réglages a déjà une navigation à gauche, un sommaire ferait un troisième niveau. À la place :
- chaque section devient **repliable** ; en-tête 36 px : titre 13/600, « {n} allumées sur {m} » 12 `--texte-3`, `chevron` ; seule la première section est ouverte par défaut, l'état est retenu ;
- un champ « Filtrer les fonctions » (§ 4.2) en tête, à côté des filtres ; avec un texte saisi ou une étiquette de coût active, toutes les sections qui ont un résultat s'ouvrent, les autres disparaissent.

### 18.11 Icônes et droits
Les 136 icônes ont été écrites tracé par tracé pour Lucium dans cette remise, sans reprendre un autre jeu ni un autre navigateur. Des formes simples (engrenage, loupe, corbeille) ressemblent forcément à d'autres icônes de la même idée ; aucune n'est une copie. Leur publication sous GPL-3.0-or-later, avec le reste de la remise, est décidée par ConsilioWEB (à confirmer de son côté).

### 18.12 Planches encore à dessiner
Barre d'outils, barre de commandes, une page de Réglages et une feuille en sombre ; lecteur + piste B (grande et petite fenêtre) ; vue scindée ; vignette « Aperçu en direct ». En attendant, ce document suffit pour coder.
