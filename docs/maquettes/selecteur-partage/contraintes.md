# Sélecteur de partage d'écran — contraintes de la maquette (LUC-295)

Maquette : `index.html` (statique, ouvre-la dans un navigateur ; rien à lancer). Elle charge `src/renderer/tokens.css` ; aucune couleur n'est écrite, seulement des rôles (`--surface`, `--tile`, `--accent`, `--info`, `--warn`, `--line`, `--text-2`, `--focus`…).

## Ce que c'est
Une **feuille d'interface Lucium** accrochée à la fenêtre qui demande le partage (cadre de `.leave`, `leave-sheet.css`), qui remplace le menu natif `chooseShare` (`electron-engine-permissions.ts`). Un menu natif ne peut avoir ni recherche ni miniatures. Le sélecteur du système reste interdit (plante en Electron 45).

## Réalisable / limites (à ne pas promettre au-delà)
| Élément | Statut |
|---|---|
| Miniatures (`desktopCapturer`, `thumbnailSize`) | Réalisable macOS et Windows ; liste d'abord sans image (taille 0), puis miniatures des 12 premières ; coût de capture **non mesuré** |
| Noms d'écran (`display_id` ↔ `Display.label`) | macOS et Windows ; X11 à prouver |
| Icône d'app | **Non prouvée sur macOS** (probablement Windows seulement) ; repli : pictogramme générique ▣ ou initiale |
| Fenêtre réduite / autre Bureau | Listée **sans image** : case « Pas d'aperçu » |
| Fenêtres récentes d'abord | Ordre de la pile des fenêtres (devant d'abord) ; pas de vrai « dernier utilisé » |
| Réunion en cours | En **bas, étiquetée** « Réunion en cours » (`getMediaSourceId()` de la fenêtre demandeuse) ; pas cachée : partager Lucium est voulu |
| Fenêtres privées | **Exclues** de la liste, sans ligne grisée ; une phrase d'aide le dit |
| Son | Case **seulement si la page l'a demandé** (`audioRequested`) **et** si la plateforme le permet : Windows, écran entier seul. **macOS : non prouvé** → pas de case tant qu'un essai (14.2+, `NSAudioCaptureUsageDescription`, build signée) ne l'a pas montré |
| Dernier choix | Mis en avant (badge « Dernier choix »), **en mémoire de session seulement**, rien sur disque, aucun titre écrit |
| Autorisation macOS refusée | Plus de miniatures ni de titres des autres apps : écran « Lucium n'a pas accès à l'écran » + bouton vers les réglages ; choix réduit à « Écran entier » et « Cette fenêtre » |
| Linux Wayland | **Inchangé** : le portail du système affiche sa propre boîte, pas de feuille maison. X11 : possible, à prouver (bêta) |
| Onglets | Absents (`desktopCapturer` ne les liste pas) ; hors périmètre |
| Limite de fenêtres | 30 aujourd'hui ; ne l'élargir que si la recherche le justifie |

## États dessinés
Principal clair et sombre · recherche filtrée · chargement des miniatures (`aria-busy`, mouvement coupé par `prefers-reduced-motion`) · aucun résultat · aucune source · autorisation macOS refusée · miniature absente · titre très long (coupé avec `…`, complet en `title`) · bouton « Partager » désactivé sans sélection.

## Clavier et accessibilité
- `↑ ↓ ← →` parcourent la grille, `Entrée` partage la source sélectionnée, `Échap` annule, saisie directe ou `⌘F` = champ de recherche ; focus initial : dernier choix s'il existe, sinon premier écran.
- `role="dialog"` + `aria-modal`, focus piégé dans la feuille et rendu à la fenêtre à la fermeture ; `role="listbox"`/`option` avec `aria-selected` ; recherche étiquetée (`.sr`) ; état de chargement annoncé (`role="status"`).
- Aucune information par la couleur seule : badges textuels (« Dernier choix », « Réunion en cours »), sélection = fond + bordure.
- Cibles ≥ `--target` (28 px) ; focus `--focus-width` en `--focus` (3:1 attendu ; mode « Augmenter le contraste » déjà géré par tokens.css).
- Contrastes mesurés (WCAG, valeurs de tokens.css) : `--on-accent` sur `--info` 5,24 (clair) / 7,53 (sombre) ; `--text-3` sur `--surface` 5,61 / 5,65 ; `--warn-ink` sur `--surface` 7,7 / 11,0. `--text-3` sur `--surface-3` en sombre = 4,45 < 4,5 : la maquette n'emploie donc que `--text-2` sur ce fond (à respecter dans le code).

## Textes (FR et EN, mêmes clés `sharepicker.*`)
Table complète en bas de `index.html`. Règles : phrases entières, pluriel `.one`/`.other`, `{site}`, `{query}`, `{n}` identiques en FR et EN (`i18n.test.ts`), aucun texte dans une image. Clé existante réutilisable : `menu.partager` (« Partager… » / « Share… »).

## À prouver sur machine réelle (par le chef, rien n'a été lancé)
Icône d'app macOS · durée et mémoire de `getSources` avec miniatures 320×180 sur 15–30 fenêtres Retina · son macOS 14.2+ · miniature vide (réduite / autre Bureau) · comportement après refus de l'autorisation · feuille au-dessus d'une page en plein écran (Spaces) · focus et clavier.

## Pour le code (étape suivante)
Nouveau `src/main/shell/share-picker.ts` + IPC revalidée côté main + test ; page renderer + CSS **par rôles de tokens uniquement** (`stylesheets.test.ts`) ; `i18n-fr.ts`/`i18n-en.ts` ; garde par test + mutation (exclusion fenêtres privées, tri, limite) ; aucune dépendance, aucun réseau, aucun nouveau réglage persistant ; `CHANGELOG.md` et `CHANGELOG.fr.md`.
