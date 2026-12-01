# Mises à jour automatiques sur Windows et Linux : étude de conception (23 novembre 2026)

Carte 819. **Étude seule** : aucun code, aucune fenêtre ouverte, aucune dépendance ajoutée, rien lancé sur une machine (`AGENTS.md` §1). Base : `main` de `/Users/pown3d/Dev/Perso/Labs/Lucium` le 23 novembre 2026.

**Règle de lecture.** Chaque affirmation donne sa source (`fichier:ligne`). Les faits venus d'ailleurs que du dépôt (documentation d'`electron-builder`, d'Electron) sont marqués **[externe]** : ils viennent d'une recherche web du 23 novembre, pas du code installé (`electron-updater` n'est pas une dépendance : `package.json` ne contient que `electron` 45.2.1), donc **à confirmer dans la source de la version retenue avant d'écrire du code**. Ce qui est supposé est marqué **supposé**.

## 0. En bref

1. **Oui, la signature du flux de Lucium peut servir à mettre à jour Windows et Linux sans signature de code du système, et c'est plus sûr qu'`electron-updater` sans signature.** Elle est indépendante de celle du système : Ed25519, clés publiques compilées dans l'application, vérifiée sur les octets du fichier avant toute lecture (`src/main/update-feed-signature.ts:1-18`, `src/shared/update-check.ts:170-186`). Le flux de Squirrel porte déjà `sha256` et `size` de l'archive (`src/main/update-feed-file.ts:46`) : il suffit que le client les **lise et les impose** à l'installeur téléchargé (il ne lit aujourd'hui ni l'un ni l'autre des deux champs de hachage : `src/shared/update-check.ts:62-76` ne garde que `url` et `size`).
2. **Ce que la signature du flux ne remplace pas** : (a) l'avertissement SmartScreen de la **première** installation, qui reste ; (b) le dernier garde-fou dont le Mac dispose et que Windows/Linux n'auront pas : Squirrel.Mac refuse tout paquet non signé par la même équipe (`docs/community/release-process.md:480`). Sur Windows/Linux, **la clé du flux devient la seule autorité** : sa fuite, combinée à l'écriture sur le serveur, permettrait d'installer du code (§ 6).
3. **Recommandation : option A** (flux maison signé, hachage SHA-256 imposé, installeur NSIS lancé en silence sous Windows, remplacement de l'AppImage sous Linux, simple avis pour le `.deb`), **sans attendre la signature Windows** (carte 822), qui s'ajoute ensuite comme seconde barrière. Taille **L** en cinq lots (§ 8), **dont un essai sur machine réelle obligatoire avant toute publication**.
4. **B (`electron-updater` / Squirrel.Windows)** : `electron-updater` vérifie la signature Authenticode de l'installeur et **refuse la mise à jour si aucun éditeur n'est configuré** ; sans certificat il faut couper cette vérification, et il ne reste que HTTPS plus une somme dans un fichier non signé : **plus faible que le Mac d'aujourd'hui** **[externe]**. Squirrel.Windows impose de changer de format d'installeur : à écarter.
5. **C (statu quo)** : aucune surface nouvelle, mais un navigateur dont les copies ne reçoivent pas les correctifs de Chromium (une montée d'Electron, `README.md:36`) reste vulnérable ; la plupart des utilisateurs ne reviendront pas sur la page Télécharger (`docs/plateformes.md:279`).

## 1. Ce que le code fait aujourd'hui

| Fait | Source |
|---|---|
| Le Mac installe par Squirrel.Mac (`autoUpdater` d'Electron), **seulement après le clic** ; le flux est lu en arrière-plan 20 s après le lancement puis chaque jour | `src/main/shell/app-update.ts:1-5` ; `docs/community/release-process.md:139` ; `README.md:86` |
| L'installation n'existe que si `builtApp && platform === 'darwin' && https(builtIn)` ; ailleurs `install` vaut `null` | `src/main/shell/update-source.ts:66` |
| Windows et Linux : `selfUpdate: false` ; la boîte renvoie à la page Télécharger (`https://lucium.app/telecharger/`) | `src/shared/platform.ts:71-74,155-156` ; `src/shared/update-check.ts:27` ; `docs/plateformes.md:279` |
| Les adresses de flux sont **compilées dans `app.asar`** (`MAIN_VITE_UPDATE_FEED`, canal stable ; `_TEST`, canal test) ; jamais lues de l'environnement ni d'un réglage | `src/main/shell/update-source.ts:3-7,85-88` |
| Les builds de CI Windows/Linux sont faits par `pnpm build` **sans** adresse de flux ; un `.env` qui en pose une est refusé | `.github/workflows/windows.yml:82` ; `electron.vite.config.ts:12` ; `docs/plateformes.md:279` |
| Un flux n'est cru que si une clé de l'application l'a signé (Ed25519, 1 à 4 signatures, 2 clés au plus pour la rotation) ; refus entier sinon ; lecture des seuls octets signés | `src/main/update-feed-signature.ts:1-18,27` ; `src/shared/update-check.ts:176-186` |
| Le flux est limité à 64 Kio, demandé sans cookie ni cache, redirection vers `http` refusée | `src/shared/update-check.ts:118-120,148,176-179` |
| Le flux liste aussi les versions **retirées** (`withdrawn`), signées avec le reste | `src/shared/update-check.ts:107-112,202-204` |
| Seule une version **strictement supérieure** est offerte (`compareVersions`) | `src/shared/update-check.ts:200,205` |
| Le flux porte, par version, `url`, `sha256`, `size`, `pub_date`, notes (`updateTo`) | `src/main/update-feed-file.ts:1-9,46` |
| Le script de publication est **propre au Mac** : archive `Lucium-<v>-arm64.zip` de `dist-drm/`, ticket de notarisation, fusibles de l'app installée, dossier serveur par `ssh`/`scp` + `sudo -n`, journal, canal test avant stable | `scripts/publish-update.mjs:2-41` ; `src/main/publish-update.ts:62-65` (`…/updates/darwin-arm64/`) |
| La clé privée du flux est sur le Mac du mainteneur (`feed-key.pem`, mode 600), lue par le seul script de publication | `docs/community/release-process.md:449` ; `scripts/publish-update.mjs:72-74` |
| Aucun workflow ne signe ni ne publie ; aucun secret en CI | `docs/community/release-process.md:129` ; `AGENTS.md` §7 |
| Windows : NSIS x64, installation **par utilisateur** (`perMachine: false`), non signé. Linux : AppImage + deb, x64 (arm64 en CI) | `electron-builder.yml:181-194,196-216` ; `docs/plateformes.md:12,262-268` |
| Ce qui est publié : bêta 1.1.4 **non signée**, jointe à la Release GitHub (exception qui « se termine quand Windows est signé ») ; installeur 138 108 571 octets, AppImage 144 691 618 | `docs/community/release-process.md:23-35` ; `docs/plateformes.md:250-268` |
| La protection anti-retour (`ElectronSquirrelPreventDowngrades`) est une clé du Mac seulement | `electron-builder.yml:174-177` |
| L'intégrité d'`app.asar` n'est une protection **que si l'application est signée** ; non signée, on réécrit les deux | `electron-builder.yml:41-48` |
| Limite connue du flux signé : un ancien flux signé, rejoué, n'installe rien (version non supérieure) mais ne porte pas les retraits postérieurs | `docs/community/release-process.md:430` |

## 2. La question centrale : que garantit chaque couche ?

| Menace | Signature du flux (clé de Lucium) | Signature de code du système (Authenticode, Developer ID) | HTTPS seul |
|---|---|---|---|
| Serveur compromis ou réponse substituée | **Oui** : sans la clé privée (hors du serveur), aucun flux valide | Oui pour le paquet, non pour le flux | Non (le serveur est le tiers à ne pas croire : `release-process.md:426-428`) |
| Installeur remplacé sur le serveur | **Oui, si le flux porte son SHA-256 et sa taille et que le client les impose** | Oui | Non |
| Rétrogradation vers une version vulnérable | Partielle : version supérieure exigée par le client ; **rejeu d'un flux ancien** limité par `withdrawn` et à compléter (§ 5.4) | Non (une ancienne version porte une signature valide) | Non |
| Fichier de la mauvaise plateforme | À faire : champ `platform`/`arch` **signé** (§ 5.2) | Oui indirectement | Non |
| Avertissement SmartScreen / Gatekeeper | **Non** : sans rapport | **Oui** (et la réputation) | Non |
| Programme local qui réécrit l'application | Non | Sur Mac, le sceau protège `app.asar` ; Windows/Linux non signés : non | Non |

Conclusion : **pour l'authenticité et l'intégrité de ce que l'application télécharge, le flux signé suffit** (c'est la même garantie que `docs/community/release-process.md:430` donne au Mac pour ce que Lucium lit). Ce qu'il ne donne pas, c'est la confiance du **système** : c'est un autre objet (carte 822).

## 3. Les trois options

### A. Flux maison signé + téléchargement vérifié + lancement de l'installeur / remplacement de l'AppImage

**Principe.** Un flux par plateforme au format déjà lu (même fichier, mêmes clés), signé par le script de publication ; le client lit le flux, télécharge dans un dossier privé en calculant le SHA-256 au fil de l'eau, refuse tout écart de taille ou de somme, puis, **après le clic** de l'utilisateur (comme le Mac : `README.md:86`), lance l'installeur NSIS en silence (Windows) ou remplace l'AppImage (Linux).

| Critère | Évaluation |
|---|---|
| **Sécurité** | Flux falsifié : refusé (clé). Installeur remplacé : refusé (somme signée). Rétrogradation : version supérieure exigée + `withdrawn` + date monotone (§ 5.4). **Faiblesse** : la clé du flux devient l'unique autorité d'exécution sur Windows/Linux (§ 6) ; un programme tournant sous le compte de l'utilisateur peut tout réécrire (installation par utilisateur, dossier dans le profil : `electron-builder.yml:191`). |
| **Expérience** | Identique au Mac : avis au pied de la barre latérale, « Installer », relance. L'installeur NSIS a un mode de mise à jour (`--updated`) qui garde les données et relance l'application (`app-builder-lib` 26.18.0, `templates/nsis/assistedInstaller.nsh:52-53`, `common.nsh:114-126`). Pas de mise à jour différentielle : ~140 Mo à chaque version (`docs/plateformes.md:265,267`). |
| **Coût** | **L** au total : M (chaîne de publication par plateforme), M (client Windows), M (AppImage), S (anti-rejeu), M (essais sur machine). Aucune dépendance. |
| **La CI prouve** | Tests unitaires avec des dépendances injectées (comme `app-update.test.ts`) : flux sans signature, somme fausse, taille fausse, mauvaise plateforme, version non supérieure, version retirée, redirection `http`, flux trop gros, échec d'écriture, chemin de lancement et arguments, remplacement atomique d'un fichier jouant `$APPIMAGE`. Un job `windows.yml` peut installer N en silence, puis jouer la mise à jour N→N+1 depuis un flux de test (la CI sait déjà installer et désinstaller en silence : `docs/plateformes.md:165`) — **à écrire, à lancer avec accord** (`AGENTS.md` §1). |
| **La CI ne prouve pas** | SmartScreen, Mark-of-the-Web, Defender, Smart App Control, UAC (le runner est administrateur : `docs/plateformes.md:172`), compte standard, fichier verrouillé par l'application en cours, proxy d'entreprise, chemins longs, bureau réel Linux (GNOME/KDE/Wayland), AppImage sans FUSE, AppImage dans un dossier non inscriptible. |
| **Exige une vraie machine** | Tout ce qui précède, plus : mise à jour d'une installation existante sur un **PC x64 réel** (la VM d'essai est ARM64, Lucium y est émulé : `docs/plateformes.md:275,283`), compte sans droits d'administrateur, Ubuntu 24.04 réel avec AppImage (l'AppImage n'y démarre pas sans réglage : `docs/plateformes.md:276`, § 8.4). |
| **Effet de l'absence de signature Windows** | La **première** installation avertit toujours (`docs/plateformes.md:13,139`). Une mise à jour lancée par Lucium n'est pas un téléchargement de navigateur : le fichier écrit par l'application n'aurait **pas** la marque « téléchargé d'Internet », donc pas d'écran SmartScreen (**supposé, à essayer** : la marque est posée par le navigateur ou le gestionnaire de téléchargements). Windows 11 peut bloquer tout exécutable non signé si « Smart App Control » est actif (**[externe], non vérifié ici, à essayer sur une machine récente**) : ce serait un blocage de l'installation elle-même, pas de la mise à jour. |
| **Effet de l'absence de Widevine** | Aucun sur le mécanisme : les builds Windows/Linux portent l'Electron standard (`docs/plateformes.md:281`). Si la parité apporte un jour la variante castLabs sous Windows (carte 817, E4), **le flux doit nommer la variante** et la publication doit refuser de croiser les deux (comme elle compare les fusibles du Mac : `scripts/publish-update.mjs:8-9`). |
| **Dépend de la carte 822** | **Non pour fonctionner** ; **oui pour la forme finale** : une fois l'installeur signé par le mainteneur sur sa machine (`AGENTS.md` §7), la somme du flux doit être celle du fichier **signé**, et on peut ajouter la vérification de l'éditeur (seconde barrière, M). L'exception « bêta non signée » de `release-process.md:23-35` prend fin et Windows suit alors la chaîne du Mac. |

### B. `electron-updater` ou Squirrel.Windows

| Critère | `electron-updater` (NSIS + AppImage + deb) | Squirrel.Windows (`autoUpdater` d'Electron) |
|---|---|---|
| **Sécurité** | **[externe]** Sous Windows il compare l'éditeur du certificat de l'installeur à `publisherName` ; sans éditeur configuré la vérification **échoue fermée** ; l'option documentée pour passer outre est `verifyUpdateCodeSignature: false`. Sans certificat : HTTPS + une somme (`latest.yml`) **non signée** → un serveur compromis suffit. Un avis de sécurité existe sur le contournement de cette vérification (GHSA-9jxc-qjr9-vjxq). Un fournisseur personnalisé qui vérifierait **notre** signature est possible d'après la documentation de la bibliothèque, **non vérifié ici**. | Ne s'applique qu'aux applications installées par Squirrel.Windows (**[externe]**) ; notre installeur est NSIS. |
| **Expérience** | Mise à jour différentielle (blockmap), progression, relance : meilleure que A. Deb : élévation de privilèges système (**[externe]**). | Format d'installation différent : toutes les copies actuelles devraient être réinstallées à la main une fois. |
| **Coût** | **S–M** sans vérification propre (mais sécurité réduite) ; **M–L** avec fournisseur personnalisé. Nouvelle dépendance : licence compatible GPL-3.0-or-later, consignée dans `docs/licences-tierces.md`, sans script d'installation (`AGENTS.md` §6) ; ses requêtes réseau contournent nos règles (aucun cookie, en-tête Global Privacy Control : `src/shared/update-check.ts:118-120` ; `app-update.ts` donne l'en-tête à Squirrel). | **L** : remplacer `nsis` par une cible Squirrel, refaire `build/installer.nsh` (« Applications par défaut » : `build/installer.nsh:1-12`), migrer les copies. Aucun gain de sécurité. |
| **La CI prouve / ne prouve pas** | Comme A, sauf que la bibliothèque est une boîte noire : nos tests couvrent notre colle, pas sa vérification. | Idem. |
| **SmartScreen** | Identique à A pour la première installation ; la vérification Authenticode des mises à jour **impose** de signer (carte 822) ou de la couper. | `Setup.exe` non signé avertit comme aujourd'hui. |
| **Widevine** | Sans effet propre. | Sans effet propre. |
| **Dépend de 822** | **Oui** : sans certificat, soit on coupe la vérification, soit rien n'est installé. | Oui pour un résultat sans avertissement. |

Verdict B : `electron-updater` n'ajoute pas ce qui manque (la confiance sans certificat) et retire ce que nous avons (le flux signé, le contrôle du réseau). Il aurait de l'intérêt **après** la signature Windows pour le différentiel, à reconsidérer alors. Squirrel.Windows : écarté.

### C. Statu quo (page Télécharger + avertissement)

| Critère | Évaluation |
|---|---|
| **Sécurité** | Aucune surface nouvelle. Mais les copies ne reçoivent pas les correctifs : un navigateur non mis à jour accumule les failles de Chromium (`README.md:36` ; veille : `.github/workflows/chromium-watch.yml`). |
| **Expérience** | Fait en 1.1.5 : la boîte dit que les mises à jour se font à la main et ouvre la page ; l'interrupteur est remplacé par une phrase (`docs/plateformes.md:279`). Windows : l'assistant détecte l'installation et propose de la remplacer ; Linux : `apt install` du nouveau paquet. |
| **Coût** | **S** (déjà fait). |
| **La CI prouve** | La boîte et ses textes (tests unitaires, VM : `docs/plateformes.md:312-316`). **Ne prouve pas** que des gens reviennent. |
| **Machine réelle** | Non. |
| **SmartScreen / Widevine** | SmartScreen à **chaque** mise à jour manuelle (téléchargement du navigateur). Widevine sans effet. |
| **Dépend de 822** | Non ; la signature adoucit seulement l'avertissement à chaque fois. |

## 4. Comparaison

| | A flux maison | B `electron-updater` / Squirrel | C statu quo |
|---|---|---|---|
| Authenticité sans certificat | **forte** (clé du flux) | faible (HTTPS + somme non signée) ou impossible | sans objet |
| Dépendance nouvelle | non | oui | non |
| Coût | L (5 lots) | S–M (faible sécurité) à L | S (fait) |
| Windows | NSIS silencieux | NSIS / refonte | à la main |
| Linux AppImage | remplacement vérifié | pris en charge **[externe]** | à la main |
| Linux deb | avis + commande (pas de mise à jour silencieuse) | élévation de privilèges **[externe]** | à la main |
| Mise à jour différentielle | non (~140 Mo) | oui (blockmap) | non |
| Avant la carte 822 | possible | pas sûr | possible |
| Machine réelle requise | oui | oui | non |

## 5. Conception de A

### 5.1 Ce qui existe et se réutilise tel quel

Signature et clés (`update-feed-signature.ts`), lecture bornée et sans cookie (`update-check.ts:118-186`), liste `withdrawn` (`update-check.ts:107-112`), canaux test/stable, publication en deux temps (fichier puis flux, relu en ligne : `publish-update.mjs:28-41`), clé privée hors du dépôt et hors du serveur. Aucun format nouveau : le fichier garde `currentRelease`, `releases[].updateTo`, `page`, `en`, `withdrawn`, `signatures` (`update-feed-file.ts:1-9,46`).

### 5.2 Ce qu'il faut ajouter au format (champs **signés** : tout le corps l'est)

1. `platform` et `arch` dans le corps du flux (ex. `win32-x64`, `linux-x64`, `linux-arm64`) : le client refuse un flux qui n'est pas pour lui. Sans cela, un flux du Mac (ou de Linux) servi à l'adresse de Windows est valide en signature (même clé) : le client téléchargerait un fichier d'une autre plateforme (échec à l'exécution, mais l'exécution d'un fichier choisi par le serveur est précisément ce qu'on veut éviter).
2. `kind` : `nsis` (Windows), `appimage`, `deb` (avis seulement). Le client n'exécute que le `kind` qu'il sait gérer.
3. Lecture de `sha256` (déjà dans le fichier, non lu par `parseSquirrelFeed`) : 64 chiffres hexadécimaux, sinon flux illisible. `UpdateOffer` gagne `sha256`.
4. `pub_date` déjà présent : voir § 5.4.
5. Dossiers serveur par plateforme : `…/updates/win32-x64/`, `…/updates/linux-x64/`, `…/updates/linux-arm64/`, test et stable (comme `src/main/publish-update.ts:62-65`).
6. Adresse de flux **compilée** dans les builds Windows/Linux : `windows.yml` et `linux.yml` passent aujourd'hui sans (`windows.yml:82`). L'adresse est publique, pas un secret ; mais `electron.vite.config.ts:12` et `release-chain-files.test.ts` (`release-process.md:31`) encadrent la façon de la donner : le lot 0 les adapte.

### 5.3 Le client

- **Windows** : télécharger dans un dossier privé du profil (création exclusive), calculer le SHA-256 en flux, plafond de taille tiré de `size` + marge, arrêt au premier octet de trop ; comparer taille et somme au flux **signé** ; recalculer la somme juste avant le lancement ; lancer l'installeur en silence (`/S`, détaché), après le message `before-quit-for-update` habituel (`app-update.ts:12-13,53`) pour que les questions de sortie soient levées et l'état écrit ; l'installation par utilisateur n'exige pas d'élévation (`electron-builder.yml:191`). Échec = message sobre + page Télécharger, jamais d'installation partielle.
- **AppImage** : `process.env.APPIMAGE` donne le chemin (**[externe]**, documenté par `electron-builder`) ; si absent ou dossier non inscriptible → avis seulement. Télécharger à côté (même volume), vérifier, `chmod +x`, renommer par-dessus (atomique, autorisé sous Linux même fichier en cours d'exécution), relancer.
- **deb** : pas de mise à jour silencieuse (installer un paquet exige root ; lancer `pkexec`/`apt` depuis un navigateur serait une élévation de privilèges déclenchée par du contenu téléchargé). Le client détecte la nouvelle version par le flux signé, affiche l'avis avec la **somme vérifiable** et la commande à copier. Un **dépôt `apt` signé** (clé GPG, hébergé sur lucium.app) ferait arriver les mises à jour par le système lui-même : travail à part, **L**, nouvelle clé et nouvel outil, décision séparée (non comparé ici).
- Réglage : l'interrupteur « Rechercher les mises à jour automatiquement » redevient réel sous Windows/Linux (`platform.ts:155-156` à remplacer par un fait par type d'installation) ; la phrase de `README.md:86` (« signée par le même développeur ») et la ligne du tableau des connexions (`README.md:139`) sont à réécrire pour dire ce que Windows/Linux vérifient vraiment (§ 6) ; `AGENTS.md` §5 : l'appel réseau est déjà « désactivable », il doit rester listé.

### 5.4 Anti-rejeu et anti-rétrogradation

- Le client n'installe jamais une version ≤ à la sienne (déjà : `update-check.ts:200,205`) **et** vérifie après téléchargement que la version annoncée est celle du flux.
- **À ajouter** : le client garde la plus grande `pub_date` de flux valide vue ; un flux **plus ancien** que celle-là est refusé (couvre le rejeu d'un vieux flux signé, limite connue : `release-process.md:430`). Coût **S**, testable en CI. Limite : première lecture après réinstallation (état perdu).
- `withdrawn` reste la voie pour retirer une version publiée par erreur (`update-check.ts:107-112`).

### 5.5 La publication

Un script frère de `publish-update.mjs` (ou une option) qui : prend l'installeur **construit par la CI sur le tag** et le **copie** (règle de la bêta : `release-process.md:31-32`) ; recompare sa somme au journal du run de CI ; écrit le flux de la plateforme (version, URL, `sha256`, `size`, `platform`, `kind`, notes fr/en) ; le **signe** (clé sur le Mac, jamais sur le serveur : `release-process.md:449`) ; envoie fichier puis flux, relit en ligne, journalise, canal test puis stable. Les conditions propres au Mac (ticket de notarisation, fusibles de `/Applications/Lucium.app`, `publish-update.mjs:7-9`) sont remplacées par leurs équivalents : fusibles de l'exécutable construit, somme du run de CI, essai sur machine réelle attesté. **L'installeur est servi par lucium.app, pas par la Release GitHub** : l'exception de `release-process.md:23-35` prend fin avec la signature de Windows, et une URL de dépôt tiers ne se retire pas par renommage (`--withdraw`, `release-process.md:333-369`).

## 6. Menaces de A, une à une

| Menace | Réponse | Reste |
|---|---|---|
| Flux falsifié (serveur pris, DNS, réseau) | signature Ed25519 sur les octets ; clé privée absente du serveur | clé fuitée **et** serveur écrit → exécution de code sur Windows/Linux ; sur Mac Squirrel exigerait encore la signature de l'équipe (`release-process.md:480`). **C'est la vraie perte de défense en profondeur.** Réduire : clé dédiée au flux des installeurs (le code accepte 2 clés pour la rotation : `update-feed-signature.ts:27`, une clé dédiée demande de petits changements), signature de code Windows ensuite (seconde barrière) |
| Installeur remplacé | somme et taille signées, recalcul avant lancement | fichier échangé entre le recalcul et le lancement par un programme **du même utilisateur** : hors périmètre (il peut déjà tout faire) |
| Rétrogradation | version supérieure, `pub_date` monotone, `withdrawn` | première lecture après réinstallation |
| Mauvaise plateforme | `platform`/`arch`/`kind` signés | — |
| Flux trop gros, redirection `http` | déjà refusés (`update-check.ts:148,176-179`) | — |
| Fichier de mise à jour détourné par un lien symbolique | création exclusive dans un dossier privé | à tester sur machine |
| Programme local réécrivant `app.asar` (donc la clé et l'adresse) | **non protégé** : non signé, `app.asar` est réécrivable (`electron-builder.yml:41-48`) | identique au Mac non signé ; le `.deb` installé sous `/opt` (root) protège mieux que l'AppImage ou NSIS par utilisateur (**supposé**) |

## 7. SmartScreen, signature, Widevine : effets nets

- **Première installation** : inchangée par A, B ou C (téléchargement par navigateur, `docs/plateformes.md:13,139`).
- **Mises à jour** : A ne passe pas par le navigateur → pas d'écran SmartScreen (**supposé**). C et B (via la page) le subissent à chaque fois.
- **Signer (822)** : supprime l'avertissement de première installation (réputation à construire, délai variable), permet la vérification de l'éditeur, met fin à l'exception de la bêta. Le signataire doit être le mainteneur sur sa machine (`AGENTS.md` §7 ; `docs/plateformes.md:139`) : la CI produit un installeur **non signé** que le mainteneur signe puis publie ; la somme du flux est celle du fichier **signé**.
- **Widevine** : aucun effet sur le mécanisme ; effet sur la **variante** (§ 3 A).

## 8. Lots (si A est retenu)

| Lot | Contenu | Taille | Prouvé par | Machine réelle |
|---|---|---|---|---|
| 0 | Adresse de flux compilée dans les builds Windows/Linux ; `platform`/`arch`/`kind` et lecture de `sha256` dans le format ; tests | S | tests unitaires + mutation (`AGENTS.md` §2) | non |
| 1 | Chaîne de publication par plateforme (flux signé, dossiers, journal, retrait) | M | tests + essai à blanc (`--dry-run`) | non |
| 2 | Client Windows (téléchargement vérifié, lancement silencieux, sortie propre) | M | tests unitaires, job CI à écrire | **oui** |
| 3 | Client AppImage + avis `.deb` | M | tests unitaires | **oui** (Ubuntu 24.04, § 8.4 de `plateformes.md`) |
| 4 | Anti-rejeu (`pub_date` monotone) | S | tests | non |
| 5 | Essais : mise à jour réelle N→N+1 sur PC x64, compte standard, Smart App Control, Defender ; AppImage sur bureau réel ; puis publication test → stable | M | attestation du mainteneur (comme `release-process.md` pour le Mac) | **oui** |
| 6 (après 822) | Vérification de l'éditeur de l'installeur ; somme du fichier signé | M | machine | **oui** |
| à part | Dépôt `apt` signé pour le `.deb` | L | — | oui |

**Amorçage** : les copies 1.1.4 et celles sans adresse intégrée ne verront jamais le flux ; il faut **une dernière mise à jour à la main** vers la première version qui le porte (à dire sur la page Télécharger : `docs/plateformes.md:287`).

## 9. Non vérifié

- Tout le comportement sur machine réelle (Windows x64, Smart App Control, Defender, AppImage sur bureau).
- Les options silencieuses exactes de l'installeur NSIS d'`electron-builder` 26.18 (`/S` est le standard NSIS ; `--updated` est lu dans les modèles, `templates/nsis/assistedInstaller.nsh:52-53`) : à vérifier à l'écriture du lot 2 en lisant le modèle complet.
- L'absence de marque « téléchargé d'Internet » sur un fichier écrit par Lucium.
- Les affirmations **[externe]** : documentation d'`electron-builder` (code-signing-win, security, auto-update), d'Electron (code-signing, updates), avis GHSA-9jxc-qjr9-vjxq ; la possibilité d'un fournisseur personnalisé dans `electron-updater`.
- Le comportement de Windows 11 Smart App Control face à un installeur non signé.
- Je n'ai pas relu le site (`data/site.json`, dépôt séparé) ni le serveur.

## 10. Sources externes consultées (23 novembre 2026)

- https://www.electron.build/docs/features/auto-update
- https://www.electron.build/docs/features/security
- https://www.electron.build/docs/features/code-signing/code-signing-win
- https://osv.dev/vulnerability/GHSA-9jxc-qjr9-vjxq
- https://www.electronjs.org/docs/latest/tutorial/code-signing
- https://www.electronjs.org/docs/latest/tutorial/updates

## 11. Question au chef

```
[question] Windows et Linux doivent-ils se mettre à jour tout seuls avec le flux signé de Lucium, sans attendre la signature Windows ?
Contexte : aujourd'hui il faut revenir sur la page Télécharger (docs/plateformes.md:279) ; la signature du flux de Lucium est indépendante de celle du système et peut garantir l'installeur par sa somme SHA-256 (src/main/update-feed-signature.ts:1-18, src/main/update-feed-file.ts:46) ; en contrepartie la clé du flux devient la seule autorité sur ces deux systèmes (le Mac garde la signature Developer ID : docs/community/release-process.md:480), et la première installation avertit toujours (SmartScreen).
- A) Oui, flux maison signé, sans attendre la carte 822 : Windows (installeur) et AppImage se mettent à jour après un clic, le .deb reçoit un avis avec somme et commande — taille L, 5 lots, un essai sur machine réelle avant toute publication
- B) Oui, avec electron-updater (nouvelle dépendance) — sans certificat Windows sa vérification de signature doit être coupée : sécurité plus faible que le Mac, à reprendre après la carte 822
- C) Non, à la main : la phrase de la 1.1.5 et la page Télécharger suffisent — taille S, déjà fait
Recommandation : A, parce que c'est la seule voie sûre sans certificat, qu'elle ne bloque pas sur la carte 822 (la vérification de l'éditeur s'y ajoute ensuite) et que sans elle les copies Windows et Linux ne reçoivent jamais les correctifs de Chromium.
En attendant : rien n'est écrit ; Windows et Linux restent à la main (boîte et page Télécharger de la 1.1.5).
```
