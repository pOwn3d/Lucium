# Banc de mesure « Rust ou pas »

Rejoue les chiffres de [`docs/etude-rust.md`](../../docs/etude-rust.md). Rien d'ici n'entre dans l'application, et rien n'ouvre de fenêtre : les mesures tournent dans le moteur d'Electron en mode Node (`ELECTRON_RUN_AS_NODE`).

## Préparer

1. Dépendances du dépôt : `pnpm install --frozen-lockfile`, puis `node node_modules/electron/install.js` si le binaire d'Electron manque.
2. Chaîne Rust, hors du système (rustup avec `RUSTUP_HOME` et `CARGO_HOME` sous `$BENCH_BASE/outils`, option `--no-modify-path`, cible `wasm32-unknown-unknown`). Version employée : 1.100.1.
3. Modules : `sh scripts/bench-rust/build.sh`.
4. Données : `node scripts/bench-rust/fetch-data.mjs` (listes de filtres, uBlock Origin Lite 2026.1204.2038, requêtes de 30 sites publics relevées avec le Chromium sans fenêtre de Playwright, pour la recherche dans le texte des pages : articles au hasard de la Wikipédia française et romans anglais du projet Gutenberg). Avec `node` seul, sans option.

`BENCH_BASE` vaut `~/.cache/lucium-bench-rust` par défaut : outils, données et binaires y restent, hors du dépôt.

## Mesurer

```sh
node scripts/bench-rust/run.mjs blocking,blocking-worker,history,pageindex,pageload,state,others,floors --n 11
node scripts/bench-rust/kdf-system-node.mjs   # la même dérivation avec le Node du système
```

Options : `--sizes a,b`, `--variants js,rust`, `--no-give-up` (attendre une machine calme aussi longtemps qu'il faut, au lieu d'abandonner au bout d'une heure ; le seuil de charge ne change pas). Compter environ une demi-heure sur un M4 Max au calme.

Chaque mesure part d'un processus neuf, l'ordre des variantes alterne, et le rapport donne la médiane et les quartiles. La charge de la machine est relevée avec chaque série ; au-dessus de 8 (`BENCH_LOAD_MAX` ne peut que l'abaisser) le banc attend. Les empreintes des résultats sont comparées entre variantes (`identical`). Les chiffres sont écrits dans `resultats/<cas>.json`.

| Cas | Ce qu'il mesure |
|---|---|
| `blocking`, `blocking-worker` | Moteur de blocage : compilation, chargement, requêtes, mémoire ; compilation dans un fil de travail |
| `history`, `pageindex` | Recherche dans l'historique et dans le texte des pages (Wikipédia, romans anglais et documentation du dépôt) |
| `pageload` | Premier usage de l'index du texte des pages (lecture, nettoyage, première recherche) et son écriture |
| `state` | État : lecture, réducteur, écriture, copie vers l'interface, synchronisation, barre de commande |
| `others` | Navigation sûre, règles réseau des extensions, imports, JSON, coffre, mises à jour |
| `floors` | Dérivation de clé, planchers Rust (le moins qu'un portage pourrait coûter) et variante JavaScript des règles réseau |

## Dans l'application réelle (machine virtuelle de test)

Jamais sur le Mac : l'application ouvre des fenêtres. VM Tart lancée avec `tart run <vm> --no-graphics --no-audio`.

1. `LUCIUM_KEEP_NAMES=1 pnpm build`.
2. Dans la VM, un dossier neuf avec `package.json`, `out/`, `resources/`, `node_modules/` (même lockfile), `vm/probe.cjs` et `data/` (créé par `ELECTRON_RUN_AS_NODE=1 <electron> --experimental-transform-types scripts/bench-rust/vm/make-data.mjs <dossier>/data`).
3. Sur le Mac, avec `VM_SSH`, `VM_KEY`, `VM_KNOWN_HOSTS` et `VM_FOLDER` :

```sh
node scripts/bench-rust/vm/run-vm.mjs seed      # premier lancement : le bloqueur télécharge ses listes
node scripts/bench-rust/vm/run-vm.mjs startup --n 11
node scripts/bench-rust/vm/run-vm.mjs navigate --n 11
```

4. Arrêter la VM (`tart stop <vm>`).

Au premier lancement, l'application ne se ferme pas seule (elle est arrêtée au bout de 4 minutes) : le journal le dit, le relevé est déjà écrit.

La garde de charge se vérifie seule : `node scripts/bench-rust/lib/quiet.check.mjs`. Sous Windows, `os.loadavg()` vaut toujours 0 : la garde n'y protège de rien, et le banc n'y a jamais été lancé.

## Pièges

- La variante `js-sets` remplace une fonction de `src/shared/net-rules.ts` à la volée ; si la ligne visée change, le cas s'arrête au lieu de mesurer l'application deux fois.
- Importer `src/shared/` charge les catalogues de textes : le faire avant de chronométrer, sinon ils comptent dans le temps et la mémoire du moteur mesuré.
- Les « planchers » ne sont pas des portages : ils ne font que la part incompressible. Un plancher qui n'atteint pas le seuil tranche ; un plancher qui l'atteint ne prouve rien.
