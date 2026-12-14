# Formateur JSON — contraintes de la maquette

Maquette : `index.html` (statique, ouvrable dans un navigateur ; elle lie les vrais `tokens.css`, `primitives.css`, `sheet.css`). Source de la décision : étude de faisabilité. Aucun code applicatif n'est écrit à cette étape.

## Gabarit

- `Sheet` du panneau Code QR (`QrPanel.tsx`) : en-tête (pastille accent, titre, contexte gris), corps qui défile, pied. Échap et « Fermer » quittent ; Tab reste dans le panneau ; le focus rendu à l'élément précédent (déjà fournis par `Sheet`).
- **Largeur** : `Sheet` est à 420 px, trop étroit pour deux zones. `json.css` surcharge `.json-panel.sh { width: min(760px, calc(100% - 2 * var(--sp-4))) }`. Placement `'centred'` (`panel-scale.ts`), comme `qr`.
- Pied : `Effacer` à gauche (`sh-start`, discret), puis `Fermer` (`cancelLabel`), puis `Formater` (action principale = bouton submit du `Sheet`). Une seule action principale. Raccourci proposé : ⌘↵ / Ctrl+↵ (= Formater).
- Barre d'outils : choix d'indentation (2 espaces / 4 espaces / tabulation, `role="radiogroup"` de trois `tk-chip` `role="radio"`, flèches pour changer, défaut 2) et `Réduire`.
- Deux zones : **Saisie** (modifiable) et **Résultat** (`readonly`), côte à côte au-dessus de 640 px, l'une sur l'autre en dessous. `<textarea>` à chasse fixe (`--mono`, `--t-s`), `white-space: pre`, défilement interne, taille verticale libre. Ordre de tabulation : indentation → Réduire → Saisie → Copier → Résultat → Effacer → Fermer → Formater.
- Zone d'état sous les deux zones : une seule à la fois (neutre, OK, erreur, avertissement), toujours avec une icône et du texte.

## États (tous montrés en clair et en sombre)

| État | Ce qui se voit | Accessibilité |
|---|---|---|
| Vide | Zone de résultat « Rien à formater » + conseil ; Copier, Réduire, Effacer inertes. | `aria-disabled` (restent atteignables) ; `Formater` sur vide donne le même message, sans erreur d'analyse. |
| Saisie | Texte collé, rien d'analysé encore ; Copier inerte. | Le focus est dans la saisie à l'ouverture (`data-autofocus`). |
| Résultat | Sortie indentée, taille et lignes ; « Copié » avec coche 2 s après copie. | `role="status"` (poli) ; le nombre de 20 chiffres et les accents sont recopiés tels quels (analyseur maison). |
| Erreur de syntaxe | Aucun résultat ; message « ligne X, colonne Y » + cause + extrait de la ligne et repère `^`. | `role="alert"`, `aria-invalid` + `aria-describedby` sur la saisie ; le curseur est placé sur le caractère fautif au clic sur Formater. Sens porté par le texte et l'icône, pas par la couleur seule (WCAG 1.4.1). |
| Entrée trop grande | « Texte trop volumineux : 3,4 Mo (maximum 2 Mo). Rien n'a été analysé. » ; texte conservé. | `role="alert"` ; vérifiée avant l'analyse. |
| Copie limitée à 64 Ko | Bouton Copier actif ; au clic rien n'est copié, message avec le geste natif (⌘A puis ⌘C ; Ctrl+A, Ctrl+C hors Mac). | Le bouton n'est pas désactivé, sinon le message serait inaccessible. Plafond = `CLIPBOARD_TEXT_MAX` (65 536) du canal `clipboardWrite` existant : aucun canal nouveau. |

Chargement : aucun état (analyse synchrone, quelques dizaines de ms pour 2 Mo). Si la mesure montre plus, prévoir `aria-busy` sur Formater (déjà géré par `tk-btn[aria-busy]`).

## Couleurs et thèmes

- **Aucune couleur écrite** (AGENTS.md §4) : uniquement des rôles de `tokens.css` — `--overlay`, `--surface`, `--surface-2`, `--tile`, `--line`, `--line-strong`, `--text`, `--text-2`, `--text-3`, `--accent`, `--accent-soft`, `--accent-text`, `--on-accent`, `--danger`, `--danger-ink`, `--warn`, `--warn-ink`, `--ok`, `--ok-ink`, `--focus`, `--mono`, `--sp-*`, `--r-*`, `--t-*`, `--target`. Vérifié : le fichier n'a ni hex ni `rgb()` ni `hsl()`, et chaque `var(--…)` existe dans `tokens.css`. Les teintes d'avertissement utilisent `color-mix(…, transparent)` sur des rôles, comme `tk-banner`.
- Clair et sombre : les mêmes rôles suivent `color-scheme` ; la maquette montre les deux (`tk-light` / `tk-dark`). Pas de coloration syntaxique (hors périmètre de ).
- Respecte aussi `prefers-contrast: more` et `forced-colors` (bordures réelles, `CanvasText`), `prefers-reduced-motion` (`--dur` à 0).
- Aucun matériau natif ni transparence propre à une plateforme (même rendu partout).

### Contrastes (mesurés ici sur les valeurs de `tokens.css`, teinte 250, fond `--surface`)

| Paire | Clair | Sombre | Seuil |
|---|---|---|---|
| `--text` / surface | 17,7 | 14,5 | 4,5 |
| `--text-2` / surface | 8,0 | 8,6 | 4,5 |
| `--text-3` / surface | 5,6 | 5,7 | 4,5 |
| `--text-3` / `--surface-2` | 5,2 | 5,1 | 4,5 |
| `--danger-ink` / surface (message d'erreur) | 7,3 | 8,4 | 4,5 |
| `--ok` / surface | 6,3 | 7,4 | 4,5 |
| `--warn` / surface | 6,5 | 8,7 | 4,5 |
| `--on-accent` / `--accent` (Formater) | 9,9 | 5,4 | 4,5 |
| `--accent-text` / `--accent-soft` (pastille, puce) | 10,3 | 6,3 | 4,5 |
| `--accent` / surface (focus, champ actif) | 9,9 | 4,6 | 3 |

Réserves : le panneau est sur `--overlay` (92 % opaque), mesuré ici sur `--surface` ; les teintes d'état sont à 12-14 % et le texte reste `--text` (marge très large). `src/shared/design-tokens.test.ts` mesure déjà ces rôles à tous les teintes et en contraste renforcé.

## Clavier et lecteur d'écran

Ordre ci-dessus ; Échap ferme ; Entrée dans la saisie ajoute un saut de ligne (⌘↵ formate) ; zones d'état en `role="status"` / `role="alert"` ; icônes `aria-hidden` ; cibles ≥ 28 px (`--target`, minimum WCAG 2.2 : 24 px). À tester sur l'application réelle : VoiceOver, focus, rendu clair/sombre (jugement du chef, AGENTS.md §1).

## Textes proposés (clés dans `i18n-fr.ts` et `i18n-en.ts`, mêmes variables)

Aucun texte n'est composé de morceaux : une phrase complète par cas ; les nombres et tailles sont des variables déjà formatées (`{size}`, `{max}`, `{line}`, `{column}`).

| Clé | FR | EN |
|---|---|---|
| `json-panel.titre` | Formateur JSON | JSON formatter |
| `json-panel.contexte` | Calculé sur cet ordinateur | Runs on this computer |
| `json-panel.saisie` | Saisie | Input |
| `json-panel.saisie-placeholder` | Collez du JSON ici | Paste JSON here |
| `json-panel.resultat` | Résultat | Result |
| `json-panel.indentation` | Indentation | Indentation |
| `json-panel.indent-2` | 2 espaces | 2 spaces |
| `json-panel.indent-4` | 4 espaces | 4 spaces |
| `json-panel.indent-tab` | Tabulation | Tab |
| `json-panel.formater` | Formater | Format |
| `json-panel.reduire` | Réduire | Minify |
| `json-panel.copier` | Copier | Copy |
| `json-panel.copie` | Copié | Copied |
| `json-panel.effacer` | Effacer | Clear |
| `json-panel.fermer` | Fermer | Close |
| `json-panel.vide-titre` | Rien à formater | Nothing to format |
| `json-panel.vide-aide` | Collez du JSON dans la zone de saisie (⌘V), puis choisissez Formater. | Paste JSON into the input (⌘V), then choose Format. |
| `json-panel.vide-statut` | Rien à formater. Tout reste sur cet ordinateur : rien n’est envoyé nulle part. | Nothing to format. Everything stays on this computer: nothing is sent anywhere. |
| `json-panel.pas-de-resultat` | Pas de résultat | No result |
| `json-panel.pas-de-resultat-aide` | Formatez une saisie valide pour voir le résultat ici. | Format a valid input to see the result here. |
| `json-panel.taille.one` / `.other` | {size} · {count} ligne / {size} · {count} lignes | {size} · {count} line / {size} · {count} lines |
| `json-panel.valide` | JSON valide. Mis en forme avec {indent}. | Valid JSON. Formatted with {indent}. |
| `json-panel.valide-reduit` | JSON valide. Réduit sur une ligne. | Valid JSON. Minified on one line. |
| `json-panel.erreur.virgule-finale` | Erreur de syntaxe, ligne {line}, colonne {column}. Virgule en trop avant « {close} ». | Syntax error, line {line}, column {column}. Extra comma before “{close}”. |
| `json-panel.erreur.fin-inattendue` | Erreur de syntaxe, ligne {line}, colonne {column}. Le texte s’arrête trop tôt. | Syntax error, line {line}, column {column}. The text ends too early. |
| `json-panel.erreur.caractere` | Erreur de syntaxe, ligne {line}, colonne {column}. Caractère inattendu « {char} ». | Syntax error, line {line}, column {column}. Unexpected character “{char}”. |
| `json-panel.erreur.chaine-non-fermee` | Erreur de syntaxe, ligne {line}, colonne {column}. Chaîne non fermée. | Syntax error, line {line}, column {column}. Unterminated string. |
| `json-panel.erreur.trop-profond` | Texte trop imbriqué (au-delà de {depth} niveaux). | Nesting is too deep (more than {depth} levels). |
| `json-panel.trop-gros` | Texte trop volumineux : {size} (maximum {max}). Rien n’a été analysé. Réduisez le texte, ou formatez-le par morceaux. | Text too large: {size} (maximum {max}). Nothing was parsed. Shorten the text, or format it in pieces. |
| `json-panel.copie-trop-longue` | Trop long pour le bouton Copier ({size}, maximum {max}). Cliquez dans le résultat, puis {select} et {copy} : la copie native n’a pas de limite. | Too long for the Copy button ({size}, maximum {max}). Click in the result, then {select} and {copy}: the native copy has no limit. |
| `json-panel.copie-echec` | La copie a échoué. Sélectionnez le résultat et copiez-le à la main. | Copying failed. Select the result and copy it by hand. |
| `json-panel.raccourci-formater` | Formater (⌘↵) | Format (⌘↵) |

`{select}` / `{copy}` valent « ⌘A » / « ⌘C » sur Mac, « Ctrl+A » / « Ctrl+C » ailleurs. Les causes d'erreur de la liste sont celles que l'analyseur maison sait nommer ; une cause inconnue retombe sur `erreur.caractere`. Réglage (« Fonctions en option », coupé par défaut) : `settings.json-formatter.titre` « Formateur JSON » / « JSON formatter », description « Collez du JSON pour le valider, le mettre en forme ou le réduire, sans rien envoyer. » / « Paste JSON to validate, format or minify it, without sending anything. »

## Hypothèses et reste à trancher

- Hypothèse : copie limitée à 64 Ko (décidée par l'orchestrateur, option A de la faisabilité) ; limite d'entrée 2 Mo.
- Hypothèse : indentation par défaut 2 espaces ; le choix n'est pas mémorisé (le panneau ne garde rien).
- Hypothèse : le panneau reste fermé sous le verrou de l'application, permis en fenêtre privée (faisabilité).
- Non vérifié ici : rendu réel (aucune application lancée), VoiceOver, écrans de petite taille réels.
