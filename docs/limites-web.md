# Ce que le web peut faire ailleurs et pas, ou pas tout à fait, dans Lucium

Lucium affiche les pages avec le Chromium d'Electron. Presque tout le web s'y comporte comme dans un navigateur Chromium. Cette page liste les écarts connus, avec leur raison. Chaque ligne dit si l'écart est **voulu** (un choix de sécurité ou de vie privée), s'il vient **du moteur**, et s'il a été **mesuré** dans l'application ou seulement lu dans le code.

Les extensions ont leur propre page : [extensions-compatibilite.md](extensions-compatibilite.md). Les clés d'accès aussi : [cles-d-acces.md](cles-d-acces.md).

## Notifications

| Écart | Raison | État |
|---|---|---|
| Une page n'envoie une notification que si elle est ouverte et éveillée. Les notifications poussées par un serveur quand la page est fermée (Web Push, `PushManager.subscribe`) ne sont pas fournies. | Du moteur : Electron n'a pas de service de push pour les pages web. | Lu dans le code, pas mesuré : l'échec de `pushManager.subscribe` reste à constater sur un site d'essai. |
| Un onglet mis en veille ou gelé ne notifie plus. | Conséquence de la ligne précédente : c'est la page qui notifie. La liste « Sites gardés éveillés » (Réglages › Onglets et fenêtres › Sites gardés éveillés) sert à cela. | Voulu. |
| Un clic sur la notification d'une page ne montre pas forcément son onglet. | Du moteur : Electron ne transmet pas ce clic à l'application, et rien dans Lucium ne le remplace. | Lu dans le code, pas mesuré. |

## Appareils et matériel

| Écart | Raison | État |
|---|---|---|
| Web Bluetooth : toute demande est annulée, sans message dans la page. | Voulu : Lucium n'a pas de fenêtre pour choisir un appareil Bluetooth, et Electron annule la demande quand personne ne répond. | Lu dans le code. |
| WebHID, WebUSB et Web Serial sont désactivés par défaut. | Voulu : voir [api-materielles.md](api-materielles.md). Le réglage est dans Réglages › Vie privée et sécurité › Plus de réglages › API matérielles du web. | Mesuré (suite moteur). |
| Certificat client (mTLS, carte à puce) : la feuille « … demande un certificat » ne s'affiche que pour un onglet. Une mini-fenêtre, un site ouvert comme application, un aperçu et un volet n'ouvrent pas la feuille et n'en présentent aucun de leur propre demande, avec un avis quand c'est possible. Exception : après un choix fait dans un onglet, ils peuvent présenter ce certificat au même serveur dans la même session (demande arrivée pendant que la feuille est ouverte : lu dans `certificates.ts` ; ensuite, Chromium garde le choix : supposé, non essayé). | Choix de Lucium (`src/main/shell/certificates.ts`, `ClientCertificateSheet.tsx`). | Vérifié par test (`certificates.test.ts`) ; non essayé avec un vrai serveur ni une carte. |
| Quand le système n'a aucun certificat à proposer, rien ne s'affiche : la page échoue sans explication (ni « Aucun certificat pour ce site », ni « Insérer une carte »). | Du moteur : Electron répond lui-même au serveur et ne prévient pas l'application (`electron_browser_client.cc`, 45.5.0). | Lu dans le code d'Electron. |
| La feuille ne dit pas si un certificat vient d'une carte à puce ou du trousseau, et ne signale pas une carte retirée. | Du moteur : Electron ne donne ni le magasin d'un certificat ni le retrait d'une carte. | Lu dans la documentation d'Electron. |
| « Oublier » un certificat, ou « Ne pas envoyer », ne change rien à un serveur déjà contacté avant le prochain lancement de Lucium. | Du moteur : Chromium garde la réponse pour la session, et `clearAuthCache` ne vise que l'authentification HTTP. | Supposé, non essayé. |
| Linux : un code PIN de carte à puce n'est pas demandé, et les modules PKCS#11 ne se chargent pas depuis Lucium. | Du moteur : sous Linux Electron laisse la saisie du code à l'application (`setClientCertRequestPasswordHandler`, non branché) et n'a pas d'API pour les modules. | Lu dans la documentation et le code d'Electron. |

## Partage d'écran

| Écart | Raison | État |
|---|---|---|
| On partage un écran ou une fenêtre, pas un onglet seul. | Du moteur : le sélecteur du système fait planter Electron 45, Lucium propose donc sa propre liste (`docs/architecture.md`). | Mesuré. |
| Pas de son partagé sur macOS. | Du moteur : Electron ne donne le son d'un écran que sur Windows. | Lu dans le code. |
| Pas d'envoi d'un onglet vers un téléviseur ou une enceinte (Cast). Aucune entrée de menu ne le propose. | Du moteur : le routeur Cast de Chromium n'est pas inclus dans Electron. Pour afficher une page sur un autre écran, utilisez la recopie d'écran de macOS (Centre de contrôle › Recopie de l'écran). | Lu dans le code. |
| Pas de bouton AirPlay sur les vidéos des pages : une page ne peut pas envoyer sa vidéo à un appareil AirPlay. | Du moteur : Chromium ne propose pas AirPlay. Utilisez la recopie d’écran de macOS (Centre de contrôle › Recopie de l’écran). | Lu dans le code. |

## Appels (WebRTC : Meet, Zoom…)

| Écart | Raison | État |
|---|---|---|
| Un appel vit dans l'onglet qui l'a ouvert : il ne passe pas d'un onglet, d'un profil ou d'une fenêtre à l'autre, et il prend fin avec cet onglet. | Du moteur : une connexion WebRTC (`RTCPeerConnection`) est liée au document qui l'a créée, et Chromium ne sait pas la migrer. Chaque profil de Lucium a sa propre session (cookies et données isolés) et chaque onglet son contenu : une connexion ne peut pas être partagée entre eux, et une couche commune à tous les profils ferait perdre cette isolation. | Du moteur (Chromium). Gardez l'onglet de l'appel ouvert, ou ouvrez l'appel dans une fenêtre à part si vous voulez changer librement d'onglet. Qu'un simple changement d'onglet coupe l'appel dans la 1.1.0 n'a pas été mesuré : on ne l'affirme pas. |

## Fenêtres ouvertes par une page (popups) et cadres

| Écart | Raison | État |
|---|---|---|
| Dans une popup : pas de fenêtre d'identification HTTP, `prompt()` répond `null`, `alert()` et `confirm()` montrent la feuille de macOS d'Electron (elle ne nomme pas le site, et ses boutons sont en anglais : « OK », « Cancel ») au lieu de la boîte de Lucium, pas de plein écran, et une autorisation (caméra, micro) est redemandée à chaque fois au lieu d'être mémorisée. Un Coup d'œil se comporte de même pour les trois boîtes. | Voulu : une popup est une fenêtre réduite, sans l'interface d'un onglet. | Lu dans le code ; la feuille d'une popup est dans le contrôle moteur écrit (`src/main/smoke-dialogs.ts`), pas encore lancé. L'effet exact sur le plein écran d'une vidéo n'est pas mesuré. |
| Dans un cadre (`iframe`) : `prompt()` répond `null`, et un formulaire de connexion n'est ni proposé à l'enregistrement ni rempli par le coffre. | Voulu : les scripts de Lucium ne sont chargés que dans le cadre principal. Un navigateur Chromium bloque lui aussi `prompt()` dans un cadre d'une autre origine. | Lu dans le code. |
| Dans un cadre (`iframe`), d'un autre site ou du même : `alert()` et `confirm()` montrent la feuille de macOS d'Electron, pas la boîte de Lucium. Cette feuille ne dit pas quel site la montre, a ses boutons en anglais (« OK », « Cancel ») et peut s'ouvrir alors que l'onglet du cadre est en arrière-plan. Une page peut donc encore l'obtenir en appelant la fonction d'un cadre qu'elle crée elle-même. | Voulu (décision du 12 novembre 2026) : seul le cadre principal reçoit la boîte de Lucium ; Electron ne laisse remplacer ces fonctions que là où Lucium charge ses scripts. | Lu dans le code ; un cadre d'un autre site est dans le contrôle moteur écrit (`src/main/smoke-dialogs.ts`), pas encore lancé. |

## Boîtes des pages (`alert()`, `confirm()`, `prompt()`)

Dans un onglet, les trois boîtes passent par la boîte de Lucium : elle nomme le site (« site.example indique : » ou « … demande : »), s'ouvre sur l'onglet qui l'a demandée et garde la page en attente de la réponse, comme ailleurs. Les écarts :

| Écart | Raison | État |
|---|---|---|
| La boîte d'un onglet en arrière-plan ne s'ouvre pas : elle attend que l'onglet soit affiché, et la page reste en attente jusque-là. Un avis dit quel site attend, avec « Afficher ». | Voulu : une boîte ne s'ouvre jamais par-dessus l'onglet que l'on regarde, et l'onglet qui demande n'est pas mis au premier plan par son propre appel. | Lu dans le code et testé (`off-screen-questions.test.ts`) ; contrôle moteur écrit (`src/main/smoke-dialogs.ts`), pas encore lancé pour `alert()` et `confirm()`. |
| Une page que son serveur place dans un bac à sable (`Content-Security-Policy: sandbox`) en gardant son origine (`allow-same-origin`) mais sans `allow-modals` ouvre la boîte de Lucium pour `alert()` et `confirm()`, là où Chromium n'affiche rien. Sans `allow-same-origin`, Chromium décide seul : rien sans `allow-modals`, sa feuille avec. | Du moteur : rien ne dit à Lucium qu'une page est dans un bac à sable, sauf son origine opaque. | Lu dans le code ; le cas sans `allow-same-origin` est dans le contrôle moteur écrit, pas encore lancé. |
| Pendant qu'on quitte une page, ses gestionnaires de `beforeunload`, `pagehide` et `unload` n'ouvrent aucune boîte : l'appel rend aussitôt (`confirm()` vaut `false`), comme dans Chromium. Un appel différé depuis ces gestionnaires (minuterie) peut encore en ouvrir une. | Voulu : une page ne retient pas l'utilisateur sur le départ. | Testé (`dialog-bridge.test.ts`) ; contrôle moteur écrit pour `beforeunload`, pas encore lancé. |

## Fenêtre flottante d'un appel (Document Picture-in-Picture)

| Écart | Raison | État |
|---|---|---|
| Le bouton qui ouvre la petite fenêtre d'appel d'un site de visioconférence (Google Meet : `documentPictureInPicture.requestWindow()`) ne fait rien tant que la fonction « Image dans l’image des appels vidéo » est coupée, ce qui est le réglage par défaut : la demande échoue, sans ouvrir d'onglet. Sans ce bouton, « Mettre l'appel en mini-fenêtre » (menu de l'onglet) met la page entière de l'appel au-dessus des autres fenêtres ([fonctions.md](fonctions.md)). | Du moteur : Electron 45 ne montre pas cette fenêtre (electron/electron#39633). La fonction, dans Réglages › Fonctions en option, la reprend par un événement interne d'Electron ([fonctions.md](fonctions.md), `document-pip`). | Lu dans le code. Le contrôle moteur `LUCIUM_SMOKE_ONLY=docpip` est écrit, pas encore lancé. |
| Fonction activée, la fenêtre est celle de Lucium, pas celle de Chrome : une barre de titre qui nomme le site, au-dessus des autres fenêtres, sans bouton « Revenir à l'onglet ». Elle n'ouvre aucune fenêtre ni aucun lien, ne navigue pas (elle se ferme si on l'envoie ailleurs) et ne se recharge pas. Une autorisation que la page n'a pas encore (caméra, micro) se demande depuis l'onglet. | Voulu : une fenêtre qui reste au-dessus des autres montre le seul document que sa page y écrit. | Lu dans le code ; le comportement avec un vrai appel n'est pas mesuré. |
| Fonction activée, une mise à jour d'Electron qui change son événement interne coupe la fenêtre sans bruit pour la page : la demande échoue comme avant, et le journal le dit (`[pip] Electron has no listener …`). | Du moteur : l'événement `-add-new-contents` n'est pas documenté. | Gardé par un test ; à relire à chaque montée d'Electron (`docs/mise-a-jour-chromium.md`). |

## Lecture automatique

Une vidéo avec le son démarre après un geste sur la page. Lucium ne tient pas le compte des sites que vous regardez souvent, que Chromium utilise pour laisser certains sites démarrer seuls : une vidéo ouverte depuis un autre site peut donc attendre un clic. Le réglage se change site par site (Réglages › Vie privée et sécurité › Autorisations mémorisées, ou le panneau du site). Voulu.

## Vidéos protégées

Le module Widevine est installé au lancement, dans la variante DRM seulement ([drm.md](drm.md)). Sur une connexion lente, Lucium annonce au bout de deux minutes que les contenus protégés sont indisponibles ; si le module arrive ensuite, une seconde notice dit que les vidéos se lisent. Seul Netflix a été vérifié.

## Fichiers téléchargés

« Ouvrir avec… » et « Ouvrir sans l'enregistrer » sont refusés pour ce qui peut s'exécuter. La liste comprend les scripts en texte (`.js`, `.py`, `.rb`, `.php`, `.lua`, `.swift`, `.sh`…) et les `.jar` : ouvert avec le Terminal, un tel fichier s'exécute. « Ouvrir » par le système reste possible depuis la fenêtre des téléchargements. Voulu (`src/shared/open-with.ts`).

## Ce que le moteur fait déjà : six questions, mesurées en partie dans une machine virtuelle

Six lignes de la liste des fonctions manquantes disaient « à confirmer » : Lucium n'a pas de code à écrire tant qu'on ne sait pas ce que le moteur fait déjà seul. La suite `engine-facts` (`src/main/smoke-engine-facts.ts`, hors chaîne) les mesure. Elle a été lancée trois fois le 14 décembre 2026 : deux fois dans une machine virtuelle macOS à GPU virtuel (sans fenêtre ni son), puis une fois sur un Mac réel (commit `53d324c3`), toujours sans ECH. Le premier passage (commit `80d759bb`, 4 cœurs, 8 Go, écran 2x) : 7 contrôles, 1 échec (PDF), 2 sautés. Le second (commit `52659ff7`, écran 2x vérifié par le lanceur) : 7 contrôles, 0 échec, 2 sautés ; son contrôle PDF rend l'état nommé `value-not-found`. La colonne « État » dit ce que les passages ont trouvé ; la ligne 78 est celle du second, la ligne 69 celle du passage sur le Mac. Pour la refaire : elle ouvre des onglets et un téléchargement dans un dossier jetable, donc seulement avec l'accord de la personne (`AGENTS.md`, §1) :

```
LUCIUM_SMOKE_ONLY=engine-facts electron . --smoke --user-data-dir="$profile"
```

où `$profile` est un dossier neuf (`mktemp -d`). La question de l'ECH ne s'active qu'avec `LUCIUM_SMOKE_ECH=1` : c'est la seule qui sort de ce Mac (une page de `crypto.cloudflare.com`).

| Ligne | Ce que le code installé dit (Electron 45.2.1, Chromium 156) | Ce que la suite mesure | État |
|---|---|---|---|
| 19 · Touches média et « Lecture en cours » du Centre de contrôle | Lucium n'enregistre aucune touche média et ne coupe aucune des fonctions de Chromium qui les portent (`HardwareMediaKeyHandling`, `MediaSessionService`, `GlobalMediaControls`, trois noms présents dans le binaire d'Electron) : il n'ajoute que `use-mock-keychain` (essais) et `ParallelDownloading` coupé quand la reprise des téléchargements est active (`src/main/index.ts`, `src/main/engine/single-stream.ts`). Le pont `src/preload/media-bridge.ts` enveloppe `setActionHandler` pour que le lecteur de la barre latérale puisse lancer « piste précédente » et « suivante » ; il laisse la page voir ses propres gestionnaires. | Côté page : une session média qui garde un titre, accepte les quatre gestionnaires (`play`, `pause`, `previoustrack`, `nexttrack`) et suit un élément qui joue ; côté lancement : aucune des trois fonctions coupée. | Mesuré en partie, côté page (VM) : session média gardée avec son titre, les quatre gestionnaires acceptés (`play`, `pause`, `previoustrack`, `nexttrack`), élément en lecture, `playbackState` à « none », aucune des trois fonctions coupée (`page-side-ready`). Touches du clavier et Centre de contrôle : non mesurés, à regarder à la main. |
| 94 · WebGPU | Lucium ne touche à WebGPU qu'en protection stricte contre l'empreinte, où le nom de la carte est vidé (`guard-world.ts`, non mesuré dans un vrai Chromium). Le binaire d'Electron contient l'API (le mot « WebGPU » y figure) et l'interrupteur de développement `enable-unsafe-webgpu` ; que Chromium l'active **sans** cet interrupteur dans Electron n'est pas lu quelque part. | `navigator.gpu` dans une page locale, un adaptateur (matériel ou logiciel : `isFallbackAdapter`), un appareil (`requestDevice`). | Mesuré dans la VM, sur GPU virtuel : adaptateur `apple`, pas de repli logiciel, 22 fonctionnalités, appareil créé (`hardware-device`). Ne prouve rien pour un Mac réel. |
| 78 · Mode appareil | « Aperçu mobile » (Affichage) donne à la page d'un onglet la place d'un téléphone (390 × 844) en réduisant sa vue : la largeur lue par la page et par ses règles CSS est celle-là (`src/shared/phone-preview.ts`). `enableDeviceEmulation` n'est pas utilisée : Electron 45.5.0 l'applique au seul widget du cadre principal en cours (`shell/browser/api/electron_api_web_contents.cc`), d'où l'on déduit, sans l'avoir essayé, qu'un nouveau processus de rendu la perdrait. La densité, le tactile et l'identité (`User-Agent`) restent ceux de l'ordinateur : un site qui choisit sa version mobile à l'identité garde la version de bureau. | Si un jour il faut la densité ou le tactile : `enableDeviceEmulation` avec un téléphone de 390 × 844 à densité 3, puis `disableDeviceEmulation` (la sonde `smoke-engine-facts.ts` le relève). | Taille : faite, non essayée dans une vraie fenêtre. Émulation : non suivie avec `meta viewport`, mesuré en VM le 14 décembre 2026 (commit `52659ff7`, machine virtuelle à GPU virtuel) : avant 1027 × 770 à densité 2, émulé 980 × 2121 à densité 3, sans tactile, pointeur fin, sans identité mobile, puis retour à 1027 × 770 à densité 2 (`size-not-followed`). La densité suit. La balise ne change pas la largeur lue ; la cause des 980 n'est pas établie, et on ne conclut rien sur un Mac réel. |
| 69 · Formulaire PDF | Les PDF s'ouvrent dans la visionneuse de Chromium (`src/main/engine/page-pdf-viewer.test.ts`, `smoke-market.ts`) ; le binaire contient le code de formulaires PDF (`AcroForm`). Ce que la visionneuse garde d'un champ rempli n'est lu nulle part. La signature est écartée. | Un PDF d'un champ texte qui couvre la page ; un clic dans le champ, la saisie de « Lucium », le bouton « Enregistrer » de la visionneuse, puis la recherche de la valeur dans le fichier enregistré. Un « valeur non trouvée » peut venir d'un clic qui a manqué le champ : à confirmer à la main avant d'en conclure quoi que ce soit. | Mesuré le 14 décembre 2026 sur un Mac réel (commit `53d324c3`, Electron 45.5.0, Apple M4 Max, écran intégré à l'échelle 2, profil temporaire) : valeur non retrouvée (`value-not-found`), « the saved file (840 bytes) does not hold "Lucium" as the value of a field ». Même état que sur le second passage en machine virtuelle (commit `52659ff7`). Cause non établie (le clic ou la saisie ont pu manquer le champ) et vérification à la main (saisir, enregistrer, rouvrir le fichier) **pas encore faite** : on ne conclut pas que la visionneuse perd la saisie. |
| 39 · Encrypted Client Hello | Le binaire contient la gestion d'ECH (`ECHConfigList`, `SSL_ECH_CONFIG_LIST`, `UNUSABLE_ECH_CONFIG_LIST`) et la fonction `UseDnsHttpsSvcb` ; **rien ne dit qu'elle est active** dans Electron (ni de réglage du résolveur dans Lucium). | Une page de trace d'un service tiers dit si le nom du serveur est parti chiffré (`sni=encrypted`) ou en clair (`sni=plaintext`). | Non lancé : LUCIUM_SMOKE_ECH non activé (choix du chef). |
| 73 · Téléchargements parallèles | Chromium sait télécharger un gros fichier en plusieurs requêtes à la fois (`ParallelDownloading`) ; Lucium coupe cette fonction pour tout un lancement quand la reprise des téléchargements est active, parce qu'elle laisse des trous dans le fichier (`src/main/engine/single-stream.ts`). Reprise coupée : rien ne la coupe, et on ne sait pas si elle joue dans Electron. | Un fichier de 12 Mio servi avec `Range` : combien de requêtes, combien de débuts différents, combien de flux ouverts à la fois. Elle ne mesure rien quand la reprise des téléchargements est active (le lancement la laisse alors de côté et le dit). | Mesuré dans la VM, reprise des téléchargements non active (`ParallelDownloading` non coupé par Lucium) : 1 seule requête, pour le fichier entier, 1 flux ouvert au plus (`single-stream`). |

Ligne rendue par le second passage (commit `52659ff7`, machine virtuelle, GPU virtuel) :

```
LUCIUM_SMOKE_ENGINE_FACTS {"mediaKeys":{"state":"page-side-ready","detail":"session true, title kept true, handlers accepted [play, pause, previoustrack, nexttrack], playing playing, playbackState none, features switched off []"},"webgpu":{"state":"hardware-device","detail":"adapter apple; fallback false; 22 feature(s); a device was made"},"deviceMode":{"state":"size-not-followed","detail":"before 1027x770@2, emulated 980x2121@3 (no-touch, pointer fine, hover none false, mobile identity false), after 1027x770@2"},"pdfForm":{"state":"value-not-found","detail":"the saved file (840 bytes) does not hold \"Lucium\" as the value of a field"},"ech":{"state":"not-run","detail":"LUCIUM_SMOKE_ECH is not 1"},"parallelDownloads":{"state":"single-stream","detail":"1 request(s), 1 different start(s) [whole], most streams open at once 1"}}
```
