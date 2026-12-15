# Étude : passer des parties de Lucium en Rust

Version étudiée : 1.1.18 (`bdf7c10c`), Electron 45.5.0.

## En bref

- **Presque rien à gagner.** Le calcul de Lucium est fait par Chromium, par V8, par des bibliothèques natives, ou prend quelques millisecondes en JavaScript.
- **Deux parties atteignent le seuil écrit au § 1.**
  - **La dérivation de clé du coffre et du verrouillage** (scrypt) : Rust la fait en 172 ms au lieu de 297, soit 125 ms de moins à chaque saisie de la phrase. Cela ne concerne que les personnes qui ont activé le coffre ou le verrouillage (coupés par défaut) et qui tapent la phrase au lieu de Touch ID.
  - **La recherche dans le texte des pages, de justesse et sur la pire frappe seulement** : contre le meilleur JavaScript trouvé, la requête la plus lente de 200 gagne 8,1 ms pour 8 exigées sur un corpus, 6,6 ms sur l'autre. La frappe courante ne gagne rien. Le réglage est coupé par défaut.
  - Mesuré sur Apple silicon seulement.
- **Trois cas sont « limites »** (seuil atteint seulement sur une machine supposée trois fois plus lente, jamais mesurée) : travail de calcul au démarrage (le bloqueur surtout), mise à jour manuelle des listes de blocage, règles réseau d'une extension avec toutes ses listes.
- **Mon avis : ne pas introduire Rust.** Le § 1 dit d'abord que « Rust entre dans Lucium si au moins un moment d'usage atteint un seuil », puis que le coût est mis en face du gain et que la décision revient au responsable du projet. Mon avis s'écarte donc de la première phrase : c'est un jugement coût contre gain, pas une conséquence du seuil. Les options sont au § 7.

## 1. Seuil de décision (écrit le 10 décembre 2026, avant toute mesure de cette étude ; il ne change plus)

Une partie est **retenue pour Rust** seulement si les quatre conditions sont réunies.

1. **Comparaison au meilleur JavaScript, pas au code actuel.** Le gain compté est celui de la meilleure variante Rust (module natif ou WebAssembly, pont compris : conversion des arguments et du résultat, chargement du module la première fois) contre le meilleur JavaScript écrit pour la même tâche (ou l'API native déjà offerte par Node, V8 ou Chromium). Ce qu'un meilleur JavaScript apporte est signalé à part : ce n'est pas un argument pour Rust.
2. **Résultats identiques**, vérifiés sur les mêmes entrées.
3. **Dispersion** : n ≥ 11, processus neufs, essais alternés ; le seuil est atteint sur les médianes, et le quart le plus lent de Rust (p75) reste plus rapide que le quart le plus rapide du JavaScript (p25).
4. **Au moins un des seuils ci-dessous**, à une taille de données qu'un utilisateur atteint réellement.

| Seuil | Nature du travail | Gain minimal |
|---|---|---|
| S1 | Action attendue par l'utilisateur, au moins une fois par jour | 50 ms **et** au moins 1,5 fois plus vite |
| S2 | Chemin répété : frappe, requête réseau, défilement, message IPC | 8 ms par frappe ou image (la moitié d'une image à 60 Hz) ; ou 50 ms cumulées sur le chargement d'une page de 150 requêtes |
| S3 | Démarrage (jusqu'à la fenêtre utilisable) | 50 ms |
| S4 | Action rare, moins d'une fois par semaine (import, export, installation) | 1 s **et** au moins 2 fois plus vite |
| S5 | Mémoire en usage courant | 50 Mo résidents |
| S6 | Processeur en arrière-plan pendant l'usage | 1 % d'un cœur en moyenne |

Règles d'application :

- **Machine modeste.** La machine de mesure est un Apple M4 Max, plus rapide que la plupart des machines des utilisateurs. Chaque gain de temps est jugé tel que mesuré **et** multiplié par 3 (hypothèse pour un PC ou un Mac Intel d'entrée de gamme). Une partie qui n'atteint un seuil qu'avec ce facteur est classée « limite » : elle n'est pas retenue sans mesure sur une telle machine.
- **Cumul.** Les gains de plusieurs parties s'additionnent seulement s'ils tombent dans la même attente de l'utilisateur (par exemple deux travaux du même démarrage). Des gains répartis dans des moments différents ne s'additionnent pas.
- **Taille des données.** Chaque partie est jugée à une taille courante et à la taille maximale que le code permet. Un seuil atteint seulement au maximum est retenu si ce maximum est atteignable avec les réglages d'un utilisateur ordinaire.
- **Verdict global.** Rust entre dans Lucium si au moins un moment d'usage atteint un seuil. Le coût du passage (§ 6) est alors mis en face du gain, et la décision revient au responsable du projet. Sinon : Rust n'entre pas, et les conditions de réouverture sont écrites.

## 2. Charge de la machine pendant les mesures

Mesures prises sur un Mac partagé avec d'autres travaux (M4 Max, 14 cœurs). La règle : aucune mesure retenue au-dessus d'une charge de 8 (moyenne sur une minute).

- **Série finale du 10 décembre, 10 h 36, écartée en entier.** La charge est montée à 11 vers 10 h 45 (13 puis 15,5 à 10 h 46 : d'autres travaux sur la machine). Le banc ne lisait alors la charge qu'au départ de chaque passage (de 5,6 à 7,97 pour les passages faits) : rien ne prouvait qu'elle était restée sous 8 pendant le passage.
- **Garde renforcée** : la charge est lue avant et après chaque passage ; un passage qui finit au-dessus de 8 est jeté et refait (`scripts/bench-rust/lib/quiet.mjs`, vérifiée par `node scripts/bench-rust/lib/quiet.check.mjs`, vu échouer sans chacune des deux lectures).
- **Série retenue** : tous les cas refaits avec cette garde. La charge de chaque ligne et le nombre de passages jetés sont dans `scripts/bench-rust/resultats/*.json` (champ `load`).
- **Série de la correction** (recherche dans le texte des pages et premier chargement, refaites après la contre-expertise), même seuil de 8. Interrompue une fois pendant que le Mac restait entre 10 et 12, relancée avec une attente illimitée (`--no-give-up`) : aucun passage retenu au-dessus de 8, 13 jetés.

## 3. Verdict par partie

Temps en millisecondes, médianes sur 11 passages ; « actuel → meilleur JS → Rust » ; Rust natif (napi) sauf mention, pont compris. « Borne » : même un Rust qui ne coûterait rien n'atteindrait pas le seuil, aucune variante Rust n'a donc été écrite.

| Partie | Mesure | Seuil jugé | Verdict |
|---|---|---|---|
| Dérivation de clé (coffre, verrouillage, exports) | 297 → (297 en WebAssembly) → **172** | S1 : 125 ms, 1,7 fois | **Atteint** |
| Bloqueur : chargement du moteur au démarrage | 37 → 21,5 → **3,5** (WebAssembly 7,9) | S3 : 18 ms ; × 3 = 54 | Limite |
| Bloqueur : compilation des listes | 458 → 458 (dans un fil de travail : 628 en tout, fil principal bloqué 3 puis 18) → 83 (WebAssembly 152) | S4 : 0,37 s ; × 3 = 1,1 s au bouton de mise à jour manuelle | Limite (bouton manuel ; voir plus bas) |
| Bloqueur : requêtes d'une page de 150 | 3,8 → 3,8 → 1,5 | S2 : 2 ms ; × 3 = 7 | Non |
| Bloqueur : mémoire après usage | 38 Mo → 38 → 18 (WebAssembly 69) | S5 : 20 Mo | Non |
| Recherche dans l'historique (20 000 pages), par frappe | 3,6 → 2,7 → 1,6 | S2 : 1,1 ms ; × 3 = 3,3 | Non |
| Recherche dans le texte des pages (2000), par frappe | 9,9 → **0,5** → 0,7 ; la plus lente de 200 requêtes : 33 → 9,7 → **1,6** | S2 : rien à la frappe courante ; 8,1 ms sur la plus lente (6,6 sur l'autre corpus) | **Atteint de justesse, pire frappe seulement** |
| La même, première recherche de la session, lecture de l'index comprise | 367 → 116 → 104 | S1 : 12 ms | Non |
| Règles réseau d'extension, jugement, listes par défaut d'uBlock Origin Lite | 9,8 → 6,6 (page de 150) | S2, borne : 6,6 ; × 3 = 20 | Non |
| Les mêmes, les 56 listes | 36 → 32 | S2, borne : 32 ; × 3 = 96 | Limite |
| Règles réseau : lecture des listes (hors du chemin de la fenêtre) | 50 / 132 (défaut / toutes) ; plancher Rust 27 / 64 | Ni S1 ni S3 (voir plus bas) | Non, non prouvé |
| État : lecture et réparation | 5 (usuel) / 21 (lourd) | S3, borne | Non seul (compte dans le cumul) |
| État : réducteur, écriture, copie vers l'interface, synchronisation (passe de suivi) | 0,01 à 2,9 | S2, borne | Non |
| Barre de commande (classement), par frappe | 0,4 / 1,8 | S2, borne | Non |
| Navigation sûre | chargement 7,7 ; 10 000 recherches 3 | S3, S2, borne | Non |
| Import HTML (usuel / 100 000 liens) | 4,8 / 281 | S4, borne (× 3 = 843) | Non |
| Import Safari (plist), CSV de mots de passe | 7 à 160 ; 21 | S4, borne | Non |
| Afficheur JSON (5 Mo / 30 Mo) | 13 / 61 ; à 30 Mo, plancher Rust 80 contre 87 | S1, borne et plancher | Non |
| Chargement de l'historique | 8 | S1, borne | Non |
| Mises à jour : empreinte de 200 Mo, signature, décompression | 75 ; 0,07 ; 9 (déjà natif) | — | Non |
| Analyse des adresses par requête (`siteOf`) | 0,16 pour 150 | S2, borne | Non |
| Processeur au repos (processus principal, tout compris) | 0,4 % d'un cœur | S6, borne | Non |
| Tas JavaScript du processus principal | 20 à 33 Mo en tout | S5, borne | Non |

**Cumul au démarrage** (seuls travaux de calcul avant que la fenêtre soit prête) : bloqueur 18 ms de gain possible, plus au maximum la lecture de l'état (5 ms usuel, 21 lourd). Soit 23 à 39 ms, × 3 = 69 à 117 : **limite**.

**Règles réseau, lecture des listes.** Le code les lit après l'ouverture des fenêtres, une liste à la fois (`src/main/engine/extension-net.ts`, `loadRuleset`) ; le plus gros bloc pour une liste seule est de 20 ms (une mesure). Le « plancher » Rust ne fait que lire et ranger : un vrai portage coûterait plus, le gain réel est donc inférieur à 23 / 68 ms. Pas essayé dans l'application avec l'extension installée, et aucun meilleur JavaScript de lecture n'a été écrit.

**Recherche dans le texte des pages.** Le § 1 dit « 8 ms par frappe » sans dire laquelle. Lu comme la frappe courante, le seuil n'est pas atteint : le meilleur JavaScript est même plus rapide que Rust (0,5 contre 0,7 ms). Lu comme la pire frappe, il est atteint d'un dixième de milliseconde sur le corpus de la documentation (8,1 ms ; entre 7,9 et 9,0 selon les quartiles) et pas sur la prose (6,6 ms). Une vérification indépendante a rejoué 8,6 et 6,5 ms. Je le compte comme atteint : je ne peux pas prouver le contraire. Sur une machine trois fois plus lente (hypothèse), la pire frappe dépasserait nettement 8 ms.

Pourquoi cela ne change pas mon avis :

- le réglage est coupé par défaut ;
- la recherche ne se fait que depuis le panneau Historique, 200 ms après la dernière frappe (`src/renderer/PageContentResults.tsx`), pas à chaque image ;
- 2 à 3 requêtes sur 200 dépassent 8 ms avec le meilleur JavaScript, des paires de mots courts et courants (« le deux », « est is ») ; l'écart avec Rust reste de l'ordre de 8 ms, après une attente voulue de 200 ms ;
- l'essentiel du gain est en JavaScript : sur la pire requête, le code actuel monte à 33 ou 40 ms selon le corpus, le meilleur à 8 ou 10 ;
- un portage demanderait de faire vivre l'index en Rust (nettoyage, ajout, retrait, écriture), pas seulement la recherche.

**Compilation des listes.** Sur la durée totale, le JavaScript le plus rapide est le code actuel : Rust ferait 0,37 s de moins (0,55 s face au fil de travail). C'est sous le seuil S4. La mise à jour automatique n'est attendue par personne : elle se fait en arrière-plan, l'ancien moteur continue de bloquer, et un fil de travail supprime le gel (3 puis 18 ms). Le bouton de mise à jour manuelle des Réglages, lui, reste occupé pendant ce temps, téléchargement compris : sur une machine trois fois plus lente (hypothèse) l'écart y dépasserait 1 s, d'où le classement « limite » pour ce bouton.

**Lacune du seuil.** Le § 1 ne dit rien d'un travail dont la fréquence tombe entre une fois par jour et une fois par semaine (mise à jour des listes, tous les 4 jours). Je ne l'ai pas modifié.

## 4. Les chiffres

Machine : Apple M4 Max, 14 cœurs, 36 Go ; moteur d'Electron 45.5.0 (`ELECTRON_RUN_AS_NODE`). 11 processus neufs par ligne, ordre alterné. Médiane [premier quartile ; troisième quartile]. Résultats identiques entre variantes partout, sauf le point du bloqueur ci-dessous. Le détail complet est dans `scripts/bench-rust/resultats/`.

### Dérivation de clé (scrypt, N = 2¹⁷, r = 8, p = 1, 64 octets)

| Variante | Premier appel (chargement compris) | Appels suivants |
|---|---|---|
| Actuel (`node:crypto`, BoringSSL d'Electron) | 297 [294 ; 300] | 298 [294 ; 302] |
| Rust natif (crate `scrypt` 0.12.0) | 172 [171 ; 174] | 172 [171 ; 174] |
| Rust en WebAssembly (SIMD) | 453 [448 ; 455] | 297 [296 ; 303] |

Le gain vient d'une implémentation plus rapide que celle de BoringSSL. Un autre code natif ne l'égale pas forcément : le Node du système (OpenSSL 4.1.1) fait le même calcul en 216 ms [211 ; 228] (205 relevés par la contre-expertise), contre 297 pour Electron et 172 pour Rust (`scripts/bench-rust/kdf-system-node.mjs`). Cet OpenSSL n'est pas celui d'Electron : l'employer demanderait aussi un module natif. Aucune autre bibliothèque C n'a été mesurée. La variante mesurée est synchrone ; dans l'application elle devrait rendre la main (`AsyncTask`), pour un coût négligeable.

### Bloqueur (`@ghostery/adblocker` 2.20.3 contre `adblock` 0.13.6 de Brave, 10 listes, 3286 requêtes de 30 sites)

| Mesure | Actuel | JS compact | Rust natif | WebAssembly |
|---|---|---|---|---|
| Compilation | 458 [453 ; 461] | 664 [656 ; 678] | 83 [82 ; 88] | 152 [150 ; 154] |
| Chargement | 37,3 [36,2 ; 38,5] | 21,5 [21,1 ; 22,3] | 3,5 [3,4 ; 3,5] | 7,9 [7,8 ; 8,3] |
| 150 requêtes, premier passage | 3,8 | 4,0 | 1,5 | 4,2 |
| 150 requêtes, à chaud | 2,0 | 2,0 | 1,06 | 1,5 |
| Habillage d'une page | 0,38 | 0,34 | 0,35 | non mesuré |
| Mémoire chargé / après usage (Mo) | 9 / 38 | 4 / 40 | 10 / 18 | 25 / 69 |

Compilation dans un fil de travail (JavaScript) : le processus principal n'est jamais bloqué plus de 3,3 ms, puis 18 ms pour relire le moteur ; 628 ms au total.

**Identité** : sur les 3286 requêtes, aucune décision de blocage ne diffère (531 bloquées par les deux). 64 diffèrent par la forme (page de remplacement contre blocage simple), parce que le banc Rust ne charge pas les ressources de remplacement. L'habillage des pages n'a pas été comparé. Un passage à `adblock` devrait refaire ce que Lucium ajoute à la bibliothèque : le sens du mode « Standard », ses propres scriptlets, les ressources de remplacement, la validation ligne par ligne.

### Recherche dans l'historique

| Mesure (20 000 pages) | Actuel | Meilleur JavaScript | Rust natif | WebAssembly |
|---|---|---|---|---|
| Par frappe | 3,6 | 2,7 | 1,6 | 2,0 |
| Première frappe | 26 | 24 | 21 | 32 |

### Recherche dans le texte des pages

2000 pages de 10 000 caractères (le plafond du code), sur du vrai texte, deux corpus : « prose » (articles au hasard de la Wikipédia française et romans anglais, en alternance), puis « documentation » (celle de ce dépôt). Plus de 95 % des pages contiennent un caractère hors Latin-1 (’ — …), ce qui oblige V8 à deux octets par caractère : le premier banc, fait de mots tirés d'une centaine, était trop favorable. Deux jeux de requêtes : 17 choisies, et 200 tirées du texte. Chaque case : prose / documentation.

| Mesure | Actuel | Meilleur JavaScript | Rust natif | WebAssembly |
|---|---|---|---|---|
| Frappe moyenne (17 requêtes) | 9,9 / 8,9 | 0,5 / 0,5 | 0,7 / 0,6 | 1,8 / 1,8 |
| La plus lente des 17 | 20,1 / 19,2 | 3,4 / 2,3 | 1,1 / 1,0 | 2,8 / 2,7 |
| 200 requêtes : médiane | 9,2 / 8,4 | 0,2 / 0,1 | 0,6 / 0,5 | 1,7 / 1,1 |
| 200 requêtes : 95e centile | 20,3 / 18,6 | 2,8 / 3,4 | 1,0 / 1,0 | 2,6 / 2,7 |
| 200 requêtes : la plus lente | 40,0 / 32,8 | 8,1 / 9,7 | 1,5 / 1,6 | 3,3 / 3,7 |
| Première recherche, index déjà en mémoire | 138 / 129 | 53 / 52 | 52 / 51 | 111 / 106 |

Résultats identiques entre toutes les variantes. À 200 pages, le meilleur JavaScript et Rust restent sous 1 ms par requête.

Le meilleur JavaScript, par étapes (frappe moyenne, prose) : ne préparer que les extraits affichés (8,3), copies pliées sur un octet (7,5), écarter les pages dont les groupes de lettres ne peuvent pas contenir le mot (2,2), groupes de 3 et 4 lettres et arrêt dès que les 50 résultats sont acquis (0,5). Ses prix :

- les groupes de lettres se préparent après la première réponse, environ 150 ms de travail à découper ; tant qu'ils ne sont pas prêts, la pire requête reste à 29 ms (contre 1,5 en Rust) ;
- mémoire, **calculée et non mesurée** : environ 44 Mo (copies et groupes), contre 40 Mo aujourd'hui et 20 Mo en Rust ;
- une requête contenant un caractère hors Latin-1 n'est pas traitée : les écritures non latines, mais aussi du français courant (« œuvre », « cœur », « € »). Le prototype la refuse au lieu de se replier, et ces mots sont exclus des 200 requêtes tirées. Un repli sur le texte complet coûterait sans doute l'ordre du code qui ne prépare que les extraits affichés (jusqu'à 34 ms ; non mesuré sur ces mots), soit pour eux un écart avec Rust bien au-delà de 8 ms. Cela ne change pas l'avis (réglage coupé, 200 ms d'attente), et un vrai JavaScript pourrait traiter « œ ».

### Premier usage de l'index dans une session

Au premier usage (première page indexée ou première recherche), le fichier est lu, analysé et nettoyé sur le fil principal (`ProfileIndex.load`). Fichier d'environ 20 Mo.

| Étape (prose / documentation) | Actuel | Meilleur JavaScript | Rust natif |
|---|---|---|---|
| Lecture, analyse, nettoyage | 131 / 129 | 70 / 71 | 102 / 102 (pliage compris) |
| Première recherche | 236 / 229 | 47 / 44 | 1,7 / 1,3 |
| Total | 367 / 358 | 116 / 115 | 104 / 104 |

Total, quartiles (prose) : 367 [364 ; 373], 116 [115 ; 121], 104 [103 ; 106]. Pages gardées et résultats identiques, textes à nettoyer compris. La variante Rust ne vérifie que le début de l'adresse, ce qui ne peut que l'avantager. Rust gagne 12 ms : le seuil S1 (50 ms) est loin, même × 3.

## 5. Dans l'application réelle, et la part de Chromium

Application construite depuis les sources (noms de fonctions gardés), lancée dans la machine virtuelle de test (macOS 27.2, 4 cœurs, 8 Go) sans écran ni son. Profil : 40 onglets, 100 favoris, historique plein (20 000 pages), bloqueur avec ses listes. 11 démarrages, puis 11 parcours de 8 sites publics. Charge du Mac de 5,1 à 7,9 (un passage jeté).

**Démarrage : fenêtre prête en 485 ms [472 ; 545].** Répartition du processus principal jusque-là (médianes) :

| Qui travaille | ms |
|---|---|
| Fonctions natives appelées par l'application (dont créer les vues de Chromium : 143) | 148 |
| Attente | 122 |
| Scripts de Node et d'Electron, et leurs appels natifs | 137 |
| **JavaScript de l'application** | **52** |
| **Bloqueur** (JavaScript seul 18 ; avec la lecture du fichier 37) | **18** |
| Dépendances, ramasse-miettes | 7 |

Des 18 ms du bloqueur, 16 sont un contrôle d'intégrité (`crc32` écrit en JavaScript) que Lucium a déjà fait juste avant en natif (`src/main/blocking/list-store.ts:219`).

**Part de chaque processus** (temps processeur et mémoire résidente, médianes) :

| Processus | Démarrage + 10 s : ms / Mo | Parcours de 8 sites : ms / Mo |
|---|---|---|
| Principal | 1182 / 271 | 5875 / 331 |
| Pages et interface | 427 / 274 | 10 390 / 3441 |
| Processus graphique | 428 / 90 | 1486 / 113 |
| Services (réseau…) | 55 / 47 | 1315 / 122 |

Sur le parcours, le JavaScript du processus principal (application, bloqueur, dépendances, ramasse-miettes) fait **environ 0,3 s sur 19 s** de processeur, tous processus : 1,5 %. Le bloqueur : environ 0,1 s, soit 12 ms par page. Le reste est le rendu, le réseau, la vidéo, le JavaScript des sites : Chromium, que Rust ne remplace pas.

## 6. Coût d'un passage à Rust

| Poste | Ce qu'il faut |
|---|---|
| Cibles | 5 : macOS arm64 et x64, Windows x64, Linux x64 et arm64. Un binaire par cible. |
| CI | Installer et figer Rust dans les 4 flux qui empaquettent (`build.yml`, `ci.yml`, `linux.yml`, `windows.yml`) ; compilation croisée Mac x64 ; `cargo test`, `clippy`. Aucun essayé ici. |
| Publication | Une étape de construction de plus (comme `build:native` pour les aides Swift), à exclure des archives des autres cibles comme `koffi`. |
| Signature et notarisation (Mac) | Un binaire de plus dans le paquet, à signer avant l'application (ordre de signature, `asarUnpack`, `verify:app`). Effet sur la signature DRM : à vérifier. |
| Windows et Linux | Rien n'est signé sous Windows aujourd'hui ; sous Linux, la version de la glibc de la machine de construction fixe le système minimal. |
| Dépendances et licences | Dérivation seule : 45 crates (MIT, Apache-2.0, ISC, Unlicense, Unicode-3.0), 411 Ko par binaire. Avec le bloqueur : 97 crates dont `adblock` (MPL-2.0), 3,2 Mo. Compatibles avec GPL-3.0-or-later ; à inscrire dans `docs/licences-tierces.md`, et le générateur des mentions de tiers (qui ne lit que le lockfile de pnpm) à étendre. |
| Sécurité de la chaîne | SBOM, revue des dépendances, `cargo audit` et CodeQL pour Rust à ajouter. |
| Entretien | Un second langage et une seconde chaîne d'outils pour un mainteneur ; mises à jour des crates ; garder un repli JavaScript. |
| iOS | Aucun apport : la version iOS est en Swift. |

Durées, **estimations non mesurées** : module de dérivation seul, 3 à 5 jours avec les 5 cibles et la revue de sécurité ; remplacement du bloqueur à comportement égal, plusieurs semaines.

## 7. Recommandation, et le plan si la réponse est oui

**A (recommandé) : ne pas introduire Rust.** Les deux seuils atteints portent sur des fonctions coupées par défaut. La dérivation passe de 0,3 s à 0,17 s à la saisie de la phrase, et Touch ID l'évite déjà sur Mac ; la recherche ne gagne que sur sa pire requête, d'environ 8 ms (§ 3). En face : du code natif de plus sur le chemin de la phrase secrète, 45 dépendances et 5 binaires à entretenir. Ceux qui en profiteraient le plus (Windows, Linux) sont ceux qui n'ont pas été mesurés.

**B : un module Rust limité à la dérivation de clé.** Je ne propose pas de plan pour la recherche : son gain ne le vaut pas (§ 3). Plan :

1. Mesurer d'abord sur un PC Windows et un Linux x64. Arrêter si le gain est sous 50 ms ou sous 1,5 fois.
2. `native/kdf` (dossier à créer : il n'existe pas, rien n'a été commencé) : napi, calcul hors du fil principal, effacement des tampons (`zeroize`), version de Rust figée.
3. Tests d'égalité avec `node:crypto` sur les vecteurs de la RFC 7914 et sur les bornes admises (`SCRYPT_LIMITS`) ; repli sur `node:crypto` si le module ne se charge pas, avec un message dans le journal.
4. Construction dans les 4 flux et la publication, signature, `asarUnpack`, contrôle par `verify:app`.
5. Licences, SBOM, audit des crates.
6. Revue de sécurité indépendante avant toute version.

Retirer le module le jour où la dérivation d'Electron devient aussi rapide.

## 8. Quand rouvrir la question

Seulement si l'un de ces faits est établi :

1. Sur une machine modeste (Mac Intel, PC d'entrée de gamme), le gain au démarrage dépasse 50 ms **après** avoir retiré le contrôle d'intégrité en double.
2. La recherche dans le texte des pages reste lente **une fois le meilleur JavaScript du § 9 en place** (devenue active par défaut, plafond de 2000 pages relevé, recherche à chaque frappe, ou requêtes hors Latin-1 comme « œuvre », « € » et les écritures non latines).
3. Des utilisateurs signalent des lenteurs avec une extension à très nombreuses règles, et un meilleur JavaScript ne suffit pas.
4. Le tas JavaScript du processus principal dépasse 100 Mo en usage courant à cause de données qu'une structure Rust réduirait d'au moins 50 Mo.
5. Du Rust entre dans le projet pour une autre raison : le coût fixe (chaîne, CI, signature) est alors payé, et le bloqueur se rejuge.
6. Electron change de moteur de chiffrement : refaire la mesure de la dérivation.

« Rust est plus rapide » n'est pas un motif : il l'est presque partout ici, de quantités que personne ne perçoit.

## 9. Gains possibles sans Rust (hors du périmètre de l'étude ; non faits, sauf mention)

| Où | Constat | Gain mesuré |
|---|---|---|
| `src/main/blocking/ghostery-engine.ts` | Contrôle d'intégrité fait deux fois à chaque démarrage | environ 16 ms au démarrage |
| `src/main/history.ts:586` | Historique plein : tri des 20 000 entrées à chaque nouvelle adresse | environ 3 ms par page (profil de la VM) |
| `src/shared/net-rules.ts:408` | Domaines d'une règle cherchés un à un (listes de 46 000 noms) | page de 150 requêtes : 9,8 → 6,6 ms |
| `src/shared/page-index.ts`, recherche | Copies pliées en une passe sur un octet, extraits des seuls résultats, filtre par groupes de lettres, arrêt à 50 résultats (prototype, voir § 4 et ses prix) | frappe : 9,9 → 0,5 ms ; pire requête : 40 → 8 ms (prose) ; première recherche : 138 → 53 ms |
| `src/shared/page-index.ts`, chargement (`cleanIndex`) | Un texte déjà propre est renormalisé et réécrit ; doublons cherchés un à un | nettoyage : 87 → 27 ms ; premier usage : 367 → 116 ms avec la ligne ci-dessus |
| `src/main/page-index.ts`, écriture | **Corrigé (#395).** À l'étude : `JSON.stringify` puis écriture synchrone d'environ 20 Mo sur le fil principal, au plus une fois toutes les 5 secondes pendant la navigation (index plein, réglage activé), environ 100 ms de gel (57 + 46). Depuis : le texte est fait par morceaux d'environ 256 Ko et écrit à côté, le fil reprenant la main entre deux ; l'écriture à la fermeture reste synchrone | plus long blocage du fil, médiane : 52 → 14 ms (de 31 à 169 avant, de 4 à 33 après) ; 12 paires, index de 2000 pages et 20 Mo, Electron 45.5.0 en `ELECTRON_RUN_AS_NODE`, Mac très chargé (charge moyenne de 35 à 147). Script de mesure non gardé dans le dépôt ; pas essayé dans l'application |
| `src/main/password-vault.ts:90` | Recherche de doublons quadratique au chargement | vu à la lecture, non mesuré |
| Compilation des listes | La déplacer dans un fil de travail | blocage de 458 → 3 ms, puis 18 ms de relecture |

## 10. Inventaire des calculs

Relevé par lecture de `src/main`, `src/shared`, `src/renderer` et des preloads.

| Famille | Contenu | Qui calcule | Dans cette étude |
|---|---|---|---|
| Affichage, réseau, vidéo, téléchargements, images, SQLite, JavaScript des sites | Tout le web | Chromium, V8, SQLite (natif) | Non remplaçable ; part au § 5 |
| Chiffrement, empreintes, signatures, compression | Coffre, exports, mises à jour, paquets d'extension, scripts non archivés au démarrage, synchronisation | `node:crypto`, `zlib` (natif) | Dérivation et empreintes mesurées |
| Traduction | Bergamot en fil de travail, moteur du système | WebAssembly (C++), natif | Déjà natif, non mesuré |
| Blocage | Compilation, chargement, requêtes, habillage, scriptlets | JavaScript (bibliothèque) | Mesuré |
| Règles réseau d'extensions | Lecture, index, jugement par requête | JavaScript de Lucium | Mesuré |
| État | Réducteur, nettoyage, écriture, copie vers l'interface, sauvegardes, session des fenêtres, menu | JavaScript et `JSON` de V8 | Mesuré (sauf sauvegardes et menu : mêmes opérations) |
| Recherche | Historique, texte des pages, barre de commande, onglets, réglages, panneaux, emojis | JavaScript | Historique, pages et barre mesurés ; les autres filtrent quelques centaines d'éléments, non mesurés |
| Importateurs et exports | HTML, plist, CSV, Arc, Chromium, Markdown, ZIP | JavaScript, `JSON`, SQLite | HTML, plist, CSV mesurés ; Arc, Markdown et ZIP non mesurés (actions rares) |
| Synchronisation (coupée par défaut) | Suivi, fusion, JSON canonique | JavaScript | Passe de suivi mesurée ; une session complète non mesurée |
| Documents | Afficheur JSON, mode lisible, mode lecture, notes, QR, calculette, flux RSS | JavaScript, DOM | JSON mesuré ; le reste est lié au DOM ou porte sur quelques Ko |
| Preloads et scripts injectés | Gardes de page, ponts, gestes, annotation | JavaScript lié au DOM | Rust n'y a pas accès au DOM |
| Interface | Rendu React (listes sans virtualisation) | JavaScript, DOM | Hors sujet pour Rust |

## 11. Limites

- Une seule machine, Apple silicon. Ni x64, ni Windows, ni Linux. Le facteur « × 3 » est une hypothèse.
- Le Mac était partagé avec d'autres travaux (charge de 5 à 8) : les écarts entre variantes sont fiables, les valeurs absolues portent ce bruit.
- Texte des pages : Wikipédia, romans et documentation, pas des pages web telles que le navigateur les enregistre. Les articles de Wikipédia sont tirés au hasard : un autre relevé en prend d'autres (celui mesuré est gardé hors dépôt, empreinte `0b7f4dfd1ccb02d8`). Historique, barre de commande et état fabriqués (tirage à graine fixe) : leurs gains sont loin du seuil. Requêtes du bloqueur relevées sur 30 sites sans compte.
- L'application mesurée n'est pas le paquet signé (sources, sans `asar`), dans une machine virtuelle.
- Pas de mesure dans l'application avec une extension à règles installée, ni coffre ouvert.
- Planchers Rust (règles réseau, JSON) : ils excluent un gain, ils ne le prouvent pas.
- Premier relevé du bloqueur faussé par les catalogues de textes chargés pendant la mesure (143 ms et 78 Mo annoncés au lieu de 39 ms et 9 Mo) : corrigé avant la série retenue.
- Une contre-expertise indépendante a demandé cinq corrections ; elles ont été relues par une vérification indépendante, qui a rejoué la recherche. La dérivation de clé et le premier chargement n'ont pas été rejoués par elle.
- Le « meilleur JavaScript » est le meilleur trouvé, pas le meilleur possible : sur la recherche, un meilleur pourrait faire passer l'écart sous 8 ms, et un meilleur Rust l'élargir.

## 12. Rejouer

Voir [`scripts/bench-rust/README.md`](../scripts/bench-rust/README.md). Aucun fichier de l'application n'a été modifié.
