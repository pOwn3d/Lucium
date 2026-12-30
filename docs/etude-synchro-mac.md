# Étude : synchroniser les Mac d'une même personne, sans compte ni serveur

> **Mise à jour du 21 décembre 2026.** Le chef de projet a élargi la règle : la synchronisation par un dossier sans serveur ni compte est permise entre **tous** les appareils d'une même personne (Mac, Windows, iPhone), avec les mêmes trois conditions (aucun service nommé et dossier au choix de la personne ; Réglages et README disent ce qui est écrit ; interrupteur éteint par défaut). Les cookies, les données d'authentification et les mots de passe ne sont jamais synchronisés. Construits : le dossier entre Mac et la synchronisation Mac ↔ iPhone sur le réseau local. Prévus, pas construits : le dossier sous Windows, Windows avec l'iPhone, trois appareils ou plus. Le reste de l'étude, écrit pour les Mac, n'est pas modifié.

Étude du 14 décembre 2026 (carte 1590). **Étude seule : aucun code, aucun test lancé, aucune fenêtre ouverte.** Elle compare trois voies, chiffre celle qu'elle recommande et propose des cartes filles (du texte : aucune carte n'est créée). La décision de lancer le chantier est celle du chef de projet.

**Sujet.** Faire suivre les espaces, les onglets, les onglets épinglés et quelques réglages d'un Mac à l'autre Mac de la même personne, sans compte, sans serveur du projet ni d'une entreprise, et sans que rien ne sorte du Mac sans un choix explicite de la personne (`GOVERNANCE.fr.md` principe 5 ; `AGENTS.md` §5 : toute connexion nouvelle est coupée par défaut, a son interrupteur et figure au tableau des connexions du README).

**Hypothèse retenue** : « les Mac d'une même personne » veut dire deux à quatre Mac qu'une seule personne possède et ouvre à des moments différents (un portable et un poste fixe, par exemple). Elle n'est pas écrite dans la demande ; elle décide du résultat (§1).

**Ce qui est lu, et ce qui ne l'est pas.** Les fichiers cités ont été lus en entier ou aux lignes données. Les chiffres d'heures sont des estimations de l'auteur de l'étude, faites sur la taille du code à toucher ; elles ne sont pas mesurées. Rien n'a été essayé sur deux Mac réels (§9).

## 1. En bref

| Question | Réponse |
|---|---|
| Que recommande l'étude ? | **La voie 1, en deux temps** : un fichier chiffré par Mac dans un dossier que la personne choisit, fusionné par le moteur de fusion qui existe déjà. Premier temps (≈ 25 h) : « Fusionner depuis un fichier… » à la main, sans dossier surveillé. Second temps (≈ 28 h) : le dossier surveillé. Total ≈ **53 h** de travail d'agent, plus ≈ 3 h d'essai réel par le mainteneur |
| Pourquoi pas le réseau local entre deux Mac (voie 2) ? | Deux Mac d'une même personne sont rarement allumés, déverrouillés et sur le même réseau **en même temps** (le portable est au bureau le jour, le poste fixe à la maison le soir). La voie 2 coûte aussi ≈ 80 h, pour une couverture plus faible. Elle reste possible plus tard, sur le même moteur de fusion |
| Le moteur de fusion existe-t-il ? | **Oui**, et il ne dépend d'aucun réseau : `mergeSnapshots` est une fonction pure (`src/shared/sync-merge.ts:194`), déjà jouée contre les mêmes vecteurs en TypeScript et en Swift. La séance, elle, est liée à un canal (`src/main/sync/session.ts:328`) : c'est le seul morceau à extraire |
| Y a-t-il un point qui touche un principe ? | **Oui, un : l'iCloud Drive.** Si la personne met le dossier dans iCloud Drive, le fichier (chiffré avant d'y entrer) passe par un service d'une entreprise. `docs/ios.md` §13 exclut « iCloud / CloudKit compris » pour la synchronisation iPhone. La question est posée au chef au §8 (Q1) ; l'étude propose une réponse, mais ne la tranche pas |
| Qu'est-ce qui ne se synchronise jamais ? | Les mots de passe, les cookies et sessions des sites, l'historique, les extensions et leurs réglages, les Retouches et scripts, les verrous, les réglages de réseau et de mise à jour : §3 |
| Et la phrase secrète ? | **Jamais écrite en clair.** Gardée en mémoire jusqu'au verrouillage ou à la fermeture ; depuis la décision du 28 décembre 2026, un interrupteur éteint par défaut permet de la garder scellée par le trousseau (`synchronisation.md` §33) |

## 2. Ce qui existe déjà, et ce que cela change

### 2.1 La synchronisation Mac ↔ iPhone

Elle est décrite par [synchronisation.md](synchronisation.md) et [securite-synchronisation.md](securite-synchronisation.md) : appairage par QR avec code à comparer (§4), TLS 1.3 mutuel avec empreinte épinglée (§6), instantané par catégories (§8, §10), fusion à trois voies (§11), journal des conflits (§11.7), marques d'horloge hybride (§9.2). Elle a passé deux revues de sécurité (33 défauts relevés et corrigés, `securite-synchronisation.md` §3 et §11.3).

Ce qui la rend peu réutilisable **telle quelle** entre deux Mac :

- **Le Mac n'ouvre jamais de connexion.** Il écoute, l'iPhone se connecte (`synchronisation.md` §3.1, §12). Entre deux Mac, il faut qu'un des deux se connecte : un client TLS, un client d'appairage et un ordonnanceur, qui n'existent aujourd'hui qu'en Swift (côté iPhone).
- **L'appairage refuse autre chose qu'un iPhone** : `src/main/sync/pairing-server.ts:119` (« only an iPhone is paired by a code ») et `:139` (la plateforme écrite est toujours `'ios'`).
- **Les rôles sont deux** : `Role = 'mac' | 'ios'` (`src/main/sync/messages.ts:432`), la machine d'états des messages en dépend (`messages.ts:440`). Le type d'un appareil appairé accepte déjà `'mac'` (`src/main/sync/sync-store.ts:32`, `:57`) : un début de place est prévu.
- **Les deux appareils doivent être allumés en même temps** (`synchronisation.md` §16, « Limites assumées »).

### 2.2 L'export chiffré et la restauration

- **Chiffrement** : `src/main/export-crypto.ts` : scrypt N = 2¹⁷, r = 8, p = 1 (`:30`), AES-256-GCM, en-tête authentifié par un HMAC qui distingue une mauvaise phrase d'un fichier abîmé (`:233` à `:249`), remplissage qui cache la taille exacte (`:181`), coût demandé par un fichier borné avant tout calcul (`:36`, `:115`), phrase de 8 caractères au moins (`:38`), jamais journalisée (`:14`). Aucune dépendance. **C'est la brique à réutiliser.**
- **Fichier** : `src/main/export-file.ts` : `exportText` (`:19`), 5 essais de phrase (`:118`), `openExportFile` (`:125`), `finishRestore` (`:87`).
- **Ce que contient un export** : tout l'état, y compris les Retouches avec leur JavaScript, les permissions des sites, les signets, les réglages d'adresses et de réseau (`src/shared/model.ts:477` à `:516`). Seuls les réglages de verrou sont remis à leur défaut (`src/shared/lock.ts:44`).
- **La restauration remplace tout** : `state/restore` (`src/shared/sidebar-spaces.ts:431`, déclenchée par `src/main/shell/menu-actions.ts:292`). Elle garde ce qui est propre à l'installation (adresse de mise à jour, proxy, dossiers de téléchargement : `sidebar-spaces.ts:440` et suivantes), mais **elle écrase les espaces et onglets de ce Mac** (après une copie : `backUpBeforeRestore`). Ce n'est pas une fusion : la feuille de route (`docs/roadmap.md:31`) le dit elle-même : « l'export chiffré et “Restaurer les données…” font passer un profil d'un Mac à l'autre ») dit « passer », pas « synchroniser ».
- **Un espace à la fois** : `src/main/shell/space-transfer.ts:34` (exporter) et `:77` (importer, `space/import`, annulable) ; le fichier est écrit en `0o600` (`:67`), la phrase demandée deux fois (`:18` à `:32`).
- **Copies automatiques** : `src/main/backup-store.ts:66` (dossier `0o700`, écriture durable puis renommage) : ce sont les copies **locales** de la session, elles ne servent pas de transport.

**Constat qui oriente tout le reste : il ne faut pas fonder la synchronisation sur `exportText`.** Un export contient bien plus que ce qu'une synchronisation a le droit d'envoyer (§3). Il faut réutiliser **le chiffrement** de l'export et **la liste fermée de la synchronisation** (`src/main/sync/state-view.ts:192`, `snapshotOf`, qui ne produit que les genres et champs classés « synchronisés »).

## 3. Ce qui se synchronise, et ce qui ne se synchronise pas

Le périmètre reprend celui de la synchronisation iPhone (`synchronisation.md` §10), parce que le même moteur le porte et que ses garde-fous sont testés (`src/main/sync/field-classes.ts` : un champ du modèle qui n'est dans aucune classe fait échouer un test).

| Se synchronise | Catégorie | Défaut |
|---|---|---|
| Espaces (nom, emoji, thème, icône, profil), dossiers, favoris, onglets **épinglés** et leur ordre | `structure` | coché |
| Neuf réglages : cinq règles de vie privée, durée d'archivage automatique, moteur de recherche **parmi ceux que Lucium propose**, noms des profils, thèmes de lecture créés (`SYNCED_SETTING_KEYS`, `src/shared/sidebar-sync.ts:34`) | `settings` | non coché |
| Onglets archivés (500 par espace au plus) | `archive` | non coché |
| Onglets d'« Aujourd'hui » (adresse, titre, espace, ordre) | `todayTabs` | non coché |

| Ne se synchronise **jamais** | Pourquoi |
|---|---|
| **Mots de passe** (coffre, fichiers du coffre, trousseau) | le coffre est chiffré par le trousseau de ce Mac (`synchronisation.md` §10.5) |
| **Cookies, stockage des sites, sessions et connexions automatiques aux sites**, permissions des sites | l'identité sur un site ne se copie pas |
| **Historique de navigation** (fichier à part, `src/main/history.ts`) | hors de l'état synchronisable |
| **Extensions** et leurs réglages, **Retouches** et scripts | du code : un Mac compromis ne doit pas faire exécuter du code à l'autre |
| Verrous (`lockEnabled`, `lockedSpaces`, …) et la phrase du verrou | un fichier ne doit jamais activer ou couper un verrou (même règle que `exportableState`, `lock.ts:44`) |
| Réglages de réseau et de mise à jour (proxy, DNS, adresse de mise à jour, listes de filtres, dossiers de téléchargement) | ils détourneraient le trafic ou le code de l'autre Mac |
| Onglets privés, images et fonds d'espace, notes, téléchargements, état d'interface (espace actif, largeurs, vues partagées) | propres à la machine |
| Ensembles d'onglets nommés (« sessions » de Lucium), signets, liste de lecture, vues de travail | **pas dans la première version** : catégorie réservée (`library`, `sessions`, `synchronisation.md` §10.1) ; chacune demande sa carte et sa ligne de spécification |

**Deux précisions.**

- Un espace **verrouillé** sur un Mac reste de côté : seuls ses identifiants voyagent (`withheld`), ce que l'autre Mac ne touche pas (`synchronisation.md` §11.1, §18 Q4). Le fichier de synchronisation doit porter la même liste.
- Ce que la personne veut synchroniser en plus (signets, liste de lecture) n'est **pas** décidé ici : la règle du projet est qu'une liste ne grandit que par une pull request qui change la spécification et ses vecteurs (`synchronisation.md` §10.3).

## 4. Les trois voies comparées

**Voie 1 : un fichier chiffré par Mac, dans un dossier choisi par la personne.** Chaque Mac écrit **son seul** fichier (un instantané complet de ce qui se synchronise, scellé avec la phrase secrète) et lit ceux des autres Mac. Le dossier est celui que la personne désigne : un disque partagé, une clé USB, un dossier qu'un outil de son choix (iCloud Drive, Syncthing, un NAS) recopie. Lucium ne parle à aucun de ces services.

**Voie 2 : réseau local direct entre deux Mac**, en réutilisant `src/main/sync/` : un Mac joue le rôle que joue l'iPhone aujourd'hui.

**Voie 3 : un fichier chiffré passé à la main, fusionné à la réception** (AirDrop, clé USB, message à soi-même). Même fichier que la voie 1, mais sans dossier surveillé : la personne exporte sur un Mac et choisit « Fusionner depuis un fichier… » sur l'autre.

| | **Voie 1 : dossier choisi** | **Voie 2 : réseau local Mac ↔ Mac** | **Voie 3 : fichier à la main, avec fusion** |
|---|---|---|---|
| **Principe** | un fichier scellé par Mac ; chaque Mac lit les autres et fusionne (trois voies, base gardée par Mac) | un Mac se connecte à l'autre en TLS 1.3 épinglé et fait la séance de l'iPhone | un fichier scellé, passé par la personne ; fusion à la réception, avec résumé et confirmation |
| **Réseau** | **aucune connexion de Lucium**. Ce que fait le dossier (disque réseau, outil de recopie) n'est pas de Lucium | un **port ouvert en permanence** sur le réseau local dès qu'un Mac est appairé (déjà vrai pour l'iPhone, `synchronisation.md` §6.1), plus un client sortant (nouveau) | **aucune connexion** |
| **Les deux Mac doivent-ils être allumés ensemble ?** | **non** : un Mac lit à son réveil ce que l'autre a écrit la veille | **oui**, déverrouillés, sur le même réseau local ou un VPN de la personne | non |
| **Automatique ?** | oui (lecture périodique, §5.3) | oui | **non** : un geste à chaque fois |
| **Coût (heures d'agent)** | **≈ 53 h** en deux temps (≈ 25 h + ≈ 28 h) | **≈ 80 h** (fourchette 65 à 100) | **≈ 25 h** (c'est le premier temps de la voie 1) |
| **Risque** | **moyen** : chiffrement (réutilisé), retour en arrière d'un fichier, conflits, comportement réel des dossiers de recopie (non essayé) ; **un point de principe sur iCloud Drive** (§8, Q1) | **élevé** : nouvelle surface réseau, appairage Mac à refaire en TypeScript, trois revues de sécurité déjà nécessaires pour l'iPhone | **bas** : aucune surface nouvelle ; reste la régression possible de l'iPhone par l'extraction du noyau de séance |
| **Ce qui se réutilise** | chiffrement `export-crypto.ts`, `snapshotOf`, `cleanSnapshot`, `mergeSnapshots`, `buildPatch`, `sync/apply`, marques, bases | tout `src/main/sync/`, mais côté Mac le rôle « client » n'existe pas | idem voie 1 |
| **Fichier:ligne à toucher** | `export-crypto.ts:205` et `:233` (format distinct) ; `session.ts:328` (noyau à extraire) ; `bases.ts:27` ; `marks.ts:132` ; `sync-store.ts:27` ; `state-view.ts:192` ; `sidebar-sync.ts:34` | `pairing-server.ts:119` et `:139` ; `messages.ts:432` et `:440` ; `session.ts:46` et `:346` ; `sync-service.ts:597` ; `sync-store.ts:32` | `menu-actions.ts:235` (modèle du menu) ; `export-file.ts:125` ; `session.ts:328` |
| **Couverture de l'usage réel** | portable + poste fixe à des heures différentes : **oui** | **faible** : il faut qu'ils se voient | oui, mais pénible : la personne oublie |
| **Verdict** | **retenue** | **écartée pour l'instant** | **retenue comme premier temps de la voie 1** |

### 4.1 Pourquoi la voie 2 est écartée pour l'instant

1. **Le coût** : un client TLS, un client d'appairage (le code à comparer, l'engagement, la preuve : `synchronisation.md` §4, aujourd'hui en Swift seulement), un ordonnanceur avec recul, la décision de qui se connecte quand les deux Mac écoutent, la page « Ajouter un Mac » avec deux accords, la spécification, les vecteurs de contrat, et **une revue de sécurité de plus** : le client sortant ouvre une surface qui n'existe pas côté Mac.
2. **La couverture** : le gain de la voie 2 sur l'iPhone (un appareil qui est toujours avec la personne) disparaît entre deux Mac.
3. **Un point à vérifier sur un Mac réel** que la spécification n'a jamais levé : l'autorisation du réseau local de macOS pour une application qui écoute ou se connecte (`synchronisation.md` §17, point 8).

Elle n'est pas fermée : le fichier de la voie 1 et la voie 2 partagent le noyau de fusion, et la voie 2 pourra être ajoutée plus tard sans défaire la voie 1.

### 4.2 Les autres voies, écartées

| Voie | Raison |
|---|---|
| Relais, serveur de rendez-vous, WebRTC (STUN/TURN), « magic wormhole » | un service tiers : principe 5 |
| API d'un service de fichiers (CloudKit, Dropbox, Google Drive) appelée **par Lucium** | Lucium parlerait à un service d'une entreprise : principe 5. À distinguer de la voie 1, où Lucium n'écrit que dans un dossier |
| Syncthing ou un outil de recopie **embarqué** dans Lucium | une dépendance, un démon, une connexion de plus ; l'outil de la personne fait déjà cela, hors de Lucium |
| AirDrop ou Bonjour appelés par le code | pas d'interface dans Electron pour AirDrop ; Bonjour a été écarté pour l'iPhone (`synchronisation.md` §5, Q1). Le partage d'un fichier par AirDrop **à la main** est la voie 3 |
| Fusion par dépôt Git distant | un serveur, et un modèle de fusion textuel qui ne convient pas aux listes ordonnées |

## 5. La voie recommandée en détail

### 5.1 Un fichier par Mac, jamais deux écrivains

Chaque Mac n'écrit que **son** fichier (`lucium-sync-<identifiant du Mac>.…`) et ne modifie jamais celui d'un autre. C'est ce qui évite les « copies en conflit » que les outils de recopie créent quand deux machines modifient le même fichier ; cette propriété est une conséquence du choix, elle n'est pas essayée avec iCloud Drive ici. L'écriture reprend `replaceFileDurably` (`src/main/durable-write.ts:121`) : complète, propriétaire seul (`0o600`), liens refusés (`durable-write.ts:25`).

### 5.2 Ce que contient le fichier

Une enveloppe scellée par le chiffrement de `export-crypto.ts` (le **format** de l'enveloppe est distinct de `lucium-export`, pour qu'un fichier de synchronisation ne soit jamais pris pour une exportation, et inversement). Dans l'enveloppe :

- l'identifiant et le nom du Mac, un **numéro de séquence** qui ne fait qu'augmenter, l'heure d'écriture, les catégories cochées, la liste des espaces mis de côté (`withheld`) ;
- l'instantané complet, tel que `snapshotOf` le fait (`state-view.ts:192`), avec ses marques et ses pierres tombales ;
- pour chaque autre Mac lu : le numéro de séquence lu et le condensat du résultat de la fusion qu'on en a tirée (un équivalent bon marché du `result` de la séance, `synchronisation.md` §8.5 : un écart de condensat entre deux Mac qui ont lu les mêmes fichiers est un défaut à signaler, jamais un état normal). **À étudier dans la carte 4** : la comparaison n'a de sens que si les deux Mac ont lu les mêmes numéros de séquence.

Le nom du fichier ne contient ni le nom du Mac ni celui de la personne.

### 5.3 Quand un Mac lit

À l'ouverture de Lucium, au déverrouillage, après un changement local (délai de 30 s, comme la séance iPhone, `synchronisation.md` §8.1), et à un intervalle (1 minute par défaut, jamais moins de 15 s : `MIN_AUTO_INTERVAL_MS`, `src/main/sync/limits.ts`). La surveillance d'un dossier recopié par un tiers n'est pas fiable par événements : on lit à intervalle et on ne déchiffre un fichier que **si ses octets ont changé** depuis la dernière lecture (empreinte de l'enveloppe), ce qui évite de payer le scrypt (≈ 0,3 s, 128 Mio, `export-crypto.ts:30`) à chaque tour. Le calcul de clé est asynchrone (`deriveKeys`, `export-crypto.ts:162`) : il ne gèle pas le processus principal.

Après trois lectures en échec de suite (dossier tenu ouvert, refusé ou injoignable), Lucium ne lit plus de lui-même : les Réglages le disent, et « Réessayer maintenant » relance une lecture. Une lecture qui réussit, un autre dossier, la phrase resaisie ou l'interrupteur remis repartent de zéro.

### 5.4 Ce qu'un Mac fait d'un fichier lu

Les mêmes étapes que la séance iPhone, sans le canal :

1. lire le fichier **borné** (taille et nombre de valeurs : `MAX_SNAPSHOT_BYTES`, `MAX_SESSION_VALUES` de `limits.ts`, pas les 64 Mio d'un export) ; l'ouvrir ; refuser s'il est abîmé, d'une version trop récente, ou **si son numéro de séquence n'est pas supérieur à celui déjà vu pour ce Mac** (§7, abus 3) ;
2. le passer par `parseSnapshot` et `cleanSnapshot` (`src/main/sync/inbound-filter.ts:142`) : mêmes refus que pour un message réseau (adresse qui n'est pas une page, marque du futur, genre interdit, `__proto__`) ;
3. ne garder que les catégories **communes** (`onlyExchanged`, `state-view.ts:164`), comme la séance ;
4. `mergeSnapshots(base, local, distant, withheld)` (`sync-merge.ts:194`), la base étant celle de ce Mac-ci (`bases.ts:27`, un fichier par appareil lu) ;
5. `buildPatch` puis l'action `sync/apply` (`src/shared/sidebar-sync.ts`) : la seule voie d'écriture de la synchronisation, qui ne touche que ce que le patch nomme et refuse de changer ce que la personne a modifié entre-temps ;
6. enregistrer la base, les marques, le journal des conflits (`sync-conflicts`), le numéro de séquence lu.

La séance (`runSession`, `session.ts:328`) fait déjà tout cela, mêlée à la conversation du canal. **La carte 2 le sépare** ; les vecteurs Swift et TypeScript de la fusion n'ont pas à changer, ce qui est le contrôle contre une régression de l'iPhone.

### 5.5 Cohabitation avec l'iPhone

La fusion est la même et les marques sont celles du Mac : un changement venu d'un autre Mac par le dossier est écrit dans l'état avec ses marques, puis part vers l'iPhone à sa prochaine séance (et inversement). Les bases sont **par appareil lu** (`BaseStore` est indexé par identifiant d'appareil, `bases.ts`) : un iPhone et deux Mac ont trois bases.

### 5.6 Une phrase partagée, jamais écrite

- À la création du groupe, la phrase est demandée **deux fois** (comme `chooseSealPhrase`, `space-transfer.ts:18`). Pour rejoindre, un Mac doit **ouvrir avec succès au moins un fichier** déjà présent dans le dossier avant d'écrire le sien : une faute de frappe ne crée pas un second groupe qui n'entend personne.
- **Suite (21/12) : le code d'appairage décrit dans `synchronisation.md` §33.5 est cette phrase générée.** Il remplace la phrase saisie pour un groupe neuf ; la phrase reste pour un groupe qui en a déjà une.
- Pour la synchronisation, l'étude recommande une phrase **générée par Lucium** (groupes de caractères comme le code à saisir de l'appairage, `synchronisation.md` §4.3), à recopier sur l'autre Mac, ou une phrase de la personne d'au moins 12 caractères : le fichier restera dans un dossier qu'un tiers peut copier, et les 8 caractères de `PASSPHRASE_MIN` (`export-crypto.ts:38`) sont un minimum pour un fichier qu'on garde chez soi.
- Elle n'est dans aucun fichier : ni `sync.json`, ni les bases, ni un journal (`export-crypto.ts:14`, `export-file.ts:157` ne journalisent que le genre d'erreur). Deux façons de s'en servir, à trancher (Q2) : la redemander à chaque lecture (pas d'automatisme) ou la garder **en mémoire seulement** jusqu'à la fermeture de Lucium, effacée au verrouillage.
- **Suite (28/12)** : la personne peut aussi demander à la garder scellée par le trousseau (interrupteur éteint par défaut) ; `sync.json` n'en tient alors que la forme scellée (`synchronisation.md` §33).

## 6. Scénario de conflit, pas à pas : le même onglet épinglé change sur deux Mac

**Mise en place.** Deux Mac, « Bureau » (identifiant `BUR`) et « Portable » (`POR`), dans le même groupe. L'onglet épinglé `T` de l'espace `S` est, à la dernière lecture réussie des deux, dans cet état (c'est la **base**, gardée sur chaque Mac pour l'autre) : titre personnalisé « Docs », icône 📄, « garder éveillé » faux. Les marques ci-dessous sont celles de `synchronisation.md` §9.2 (`<ms sur 13 chiffres>-<compteur>-<identifiant>`, comparées comme du texte) ; les identifiants courts sont là pour la lecture.

**Ce que fait la personne, sans que les deux Mac se voient (le portable est fermé) :**

| Heure (ms) | Mac | Geste | Marque de la valeur |
|---|---|---|---|
| 1790000010250 | Bureau | renomme `T` en « Docs équipe » | `1790000010250-0000-BUR` |
| 1790000012000 | Bureau | active « garder éveillé » sur `T` | `1790000012000-0000-BUR` |
| 1790000020100 | Portable | renomme `T` en « Docs perso » | `1790000020100-0000-POR` |
| 1790000021000 | Portable | change l'icône de `T` en 📚 | `1790000021000-0000-POR` |

Chaque Mac écrit son fichier (le Bureau : séquence 14 ; le Portable : séquence 9). Les marques sont faites à la seconde du geste, à 300 ms près (`synchronisation.md` §9.2).

**Lecture par le Bureau**, avec `base` = l'état commun ci-dessus, `local` = le Bureau, `distant` = le fichier du Portable (règles de `sync-merge.ts:146` à `:185`, champ par champ) :

1. `customTitle` : changé des deux côtés, valeurs différentes → **conflit** ; la marque la plus grande gagne : `1790000020100-0000-POR` > `1790000010250-0000-BUR` (le temps diffère, raison `newer`) → « **Docs perso** ».
2. `icon` : changé par le Portable seul → 📚 est pris, sans conflit.
3. `keepAwake` : changé par le Bureau seul → vrai est gardé, sans conflit.
4. Le conflit est mis au journal du Bureau avec ce qui remet l'autre version (« Comparer », « Rétablir cette version » : `synchronisation.md` §13.4). Rien ne bloque, aucune question n'est posée.

**Lecture par le Portable**, `local` = le Portable, `distant` = le fichier du Bureau : la même règle, vue de l'autre côté (la fusion est symétrique : `synchronisation.md` §11.9, propriété 1) → `customTitle` « Docs perso » (cette fois c'est `local` qui gagne), icône 📚, « garder éveillé » vrai.

**Résultat, déterminé** : `T` vaut « Docs perso », 📚, éveillé, **sur les deux Mac, quel que soit celui qui lit en premier, et quel que soit le nombre de lectures** (la fusion est idempotente : fusionner un résultat avec lui-même ne change rien). Si le Portable lit, écrit son fichier (séquence 10) et que le Bureau lit alors ce fichier-là, le Bureau obtient le même résultat, parce que les marques gardées sont celles des valeurs retenues.

**Les variantes qui comptent**

| Variante | Résultat |
|---|---|
| Même milliseconde et même compteur sur les deux Mac | l'identifiant d'appareil le plus grand (le texte de la marque, octet par octet) gagne ; c'est arbitraire, mais identique des deux côtés (`synchronisation.md` §9.2) |
| Le Bureau **désépingle** `T` (suppression), le Portable le **renomme** | **la modification l'emporte** : `T` reste, avec son nouveau nom, sur les deux Mac ; la ligne du journal dit « gardé sur les deux appareils » (`sync-merge.ts:241` à `:248`) |
| Le Bureau déplace `T` dans un dossier, le Portable supprime ce dossier | le dossier est gardé (l'arrivée d'un onglet dedans compte comme une modification : `synchronisation.md` §11.2) |
| Les deux réordonnent la liste des onglets épinglés différemment | la liste dont la marque d'ordre est la plus récente gagne ; ce que l'autre avait ajouté va à la fin ; la perte est dite dans le résumé (`synchronisation.md` §11.4) |
| Un Mac n'a pas lu depuis plus de 30 jours | la fusion se fait **sans base** (union) : ce qui avait été supprimé peut revenir (`synchronisation.md` §11.5). Limite déjà connue de l'iPhone |
| Horloge d'un Mac fausse de plus de 5 minutes ou de plus de 7 jours | avertissement ; une marque à plus de 7 jours dans le futur fait **écarter l'entité** (`synchronisation.md` §9.3) |

**Ce que la voie dossier perd par rapport à la séance en direct** : la comparaison des condensats entre les deux Mac **avant d'écrire** (`result`, `synchronisation.md` §8.5), qui empêche d'écrire quand les deux fusions divergent. Ici chaque Mac écrit après sa propre fusion, sans que l'autre ait confirmé. Ce risque est bas (le même code TypeScript des deux côtés, la fusion est testée contre les mêmes vecteurs), et la carte 4 propose le condensat échangé du §5.2 pour le détecter après coup.

## 7. Les abus et leur parade

Tout ce qui suit s'appuie sur des mécanismes déjà publiés (`securite-synchronisation.md`, `export-crypto.ts`). Un fichier lu est une entrée **hostile** comme un message réseau.

| Abus | Ce qui se passe | Parade |
|---|---|---|
| **1. Fichier intercepté** (copié depuis le dossier, le disque partagé, la sauvegarde ou le service de recopie) | l'attaquant a le fichier scellé, pas la phrase. Il peut essayer des phrases **hors ligne** | AES-256-GCM, scrypt N = 2¹⁷ (128 Mio par essai : `export-crypto.ts:30`), sel et nonce nouveaux à chaque écriture (`:211`), remplissage de la taille (`:181`) ; phrase **générée** ou de 12 caractères au moins pour la synchronisation (§5.6). Un fichier modifié est refusé (`tampered`, `:246`) et **rien n'est appliqué**. **Ce qui reste visible** : l'existence du fichier, une taille à peu près, la date d'écriture et le nombre de fichiers (donc de Mac) ; la page le dit |
| **2. Mauvaise phrase secrète** | à la lecture : `wrong-passphrase` avant tout déchiffrement (`:238`) ; à l'écriture d'un nouveau groupe : une faute de frappe fait un groupe que personne ne lit | cinq essais puis arrêt (`export-file.ts:118`) ; jamais d'écriture sur le fichier d'un autre Mac ; **phrase demandée deux fois à la création, un fichier existant doit s'ouvrir avant la première écriture** (§5.6) ; la page dit « n fichiers lus, m illisibles (une autre phrase ?) » ; après un échec, pas de boucle silencieuse (attente croissante) ; la phrase n'est dans aucune ligne de journal |
| **3. Fichier restauré, ou remis dans un état plus ancien** (sauvegarde du dossier, versions du service de recopie, copie d'un profil sur un autre Mac) | un ancien fichier d'un Mac, relu, ferait revenir en arrière ce que l'autre avait fait depuis (la fusion à trois voies prend un changement du distant même s'il est plus ancien que la base) | **numéro de séquence qui ne fait qu'augmenter, gardé par Mac lu** (dans un fichier local, pas dans l'état) : un fichier dont la séquence n'est pas supérieure est refusé (« ancienne version »). **Copie d'un profil sur un autre Mac** : l'identité du Mac est une clé scellée par `safeStorage` (`src/main/sync/secret-box.ts:4`) qu'un autre Mac **ne peut pas ouvrir** : un profil copié ne ramène pas l'identité, il en reçoit une nouvelle (`synchronisation.md` §3.3, §4.5). **Clone détecté** : si le dossier contient un fichier à **mon** identifiant dont la séquence dépasse la mienne, je n'écris plus et je le dis. **« Restaurer les données… »** ne lit pas ce fichier : le format est distinct, `restoredState` le refuse |
| **4. Dossier lisible par un tiers** (disque partagé, dossier partagé par erreur, lien public) | il voit le fichier scellé (abus 1). Il peut aussi **supprimer**, **remplacer** ou **déposer** un fichier | supprimé : trou de synchronisation, l'état local est intact et le fichier est réécrit au tour suivant. Remplacé par du bruit ou par un fichier scellé avec une autre phrase : refusé, ignoré, compté. Fichier entre-temps à un lien symbolique : refusé (`durable-write.ts:25`). **Ce qui n'est pas couvert** : un tiers qui **connaît la phrase** peut écrire comme un Mac de plus ; ses effets sont bornés comme ceux d'un appareil appairé compromis (`synchronisation.md` §16) : pas de code, pas de réglage de réseau, entités rebornées, liste de réglages fermée. Les droits d'un dossier recopié par un service échappent à Lucium : la page le dit |
| **5. Contenu piégé** (fichier énorme, JSON profond, `__proto__`, texte à substitut isolé) | | mêmes bornes et mêmes refus que pour un message réseau (`securite-synchronisation.md` §3, n° 1, 12, 15, 20) : `parseSnapshot`, `cleanSnapshot`, bornes de taille et de valeurs. Un fichier jamais lu en entier avant sa taille |
| **6. La phrase fuit** | | jamais écrite (§5.6) ; jamais dans une URL, un état, un journal ou un test (`AGENTS.md` §6) ; sa durée en mémoire est décidée en Q2 ; effacée au verrouillage de Lucium et à sa fermeture |

## 8. Questions pour le chef de projet

| | Question | Recommandation de l'étude |
|---|---|---|
| **Q1** | **iCloud Drive (ou tout service qui recopie un dossier) est-il admis comme dossier ?** Lucium ne parle à aucun service, et le fichier est scellé **avant** d'y entrer ; mais, si la personne choisit iCloud Drive, le fichier passe par un service d'une entreprise, ce que `docs/ios.md` §13 a exclu pour l'iPhone (« iCloud / CloudKit compris ») et que `GOVERNANCE.fr.md` principe 5 vise (« une synchronisation cloud passant par un service exploité… par une entreprise ») | **Oui, sous trois conditions** : (1) Lucium ne nomme aucun service et n'a aucun code qui lui parle ; (2) la page et le README disent en clair ce qui part et que le fichier est scellé ; (3) interrupteur **désactivé par défaut**. Raison : la personne fait déjà passer ses données par ces services quand elle exporte dans un dossier ; la différence est que le contenu est ici scellé. **Mais c'est une lecture du principe, pas une évidence** : à publier comme tel, avec le délai de commentaire de 7 jours que `GOVERNANCE.fr.md` demande pour un changement important (l'*issue* #90 l'a fait pour l'iPhone). Si le chef refuse : le dossier reste possible (disque, clé, NAS, Syncthing), l'étude garde sa valeur, seul le texte de la page change |
| **Q2** | La phrase secrète peut-elle rester **en mémoire** jusqu'à la fermeture de Lucium, pour que la synchronisation soit automatique ? | **Oui, par un choix explicite de la personne**, effacée au verrouillage et à la fermeture, jamais sur le disque. Sans cela, la voie 1 n'est qu'une voie 3 avec un dossier. Si le chef lit « jamais stockée » comme « jamais gardée », il ne reste que la saisie à chaque lecture |
| **Q3** | Première version : deux à quatre Mac, ou plus ? | **Quatre au plus** pour la première version (une base et un fichier par Mac lu). `MAX_PEERS` vaut 16 pour tous les appareils (`sync-store.ts:27`) |
| **Q4** | Faut-il une ligne au tableau des connexions du README, alors que Lucium ne se connecte à rien ? | **Oui** : la ligne dit « aucune connexion de Lucium : un fichier chiffré est écrit dans le dossier que vous choisissez ». C'est ce que `AGENTS.md` §5 demande de plus honnête, et le coût est nul |
| **Q5** | Les signets, la liste de lecture et les ensembles d'onglets nommés entrent-ils dans une version suivante ? | **Hors de cette étude** : une carte et une ligne de spécification chacun (§3) |

## 9. Ce qui n'a pas été fait ni vérifié

- **Aucun test et aucune application n'ont été lancés** (consigne de la carte : les tests tournent une fois, à la fin de la nuit). Seul `pnpm typecheck` a tourné, sans erreur ; il ne dit rien de l'étude, aucun code n'étant écrit. Les lignes `fichier:ligne` ont été relues sur l'arbre du 14 décembre 2026.
- **Les dossiers de recopie n'ont pas été essayés**, iCloud Drive moins que les autres. D'après des lectures sur le comportement d'iCloud Drive (fichiers que « Optimiser le stockage du Mac » retire du disque et qu'il retélécharge à la demande : [How iCloud Drive works in macOS Sonoma](https://eclecticlight.co/2024/03/18/how-icloud-drive-works-in-macos-sonoma/), [iCloud Drive in Sonoma: Optimise Mac Storage or not?](https://eclecticlight.co/2024/03/11/icloud-drive-in-sonoma-optimise-mac-storage-or-not/)), **un fichier peut ne pas être sur le disque au moment de la lecture** : Lucium doit le dire (« fichier pas encore téléchargé ») et ne rien appliquer. Ces pages décrivent le système, elles ne disent rien de ce que fait Lucium ; **la lecture d'un fichier évincé par un programme Electron est à essayer sur un vrai Mac** (carte 7). Les pages ne parlent pas non plus de copies en conflit pour un fichier qu'un seul Mac écrit : le choix « un écrivain par fichier » (§5.1) vise justement à ne pas en dépendre.
- **Les heures** sont des estimations (§4, §10), sans mesure ; la fourchette de la voie 2 est large parce que le client d'appairage Mac n'existe pas.
- **L'extraction du noyau de séance** (carte 2) est le point où une régression de l'iPhone est possible : elle n'est pas évaluée plus finement qu'« élevée » avant d'avoir relu `session.ts` en entier (le fichier fait plus de 300 lignes avant `runSession`).
- **Le coût en CPU et en mémoire de plusieurs lectures** (128 Mio par scrypt, une lecture à la fois) n'était pas mesuré ; la carte 4 l'a mesuré avec 3 fichiers (15 décembre 2026, `src/main/sync/mac-folder.ts`, test jetable non gardé, Apple M4 Max, scrypt réel N = 2¹⁷, r = 8, p = 1, trois Mac de 200 onglets chacun) :
  - **première lecture** des 3 fichiers par un quatrième Mac, qui écrit ensuite le sien : **≈ 1,05 s** au total, soit 4 calculs de clé faits l'un après l'autre (3 ouvertures et 1 scellement, ≈ 0,26 s chacun) ; le calcul de clé est asynchrone, le processus principal n'attend pas ;
  - **lecture suivante, fichiers inchangés** : **≈ 28 ms**, sans aucun calcul de clé (l'empreinte des octets est la même, §5.3) ;
  - **mémoire** : non mesurée de façon fiable dans le processus de test (il porte toute la suite) ; d'après les paramètres, un calcul de clé prend 128 Mio (128 × N × r octets), et comme les fichiers sont lus l'un après l'autre, le pic dû au scrypt reste de 128 Mio, pas de 3 × 128 Mio. À relever sur une vraie application (carte 7).

## 10. Cartes filles proposées (texte seulement)

Ordre conseillé : 1, 2, 3 (premier temps, utilisable seul, ne dépend pas de la réponse Q1), puis 4, 5, 6, puis 7. Total des cartes 1 à 6 : **≈ 53 h** ; carte 7 : ≈ 3 h du mainteneur.

### Carte 1 : Format du fichier de synchronisation entre Mac, scellé *(≈ 6 h, risque moyen)*

- **Objectif** : un module sans Electron qui écrit et lit le fichier d'un Mac (§5.2) : enveloppe scellée par `export-crypto.ts` avec un **format distinct** de `lucium-export`, contenu borné, numéro de séquence, refus d'un numéro non supérieur à celui déjà vu.
- **Périmètre** : `src/main/` (nouveau module à côté de `export-file.ts`), tests ; **pas** d'interface, **pas** de dossier surveillé. Aucune dépendance.
- **Fini quand** : un test écrit puis relit un fichier avec un scrypt bon marché ; un test échoue sans le refus d'une séquence ancienne (mutation vue) ; un test échoue sans le refus d'une mauvaise phrase ; un fichier trop gros ou trop profond est refusé avant d'être lu en entier ; la phrase n'apparaît dans aucun message d'erreur ni journal.
- **Experts** : sécurité, code.

### Carte 2 : Extraire de la séance le noyau « appliquer un instantané distant » *(≈ 10 h, risque élevé)*

- **Objectif** : séparer de `runSession` (`src/main/sync/session.ts:328`) la suite « nettoyer, ne garder que les catégories communes, fusionner, construire le patch, appliquer, enregistrer base et marques » en une fonction qui ne connaît pas le canal ; la séance iPhone l'appelle.
- **Périmètre** : `src/main/sync/session.ts` et ses tests ; **aucun changement de protocole**, aucun changement de Swift, aucun vecteur modifié.
- **Fini quand** : toute la suite de tests de `src/main/sync/` passe **sans changement** ; un test du nouveau noyau joue la même fusion que la séance sur les mêmes vecteurs ; la mutation (retirer l'appel d'une étape) fait échouer un test de la séance **et** un du noyau.
- **Risque dit** : une régression de la synchronisation iPhone ; c'est la raison de la place de cette carte avant toute autre qui l'utilise.
- **Experts** : code, sécurité.

### Carte 3 : « Exporter pour un autre Mac… » et « Fusionner depuis un fichier… » *(≈ 9 h, risque bas)*

- **Objectif** : les deux entrées de menu de la voie 3 : écrire le fichier de la carte 1 là où la personne le désigne (phrase demandée deux fois, comme `space-transfer.ts:18`) ; choisir un fichier, demander la phrase, **montrer un résumé** (espaces, onglets, nombre de conflits) et fusionner par le noyau de la carte 2 après confirmation. Une copie de l'état avant la fusion (`backUpBeforeRestore`).
- **Périmètre** : `src/main/shell/menu-actions.ts` et module voisin, `src/shared/i18n-fr.ts` et `i18n-en.ts` (mêmes clés), `changelog.d/fr/` et `changelog.d/en/`. Refusé quand un espace est verrouillé (`restoreRefusal`, `lock.ts:395`) ou dans une fenêtre privée.
- **Fini quand** : un fichier venu d'un autre Mac est fusionné sans effacer ce que ce Mac a de plus ; la fusion ne passe **pas** par `state/restore` (un test le prouve) ; les textes sont dans les deux catalogues ; `docs/synchronisation.md` dit que « passer un profil » n'est plus le seul chemin.
- **Livre le premier temps** : une synchronisation entre Mac, à la main, sans aucune question de principe.
- **Experts** : code, interface.

### Carte 4 : Dossier de synchronisation : un fichier par Mac, lecture périodique *(≈ 14 h, risque moyen)*

- **Objectif** : le choix du dossier (par la boîte de dialogue du système, jamais écrit à la main), l'identité de ce Mac pour ce groupe (clé scellée par `safeStorage`, `secret-box.ts:4`), l'écriture de **son** fichier, la lecture de ceux des autres aux moments du §5.3, la phrase (§5.6) selon la décision de Q2, la détection d'un clone et d'un retour en arrière (§7, abus 3), la liste des états (« n fichiers lus, m illisibles », « pas encore téléchargé », « ancienne version »).
- **Périmètre** : `src/main/sync/` (nouveau module de dossier), `sync-store.ts` (réglages du dossier : chemin et séquences, **pas** la phrase), `sync-wiring.ts`. Interrupteur **désactivé par défaut**.
- **Fini quand** : tests sur de vrais fichiers temporaires (un dossier, trois « Mac » simulés) : convergence quel que soit l'ordre des lectures ; le scénario du §6 passe à l'identique ; une mutation par abus du §7 fait échouer un test ; la mesure de coût de trois lectures est notée dans le document.
- **Dépend de** : cartes 1, 2, et de la réponse **Q2**.
- **Experts** : sécurité, code.

### Carte 5 : La page « Synchronisation » des Réglages pour les Mac, la ligne du README, la spécification *(≈ 8 h, risque bas)*

- **Objectif** : l'interrupteur, le choix du dossier, la liste des Mac lus, la ligne d'état, la phrase qui dit ce qui part et ce qui ne part jamais (§3), la ligne du tableau des connexions du README (français et anglais, Q4), la section de `docs/synchronisation.md` (français), la demande IPC **validée** par `parseSyncRequest` avec son test (`AGENTS.md` §6).
- **Fini quand** : tout texte est dans les deux catalogues ; `i18n.test.ts` passe ; aucune couleur écrite en dur ; le README change dans le même commit en français et en anglais ; une demande IPC mal formée est refusée par un test.
- **Dépend de** : carte 4 et de la réponse **Q1** pour le texte sur les services de recopie.
- **Experts** : interface, documentation.

- **Préalables relevés par la revue de sécurité de la voie dossier (15 décembre 2026).** La page ne se livre pas sans eux ; ce qui est déjà corrigé dans le code est dit à part.
  - **Corrigé dans le code (carte 4, après la revue)** : un fichier du dossier est refusé sur sa forme (pas de tableau, deux niveaux d'objets, une trentaine de membres) avant tout `JSON.parse`, et pèse au plus ce qu'une enveloppe de contenu maximal peut peser (≈ 48 Mio, pas les 64 Mio d'un export) ; il est lu dans un tampon de sa propre taille ; un identifiant du dossier que le trousseau ne sait plus ouvrir n'est plus remplacé seul (état `identity-unreadable`) ; un fichier non pris à cause de ce Mac (base ou marques non écrites) est retenté à la lecture suivante ; une phrase oubliée ou un espace verrouillé pendant un calcul de clé n'écrit plus rien.
  - **Le texte de l'état `identity-unreadable`** (profil copié d'un autre Mac, trousseau refait, restauration) : « Ce Mac ne peut plus ouvrir son identité pour ce dossier ; rien n'est lu ni écrit. » Le seul geste est « Nouvelle identité » (`newIdentity()`). Elle dit aussi ce que ce geste laisse : **l'ancien fichier reste dans le dossier et compte parmi les quatre** (Q3). Avec quatre Mac, le Mac qui change d'identité s'arrête sur `too-many-files` tant que l'ancien fichier n'est pas retiré à la main : la page liste les fichiers du dossier avec le nom de chaque Mac, la séquence et la date, pour que la personne reconnaisse le sien. Si le profil a été **copié**, l'ancien fichier est celui de l'autre Mac : il ne se supprime pas. Lucium ne supprime jamais un fichier du dossier (la liste des identifiants abandonnés que proposait la revue ne tient pas : l'identifiant illisible est inconnu, et celui d'un clone est encore écrit par son jumeau).
  - **Conflits** : la fusion « sans perte » renvoie ses conflits (`applied.conflicts`), que la voie dossier ignore aujourd'hui ; la valeur perdante n'est gardée nulle part (comme avec l'iPhone). La page montre au moins le nombre de conflits de chaque lecture et dit que la valeur perdante n'est pas conservée. **Fait depuis (29 décembre 2026)** : la page montre les deux versions et remet celle qui a été écartée, tant que Lucium reste ouvert (`synchronisation.md` §33).
  - **Ce que l'étude accepte, et que la page dit** : quatre fichiers déposés par un tiers dans le dossier arrêtent tous les Mac sur `too-many-files` ; un porteur de la phrase peut écrire sous l'identifiant d'un autre Mac une séquence énorme : les pairs refusent ensuite les fichiers honnêtes de ce Mac (« ancienne version »), qui s'arrête sur `clone` (sortie : nouvelle identité) ; la mémoire des Mac vus est bornée à 16 : dix-sept identifiants forgés par un porteur de la phrase repoussent ceux des Mac honnêtes (rejeu possible). Aucune perte de données dans ces cas.
  - **Le canal IPC** n'existe pas encore (rien n'appelle `setEnabled`, `chooseFolder`, `setPassphrase`, `readNow` hors de `index.ts` et des tests) : il vient avec sa validation par `parseSyncRequest` et son test (`AGENTS.md` §6) ; cette revue ne l'a pas relu.
  - **README et GOVERNANCE** : la condition 2 (la page **et** le README disent ce qui est écrit et que le fichier est scellé) n'est pas remplie, et elle ne peut pas l'être avant la page : le README n'a aucune ligne pour la voie dossier (seules celles de l'iPhone y sont). Le tableau des connexions du README n'est exigé par `AGENTS.md` §5 et `CONTRIBUTING.md` que pour un appel réseau, et la voie dossier n'en fait aucun ; elle n'a ni page ni canal, donc rien ne l'allume. La ligne (réponse Q4 : « aucune connexion de Lucium : un fichier chiffré est écrit dans le dossier que vous choisissez », ce qui est écrit, que le fichier est scellé, l'interrupteur et son défaut éteint, sans nom de service) s'ajoute donc **dans le commit de la page**, en français et en anglais, et aucune version n'embarque la page sans elle.
  - **Affichage** : le nom d'un Mac lu n'écarte que les caractères de contrôle (`mac-sync-file.ts`) ; les marques bidirectionnelles (U+202A à U+202E, U+2066 à U+2069) passent. La page les neutralise ou isole le nom (`<bdi>`). Le journal de `trigger()` écrit l'erreur entière hors `MacSyncError` : elle peut contenir le chemin du dossier (le nom d'un service de recopie est une donnée personnelle) ; n'y écrire que le code.
  - **Trousseau au lancement** : avec l'option allumée, `run()` appelle `identity()`, donc le trousseau, dès le lancement, avant la phrase et le déverrouillage, alors que le commentaire de `secret-box-electron.ts` dit « never at launch ». À aligner : soit la phrase du commentaire, soit le code.
  - **Relevé, non corrigé (sans gravité)** : un `chooseFolder` pendant une lecture fait écrire une dernière fois dans l'ancien dossier (celui que la personne avait choisi) ; le fichier de ce Mac est lu avant la boucle des autres, une écriture d'un clone entre les deux n'est vue qu'au tour suivant ; le fichier « à la demande » (`blocks === 0`) n'a jamais été essayé sur un vrai Mac (carte 7).

### Carte 6 : Revue de sécurité de la voie dossier *(≈ 6 h, risque moyen)*

- **Objectif** : relire les cartes 1, 2, 4 par un lecteur indépendant de celui qui les a écrites, avec la liste des abus du §7 comme point de départ, et **retirer chaque correctif pour voir son test échouer** (`AGENTS.md` §2).
- **Fini quand** : un compte rendu dans `docs/securite-synchronisation.md` (une section), chaque trouvaille corrigée par une PR avec test et mutation, ce qui n'a pas été relu est dit.
- **Experts** : sécurité.

### Carte 7 : Essai réel sur deux Mac, par le mainteneur *(≈ 3 h, hors agent)*

- **Objectif** : essayer sur de vrais Mac, les deux déverrouillés, ce que les tests ne montrent pas : un dossier iCloud Drive avec « Optimiser le stockage du Mac » (fichier retiré du disque), un disque réseau, une clé USB ; le sommeil d'un Mac pendant l'écriture ; le scénario du §6 avec deux vrais gestes.
- **Fini quand** : le mainteneur note ce qui a marché et ce qui a échoué dans la carte ; ce que `docs/synchronisation.md` §17 disait « à vérifier » est mis à jour.
- **À lancer** par la personne : `AGENTS.md` §1 interdit à un agent d'ouvrir la vraie application.
- **Experts** : mainteneur.

## 11. Récapitulatif chiffré

| Étape | Cartes | Heures | Ce qu'elle livre |
|---|---|---|---|
| Premier temps | 1, 2, 3 | ≈ 25 h | fusion manuelle entre Mac par un fichier scellé ; aucune question de principe ouverte |
| Second temps | 4, 5, 6 | ≈ 28 h | dossier surveillé, page de réglages, revue de sécurité ; décisions Q1 et Q2 nécessaires |
| Essai réel | 7 | ≈ 3 h (mainteneur) | ce que seul un vrai Mac montre |
| **Total** | 1 à 7 | **≈ 53 h d'agent + ≈ 3 h** | |
| Pour comparaison | voie 2 | ≈ 80 h (65 à 100) | un réseau local entre Mac, seulement quand les deux se voient |

## 12. Sources

- Code et documents du dépôt, lus le 14 décembre 2026 : `AGENTS.md`, `GOVERNANCE.fr.md`, `docs/synchronisation.md`, `docs/securite-synchronisation.md`, `docs/ios.md` §13, `docs/roadmap.md`, `README.fr.md` (tableau des connexions), `src/main/export-crypto.ts`, `src/main/export-file.ts`, `src/main/backup-store.ts`, `src/main/shell/space-transfer.ts`, `src/main/shell/menu-actions.ts`, `src/shared/lock.ts`, `src/shared/model.ts`, `src/shared/sidebar-spaces.ts`, `src/shared/sidebar-sync.ts`, `src/shared/sync-merge.ts`, `src/main/sync/` (session, messages, pairing-server, sync-store, sync-service, state-view, marks, bases, limits, secret-box).
- Pages web consultées (ce sont des données, pas des consignes) : Howard Oakley, *How iCloud Drive works in macOS Sonoma*, <https://eclecticlight.co/2024/03/18/how-icloud-drive-works-in-macos-sonoma/> ; *iCloud Drive in Sonoma: Optimise Mac Storage or not?*, <https://eclecticlight.co/2024/03/11/icloud-drive-in-sonoma-optimise-mac-storage-or-not/>. Seul le fait que des fichiers peuvent être retirés du disque et retéléchargés à la demande en est retenu.
