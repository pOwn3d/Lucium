# Mode démonstration : `--demo-state`

Pour les captures du graphiste (§ 7.2 de son retour du 17 décembre 2026) : certains écrans ne s’ouvrent pas sur une machine vierge (coffre déverrouillé par Touch ID, mise à jour proposée, import terminé, résultat de la vérification de sécurité). `--demo-state=<zone>:<état>` les ouvre avec des données **fictives**, au démarrage, sans rien toucher du vrai profil.

## Dans quelle build

Le commutateur est **refusé par une version publiée** (arrêt, code 1). Il n’est accepté que par un lancement depuis les sources ou par une build faite pour les captures, avec `LUCIUM_DEMO_BUILD=1` à l’étape `electron-vite build` (par exemple la build d’essai « Lucium Essai »). Cette variable avec une adresse de flux de mise à jour arrête la build : une version publiée ne peut pas la porter.

## Lancer

```sh
DIR="$(mktemp -d)"
open -na "Lucium Essai.app" --args --user-data-dir="$DIR" --demo-state=vault:unlocked
```

Il se lance à la main : aucun script ne l’appelle, et l’agent qui code ne le lance pas (AGENTS.md § 1).

| Zone | État | Ce qui s’ouvre |
|---|---|---|
| `vault` | `unlocked` | Le panneau des mots de passe, coffre déverrouillé, huit identifiants sous `.example` (dont des mots de passe faibles, réutilisés, avec code à usage unique). |
| `update` | `offered` | La feuille « Lucium {version} est disponible » : la version suivante de celle qui tourne, une taille, trois points de nouveautés. |
| `import` | `done` | La feuille d’import : trois navigateurs « trouvés » sous leur nom générique ; l’aperçu puis « Confirmer » donnent le rapport d’import terminé, avec « Annuler l’import ». |
| `sync-conflict` | `settled` | La feuille « Conflit réglé » : un onglet renommé des deux côtés (« Comparer ») et une suppression qui a perdu. |
| `security` | `to-review` | Réglages › Vie privée et sécurité : réglages écrits dans le profil temporaire pour que la vérification de sécurité montre des lignes à relire ; « Relire » ouvre le détail. |

Zone ou état inconnus, valeur absente, commutateur écrit deux fois, ou avec un seul tiret : le lancement s’arrête (code 1) avec une ligne `[demo] refused: …`.

## Garanties

- **Profil temporaire obligatoire.** Le dossier de données doit se trouver dans le dossier temporaire du système (chemin réel, absolu, sans `..`). Sans `--user-data-dir=`, c’est le vrai profil : le lancement est refusé, avant que quoi que ce soit soit lu ou écrit. Le commutateur est refusé aussi avec `--smoke`.
- **Aucun réseau.** Chromium reçoit `--host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost, …"` : aucun nom ne se résout hors de la machine. La vérification des mises à jour, le module DRM et la feuille d’accueil ne démarrent pas. Les téléchargements vont dans le profil temporaire.
- **Aucun secret, aucun trousseau.** Le trousseau de macOS est remplacé par celui de Chromium (en mémoire). Le coffre n’est jamais ouvert : le panneau reçoit une vue fictive, sans mot de passe, et refuse toute autre action avec « Mode démonstration : cette action n’est pas disponible ». L’import ne lit aucun navigateur du Mac, quelle que soit la zone.
- **Données fictives.** Domaine réservé `.example`, aucune vraie personne, dates fixes (1er décembre 2026).
- **Sans le commutateur, rien ne change.** Les réponses fictives (`src/main/shell/demo-answers.ts`) répondent `null` tant que `startDemo` n’a pas été appelé par un lancement qui a passé les gardes.

## Dans le code

- `src/shared/demo-state.ts` : la logique pure (lecture et refus du commutateur, garde du profil, règle réseau, données de chaque zone). Test : `demo-state.test.ts`.
- `src/main/shell/demo-answers.ts` : l’état du mode et les réponses de remplacement du coffre (`password-ipc.ts`) et de l’import (`feature-ipc.ts`). Test : `demo-answers.test.ts`.
- `src/main/index.ts` : la décision du lancement, le refus, les commutateurs de Chromium, les services non démarrés, l’ouverture de la zone. Test de câblage : `src/main/demo-wiring.test.ts`.
- Pour ajouter un état : une entrée dans `DEMO_STATES`, ses données et son ouverture dans `demo-state.ts`, un test.

## Consignes pour l’export du graphiste

- **En tête de la planche** : le commit de la build et `git describe` (`node scripts/export-captures-catalogue.mjs . <commit>` les écrit).
- **Un outil d’annotation par capture** (Stylo, Surligneur, Forme, Gomme, Laser) : l’outil actif, un trait, ni astuce ni sous-menu ouvert.
- **Curseur virtuel masqué** : capturer par fenêtre (`screencapture -o -l<id>`), jamais par région d’écran, et relâcher le pilotage avant la capture.

Le conflit de synchronisation n’a pas d’autre hôte que la démonstration : la feuille s’ouvre avec deux lignes inventées, ses deux boutons la ferment.
