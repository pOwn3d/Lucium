# Visionneuse JSON intégrée — contraintes de la maquette

Maquette : `index.html` (statique, ouvrable dans un navigateur ; elle lie les vrais `tokens.css` et `primitives.css`). Voie B (visionneuse native de Lucium, pas d'extension tierce). La note [faisabilité] de la carte fixe le cadre : rien n'est dessiné qui ne soit réalisable. Aucun code applicatif n'est écrit à cette étape ; aucune application Lucium n'a été lancée.

Originalité (AGENTS.md §6) : l'extension « JSON Formatter » n'a servi que de repère de fonctions (arbre repliable, bascule brut/formaté, copie). Aucun code, texte, icône ni image n'en vient ; les icônes sont dessinées ici sur la grille 16 px du projet, les textes sont écrits pour Lucium.

## Ce que la maquette montre

Chaque état est dessiné en clair et en sombre (`tk-light` / `tk-dark`), et se lit de 320 à 1440 px. Il n'y a ni cadre de navigateur ni fenêtre dessinés : la visionneuse **est** le contenu de la page.

| # | État | Points à retenir |
|---|---|---|
| 1 | Au chargement | Dépliage à **2 niveaux** : l'objet racine et ses enfants directs ouverts, le reste replié avec un résumé (« 3 clés »). Focus sur la 1re ligne. Nombre de 20 chiffres affiché tel qu'écrit. |
| 2 | Survol d'une ligne | Chemin (`$.commandes[0].statut`) et deux boutons (copier la valeur, copier le chemin) sur la ligne ; coche + « Valeur copiée » au pied. Texte long coupé par « … » (la copie contient tout). Aucun lien cliquable. |
| 3 | Recherche | Compteur « 1 / 3 », précédent/suivant, résultats surlignés, résultat courant encadré ; les lignes qui contiennent un résultat sont dépliées. |
| 4 | Recherche sans résultat | Message avec icône sous la barre, champ `aria-invalid` relié à ce message, compteur « 0 / 0 », précédent/suivant inertes. L'arbre ne change pas. |
| 5 | Tableau très long | 10 000 éléments : seules les lignes visibles existent (virtualisation, lignes de hauteur fixe 28 px), « … 9 993 autres éléments », `aria-setsize` / `aria-posinset`. |
| 6 | Brut | Texte reçu tel quel, numéros de ligne ; replier, déplier et recherche inertes (`aria-disabled`) ; « Copier tout » actif. |
| 7 | JSON invalide | La page brute reste ; bande d'alerte « ligne 4, colonne 14 : virgule en trop avant « } » » ; ligne fautive marquée par « ▶ », numéro en gras et repère « ^ ». |
| 8 | Plus de 32 Mo | Rien n'est analysé ; bande d'information (pas d'alerte : ce n'est pas une erreur) ; la page brute de Lucium reste. |
| 9 | Réglage | Ligne « Visionneuse JSON » de **Fonctions en option**, interrupteur **coupé par défaut**, avec le texte qui dit : sur cet ordinateur, rien envoyé, rien retenu entre deux pages. La même mention figure en tête de la maquette. |
| 10 | Types et clavier | Légende des couleurs et table des raccourcis. |

## Structure et accessibilité

- **Barre** (collante en haut) : bascule Formaté / Brut (`role="radiogroup"`, deux `tk-chip` `role="radio"`, flèches pour changer), « Tout replier », « Tout déplier », recherche (`role="search"`, champ `type="search"` nommé, compteur `aria-live="polite"`, précédent / suivant), « Copier tout ». À 520 px et moins (container query) elle passe sur plusieurs lignes ; aucune perte de fonction.
- **Arbre** : `role="tree"` / `treeitem`, `aria-level`, `aria-expanded` (absent sur une simple valeur), `aria-selected`, un seul `tabindex="0"` (focus itinérant). Les lignes fermantes (`}`, `]`) sont décoratives (`aria-hidden`).
- **Nombre long** : jamais coupé par « … » (un chiffre manquant serait une erreur) ; à 375 px la ligne dépasse et l'arbre défile **sur le côté** (`overflow-x` de l'arbre, pas de la page). Seuls les textes sont coupés par « … ».
- **Cibles** : lignes et boutons de 28 px (`--target`), les boutons de ligne 24 px (minimum WCAG 2.2, 2.5.8).
- **Focus** : anneau `--focus` de `--focus-width`, jamais recouvert (la barre collante est au-dessus de l'arbre, hors du défilement de l'arbre ; à vérifier au code, 2.4.11).
- **Survol et tactile** : les actions de ligne apparaissent au survol, mais aussi sur la ligne choisie (focus, toucher). Au clavier : `c` copie la valeur, `p` copie le chemin (les boutons de ligne sont `tabindex="-1"` pour ne pas allonger la tabulation de l'arbre). Sous 520 px le chemin quitte la ligne et reste lisible au pied (« Chemin $.nom · texte »).
- **Sens sans couleur** : type = signe (guillemets, mot nu, italique pour `null`) ; recherche = compteur + cadre ; erreurs = icône + texte + « ▶ » ; option = mot « Activée / Désactivée ».
- **Mouvement** : seule la rotation du chevron (`--dur`), neutralisée par `prefers-reduced-motion` (`--dur` à 0). `forced-colors` : bordures réelles et `Highlight` sur les résultats.

## Clavier

| Touche | Effet |
|---|---|
| ↑ ↓ | Ligne précédente / suivante |
| → | Déplie ; déjà dépliée : premier enfant |
| ← | Replie ; déjà repliée ou valeur simple : parent |
| Entrée, Espace | Déplie / replie |
| Début, Fin | Première / dernière ligne |
| `/` | Va au champ de recherche (sans effet dans un champ de saisie) |
| Entrée, Maj+Entrée | Dans la recherche : suivant / précédent |
| Échap | Dans la recherche : vide le champ et rend le focus à l'arbre |
| `c`, `p` | Copie la valeur, copie le chemin (hypothèse : à valider) |

## Couleurs : uniquement les rôles de `src/renderer/tokens.css`

Aucune couleur écrite (AGENTS.md §4). Vérifié : aucune valeur hexadécimale, `rgb()` ni `hsl()` dans le CSS de la maquette.

| Élément | Rôle |
|---|---|
| clé | `--accent-text` |
| texte (chaîne) | `--ok-ink` |
| nombre | `--warn-ink` |
| booléen | `--info-ink` |
| `null` | `--text-2` (italique) |
| ponctuation, lignes fermantes, compteurs, numéros de ligne | `--text-2` |
| fond de la page / de la barre et du pied | `--surface` / `--surface-2` |
| ligne survolée / choisie | `--tile` / mélange de `--accent` à 16 % |
| résultat de recherche | mélange de `--warn` à 30 %, texte `--text` ; courant : `--focus` |
| bande d'erreur / d'information / « sans résultat » | mélange de `--danger` 12 % / `--info` 12 % / `--warn` 14 %, texte `--text`, icône `--*-ink` |
| actions de ligne | fond `--surface-3`, texte `--text` |

Les couleurs suivent `color-scheme` (clair/sombre du système, ou du réglage Apparence de Lucium). Teinte 250 par défaut : la page n'est pas dans un espace, elle ne prend pas la teinte d'un espace (hypothèse).

### Contrastes mesurés (teinte 250 ; luminance relative WCAG ; fonds résolus à partir de `tokens.css`)

| Paire | Clair | Sombre | Seuil |
|---|---|---|---|
| clé / `--surface` · ligne survolée · ligne choisie | 13,7 · 11,9 · 10,1 | 7,0 · 5,3 · 5,6 | 4,5 |
| texte / `--surface` · survolée · choisie | 7,3 · 6,3 · 5,4 | 10,4 · 7,9 · 8,4 | 4,5 |
| nombre / `--surface` · survolée · choisie | 7,7 · 6,7 · 5,7 | 11,0 · 8,4 · 8,9 | 4,5 |
| booléen / `--surface` · survolée · choisie | 7,1 · 6,2 · 5,2 | 9,5 · 7,2 · 7,6 | 4,5 |
| `null` et ponctuation (`--text-2`) / `--surface` · survolée · choisie | 8,0 · 7,0 · 5,9 | 8,6 · 6,6 · 6,9 | 4,5 |
| texte surligné (`--text`) / surlignage sur ligne survolée | 9,9 | 5,9 | 4,5 |
| `--text` / bande d'information · d'erreur · « sans résultat » | 15,0 · 14,9 · 14,4 | 11,9 · 12,3 · 10,9 | 4,5 |
| icône `--info-ink` · `--danger-ink` · `--warn-ink` / sa bande | 6,0 · 6,1 · 6,3 | 7,7 · 7,1 · 8,3 | 3 |
| `--danger-ink` / ligne fautive | 6,1 | 7,1 | 4,5 |
| `--text` / actions de ligne (`--surface-3`) | 14,9 | 11,4 | 4,5 |
| compteur (`--text-2`) / `--surface-2` | 7,4 | 7,7 | 4,5 |
| anneau de focus (`--accent`) / `--surface` | 9,9 | 4,6 | 3 |

Premier jet corrigé par cette mesure : `null` en `--text-3` tombait à 3,6:1 en sombre sur une ligne survolée (remplacé par `--text-2` italique), et le texte surligné par `--warn` à 30 % tombait sous 4,5:1 (le texte surligné reprend `--text`). Le bleu de `--accent-text` suit la teinte de l'espace ; clé et booléen peuvent se rapprocher selon la teinte, d'où le signe non coloré (guillemets, mot nu). Les autres teintes sont mesurées par `design-tokens.test.ts` pour les rôles seuls, pas pour ces paires : à refaire au code.

## Contraintes de la note [faisabilité] reprises

- **Monde isolé de la page**, posé après chargement (`executeJavaScriptInIsolatedWorld` + `insertCSS`) : l'adresse, l'historique, « voir la source » ne bougent pas. Le CSS inséré ne peut pas lier `tokens.css` (la page n'y a pas accès, et sa CSP peut l'interdire) : **il embarque les valeurs des rôles utilisés**, en `light-dark()` ; un test doit les comparer à `tokens.css` pour qu'elles ne dérivent pas.
- **Rendu par `textContent` / `createElement`, jamais `innerHTML`** : une clé ou une valeur du document n'est jamais interprétée comme du HTML ; une adresse reste du texte (pas de lien).
- **Aucun réseau, rien mémorisé** : pas de `localStorage`, pas de cookie, pas de réglage retenu (mode, recherche, plis repartent à zéro à chaque page). Copie dans la page sur un geste (`clipboard-sanitized-write` déjà accordé), sans nouveau canal IPC.
- **Option coupée par défaut** (Fonctions en option) : l'option coupée = aucun code posé, aucune charge. Le test d'inventaire du coût nul est à adapter au code.
- **Plafond 32 Mo** contrôlé avant l'analyse ; au-delà, page brute + bande (état 8). Fichiers locaux `file://*.json` : détectés par l'adresse puis `document.contentType`.
- **Nombres** : le jeton est recopié tel qu'écrit (analyseur de la PR #262, extrait en module sans import) ; ni `Number()` ni `JSON.parse`. Un nombre est affiché en entier, jamais en notation scientifique, jamais arrondi.
- **Brut** : la page brute de Chromium n'est pas réécrite ; le mode « Brut » masque la visionneuse et réaffiche ce texte. À prouver sur écran réel (essais 1 à 3 de la note : CSP/sandbox de la réponse, cache, Worker).

## Textes proposés (clés `jsonviewer.*`, dans `i18n-fr.ts` et `i18n-en.ts`)

| Clé | FR | EN |
|---|---|---|
| `jsonviewer.bar` | Visionneuse JSON | JSON viewer |
| `jsonviewer.mode` | Affichage | View |
| `jsonviewer.mode.formatted` | Formaté | Formatted |
| `jsonviewer.mode.raw` | Brut | Raw |
| `jsonviewer.collapse-all` | Tout replier | Collapse all |
| `jsonviewer.expand-all` | Tout déplier | Expand all |
| `jsonviewer.search.label` | Rechercher dans le JSON | Search the JSON |
| `jsonviewer.search.placeholder` | Rechercher ( / ) | Search ( / ) |
| `jsonviewer.search.count` | {current} / {total} | {current} / {total} |
| `jsonviewer.search.prev` | Résultat précédent | Previous result |
| `jsonviewer.search.next` | Résultat suivant | Next result |
| `jsonviewer.search.none` | Aucun résultat pour « {query} ». Le texte cherché n’est ni dans une clé ni dans une valeur. | No result for “{query}”. The text is in no key and no value. |
| `jsonviewer.search.summary.one` / `.other` | {count} résultat · les lignes qui le contiennent sont dépliées / {count} résultats · les lignes qui en contiennent sont dépliées | {count} result · the lines that hold it are expanded / {count} results · the lines that hold one are expanded |
| `jsonviewer.copy-all` | Copier tout | Copy all |
| `jsonviewer.copied` | Copié | Copied |
| `jsonviewer.copy-value` | Copier la valeur | Copy the value |
| `jsonviewer.copy-path` | Copier le chemin | Copy the path |
| `jsonviewer.value-copied` | Valeur copiée | Value copied |
| `jsonviewer.path-copied` | Chemin copié | Path copied |
| `jsonviewer.copy-failed` | La copie a échoué. Sélectionnez le texte et copiez-le à la main. | Copying failed. Select the text and copy it by hand. |
| `jsonviewer.path` | Chemin | Path |
| `jsonviewer.tree` | Contenu JSON | JSON content |
| `jsonviewer.type.string` / `.number` / `.boolean` / `.null` / `.object` / `.array` | texte / nombre / booléen / null / objet / tableau | text / number / boolean / null / object / array |
| `jsonviewer.keys.one` / `.other` | {count} clé / {count} clés | {count} key / {count} keys |
| `jsonviewer.items.one` / `.other` | {count} élément / {count} éléments | {count} item / {count} items |
| `jsonviewer.more.one` / `.other` | … {count} autre élément / … {count} autres éléments | … {count} more item / … {count} more items |
| `jsonviewer.lines.one` / `.other` | {count} ligne / {count} lignes | {count} line / {count} lines |
| `jsonviewer.windowed` | Seules les lignes visibles sont dessinées | Only the visible lines are drawn |
| `jsonviewer.raw.region` | Texte brut du document | Raw text of the document |
| `jsonviewer.raw.footer` | Texte tel que reçu · {size} | Text as received · {size} |
| `jsonviewer.band.close` | Fermer ce message | Close this message |
| `jsonviewer.invalid.title` | Ce document n’est pas du JSON valide. | This document is not valid JSON. |
| `jsonviewer.invalid.text` | Erreur à la ligne {line}, colonne {column} : {cause}. La page brute est affichée telle quelle. | Error at line {line}, column {column}: {cause}. The raw page is shown as it is. |
| `jsonviewer.invalid.cause.trailing-comma` | virgule en trop avant « {close} » | extra comma before “{close}” |
| `jsonviewer.invalid.cause.unexpected-end` | le texte s’arrête trop tôt | the text ends too early |
| `jsonviewer.invalid.cause.char` | caractère inattendu « {char} » | unexpected character “{char}” |
| `jsonviewer.invalid.cause.unterminated-string` | chaîne non fermée | unterminated string |
| `jsonviewer.invalid.cause.too-deep` | texte trop imbriqué (au-delà de {depth} niveaux) | nesting is too deep (more than {depth} levels) |
| `jsonviewer.toobig.title` | Ce fichier est trop volumineux pour la visionneuse. | This file is too large for the viewer. |
| `jsonviewer.toobig.text` | {size}, le maximum est {max}. Lucium n’a rien analysé : la page brute est affichée telle quelle, sans arbre ni recherche. | {size}, the maximum is {max}. Lucium parsed nothing: the raw page is shown as it is, with no tree and no search. |
| `jsonviewer.setting.title` | Visionneuse JSON | JSON viewer |
| `jsonviewer.setting.help` | Affiche une page JSON en arbre lisible au lieu du texte brut. Tout se passe sur cet ordinateur : rien n’est envoyé, rien n’est retenu entre deux pages. Désactivée par défaut. | Shows a JSON page as a readable tree instead of raw text. Everything happens on this computer: nothing is sent, nothing is kept between two pages. Off by default. |
| `jsonviewer.setting.on` / `.off` | Activée / Désactivée | On / Off |

Les phrases du script posé dans la page sont passées comme données JSON (comme `markdown-picker.ts`), car le traducteur du processus principal n'existe pas dans la page. Tailles et nombres : `Intl.NumberFormat` selon la langue de l'interface. Les causes d'erreur sont celles que l'analyseur de la PR #262 sait nommer ; une cause inconnue retombe sur `cause.char`.

## Hypothèses et reste à trancher

- Hypothèses de la carte retenues : dépliage à 2 niveaux, chemin `$.a[0]`, pas de lien cliquable, rien mémorisé, plafond 32 Mo.
- Hypothèse : touches `c` / `p` pour copier au clavier (aucune autre saisie en frappe dans l'arbre).
- Hypothèse : teinte 250 et schéma du système ; la page ne suit pas la teinte d'un espace.
- Hypothèse : la bande peut être fermée (bouton ×) pour la page en cours seulement ; rien n'est retenu.
- Hypothèse : le champ de recherche est une recherche en texte brut, sans casse (pas d'expression régulière).
- À trancher au code : forme du chemin pour une clé qui n'est pas un identifiant (`$["a b"]`) ; défilement vers le résultat courant d'un tableau virtualisé ; effet de « Tout déplier » sur un tableau de 10 000 éléments (proposé : refusé avec un message, au-delà d'un nombre de lignes).
- **Non vérifié** : rendu dans l'application réelle (aucune application lancée, AGENTS.md §1), VoiceOver / NVDA, écrans tactiles réels, comportement de Chromium sur les pages JSON (essais 1 à 3 de la note), contrastes sur les autres teintes.
