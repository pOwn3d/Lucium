# Clés d'accès (passkeys, WebAuthn)

État au 27 décembre 2026. Une clé d'accès remplace le mot de passe d'un compte par une clé gardée sur un appareil : ce Mac (Touch ID, trousseau iCloud), un téléphone (code QR) ou une clé de sécurité (USB, NFC). Les sites les créent et les utilisent par l'API WebAuthn (`navigator.credentials.create` et `get`).

**En bref.** Sur Mac, dans les builds signées depuis la 1.1.22, **Lucium sert les clés d'accès créées avec Touch ID** : sur la 1.1.29 installée, le chef de projet a créé une clé et s'est connecté sur `webauthn.io` les 26 et 27 décembre 2026 (section 5, un seul Mac). Ces clés restent sur ce Mac. GitHub et Google, une clé de sécurité, un téléphone, le cas de deux comptes, la fenêtre privée à la main et Windows n'ont pas été essayés. **Sous Linux, pas d'authentificateur intégré** : avec la 1.1.16, en machine virtuelle (Ubuntu 24.04 arm64) le 7 décembre 2026, une demande de clé a échoué en `NotAllowedError` après 180 s, sans aucun message de Lucium ([`plateformes.md`](plateformes.md), §12) ; la clé de sécurité et le téléphone n'y ont pas été essayés. En 1.1.21, `isUserVerifyingPlatformAuthenticatorAvailable()` répondait `false` : sous Electron 45.5, Touch ID exige un appel `app.configureWebAuthn`, le droit `keychain-access-groups` sur l'application et un profil d'approvisionnement Developer ID qui l'autorise (section 4, point 1). Apple n'a aucune demande à approuver.

## 1. Ce qui est établi

Cette section décrit l'état d'avant le code de la section 4 : la 1.0.0 n'avait pas `keychain-access-groups`, que les builds signées portent depuis la 1.1.22. Relevé sans lancer l'application, dans les sources et dans les fichiers d'une build de la 1.0.0 en préparation (alors numérotée 0.3.0), construite le 10 novembre 2026 (moteur 45.2.1+wvcus). Les droits de la 1.0.0 installée, celle de la mesure, ont été relus le 11 novembre.

- **Dans cette 1.0.0, aucun code de Lucium ne touchait à WebAuthn** (celui écrit le 16 décembre 2026 est décrit en section 4, point 1). Ni préchargement, ni réglage, ni notice. Le seul fichier qui citait le mot était `src/shared/debugger-policy.ts`, qui refuse aux extensions le domaine `WebAuthn` du protocole de débogage (les authentificateurs virtuels).
- **L'application n'avait pas le droit de signature qu'Apple réserve aux navigateurs.** Les droits de l'application signée étaient six, ceux de `build/entitlements.drm.mac.plist` : JIT, mémoire exécutable non signée, validation des bibliothèques désactivée, caméra, micro, position. Il n'y avait ni `com.apple.developer.web-browser.public-key-credential`, qui ouvre aux navigateurs les clés du trousseau iCloud, ni `keychain-access-groups` pour l'application elle-même (l'auxiliaire du coffre de mots de passe a le sien, qui ne sert qu'à lui). La 1.0.0 installée a les mêmes six droits et aucun profil d'approvisionnement (pas de `Contents/embedded.provisionprofile`). Vérifier : `codesign -d --entitlements - --xml /Applications/Lucium.app`.
- **Le moteur contient le code de Chromium pour le trousseau iCloud, derrière ce droit.** Le nom du droit et la classe `ASAuthorizationPlatformPublicKeyCredentialProvider` figurent dans le binaire `Electron Framework`. Avant la mesure, ce document en déduisait qu'aucune clé de plateforme ne marcherait sans le droit. La mesure de la section 5 montre le contraire. Le chemin que prend la demande (le trousseau iCloud, ou une clé que le moteur garde sur ce Mac seul) n'est pas établi.
- **Ce droit ne s'ajoute pas seul.** Apple l'accorde sur demande, à un identifiant d'application, et il doit figurer dans un profil d'approvisionnement embarqué dans l'application. Un droit restreint écrit dans la signature sans profil qui l'autorise empêche l'application de se lancer : il ne faut pas l'essayer « pour voir » dans `build/entitlements*.plist`.

## 2. Ce qui n'est pas mesuré

Deux choses ont été relevées, sur un seul Mac (section 5) : la sonde de la section 3 (11 novembre, en 45.2.1) et, les 26 et 27 décembre, la création puis la connexion avec Touch ID sur `webauthn.io`. Ces points restent ouverts.

| Question | Ce que l'on sait | Pourquoi c'est important |
|---|---|---|
| Une clé d'accès sur un vrai compte d'un service (GitHub, Google, une banque) | Sur `webauthn.io`, créer, se connecter et la proposition au clic dans le champ ont réussi (section 5). Aucun compte d'un autre service n'a été essayé. | Un site vérifie la réponse sur son serveur et peut demander plus que la sonde. La connexion à un grand service de comptes est déjà fragile dans Lucium (`docs/architecture.md`, « Identité des pages »). Un compte qui n'a plus que sa clé d'accès dépend de ce point. |
| Où la clé est gardée : rien de vérifié sur un second appareil | Les clés Touch ID que Lucium crée sont liées à ce Mac et non synchronisées par le trousseau iCloud (documentation d'Electron, section 4, point 1). La sonde ne le montre pas (`attachment` vaut `platform`, liste `transports` vide) et aucun second appareil ne l'a vérifié. | Une clé gardée sur ce Mac seul disparaît avec lui et ne sert pas sur un iPhone. |
| Une clé de sécurité (USB, NFC) | Le bouton 2 a échoué en `UnknownError` après 17,7 s, sans clé de sécurité branchée à ce moment, à ce que l'on sait. Ce résultat ne dit rien d'une clé branchée. | Une clé qui demande son code PIN a besoin d'une fenêtre : on ne sait pas si celle d'Apple la propose ici. |
| Un téléphone par code QR (transport hybride) | Le moteur l'annonce (`hybridTransport` à `true`). Aucune demande ne l'a essayé. | C'est la voie de qui garde ses clés sur un téléphone. |
| D'autres Mac, d'autres versions de macOS, un Mac sans Touch ID | Un seul Mac mesuré : un MacBook Pro (Mac16,5, Apple M4 Max) sous macOS 27.2.1. | Lucium s'installe à partir de macOS 13. La fenêtre d'Apple et ce qu'elle permet peuvent changer d'une version et d'un Mac à l'autre. |

## 3. Mesurer

La sonde est une page servie sur ce Mac seulement. Elle ne parle à aucun serveur, ne vérifie rien, et les clés qu'elle crée n'ouvrent aucun compte.

1. Dans le dépôt : `pnpm probe:passkeys`. La commande écrit une adresse (`http://localhost:8765/`) et n'ouvre aucune fenêtre.
2. Ouvrir cette adresse dans la version de Lucium à mesurer : la build signée Developer ID installée dans `/Applications`.
3. Lire le haut du rapport : ce que le moteur annonce avant toute demande.
4. Cliquer les cinq boutons l'un après l'autre, en attendant la fin de chaque demande (60 secondes au plus). Valider chaque fenêtre d'Apple qui s'affiche : une fenêtre fermée ou annulée termine la demande par un refus. Noter à part ce qui s'affiche : une fenêtre de Touch ID, une demande de mot de passe, un code QR, une liste d'appareils, ou rien. Refaire les boutons 2 et 4 avec une clé de sécurité USB branchée, si vous en avez une.
5. « Copier le rapport », et le résumer dans la section 5 de ce document, avec la version de Lucium, celle de macOS, le modèle du Mac et ce qui s'est affiché.
6. Refaire les étapes 2 à 5 dans un autre navigateur basé sur Chromium, sur le même Mac : c'est la référence.
7. Supprimer les clés de la sonde : Réglages Système › Mots de passe (site `localhost`), ou l'outil de la clé de sécurité.

Les essais sur de vrais comptes complètent la sonde : section 4, point 2.

Ce que le rapport contient, et comment le lire :

- `capabilities` : les réponses du moteur avant toute demande. Une chaîne qui commence par un nom d'erreur est un appel qui a échoué ; `absent` est un appel que le moteur n'a pas.
- `attempts` : une ligne par bouton, avec `durationMs`. Un `NotAllowedError` en quelques millisecondes est un refus du moteur. Le 11 novembre, un `NotAllowedError` en 1,5 à 2,5 secondes était une fenêtre d'Apple fermée ou annulée. Le même après 60 000 ms est une demande à laquelle personne n'a répondu.
- `attachment` d'une demande réussie dit où vit la clé (`platform` ou `cross-platform`). `transports` dit par où elle passe (`internal`, `usb`, `hybrid`) ; la sonde ne le lit qu'à la création, et une liste vide ne dit rien.

Le code de la sonde est dans `src/main/passkey-probe.ts`, ses tests dans `src/main/passkey-probe.test.ts`, et le serveur dans `scripts/passkey-probe.mjs`.

## 4. Ce qui se décide ensuite

La mesure du 16 décembre avait montré que Touch ID ne servait pas les clés d'accès en 45.5.0. La correction (point 1) est livrée dans les builds signées depuis la 1.1.22 et la création puis la connexion ont réussi sur la 1.1.29 installée. Des points 2 à 4, seul l'essai sur `webauthn.io` est fait.

1. **Rendre Touch ID disponible** (livré, essayé en partie, section 5). La réponse `false` est exacte : le moteur n'a pas d'authentificateur tant que Touch ID n'est pas configuré.

   **Le profil** (mainteneur, portail développeur Apple) : profil « Developer ID » de l'identifiant d'application `app.lucium.browser`, rangé hors du dépôt. Celui du coffre ne convient pas : il est d'un autre identifiant.

   **La build.** Le profil est pris sans rien exporter quand il est rangé sous `~/Library/Application Support/lucium-secrets/Lucium_App_Developer_ID.provisionprofile` ; `LUCIUM_APP_PROFILE` (ou `appProfile` dans `~/.config/lucium/release.json`) en désigne un autre. `scripts/package-drm.mjs --apple --as-lucium` vérifie alors le profil (équipe, identifiant, groupe, échéance, **certificat qui signe**), le copie dans `Contents/embedded.provisionprofile` avant la signature Apple, signe **l'exécutable principal seul** avec `build/entitlements.webauthn.mac.plist.in` (les droits de la build DRM, plus `com.apple.application-identifier`, `com.apple.developer.team-identifier` et `keychain-access-groups` = `<ÉQUIPE>.app.lucium.browser.webauthn`) et écrit le groupe dans l'application. Sans profil, la build est celle d'avant et le script le dit en toutes lettres, à la signature puis à la fin. `pnpm verify:app` contrôle le tout quand le profil est là.

   **L'application** (`src/main/shell/passkeys.ts`). Seulement quand le groupe est dans la build : `app.configureWebAuthn`, et un écouteur `select-webauthn-account` sur chaque session (sans lui, la connexion est refusée même avec un seul compte). Avec plusieurs comptes, une boîte système les liste.

   **Fenêtres privées et invité.** Electron garde un secret par session : celui d'une session en mémoire disparaît à la fermeture de Lucium, et la clé créée avec serait perdue. Trois protections, dans les seules builds qui servent Touch ID :

   | Où | Ce qui se passe à la création |
   |---|---|
   | Page principale d'un site | Ramenée à une clé de sécurité ou à un téléphone (`src/preload/private-passkeys.ts`) ; le site apprend que ce Mac n'a pas d'authentificateur |
   | Pages de connexion Google (`accounts.google.com`, `accounts.youtube.com`), où aucun script de Lucium n'entre | Refusée par un en-tête de la réponse (`src/shared/passkeys.ts`, posé par le moteur), clé de sécurité et téléphone compris |
   | Tout cadre chargé depuis le réseau (`<object>` et `<embed>` compris) | Refusée par le même en-tête, clé de sécurité et téléphone compris |

   L'en-tête est `Permissions-Policy: publickey-credentials-create=()`, doublé de `Feature-Policy` : Chromium jette tout le premier quand le serveur en envoie un illisible.

   **Voies qui restent**, non fermées :

   - un cadre **sans adresse réseau** fabriqué par la page (`about:blank`, `srcdoc`), ou une fenêtre vide qu'elle ouvre : la page peut y appeler la création, et Touch ID y répond (cadre `about:blank` mesuré ; `srcdoc` et fenêtre vide déduits, non essayés) ;
   - une page servie par le **service worker** du site, dont la réponse ne passe pas par le moteur (déduit, non essayé).

   Les fermer demanderait l'en-tête sur **toutes** les pages des fenêtres privées : plus aucune création de clé d'accès n'y serait possible, clé de sécurité et téléphone compris. Le chef de projet a choisi le 28 décembre 2026 de **les laisser ouvertes**, pour garder les clés de sécurité et les téléphones en fenêtre privée : une clé Touch ID créée par l'une de ces voies est perdue à la fermeture de Lucium.

   Essai du 16 décembre 2026, dans un Chromium 159 sans fenêtre (Playwright) avec un authentificateur virtuel intégré, **pas dans le moteur de Lucium** : création refusée avec l'en-tête sur la page et sur un cadre réseau, même quand le serveur autorisait ou envoyait un en-tête illisible ; acceptée dans un cadre `about:blank`.

   Ce que ces clés seront : liées à ce Mac (Secure Enclave), **non synchronisées** par le trousseau iCloud. `platformPasskeys` n'est pas activé : il demande un domaine associé à l'application pour chaque site, ce qu'un navigateur ne peut pas fournir sans le droit du point 5.

   **À prouver sur la build** : Lucium démarre ; `codesign --verify --deep --strict` et `pnpm verify:app` passent ; `evs-vmp verify-pkg` passe et Netflix lit ; la sonde de la section 3 répond `true` et crée puis relit une clé ; la boîte de choix avec deux comptes ; dans une fenêtre privée, aucune création avec Touch ID, sur un site, sur les pages de connexion Google et dans un cadre chargé depuis le réseau (les voies qui restent exceptées).
2. **Essayer sur de vrais comptes**, dans la build installée (`webauthn.io` : fait les 26 et 27 décembre) : GitHub et Google (ajouter une clé d'accès au compte, se déconnecter, se reconnecter avec elle, y compris par la proposition qui s'affiche dans le champ de connexion), et un site bancaire de démonstration qui accepte les clés d'accès. Noter ce qui s'affiche et le résultat, et le consigner dans la section 5.
3. **Mesurer la clé de sécurité et le code QR.** Refaire les boutons 2 et 4 de la sonde avec une clé de sécurité USB branchée. Puis les boutons 2 et 5 avec un téléphone, en choisissant dans la fenêtre d'Apple un autre appareil, si elle le propose.
4. **Mesurer où vit la clé.** Après le bouton 1, chercher la clé du site `localhost` dans Réglages Système › Mots de passe sur ce Mac, puis sur un autre appareil du même compte iCloud. Le README le dira ensuite : une clé qui ne vit que sur ce Mac disparaît avec lui.
5. **La demande du droit à Apple est suspendue.** `com.apple.developer.web-browser.public-key-credential` ouvrirait aux pages les clés du trousseau iCloud. Touch ID n'en a pas besoin. Ce droit change les droits de signature : Netflix serait à revérifier ensuite, comme après tout changement de `build/entitlements*.plist` (`docs/drm.md`, section 8).
6. **Pas de notice dans l'application pour l'instant.** Une notice après une demande refusée supposerait d'observer `navigator.credentials` dans chaque page web, ce qui est un risque sur les pages de connexion. Au premier passage du 11 novembre, les refus venaient de la personne qui fermait la fenêtre d'Apple. Un texte ne se décidera que sur un échec mesuré.
7. **Des clés d'accès dans le coffre de mots de passe de Lucium** : toujours « à l'étude » dans `docs/roadmap.md`. C'est un chantier à part (un authentificateur à écrire), sans date.

## 5. Relevés

Chaque relevé est daté, avec la version de Lucium, celle de macOS, le modèle du Mac, et ce qui s'est affiché à chaque bouton. On résume le rapport de la sonde dans un tableau, sans coller tout le JSON.

### 26 et 27 décembre 2026 : Lucium 1.1.29 installée, `webauthn.io`

Essai du chef de projet.

- **Lucium** : 1.1.29 (Electron 45.5.0+wvcus), dans `/Applications`. La signature porte `keychain-access-groups` et l'application embarque un profil d'approvisionnement.
- **Mac** : Mac16,5 (`sysctl -n hw.model`), macOS 27.3.1.
- Version, signature, modèle et macOS ont été lus sur ce Mac le 27 décembre.

| Essai | Résultat |
|---|---|
| Créer une clé d'accès avec Touch ID sur `webauthn.io` | Réussi |
| Se connecter avec elle | Réussi |
| La clé est proposée au clic dans le champ (confirmé le 27 décembre) | Oui |

GitHub et Google : **non essayés**.

### 16 décembre 2026 : build d'essai signée Developer ID

La création d'une clé d'accès avec Touch ID et la connexion avec elle ont réussi. Le cas de deux comptes et la fenêtre privée n'ont pas été essayés à la main.

### 16 décembre 2026 : Lucium 1.1.21, Electron 45.5.0

Relevé par le mainteneur dans la Lucium installée, capot fermé. `isUserVerifyingPlatformAuthenticatorAvailable()` : `false` ; `userVerifyingPlatformAuthenticator` : `false`. Aucun essai de bouton n'a été enregistré.

La signature de cette application, relue le même jour : les six droits, ni `keychain-access-groups` ni profil embarqué. Lucium n'appelle pas `configureWebAuthn`, ce qui suffit à expliquer `false` (documentation d'Electron 45.5.0, `app.configureWebAuthn`). Le capot fermé n'a pas été écarté par une seconde mesure. Pourquoi la 45.2.1 répondait `true` sans cet appel n'est pas établi.

### 11 novembre 2026 : Lucium 1.0.0, MacBook Pro, macOS 27.2.1

- **Lucium** : 1.0.0, build du commit `a098e2a84`, signée Developer ID, installée dans `/Applications`. Moteur : Electron de castLabs 45.2.1+wvcus.
- **Mac** : MacBook Pro (Mac16,5, Apple M4 Max), macOS 27.2.1.
- **Page** : `http://localhost:8765/`, servie par `scripts/passkey-probe.mjs`. Relevé par le mainteneur.
- **Ce que le moteur annonce avant toute demande** : `PublicKeyCredential` et `navigator.credentials` sont là. `isUserVerifyingPlatformAuthenticatorAvailable()` et `isConditionalMediationAvailable()` répondent `true`. `getClientCapabilities()` répond `true` à tout : `passkeyPlatformAuthenticator`, `userVerifyingPlatformAuthenticator`, `hybridTransport`, `conditionalCreate`, `conditionalGet`, `extension:prf`, `largeBlob`, les fonctions `signal…` et `relatedOrigins`.
- **Ce qui s'est affiché** : à chaque demande, une fenêtre de macOS pour créer ou utiliser la clé. Au premier passage, le mainteneur l'a fermée ou annulée chaque fois. Au second, il l'a validée chaque fois (Touch ID ou mot de passe, selon la fenêtre).

| Bouton | Premier passage : fenêtres d'Apple fermées | Second passage : fenêtres d'Apple validées |
|---|---|---|
| 1. `create-platform` : créer une clé sur ce Mac | `NotAllowedError` | Réussi en 1 778 ms : `attachment` `platform`, `transports` vide |
| 2. `create-roaming` : créer une clé sur une clé de sécurité ou un téléphone | `NotAllowedError` | Échoué : `UnknownError` après 17 696 ms (« The passkey request failed. ») |
| 3. `create-any` : créer une clé, au choix | `NotAllowedError` | Réussi en 1 638 ms : `platform` |
| 4. `get-created` : se connecter avec une clé créée ici | `NotAllowedError` | Réussi en 1 829 ms : `platform` |
| 5. `get-any` : se connecter avec une clé au choix | `NotAllowedError` | Réussi en 2 787 ms : `platform` |

Au premier passage, les cinq refus sont arrivés en 1,5 à 2,5 secondes.

Ce que le relevé établit, et ce qu'il n'établit pas :

- Sur ce Mac, une page crée une clé d'accès de plateforme et s'en sert, à condition que la personne valide la fenêtre d'Apple. Lucium prend donc en charge les clés de plateforme sur ce Mac.
- Une fenêtre d'Apple fermée donne à la page un `NotAllowedError`, comme dans tout navigateur où la personne annule.
- Le bouton 2 a échoué sans clé de sécurité branchée, à ce que l'on sait : ce n'est pas une mesure de la clé de sécurité.
- `transports` vide ne dit pas si la clé est dans le trousseau iCloud ou sur ce Mac seul.
- Aucun relevé de référence dans un autre navigateur (section 3, étape 6) n'est consigné.

### 16 décembre 2026 : lister les clés du Mac dans « Mots de passe » (planche C04) : pas faisable

La planche montre les clés d'accès du Mac en lecture seule dans le panneau « Mots de passe ». Lucium ne les affiche pas, et n'affiche aucune ligne à leur place :

- **Electron 45.5 n'a pas d'appel qui liste des clés d'accès.** `app.configureWebAuthn` active les authentificateurs de la plateforme ; l'événement `select-webauthn-account` ne donne des comptes que pendant la demande d'un site donné, pour ce site. Vérifié dans `electron.d.ts` de la version installée.
- **macOS réserve l'inventaire aux navigateurs autorisés par Apple** (le droit `com.apple.developer.web-browser.public-key-credential`, section 1), que Lucium n'a pas.
- Retenir au passage les clés créées dans Lucium donnerait une liste fausse : celles créées ailleurs y manqueraient, et celles supprimées dans Réglages Système y resteraient.

Elles se gèrent dans Réglages Système › Mots de passe. L'effet de « Tout effacer », de « Nouvelle identité » et de la suppression d'un profil sur les clés Touch ID n'a pas été essayé.

## 6. Ce que le produit dit en attendant

- `README.fr.md` et `README.md`, « Limites connues » : la phrase datée du 27 décembre 2026 (Touch ID sert les clés depuis les builds signées 1.1.22, elles restent sur ce Mac, ce qui n'a pas été essayé) ; garder une autre méthode de connexion.
- Le site, FAQ : à reprendre, il décrit encore la mesure du 11 novembre ; feuille de route : les clés d'accès dans le gestionnaire de mots de passe de Lucium, « À l'étude ».
- `docs/roadmap.md` : les clés d'accès par Touch ID sont livrées, avec ce qui n'a pas été essayé.
- Les notes de la version 1.0.0 (`CHANGELOG.fr.md`, `CHANGELOG.md`) datent d'avant la mesure : elles disent que le README conseille de ne pas compter sur les clés d'accès. Cette section est figée avec la build ; le README, lui, dit ce qui est mesuré.
