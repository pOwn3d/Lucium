# Étude : les extensions, ce qui manque face à Chrome

Mesures du 11 décembre 2026. Lucium au commit `bc0f917c` (Electron 45.5.0, Chromium 156.0.8078.109, `electron-chrome-extensions` 4.10.0), dans une VM macOS sans écran. Référence : Chrome for Testing 156.0.8078.80, en mode headless. Aucun compte n'a été utilisé.

La PR #406 (réglages `privacy` et `proxy`) a été fusionnée après elles : elle n'est **pas** dans ces mesures. Le défaut d'AdBlock ci-dessous reste dans le code après cette fusion (même ligne).

## En bref

1. **AdBlock et Adblock Plus ne démarrent pas du tout** (65 et 40 millions d'utilisateurs d'après le Store). La cause est dans Lucium et tient en une ligne.
2. **`chrome.userScripts` n'existe pas** : Tampermonkey (12 millions) ne peut exécuter aucun script.
3. **Une extension MV3 ne peut pas répondre à une demande d'identifiants** (`webRequestAuthProvider`) : 7 des 21 extensions essayées le demandent.
4. Sur les membres que Chrome 156 donne à une extension MV3 qui demande tout, **329 se comportent sans écart observé, 223 sont absents, 24 sont des coquilles vides, 12 restent muets, 9 répondent du vide et 5 échouent**. « Sans écart observé » n'est pas « vérifié » : toutes les méthodes présentes n'ont pas été appelées.
5. **Les scripts de contenu ne sont pas à parité** : en MV3, `chrome.extension` y est absent en entier (dont `extension.inIncognitoContext` et `extension.ViewType`), en plus de `chrome.csi` et `chrome.loadTimes`, qui ne sont pas des API d'extension. En MV2, `chrome.extension` est là, sans `ViewType`. C'est un relevé de la surface : les membres présents n'y ont pas été appelés.

## Méthode et limites

- **Sonde** (`scripts/extension-audit/`) : une extension qui demande toutes les permissions, relève chaque membre de `chrome.*`, fait plus de 200 appels (3 s pour répondre) et écoute une cinquantaine d'événements qu'elle provoque. La même tourne dans les deux moteurs : l'écart est la différence des deux rapports.
- La liste de référence est ce que **Chrome 156 expose réellement** sur macOS, complétée par `_permission_features.json` de Chromium au tag `156.0.8078.109`. `processes` et `dns`, réservés au canal de développement, sont écartés.
- **Pas de référence MV2** : la sonde MV2 n'a produit aucun rapport dans Chrome 156. Le tableau MV2 compare Lucium à la surface MV3 de Chrome, moins ce qui est propre à MV3.
- **`chrome.userScripts`** n'apparaît pas dans la référence : Chrome ne le donne qu'après un interrupteur activé par la personne. Son absence dans Lucium est mesurée à part.
- **Échantillon** : chaque extension est chargée seule, depuis un dossier (pas par l'installation du Store). La sonde ouvre une page avec un formulaire, puis la fenêtre de l'extension et ses options **dans un onglet** (pas en cliquant sur l'icône). Remplir, bloquer, traduire, se connecter : **rien de cela n'a été essayé**.

## L'échantillon

Utilisateurs : nombre arrondi lu dans les données de la page du Store (non recoupé avec l'affichage ; « ? » quand il n'a pas été lu).

| Extension | Utilisateurs | Dans Lucium | Écart avec Chrome |
|---|---|---|---|
| AdBlock 6.57.0 | 65 M | **ne démarre pas** | Chrome démarre. Cause ci-dessous. |
| Adblock Plus 4.55.0 | 40 M | **ne démarre pas** | idem |
| Grammarly 14.1355.0 | 40 M | fenêtre affichée | exception au démarrage : `Cannot read properties of null (reading 'focused')` |
| Google Traduction 2.0.18 | 39 M | fenêtre et options affichées | aucun (même erreur dans Chrome) |
| uBlock Origin Lite 2026.1210 | 23 M | démarre, fenêtre et options affichées | une passe sur trois, il n'avait pas démarré après 8 s (non expliqué) ; `userScripts` absent |
| AdGuard 5.6.2 | 17 M | fenêtre et options affichées | `userScripts` absent (règles à scripts) |
| NordVPN 6.5.0 | 16 M | écran de consentement | connexion VPN non essayée ; `proxy.settings` répond vide, on en déduit qu'elle ne peut pas aboutir. Pas de référence Chrome (sonde impossible à piloter) |
| Tampermonkey 5.5.1 | 12 M | **inutilisable** | demande « Allow User Scripts », qui n'existe pas dans Lucium |
| 1Password 8.12.48 | 7 M | fenêtre vide (vide aussi dans Chrome headless) | exception propre à Lucium : `Cannot read properties of null (reading 'id')` |
| Dark Reader 4.9.135 | 7 M | fenêtre affichée | aucun observé (« Loading » dans les deux, ouverte en onglet) |
| React Developer Tools 8.0.0 | 5 M | fenêtre affichée | aucun observé ; **panneau des outils de développement non essayé** |
| DeepL 1.110.0 | 4 M | fenêtre et options affichées | `Cannot find menu item with id dlParent` (menu contextuel ; non vue dans Chrome, où la sonde a pu la manquer) ; `chrome.tts` absent |
| Wappalyzer 6.12.9 | 3 M | fenêtre et options affichées | aucun observé ; détection non essayée |
| Proton VPN 1.3.16 | 2 M | fenêtre affichée | connexion VPN non essayée ; même déduction (`proxy.settings` vide) |
| Momentum 2.28.3 | 2 M | démarre | le nouvel onglet n'est pas remplacé (`chrome_url_overrides` n'est pas lu) |
| Dashlane 6.2650.1 | 1 M | fenêtre affichée | aucun propre à Lucium (mêmes erreurs de compte absent dans Chrome) |
| Surfshark 5.6.0 | 1 M | écran de connexion | traité par la PR #406 ; connexion VPN non essayée, même déduction (`proxy.settings` vide) |
| Bitwarden 2026.11.1 | ? | écran d'accueil | exception `Could not establish connection. Receiving end does not exist.` ; sans référence Chrome (sonde impossible à piloter), on ne sait pas si elle est propre à Lucium |
| LastPass 4.159.0 | ? | fenêtre et options affichées | exception propre à Lucium : `Cannot destructure property 'id' of 'a' as it is undefined` |
| Loom 5.5.219 | ? | démarre, ouvre ses pages | `desktopCapture` absent : pas d'enregistrement d'écran ; fenêtre non lue (ni ici ni dans Chrome) |
| MetaMask 13.61.0 | ? | démarre, ouvre son accueil | fenêtre non lue : l'extension verrouille `chrome` contre la sonde, ici comme dans Chrome |

### Pourquoi AdBlock et Adblock Plus ne démarrent pas

Leur worker s'arrête sur `Uncaught TypeError: Cannot set property browser of #<ServiceWorkerGlobalScope> which has only a getter`, puis `Service worker registration failed. Status code: 15`.

`src/preload/extension-shims.ts` (ligne 78) redéfinit le nom `browser` avec un `get` seul. Une extension qui écrit `self.browser = …` tombe. **Preuve** : sur une copie jetable de l'application construite, avec un `set` ajouté à cette définition, les deux démarrent et affichent la même fenêtre que dans Chrome (175 et 170 éléments). Le dépôt n'est pas modifié. Une définition de `browser` sans `set` est déjà dans le préchargement des étiquettes `v1.1.1` à `v1.1.18` : les versions publiées sont **probablement** touchées (aucune n'a été essayée). Windows et Linux partagent ce préchargement ; ils n'ont pas été essayés.

## Inventaire des permissions du manifeste

Electron lui-même ne connaît pas 35 des permissions demandées par la sonde (`Permission '…' is unknown` au chargement) ; quand l'API existe quand même, c'est Lucium ou `electron-chrome-extensions` qui la fournit.

| État | Permissions |
|---|---|
| **Sans écart observé** | `alarms`, `contextMenus`, `declarativeNetRequest`, `declarativeNetRequestFeedback`, `declarativeNetRequestWithHostAccess`, `idle`, `offscreen`, `power`, `scripting`, `storage`, `system.cpu`, `system.memory`, `system.storage` |
| **Partielles** | `activeTab`, `bookmarks` et `history` (lecture seule, événements muets), `browsingData` (par site nommé seulement), `cookies` (sans `getPartitionKey`), `debugger` (onglets seulement), `downloads` (`downloads.shelf` sans effet : `setShelfEnabled` absent), `identity` (flux web seulement), `management` (`setEnabled` répond sans rien faire), `notifications`, `sessions`, `sidePanel` (sans `close` ni `getLayout`), `tabCapture` (son seulement, interrupteur), `tabGroups`, `tabs`, `webNavigation`, `webRequest` |
| **Factices ou vides** | `privacy`, `proxy`, `system.display` (`getInfo` vide), `topSites` (liste vide sur un profil neuf, pleine dans Chrome) |
| **Absentes** | `contentSettings`, `declarativeContent`, `desktopCapture`, `fontSettings`, `gcm`, `identity.email`, `pageCapture`, `readingList`, `search`, `tts`, `ttsEngine`, `userScripts`, `webAuthenticationProxy` |
| **Non appliquées en MV3** | `webRequestAuthProvider` (voir plus bas) |
| **Appliquée en MV2 seulement** | `webRequestBlocking` (comme Chrome) |
| **Non mesurées** | `background`, `clipboardRead`, `clipboardWrite`, `devtools`, `downloads.open`, `downloads.ui`, `favicon`, `geolocation`, `nativeMessaging`, `printerProvider`, `publicSuffix`, `unlimitedStorage` |
| **Hors sujet ici** | `accessibilityFeatures.*`, `enterprise.*`, `experimental*`, `plugin` |

### Clés du manifeste

| Clé | État |
|---|---|
| `content_scripts`, `background`, `action`, `options_page`, `declarative_net_request`, `side_panel`, `externally_connectable`, `commands` | prises en charge (les règles réseau dont l'expression régulière est risquée sont écartées : 3 règles d'AdBlock et d'Adblock Plus) |
| `omnibox` | partielle (`sendSuggestions` absent) |
| `chrome_url_overrides` | **non lue** (nouvel onglet) |
| `tts_engine` | sans effet (`ttsEngine` absent) |
| `oauth2` | sans effet (`identity.getAuthToken` absent) |
| `devtools_page`, `web_accessible_resources`, `sandbox`, `chrome_settings_overrides`, `storage.managed_schema` | non mesurées |

## Écarts de comportement (l'API est là mais ne fait pas pareil)

| API | Chrome | Lucium |
|---|---|---|
| `webRequest.onAuthRequired` avec réponse (`asyncBlocking`), requête de l'extension | identifiants donnés, HTTP 200 | HTTP 401, en MV3 comme en MV2. En MV3, la console dit que la réponse n'est pas appliquée |
| `tabs.duplicate` | rouvre l'onglet | **erreur** `… create is not a function` (`extension-shims.ts`, vers la ligne 555), contrairement à ce que dit `extensions-compatibilite.md` |
| `webNavigation.getFrame` / `getAllFrames` | `documentId` réel | `documentId: "not-implemented"` |
| `tabs.get` | `lastAccessed`, `splitViewId` | champs absents |
| `action.getBadgeText`, `getBadgeBackgroundColor` | valeurs | `undefined` |
| `action.isEnabled` | `true` par défaut | `false` |
| `action.getPopup` | adresse complète | chemin relatif |
| `notifications.getAll` / `update` / `clear` | objet / booléen | tableau / rien |
| `sidePanel.open` sans geste | refusé | accepté |
| `management.setEnabled` (identifiant inconnu) | erreur | réussite apparente |
| `tabs.goBack` sans page précédente | erreur | réussite apparente |
| `tabs.executeScript` (MV2) | résultat du script | rien (référence : la documentation, pas de Chrome MV2) |
| Document hors écran | `chrome.runtime` seulement | toute la surface (plus large que Chrome) |
| `chrome.extension` dans un script de contenu (MV3) | présent (`inIncognitoContext`, `ViewType`) | absent : lire `chrome.extension.inIncognitoContext` lève une erreur |

Événements que Chrome a émis et pas Lucium : `tabs.onHighlighted`, `onMoved`, `onZoomChange`, `windows.onBoundsChanged`, `webNavigation.onErrorOccurred`, `onReferenceFragmentUpdated`, `tabGroups.onUpdated`, `history.onVisited`, `onVisitRemoved`, `bookmarks.onCreated`, `sessions.onChanged`. En MV2 en plus : `downloads.onCreated`, `onChanged`, `tabGroups.onCreated`, `runtime.onInstalled`.

`windows.onFocusChanged` est **instable** : émis à la première passe de Lucium (330 membres sans écart observé, 11 muets) et en MV2, muet en MV3 à la seconde, celle de l'annexe (329 et 12).

## Priorités

Coût : estimation en jours de travail d'agent, non mesurée. Risque : ce que le correctif ouvre à une extension malveillante.

| # | Chantier | Qui est touché | Coût | Risque de sécurité |
|---|---|---|---|---|
| P0 | `browser` accepte d'être réécrit | AdBlock, Adblock Plus (≈ 105 M), et toute extension qui fait de même | < 0,5 j | nul : ne touche que le monde de l'extension |
| P1 | Réponse aux demandes d'identifiants en MV3 (`onAuthRequired`) | gestionnaires de mots de passe et VPN : 7 sur 21 | 2 à 3 j | moyen : l'extension fournit des identifiants à un serveur ; à limiter à cette permission, à l'accès à l'hôte et au profil, comme le chemin MV2 existant |
| P1 | Les réponses fausses : `tabs.duplicate`, `documentId`, `chrome.extension` des scripts de contenu, `action.*`, `notifications.*`, `management.setEnabled`, `sidePanel.open` sans geste | diffus ; extensions qui enchaînent sur la réponse | 2 à 3 j | faible (le geste exigé pour `sidePanel.open` en retire un) |
| P1 | Les événements muets (`webNavigation`, `tabs`, `windows`) | Adblock Plus, AdGuard, Bitwarden, Dashlane en écrivent dans leur code ; avec `windows.onFocusChanged` (instable), aussi 1Password, LastPass, DeepL et Loom | 2 j | faible, aux droits d'hôte près |
| P1 | Les exceptions de démarrage de LastPass, 1Password, Grammarly et le menu de DeepL | 51 M | 1 à 2 j de diagnostic d'abord | inconnu avant diagnostic |
| P2 | `chrome.userScripts`, derrière un interrupteur par extension, éteint | Tampermonkey (inutilisable), AdGuard, uBlock Origin Lite (≈ 52 M) | 1 j de faisabilité, puis 5 à 8 j | **élevé** : du code arbitraire dans les pages |
| P2 | `privacy` et `proxy` | VPN, gestionnaires de mots de passe | réponses : PR #406, non remesurées ; proxy réel : 6 à 8 j (estimation d'une étude séparée) | élevé pour le proxy : tout le trafic du profil |
| P3 | Petites API absentes : `fontSettings.getFontList`, `search.query`, `tts`, `cookies.getPartitionKey`, `readingList` | Dark Reader, Momentum, DeepL | 0,5 à 1 j chacune | faible ; `search.query` envoie une recherche (à garder visible) |
| P3 | `chrome_url_overrides` (nouvel onglet) | Momentum et les pages d'accueil | 2 à 3 j | moyen : détournement du nouvel onglet, accord à demander |
| P4 | `desktopCapture` | Loom et les enregistreurs | à étudier | élevé : voir l'écran |
| P4 | `contentSettings`, `declarativeContent`, `pageCapture` | non vus comme bloquants dans l'échantillon | 2 à 4 j chacune | moyen à élevé (`contentSettings` change les réglages des sites) |

## Ce qui est impossible, ou hors de portée, dans Electron

- **Services de Google** : `identity.getAuthToken`, `getProfileUserInfo`, `getAccounts`, `gcm`, `instanceID`. Ils demandent le compte et les serveurs du navigateur de Google. La voie ouverte reste `identity.launchWebAuthFlow`.
- **Synchronisation** de `storage.sync` entre appareils : exclue par les principes du projet (pas de compte, pas de serveur).
- **Activer une API que Chromium définit et qu'Electron n'embarque pas** : impossible sans modifier le moteur. Lucium peut seulement la réécrire (préchargement et IPC), méthode par méthode. Vaut pour la plupart des lignes « absentes ».
- **`webRequest` et `declarativeNetRequest` natifs** tant que Lucium surveille la session (garde des fichiers, bloqueur) : Lucium les applique lui-même (`extensions-compatibilite.md`).
- **Permissions facultatives vues par Chromium** : Electron n'a pas d'API pour accorder une permission à une extension chargée.
- **`chrome.userScripts` natif** : absent d'Electron. Une réécriture par Lucium est **à prouver par un essai** (injection au début du document, monde isolé, politique de contenu) avant de la promettre.

## Cartes proposées

1. **P0** : « AdBlock et Adblock Plus ne démarrent pas : `browser` en lecture seule » (test dans `src/preload/extension-shims-compat.test.ts`, contrôle moteur avec une sonde qui écrit `self.browser`).
2. « Extensions MV3 : répondre aux demandes d'identifiants ».
3. « Extensions : corriger les réponses fausses (`tabs.duplicate`, `action.*`, `documentId`, `notifications`) ».
4. « Extensions : émettre les événements muets ».
5. « Diagnostiquer les exceptions de LastPass, 1Password, Grammarly et DeepL ».
6. « Faisabilité de `chrome.userScripts` », puis décision du mainteneur.
7. « Contrôle hebdomadaire des extensions les plus installées : démarrent-elles ? » (`sample.mjs` dans le passage moteur). Le défaut P0 aurait été vu.

## Rejouer

```sh
# Référence : Chrome for Testing de la même version majeure, headless
node scripts/extension-audit/run.mjs --engine=chrome --chrome=<binaire> --out=chrome.json
# Lucium : ouvre des fenêtres, donc dans une VM (ou avec l'accord de la personne), après `electron-vite build`
node scripts/extension-audit/run.mjs --engine=lucium --out=lucium.json
node scripts/extension-audit/compare.mjs chrome.json lucium.json --out=inventaire.md

# Échantillon : téléchargé dans un dossier neuf hors du dépôt, jamais copié dedans
node scripts/extension-audit/fetch.mjs --into=<dossier vide>
node scripts/extension-audit/sample.mjs --engine=chrome --chrome=<binaire> --from=<dossier> --out=echantillon-chrome.json
node scripts/extension-audit/sample.mjs --engine=lucium --from=<dossier> --out=echantillon-lucium.json
node scripts/extension-audit/usage.mjs chrome.json lucium.json --from=<dossier> --out=usage.json
```

Les grandes extensions mettent du temps à démarrer : `--settle=30000` avant de conclure qu'une extension ne démarre pas.

## Annexe : inventaire par espace de noms

« présent » compte les membres sans écart observé. « factice » : corps vide. « muet » : ni réponse ni événement. « répond vide » : rien là où Chrome donne une valeur.

### MV3

| Espace de noms | présent | absent | factice | muet | répond vide | en erreur |
|---|---|---|---|---|---|---|
| `action` | 15 | 1 : onUserSettingsChanged |  |  | 2 : getBadgeBackgroundColor, getBadgeText |  |
| `alarms` | 6 |  |  |  |  |  |
| `bookmarks` | 16 |  |  | 1 : onCreated |  | 1 : create |
| `browsingData` | 8 | 7 : removeAppcache, removeDownloads, removeFileSystems, removeFormData, removePasswords, removePluginData, removeWebSQL |  |  |  | 1 : removeCache |
| `clipboard` | 2 |  |  |  |  |  |
| `commands` | 2 |  |  |  |  |  |
| `contentSettings` | 0 | 64 : autoVerify.clear, autoVerify.get, autoVerify.getResourceIdentifiers, autoVerify.set, automaticDownloads.clear, automaticDownloads.get, automaticDownloads.getResourceIdentifiers, automaticDownloads.set, camera.clear, camera.get, camera.getResourceIdentifiers, camera.set, clipboard.clear, clipboard.get, clipboard.getResourceIdentifiers, clipboard.set, cookies.clear, cookies.get, cookies.getResourceIdentifiers, cookies.set, fullscreen.clear, fullscreen.get, fullscreen.getResourceIdentifiers, fullscreen.set, images.clear, images.get, images.getResourceIdentifiers, images.set, javascript.clear, javascript.get, javascript.getResourceIdentifiers, javascript.set, location.clear, location.get, location.getResourceIdentifiers, location.set, microphone.clear, microphone.get, microphone.getResourceIdentifiers, microphone.set, mouselock.clear, mouselock.get, mouselock.getResourceIdentifiers, mouselock.set, notifications.clear, notifications.get, notifications.getResourceIdentifiers, notifications.set, plugins.clear, plugins.get, plugins.getResourceIdentifiers, plugins.set, popups.clear, popups.get, popups.getResourceIdentifiers, popups.set, sound.clear, sound.get, sound.getResourceIdentifiers, sound.set, unsandboxedPlugins.clear, unsandboxedPlugins.get, unsandboxedPlugins.getResourceIdentifiers, unsandboxedPlugins.set |  |  |  |  |
| `contextMenus` | 5 |  |  |  |  |  |
| `cookies` | 6 | 1 : getPartitionKey |  |  |  |  |
| `debugger` | 6 |  |  |  |  |  |
| `declarativeContent` | 0 | 8 : PageStateMatcher, RequestContentScript, SetIcon, ShowAction, ShowPageAction, onPageChanged.addRules, onPageChanged.getRules, onPageChanged.removeRules |  |  |  |  |
| `declarativeNetRequest` | 14 |  |  |  |  |  |
| `desktopCapture` | 0 | 2 : cancelChooseDesktopMedia, chooseDesktopMedia |  |  |  |  |
| `dom` | 1 |  |  |  |  |  |
| `downloads` | 17 | 1 : setShelfEnabled |  |  |  |  |
| `extension` | 2 | 1 : setUpdateUrlData |  |  |  |  |
| `fontSettings` | 0 | 17 : clearDefaultFixedFontSize, clearDefaultFontSize, clearFont, clearMinimumFontSize, getDefaultFixedFontSize, getDefaultFontSize, getFont, getFontList, getMinimumFontSize, onDefaultFixedFontSizeChanged, onDefaultFontSizeChanged, onFontChanged, onMinimumFontSizeChanged, setDefaultFixedFontSize, setDefaultFontSize, setFont, setMinimumFontSize |  |  |  |  |
| `gcm` | 0 | 6 : onMessage, onMessagesDeleted, onSendError, register, send, unregister |  |  |  |  |
| `history` | 4 |  |  | 2 : onVisitRemoved, onVisited |  | 2 : addUrl, deleteUrl |
| `i18n` | 4 |  |  |  |  |  |
| `identity` | 2 | 6 : clearAllCachedAuthTokens, getAccounts, getAuthToken, getProfileUserInfo, onSignInChanged, removeCachedAuthToken |  |  |  |  |
| `idle` | 3 |  |  |  |  |  |
| `instanceID` | 0 | 6 : deleteID, deleteToken, getCreationTime, getID, getToken, onTokenRefresh |  |  |  |  |
| `management` | 16 |  |  |  |  |  |
| `notifications` | 8 |  |  |  | 2 : clear, update |  |
| `offscreen` | 3 |  |  |  |  |  |
| `omnibox` | 6 | 2 : onActionExecuted, sendSuggestions |  |  |  |  |
| `pageCapture` | 0 | 1 : saveAsMHTML |  |  |  |  |
| `permissions` | 8 |  |  |  |  |  |
| `power` | 2 |  |  |  |  |  |
| `printerProvider` | 4 |  |  |  |  |  |
| `privacy` | 0 | 56 : services.alternateErrorPagesEnabled.clear, services.alternateErrorPagesEnabled.get, services.alternateErrorPagesEnabled.onChange, services.alternateErrorPagesEnabled.set, services.autofillEnabled.clear, services.autofillEnabled.get, services.autofillEnabled.onChange, services.autofillEnabled.set, services.autofillSettings.clear, services.autofillSettings.get, services.autofillSettings.onChange, services.autofillSettings.set, services.safeBrowsingEnabled.clear, services.safeBrowsingEnabled.get, services.safeBrowsingEnabled.onChange, services.safeBrowsingEnabled.set, services.safeBrowsingExtendedReportingEnabled.clear, services.safeBrowsingExtendedReportingEnabled.get, services.safeBrowsingExtendedReportingEnabled.onChange, services.safeBrowsingExtendedReportingEnabled.set, services.searchSuggestEnabled.clear, services.searchSuggestEnabled.get, services.searchSuggestEnabled.onChange, services.searchSuggestEnabled.set, services.spellingServiceEnabled.clear, services.spellingServiceEnabled.get, services.spellingServiceEnabled.onChange, services.spellingServiceEnabled.set, services.translationServiceEnabled.clear, services.translationServiceEnabled.get, services.translationServiceEnabled.onChange, services.translationServiceEnabled.set, websites.adMeasurementEnabled.clear, websites.adMeasurementEnabled.get, websites.adMeasurementEnabled.onChange, websites.adMeasurementEnabled.set, websites.doNotTrackEnabled.clear, websites.doNotTrackEnabled.get, websites.doNotTrackEnabled.onChange, websites.doNotTrackEnabled.set, websites.fledgeEnabled.clear, websites.fledgeEnabled.get, websites.fledgeEnabled.onChange, websites.fledgeEnabled.set, websites.referrersEnabled.clear, websites.referrersEnabled.get, websites.referrersEnabled.onChange, websites.referrersEnabled.set, websites.thirdPartyCookiesAllowed.clear, websites.thirdPartyCookiesAllowed.get, websites.thirdPartyCookiesAllowed.onChange, websites.thirdPartyCookiesAllowed.set, websites.topicsEnabled.clear, websites.topicsEnabled.get, websites.topicsEnabled.onChange, websites.topicsEnabled.set | 24 : network.networkPredictionEnabled.clear, network.networkPredictionEnabled.get, network.networkPredictionEnabled.onChange, network.networkPredictionEnabled.set, network.webRTCIPHandlingPolicy.clear, network.webRTCIPHandlingPolicy.get, network.webRTCIPHandlingPolicy.onChange, network.webRTCIPHandlingPolicy.set, services.autofillAddressEnabled.clear, services.autofillAddressEnabled.get, services.autofillAddressEnabled.onChange, services.autofillAddressEnabled.set, services.autofillCreditCardEnabled.clear, services.autofillCreditCardEnabled.get, services.autofillCreditCardEnabled.onChange, services.autofillCreditCardEnabled.set, services.passwordSavingEnabled.clear, services.passwordSavingEnabled.get, services.passwordSavingEnabled.onChange, services.passwordSavingEnabled.set, websites.hyperlinkAuditingEnabled.clear, websites.hyperlinkAuditingEnabled.get, websites.hyperlinkAuditingEnabled.onChange, websites.hyperlinkAuditingEnabled.set |  |  |  |
| `proxy` | 2 |  |  |  | 3 : settings.clear, settings.get, settings.set |  |
| `readingList` | 0 | 7 : addEntry, onEntryAdded, onEntryRemoved, onEntryUpdated, query, removeEntry, updateEntry |  |  |  |  |
| `runtime` | 29 |  |  |  | 1 : requestUpdateCheck |  |
| `scripting` | 7 |  |  |  |  |  |
| `search` | 0 | 1 : query |  |  |  |  |
| `sessions` | 3 |  |  | 1 : onChanged |  |  |
| `sidePanel` | 7 | 2 : close, getLayout |  |  |  |  |
| `storage` | 31 | 2 : managed.getKeys, managed.setAccessLevel |  |  |  |  |
| `system` | 21 |  |  |  | 1 : display.getInfo |  |
| `tabCapture` | 3 |  |  |  |  |  |
| `tabGroups` | 7 |  |  | 1 : onUpdated |  |  |
| `tabs` | 29 | 2 : createSplit, unsplit |  | 3 : onHighlighted, onMoved, onZoomChange |  | 1 : duplicate |
| `topSites` | 1 |  |  |  |  |  |
| `tts` | 0 | 8 : getVoices, isSpeaking, onEvent, onVoicesChanged, pause, resume, speak, stop |  |  |  |  |
| `ttsEngine` | 0 | 12 : onInstallLanguageRequest, onLanguageStatusRequest, onPause, onResume, onSpeak, onSpeakWithAudioStream, onStop, onUninstallLanguageRequest, sendTtsAudio, sendTtsEvent, updateLanguage, updateVoices |  |  |  |  |
| `webAuthenticationProxy` | 0 | 10 : attach, completeCreateRequest, completeGetRequest, completeIsUvpaaRequest, detach, onCreateRequest, onGetRequest, onIsUvpaaRequest, onRemoteSessionStateChange, onRequestCanceled |  |  |  |  |
| `webNavigation` | 9 |  |  | 2 : onErrorOccurred, onReferenceFragmentUpdated |  |  |
| `webRequest` | 11 |  |  |  |  |  |
| `windows` | 9 |  |  | 2 : onBoundsChanged, onFocusChanged |  |  |
| **total** | 329 | 223 | 24 | 12 | 9 | 5 |

### MV2

| Espace de noms | présent | absent | factice | muet | répond vide | en erreur |
|---|---|---|---|---|---|---|
| `alarms` | 6 |  |  |  |  |  |
| `bookmarks` | 16 |  |  | 1 : onCreated |  | 1 : create |
| `browsingData` | 8 | 7 : removeAppcache, removeDownloads, removeFileSystems, removeFormData, removePasswords, removePluginData, removeWebSQL |  |  |  | 1 : removeCache |
| `clipboard` | 2 |  |  |  |  |  |
| `commands` | 2 |  |  |  |  |  |
| `contentSettings` | 0 | 64 : autoVerify.clear, autoVerify.get, autoVerify.getResourceIdentifiers, autoVerify.set, automaticDownloads.clear, automaticDownloads.get, automaticDownloads.getResourceIdentifiers, automaticDownloads.set, camera.clear, camera.get, camera.getResourceIdentifiers, camera.set, clipboard.clear, clipboard.get, clipboard.getResourceIdentifiers, clipboard.set, cookies.clear, cookies.get, cookies.getResourceIdentifiers, cookies.set, fullscreen.clear, fullscreen.get, fullscreen.getResourceIdentifiers, fullscreen.set, images.clear, images.get, images.getResourceIdentifiers, images.set, javascript.clear, javascript.get, javascript.getResourceIdentifiers, javascript.set, location.clear, location.get, location.getResourceIdentifiers, location.set, microphone.clear, microphone.get, microphone.getResourceIdentifiers, microphone.set, mouselock.clear, mouselock.get, mouselock.getResourceIdentifiers, mouselock.set, notifications.clear, notifications.get, notifications.getResourceIdentifiers, notifications.set, plugins.clear, plugins.get, plugins.getResourceIdentifiers, plugins.set, popups.clear, popups.get, popups.getResourceIdentifiers, popups.set, sound.clear, sound.get, sound.getResourceIdentifiers, sound.set, unsandboxedPlugins.clear, unsandboxedPlugins.get, unsandboxedPlugins.getResourceIdentifiers, unsandboxedPlugins.set |  |  |  |  |
| `contextMenus` | 5 |  |  |  |  |  |
| `cookies` | 6 | 1 : getPartitionKey |  |  |  |  |
| `debugger` | 6 |  |  |  |  |  |
| `declarativeContent` | 0 | 8 : PageStateMatcher, RequestContentScript, SetIcon, ShowAction, ShowPageAction, onPageChanged.addRules, onPageChanged.getRules, onPageChanged.removeRules |  |  |  |  |
| `declarativeNetRequest` | 14 |  |  |  |  |  |
| `desktopCapture` | 0 | 2 : cancelChooseDesktopMedia, chooseDesktopMedia |  |  |  |  |
| `dom` | 1 |  |  |  |  |  |
| `downloads` | 15 | 1 : setShelfEnabled |  | 2 : onChanged, onCreated |  |  |
| `extension` | 2 | 1 : setUpdateUrlData |  |  |  |  |
| `fontSettings` | 0 | 17 : clearDefaultFixedFontSize, clearDefaultFontSize, clearFont, clearMinimumFontSize, getDefaultFixedFontSize, getDefaultFontSize, getFont, getFontList, getMinimumFontSize, onDefaultFixedFontSizeChanged, onDefaultFontSizeChanged, onFontChanged, onMinimumFontSizeChanged, setDefaultFixedFontSize, setDefaultFontSize, setFont, setMinimumFontSize |  |  |  |  |
| `gcm` | 0 | 6 : onMessage, onMessagesDeleted, onSendError, register, send, unregister |  |  |  |  |
| `history` | 4 |  |  | 2 : onVisitRemoved, onVisited |  | 2 : addUrl, deleteUrl |
| `i18n` | 4 |  |  |  |  |  |
| `identity` | 2 | 6 : clearAllCachedAuthTokens, getAccounts, getAuthToken, getProfileUserInfo, onSignInChanged, removeCachedAuthToken |  |  |  |  |
| `idle` | 3 |  |  |  |  |  |
| `instanceID` | 0 | 6 : deleteID, deleteToken, getCreationTime, getID, getToken, onTokenRefresh |  |  |  |  |
| `management` | 16 |  |  |  |  |  |
| `notifications` | 8 |  |  |  | 2 : clear, update |  |
| `omnibox` | 6 | 2 : onActionExecuted, sendSuggestions |  |  |  |  |
| `pageCapture` | 0 | 1 : saveAsMHTML |  |  |  |  |
| `permissions` | 6 |  |  |  |  |  |
| `power` | 2 |  |  |  |  |  |
| `printerProvider` | 4 |  |  |  |  |  |
| `privacy` | 0 | 56 : services.alternateErrorPagesEnabled.clear, services.alternateErrorPagesEnabled.get, services.alternateErrorPagesEnabled.onChange, services.alternateErrorPagesEnabled.set, services.autofillEnabled.clear, services.autofillEnabled.get, services.autofillEnabled.onChange, services.autofillEnabled.set, services.autofillSettings.clear, services.autofillSettings.get, services.autofillSettings.onChange, services.autofillSettings.set, services.safeBrowsingEnabled.clear, services.safeBrowsingEnabled.get, services.safeBrowsingEnabled.onChange, services.safeBrowsingEnabled.set, services.safeBrowsingExtendedReportingEnabled.clear, services.safeBrowsingExtendedReportingEnabled.get, services.safeBrowsingExtendedReportingEnabled.onChange, services.safeBrowsingExtendedReportingEnabled.set, services.searchSuggestEnabled.clear, services.searchSuggestEnabled.get, services.searchSuggestEnabled.onChange, services.searchSuggestEnabled.set, services.spellingServiceEnabled.clear, services.spellingServiceEnabled.get, services.spellingServiceEnabled.onChange, services.spellingServiceEnabled.set, services.translationServiceEnabled.clear, services.translationServiceEnabled.get, services.translationServiceEnabled.onChange, services.translationServiceEnabled.set, websites.adMeasurementEnabled.clear, websites.adMeasurementEnabled.get, websites.adMeasurementEnabled.onChange, websites.adMeasurementEnabled.set, websites.doNotTrackEnabled.clear, websites.doNotTrackEnabled.get, websites.doNotTrackEnabled.onChange, websites.doNotTrackEnabled.set, websites.fledgeEnabled.clear, websites.fledgeEnabled.get, websites.fledgeEnabled.onChange, websites.fledgeEnabled.set, websites.referrersEnabled.clear, websites.referrersEnabled.get, websites.referrersEnabled.onChange, websites.referrersEnabled.set, websites.thirdPartyCookiesAllowed.clear, websites.thirdPartyCookiesAllowed.get, websites.thirdPartyCookiesAllowed.onChange, websites.thirdPartyCookiesAllowed.set, websites.topicsEnabled.clear, websites.topicsEnabled.get, websites.topicsEnabled.onChange, websites.topicsEnabled.set | 24 : network.networkPredictionEnabled.clear, network.networkPredictionEnabled.get, network.networkPredictionEnabled.onChange, network.networkPredictionEnabled.set, network.webRTCIPHandlingPolicy.clear, network.webRTCIPHandlingPolicy.get, network.webRTCIPHandlingPolicy.onChange, network.webRTCIPHandlingPolicy.set, services.autofillAddressEnabled.clear, services.autofillAddressEnabled.get, services.autofillAddressEnabled.onChange, services.autofillAddressEnabled.set, services.autofillCreditCardEnabled.clear, services.autofillCreditCardEnabled.get, services.autofillCreditCardEnabled.onChange, services.autofillCreditCardEnabled.set, services.passwordSavingEnabled.clear, services.passwordSavingEnabled.get, services.passwordSavingEnabled.onChange, services.passwordSavingEnabled.set, websites.hyperlinkAuditingEnabled.clear, websites.hyperlinkAuditingEnabled.get, websites.hyperlinkAuditingEnabled.onChange, websites.hyperlinkAuditingEnabled.set |  |  |  |
| `proxy` | 2 |  |  |  | 3 : settings.clear, settings.get, settings.set |  |
| `readingList` | 0 | 7 : addEntry, onEntryAdded, onEntryRemoved, onEntryUpdated, query, removeEntry, updateEntry |  |  |  |  |
| `runtime` | 25 |  |  | 1 : onInstalled | 1 : requestUpdateCheck |  |
| `search` | 0 | 1 : query |  |  |  |  |
| `sessions` | 3 |  |  | 1 : onChanged |  |  |
| `storage` | 23 | 2 : managed.getKeys, managed.setAccessLevel |  |  |  |  |
| `system` | 21 |  |  |  | 1 : display.getInfo |  |
| `tabCapture` | 3 |  |  |  |  |  |
| `tabGroups` | 6 |  |  | 2 : onCreated, onUpdated |  |  |
| `tabs` | 29 | 2 : createSplit, unsplit |  | 3 : onHighlighted, onMoved, onZoomChange |  | 1 : duplicate |
| `topSites` | 1 |  |  |  |  |  |
| `tts` | 0 | 8 : getVoices, isSpeaking, onEvent, onVoicesChanged, pause, resume, speak, stop |  |  |  |  |
| `ttsEngine` | 0 | 12 : onInstallLanguageRequest, onLanguageStatusRequest, onPause, onResume, onSpeak, onSpeakWithAudioStream, onStop, onUninstallLanguageRequest, sendTtsAudio, sendTtsEvent, updateLanguage, updateVoices |  |  |  |  |
| `webAuthenticationProxy` | 0 | 10 : attach, completeCreateRequest, completeGetRequest, completeIsUvpaaRequest, detach, onCreateRequest, onGetRequest, onIsUvpaaRequest, onRemoteSessionStateChange, onRequestCanceled |  |  |  |  |
| `webNavigation` | 9 |  |  | 2 : onErrorOccurred, onReferenceFragmentUpdated |  |  |
| `webRequest` | 11 |  |  |  |  |  |
| `windows` | 10 |  |  | 1 : onBoundsChanged |  |  |
| **total** | 281 | 220 | 24 | 15 | 7 | 5 |
