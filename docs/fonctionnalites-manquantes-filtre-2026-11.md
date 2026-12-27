# Fonctionnalités manquantes à Lucium, filtrées sur le projet (novembre 2026)

Liste établie le 21 novembre 2026 à partir de `docs/fonctionnalites-manquantes-2026-11.md` (carte 744). Rien n'est codé : c'est une liste, non une décision de développement.
Filtre appliqué : (1) les principes de `GOVERNANCE.md` et `AGENTS.md` §5 (ni télémétrie, ni compte, ni synchronisation par serveur, ni IA en ligne, ni offre payante, rien qui sorte de la machine sans choix) ; (2) l'identité du produit (navigateur macOS à colonne latérale, sobre, mises à jour sans casse, extensions personnelles) ; (3) les décisions du chef (pas d'export CSV des mots de passe, pas de barre d'onglets horizontale, pas d'IA sauf le résumé local) ; (4) retrait de ce qui existe déjà, y compris les cinq fonctions codées dans les pull requests #186 à #190, intégrées depuis à `main` par la #207 (22 novembre 2026).
Les sources, les mentions « *(à confirmer)* » et les symboles ✓ / ○ viennent du fichier d'origine (✓ page lue, ○ adresse connue, page non relue) ; aucune ligne n'a été ajoutée. Une ligne « à confirmer » demande un essai sur l'application, à lancer par la personne (`AGENTS.md` §1).

## Sommaire

1. [Onglets, fenêtres et espaces](#1-onglets-fenêtres-et-espaces)
2. [Historique, signets et barre de commandes](#2-historique-signets-et-barre-de-commandes)
3. [Gestes et personnalisation](#3-gestes-et-personnalisation)
4. [Lecture, média et traduction](#4-lecture-média-et-traduction)
5. [Vie privée](#5-vie-privée)
6. [Réseau](#6-réseau)
7. [Mots de passe et identité](#7-mots-de-passe-et-identité)
8. [Sécurité, permissions et mises à jour](#8-sécurité-permissions-et-mises-à-jour)
9. [Extensions](#9-extensions)
10. [Productivité : PDF, notes, téléchargements, session](#10-productivité--pdf-notes-téléchargements-session)
11. [Outils et ligne de commande](#11-outils-et-ligne-de-commande)
12. [Accessibilité et langues](#12-accessibilité-et-langues)
13. [Intégrations macOS](#13-intégrations-macos)
14. [Plate-forme web et performances](#14-plate-forme-web-et-performances)
15. [Idées du chef de projet, vérifiées](#15-idées-du-chef-de-projet-vérifiées)
16. [Top 10 final](#16-top-10-final)
17. [Écartées](#17-écartées)

## 1. Onglets, fenêtres et espaces

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Vue d'ensemble des onglets en grille de vignettes | Retrouver une page visuellement, en option, sans changer la colonne latérale ; Lucium a le panneau de ⌃Tab et la recherche, pas la grille. | Safari (« Afficher la vue d'ensemble des onglets »), Chrome et Opera (recherche d'onglets avec aperçus) | https://support.apple.com/guide/safari/welcome/mac *(page exacte à confirmer)* |
| Rouvrir une fenêtre fermée (liste des fenêtres récemment fermées, raccourci) | Récupérer un travail fermé par erreur ; Lucium rouvre le dernier onglet, mais pas une fenêtre entière avec ses onglets. | Firefox (Historique › Fenêtres récemment fermées), Vivaldi | https://support.mozilla.org/en-US/questions/1256608 ; https://forum.vivaldi.net/post/310861 |
| Fenêtre normale flottante, toujours au premier plan | Complète la mini-fenêtre et l'image dans l'image, sans rien changer à l'interface. | Orion (fenêtres flottantes) | https://blog.kagi.com/orion-features |

## 2. Historique, signets et barre de commandes

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Préfixes dédiés pour les signets et l'historique (`*`, `^`, `@bookmarks`, `@history`) | Prolonge `>` (commandes) et `@` (onglets) dans la barre de commandes, cœur de l'identité de Lucium. | Firefox, Chrome, Edge | https://support.mozilla.org/kb/search-firefox-address-bar ; https://blog.google/products/chrome/search-your-tabs-bookmarks-and-history-in-the-chrome-address-bar/ |
| Filtre par étiquette dans la barre (`+` pour les pages étiquetées) | Lucium a déjà des signets avec étiquettes ; le filtre les rend utilisables depuis la barre de commandes. | Firefox | https://support.mozilla.org/kb/awesome-bar-keyboard-shortcuts |
| Mots-clés de signets (taper un mot pour ouvrir un signet) | Tout se fait au clavier dans la barre de commandes ; Lucium a des mots-clés de recherche, pas de mots-clés de signet *(à confirmer)*. | Firefox, Vivaldi (surnoms) | https://forum.vivaldi.net/post/299472 |
| Moteur de recherche distinct pour les fenêtres privées | Prolonge les moteurs par profil et la vie privée ; Lucium n'a pas de moteur propre à la fenêtre privée *(à vérifier : `private-window.ts`)*. | Firefox, Brave, Vivaldi (DuckDuckGo par défaut) | https://support.mozilla.org/kb/search-firefox-address-bar ; https://vivaldi.com/blog/private-windows-now-more-private/ |
| Recherche dans la page : mots entiers, accents distingués, « tout surligner » | Complète la barre de recherche en page (casse, expression régulière, remplacement déjà là) *(à confirmer dans la barre de Lucium)*. | Firefox | https://support.mozilla.org/en-US/kb/search-contents-current-page-text-or-links |

## 3. Gestes et personnalisation

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Plus d'actions par geste (fermer les autres, épingler, recherche…) | Lucium se veut entièrement réglable ; il a six gestes fixes. | Vivaldi | https://help.vivaldi.com/?p=85 |
| Sensibilité des gestes réglable | Un curseur de réglage, sans nouvelle abstraction, dans l'esprit « réglages pour tout adapter ». | Vivaldi | https://help.vivaldi.com/?p=85 |
| Barres d'outils modifiables : glisser, ajouter, retirer les boutons | Personnalisation de l'interface sans CSS libre, donc sans casse à la mise à jour. | Vivaldi, Firefox, Chrome | https://help.vivaldi.com/article/edit-toolbars/ |
| Navigation au curseur (caret browsing, F7) | Accessibilité au clavier, sans service ni compte *(à confirmer : rien trouvé dans `docs/accessibilite.md`)*. | Firefox, Chrome, Edge | https://support.mozilla.org/kb/Keyboard+shortcuts ; ○ https://support.mozilla.org/kb/use-caret-browsing-navigate-web-pages |

## 4. Lecture, média et traduction

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Thèmes de lecture supplémentaires : Auto, Contraste, Gris, thème personnalisé | Prolonge le mode lisible (clair, sépia, sombre), fonction déjà au cœur du produit. | Firefox | https://support.mozilla.org/kb/firefox-reader-view-clutter-free-web-pages |
| Interligne, espacement des lettres, plus de polices dans le mode lecture | Même raison ; aide la lecture et l'accessibilité, tout reste local. | Chrome, Edge (préférences de texte) | https://support.google.com/chrome/answer/14218244 ; https://support.microsoft.com/education/use-immersive-reader-in-microsoft-edge-1 |
| Focus de ligne (une, trois ou cinq lignes) | Aide à la lecture, local, optionnel, dans le mode lisible. | Edge (Lecteur immersif) | https://support.microsoft.com/education/use-immersive-reader-in-microsoft-edge-1 |
| Traduction d'un texte sélectionné, d'un mot, d'une zone | La traduction locale existe (macOS puis Bergamot) ; il manque l'entrée par sélection. | Safari (sélection), Chrome, Edge, Vivaldi (mot ou page) | ✓ https://help.vivaldi.com/desktop/tools/ ; ○ https://support.apple.com/guide/safari/welcome/mac |
| Vitesse de lecture variable d'un onglet | Complète le lecteur multimédia de la barre latérale ; aucune trace dans `src/`. | Vivaldi (vitesse), Opera (égaliseur) | ○ https://help.vivaldi.com/desktop/tools/ |
| Vidéo « pop-out » (pastille sur la vidéo pour la détacher) | Lucium a l'image dans l'image par menu et automatique ; la pastille la rend visible. | Opera | ○ https://www.opera.com/features/video-pop-out |
| Intégration à « Lecture en cours » du Centre de contrôle et touches média | Intégration macOS native, sans service ; à vérifier, Lucium a déjà son lecteur. | Safari, Chrome, Firefox | ○ https://developer.mozilla.org/docs/Web/API/Media_Session_API |
| AirPlay vers un appareil depuis le navigateur | Fonction macOS native, sans compte ni serveur du projet. | Safari, DuckDuckGo (moteur Apple), Orion | ○ https://support.apple.com/guide/safari/welcome/mac |

## 5. Vie privée

Cœur du projet : toutes ces fonctions sont locales ou, si elles demandent le réseau, passent par un interrupteur éteint par défaut.

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Blocage des cookies tiers comme réglage propre (désactivable par site) | Réglage de vie privée le plus connu ; Lucium n'a pas de réglage distinct du bloqueur de listes. | Chrome, Edge, Firefox, Safari, Brave | https://privacysandbox.google.com/blog/privacy-sandbox-next-steps |
| Interrupteur JavaScript par site | Contrôle fin depuis le panneau du site ; aucun réglage trouvé dans Lucium. | Chrome, Firefox (via NoScript), Brave, Safari, Vivaldi | https://mullvad.net/en/browser/hard-facts (NoScript) *(source indirecte : à compléter)* |
| Contournement des redirections de suivi (« debouncing ») | Complète le bloqueur, sans service ; aucune trace dans `src/`. | Brave | https://brave.com/privacy-updates/15-grab-bag-3/ |
| Contournement de AMP (« De-AMP ») | Ouvre la page de l'éditeur à la place de la copie AMP ; local, sans service. | Brave | https://brave.com/en-in/tag/ (page d'étiquette de Brave) |
| Dévoilement des alias CNAME dans le blocage | Rend le bloqueur plus efficace ; demande une résolution DNS : à brancher sur le DNS chiffré de Lucium, avec son interrupteur. | Brave | https://github.com/brave/brave-browser/wiki/Blocking-goals-and-policy |
| Nettoyage des liens reçus d'autres applications (Mail, Messages) | Lucium nettoie les adresses ouvertes et copiées *(à vérifier pour les liens externes)*. | Safari | https://www.apple.com/uk/safari/privacy/ |
| Liste détaillée des traqueurs bloqués par site (et rapport par site) | Lucium a 3 niveaux et un tableau de bord, sans le détail par site *(à vérifier dans le panneau du site)*. | Edge, Safari (rapport sur 30 jours) | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge ; https://www.apple.com/uk/safari/privacy/ |
| Rognage du « Referer » comme réglage | Réduit ce que le site précédent apprend ; aucun réglage Lucium trouvé (grep `referrer`). | Firefox, Safari, Brave (par défaut) | https://github.com/brave/brave-browser/wiki/Fingerprinting-Protections *(source indirecte : à compléter)* |
| Désactivation de l'audit d'hyperliens (`ping=`) et des `sendBeacon` de suivi | Coupe les envois qui suivent un clic ; aucun réglage Lucium trouvé. | Firefox, Safari, Brave | https://www.apple.com/uk/safari/privacy/ *(page générale : à vérifier)* |
| Fenêtre de taille arrondie (« letterboxing ») | Protection d'empreinte déjà présente, éteinte par défaut ; celle-ci est facultative aussi. | Mullvad, Tor, Firefox (`privacy.resistFingerprinting`) | https://mullvad.net/en/browser/hard-facts ; ✓ https://support.torproject.org/tor-browser/features/fingerprinting-protections/ |
| Fuseau horaire et langue uniformisés | Complète la protection d'empreinte ; Lucium ne touche ni l'un ni l'autre. | Tor, Mullvad | https://mullvad.net/en/browser/hard-facts |
| Liste de polices limitée aux polices du système | Complète la protection d'empreinte, en option. | Firefox, Zen | https://www.firefox.com/firefox/128.0esr/releasenotes/ |
| Nouvelle identité en un geste (efface tout, ferme les onglets) | Prolonge « Effacer en quittant » et le mode privé, sans réseau (la partie circuit Tor est écartée). | Tor | https://support.torproject.org/tbb/tbb-39 ; ✓ https://blog.torproject.org/new-release-tor-browser-135/ |
| Bouton « tout effacer » en un clic avec sites exclus (Fire Button) | Lucium a ⇧⌘X par site, pas de bouton global *(à vérifier)*. | DuckDuckGo | https://duckduckgo.com/duckduckgo-help-pages/company/how-does-duckduckgo-protect-privacy ; ✓ https://spreadprivacy.com/introducing-duckduckgo-for-mac/ |
| Verrouillage des fenêtres privées (Touch ID pour les rouvrir) | Touch ID est déjà décidé pour le coffre ; même mécanisme, local. | Safari | https://support.apple.com/105028 |
| Effacement de l'historique par plage de temps (dernière heure, jour, semaine) | Aucune plage trouvée dans l'interface ; manque simple et local. | Chrome, Firefox, Safari, Edge | https://support.google.com/chrome/answer/95606 *(page voisine : à compléter)* |
| Suppression automatique des cookies à la sortie, pour tous les sites | **Déjà là**, vérifié le 26 décembre 2026 : Réglages › Vie privée et sécurité › « Effacer certains sites en partant » : les trois cases « Effacer à la fermeture du dernier onglet du site », « Aussi à la fermeture de Lucium » et « Tous les sites », éteintes par défaut (`siteDataClearOnQuitAll`). | Firefox | https://support.mozilla.org/bs/kb/recommended-firefox-privacy-and-security-settings-families |
| Durée de conservation de l'historique (purge automatique à 30/90 jours) | Lucium a `history-days.ts` (affichage) ; aucune purge par délai trouvée. | Chrome (Activity Controls), Vivaldi, Firefox | https://vivaldi.com/features/privacy-security/ |

## 6. Réseau

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Encrypted Client Hello (ECH) | Fait par le moteur (Chromium), pas par Lucium : rien à coder tant qu'une mesure ne montre pas qu'il manque. Activité sur une vraie connexion non mesurée ([limites-web.md](limites-web.md), ligne 39). | Firefox, Chrome | https://blog.mozilla.org/products/firefox/encrypted-hello/ |
| Mode « HTTPS seul » sans repli, avec exceptions | Lucium retombe en HTTP avec un avis après 5 s ; un mode strict est un choix de l'utilisateur. | Firefox | https://support.mozilla.org/kb/https-only-mode-firefox |
| Avertissement sur contenu mixte et formulaire non sécurisé | Alerte avant d'envoyer un mot de passe en clair ; Lucium n'a que le bandeau « non sécurisé » *(à vérifier)*. | Chrome, Firefox, Edge | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |
| Niveaux de protection DoH (décider, repli, refus de repli) | Lucium a un DNS chiffré personnalisé, sans niveaux ni refus de repli *(à vérifier)*. | Firefox | https://blog.mozilla.org/products/firefox/encrypted-hello/ |
| Protection contre la faute de frappe d'adresse (« typosquatting ») | Comparaison locale avec une liste de sites connus, sans envoi ; Lucium n'a que l'affichage punycode. | Edge | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |

## 7. Mots de passe et identité

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Codes à usage unique (TOTP) dans le coffre, remplis comme un mot de passe | Coffre local qui génère le code, sans compte ; aucune trace dans Lucium (grep `totp`). | Safari (Mots de passe), Chrome (via compte Google) | https://support.apple.com/guide/safari/ibrwf71ba236 *(source indirecte : à compléter)* |
| Contrôle des mots de passe faibles et réutilisés | Se fait sur la machine ; la partie « fuites » (requête réseau) est écartée. | Chrome, Edge (Password Monitor), Firefox | https://support.google.com/chrome/answer/95606 ; https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge |
| Proposition « conditionnelle » des clés d'accès dans le champ de connexion | Annoncé par le moteur, non vérifié sur de vrais comptes ; prolonge les clés d'accès de plateforme déjà présentes. | Chrome, Safari | https://support.google.com/chrome/answer/13168025 ; état : `docs/cles-d-acces.md` |
| Clé de sécurité matérielle (FIDO2 USB/NFC) vérifiée de bout en bout | Lucium a WebHID ; la connexion par clé FIDO2 n'est pas documentée comme essayée. | Chrome, Edge, Firefox, Safari | https://support.google.com/chrome/answer/13168025 ; état : `docs/cles-d-acces.md` |
| Remplissage automatique des adresses | Local, sans service ; aucune trace dans Lucium (les cartes de paiement sont écartées). | Chrome, Edge, Firefox, Safari | https://support.google.com/chrome/answer/14271924 |
| Authentification (Touch ID) avant chaque remplissage | Lucium la demande pour ouvrir le coffre, pas pour chaque remplissage ; local. | Chrome | https://blog.google/products-and-platforms/products/chrome/google-chrome-password-manager-new-features/ |
| Copier le mot de passe dans le presse-papiers (avec effacement automatique) | Écarté pour l'instant dans `docs/gestionnaire-mots-de-passe.md` §5 : « à décider ». | Tous les gestionnaires | https://support.google.com/chrome/answer/95606 |
| Remplissage dans les iframes, enregistrement des formulaires 100 % JavaScript | Écarté pour l'instant (§5 du même document) ; améliore la fiabilité du coffre. L'identifiant seul à la première étape d'une connexion est fait (22 décembre 2026). | Chrome, Safari, Firefox | https://support.google.com/chrome/answer/14271924 |
| « Ne jamais enregistrer pour ce site » et fusion `www.` / sans `www.` | Listé comme non fait dans le même document. | Chrome, Firefox, Safari | https://support.google.com/chrome/answer/95606 |

## 8. Sécurité, permissions et mises à jour

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Permission « cette fois seulement » | Lucium ne propose que autoriser/refuser, mémorisé ; local et simple. | Chrome | https://developer.chrome.com/blog/one-time-permissions |
| Retrait automatique des permissions des sites non visités | Local ; après une longue absence, position ou micro d'un site sont retirés. | Chrome (Safety Check) | https://blog.google/products-and-platforms/products/chrome/google-chrome-safety-update-september-2024/ |
| Vérification de sécurité : une page qui relit extensions, permissions, protection | Lucium a « État de Lucium » et des réglages, pas cette liste de contrôle ; sobre et locale. | Chrome | https://blog.google/products-and-platforms/products/chrome/google-chrome-safety-update-september-2024/ |
| Navigation sûre en liste locale (liste téléchargée, vérifiée sur la machine) | Seule forme compatible avec « rien ne sort sans choix » : liste récupérée sur demande, éteinte par défaut, déclarée au tableau des connexions du README. | Chrome, Firefox, Safari, Edge (SmartScreen), Opera, Brave | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge ; https://techcrunch.com/2024/03/14/googles-safe-browsing-protection-in-chrome-goes-real-time/ |
| Avertissement « ce fichier peut être dangereux » avant l'enregistrement, par type | Lucium pose la quarantaine macOS mais n'avertit pas *(à vérifier : `DownloadSettings.tsx`)* ; local. | Chrome, Edge, Firefox, Safari | https://support.google.com/chrome/answer/6261569 |
| Liste de blocage des extensions malveillantes, mise à jour | Protège les extensions installées ; la requête réseau doit être facultative (interrupteur, éteint par défaut). | Chrome, Edge, Firefox | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge *(à vérifier pour l'extension)* |
| Mises à jour du moteur sans mise à jour de l'app | Rejoint le but premier : suivre Chromium sans tout casser ; Lucium suit Electron, donc l'app entière. | Chrome, Edge, Firefox | https://security.googleblog.com/2024/07/building-security-into-redesigned.html *(source indirecte : à compléter)* ; ○ https://support.google.com/chrome/answer/95414 ; état : `docs/mise-a-jour-chromium.md` |
| Mise à jour urgente signalée quand une faille est exploitée | Lucium vérifie une fois par jour ; un avis plus rapide s'inscrit dans la mise à jour sans casse. | Chrome, Edge, Firefox | https://support.microsoft.com/en-us/edge/learn-about-security-features-in-microsoft-edge *(à vérifier)* |

## 9. Extensions

Les extensions personnelles sont un objectif du projet (`extensions-strategy`) : on reste sur le format Chrome et sur Electron.

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| `chrome.sessions` (rouvrir un onglet fermé depuis une extension) | Compatibilité des extensions Chrome (Vimium) ; documenté « absent ». | Chrome, Edge, Brave, Vivaldi, Opera | ○ https://developer.chrome.com/docs/extensions/reference/api/sessions ; état : `docs/extensions-compatibilite.md` |
| `chrome.desktopCapture` | Compatibilité (Loom) ; documenté « absent ». | Chrome, Edge, Brave, Opera, Vivaldi | ○ https://developer.chrome.com/docs/extensions/reference/api/desktopCapture ; état : `docs/extensions-compatibilite.md` |
| `chrome_url_overrides` (une extension remplace la page « Nouvel onglet ») | Compatibilité des extensions (Momentum, Toby) ; ne change pas le nouvel onglet par défaut. | Chrome, Edge, Brave, Firefox, Vivaldi, Opera | ○ https://developer.chrome.com/docs/extensions/develop/ui/override-chrome-pages ; état : `docs/extensions-compatibilite.md` |
| `chrome.management.getAll` | Lister ses extensions depuis une autre extension ; documenté « absent » (la partie `storage.managed` est écartée). | Chrome, Edge, Brave | ○ https://developer.chrome.com/docs/extensions/reference/api/management ; état : `docs/extensions-compatibilite.md` |
| Extensions dans les onglets privés / dans un conteneur | Choix par extension, déjà courant ; Lucium n'en charge aucune dans un onglet privé ni un conteneur. | Chrome, Edge, Brave, Firefox, Zen | ○ https://support.mozilla.org/kb/extensions-private-browsing |
| `onAuthRequired` d'un proxy, `requestBody` de `onBeforeRequest`, `getMatchedRules` | Compatibilité des API réseau d'extension, non fournies ou muettes. | Chrome, Edge | ○ https://developer.chrome.com/docs/extensions/reference/api/webRequest ; état : `docs/extensions-compatibilite.md` |
| Extensions dans une application web installée (PWA) / dans la mini-fenêtre | Gestionnaire de mots de passe dans une fenêtre d'application web. | Chrome (PWA, extensions limitées) | ○ https://web.dev/learn/pwa/installation |

## 10. Productivité : PDF, notes, téléchargements, session

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Commentaires et annotations dans le PDF, avec liste latérale | Lucium sait annoter les pages ; la visionneuse est celle du moteur, aucune annotation PDF n'est écrite dans `src/` *(à vérifier)*. | Firefox 145+, Edge, Chrome (main levée) | ✓ https://heise.de/-11073569 ; ✓ https://www.microsoft.com/edge/features |
| Remplir et signer un formulaire PDF, valider une signature | Local ; remplir un PDF puis le renvoyer. | Edge, Safari, Firefox | ✓ https://www.microsoft.com/edge/features ; ○ https://support.mozilla.org/kb/view-pdf-files-firefox-or-choose-another-viewer |
| Reconnaissance de texte (OCR) locale dans une image ou un PDF numérisé | Seule la version locale du système (Live Text de macOS) est compatible ; celle de Chrome/Lens, en ligne, est écartée. | Safari, Edge | ○ https://support.apple.com/guide/safari/welcome/mac |
| Notes jointes à une page avec capture dans la note | **Présent** (relu le 26 décembre 2026) : une note se lie à une page ou à un site et tient jusqu’à cinq captures de la partie visible de la page, jamais en privé (`src/shared/notes.ts`, `src/main/shell/notes-ipc.ts`). | Vivaldi (Notes + Capture), Edge | ✓ https://vivaldi.com/desktop/ |
| Lien vers un fragment de texte (`#:~:text=`) généré par un menu | Local ; copier le lien vers un texte surligné. | Chrome, Edge, Safari 16.1+ (Highlights), Firefox | ○ https://developer.mozilla.org/docs/Web/URI/Reference/Fragment/Text_fragments |
| Téléchargements multi-segments (parallèles) | **Dans le code** (26 décembre 2026) : activés, sauf quand la reprise après redémarrage l’est, car elle exige un seul flux (`src/main/engine/single-stream.ts`). Effet pas encore mesuré sur l’application (`docs/limites-web.md`, point 73). | Opera, Chrome (par drapeau) | ○ https://chromeenterprise.google/policies/ (drapeau `enable-parallel-downloading`) |
| Page enregistrée en `.mhtml` ou `.webarchive`, PDF avec options (marges, en-têtes, fond) | Formats d'archive et options d'impression à vérifier *(à confirmer)*. | Safari (`.webarchive`), Chrome (MHTML), Firefox (PDF) | ○ https://support.apple.com/guide/safari/welcome/mac |
| Aperçu avant impression propre au navigateur | Codé : « Imprimer » (⌘P) ouvre une feuille avec l’aperçu et les réglages (`src/renderer/PrintSheet.tsx`, `src/main/shell/print-sheet.ts`) ; la boîte du système reste proposée et sert seule pour un PDF. Pas encore essayé sur l’application lancée. | Chrome, Edge, Firefox | ○ https://support.google.com/chrome/answer/1069693 |
| Reprise de session après plantage avec choix des onglets à rouvrir | Lucium rouvre la session ; la page « Restaurer » avec cases est à confirmer. | Firefox, Chrome, Vivaldi | ○ https://support.mozilla.org/kb/restore-previous-session |

## 11. Outils et ligne de commande

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Visionneuse de JSON / XML mise en forme à l'ouverture | Sobre, locale ; aucune trace dans `src/`. | Firefox (JSON viewer), Vivaldi, Brave (extensions) | ○ https://firefox-source-docs.mozilla.org/devtools-user/json_viewer/ |
| Mode appareil (émulation de téléphone, tablette, tactile) | Les outils d'Electron l'ont ; l'accès et le raccourci sont à confirmer. | Chrome, Edge, Firefox (mode adaptatif), Safari | ✓ https://developer.chrome.com/docs/devtools/device-mode ; ✓ https://firefox-source-docs.mozilla.org/devtools-user/responsive_design_mode/ |
| Ligne de commande documentée (`--new-window`, plusieurs adresses) | Lucium accepte `lucium://open-url` et `new-tab` (AppleScript) ; le reste est à vérifier. | Chrome, Edge, Firefox, Brave, Vivaldi | ○ https://support.mozilla.org/kb/command-line-options-firefox |

## 12. Accessibilité et langues

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Suivi du mode contraste élevé du système (`forced-colors`) | L'interface reprend les couleurs du système, sans service. | Edge, Chrome, Firefox | ○ https://developer.mozilla.org/docs/Web/CSS/@media/forced-colors |
| Taille minimale de police et polices imposées pour les pages | Lucium a le zoom par site *(à vérifier)* ; accessibilité de lecture. | Chrome, Firefox, Safari, Edge, Vivaldi | ○ https://support.mozilla.org/kb/change-fonts-and-colors-websites-use |
| Rendu « dyslexie » / lecture assistée (police, espacement, règle de lecture) | Le mode lecture de Lucium en couvre une partie. | Edge (outils de lecture), Firefox Reader View | ✓ https://www.microsoft.com/edge/features/accessibility |
| Rotor VoiceOver et navigation par liste de liens | À valider avec VoiceOver (`docs/accessibilite.md`, « Non vérifiable sans VoiceOver »). | Safari, Chrome | ○ https://support.apple.com/guide/voiceover/welcome/mac |
| Suivi de « réduire les transparences » / « différencier sans la couleur » | Lucium suit « moins d'animations » ; le reste est à vérifier. | Safari (suit macOS) | ○ https://developer.mozilla.org/docs/Web/CSS/@media/prefers-reduced-transparency |
| Plus de langues d'interface que le français et l'anglais | Projet communautaire ; les catalogues sont par clés identiques (`docs/community/translations.md`). | Chrome, Firefox, Edge, Vivaldi, Opera | ○ https://support.mozilla.org/kb/use-firefox-another-language |
| Langue annoncée aux sites (`Accept-Language`) réglable par site | Se rattache à la protection d'empreinte, locale. | Firefox, Chrome, Vivaldi | ○ https://support.mozilla.org/kb/choose-display-language-multilingual-web-pages |
| Disposition de droite à gauche de l'interface (arabe, hébreu) | Accompagne de nouvelles langues d'interface. | Chrome, Firefox, Safari | ○ https://developer.mozilla.org/docs/Web/CSS/CSS_logical_properties_and_values |

## 13. Intégrations macOS

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Actions pour l'app Raccourcis (ouvrir une adresse, lire les onglets) | Lucium cible macOS et a AppleScript ; les actions Raccourcis le prolongent, sans service. | Safari | ○ https://support.apple.com/guide/shortcuts-mac/welcome/mac |
| Indexation Spotlight des signets, de l'historique, des onglets | Locale, sur la machine ; à brancher sur un interrupteur éteint par défaut (l'historique est sensible). | Safari | ○ https://support.apple.com/guide/mac-help/spotlight-mchlp1008 |
| Filtres de concentration (Focus) : un Focus « Travail » n'ouvre que les onglets du travail | Associe un espace ou un profil à un mode du système, sans compte. | Safari | ○ https://support.apple.com/guide/mac-help/set-up-a-focus-to-stay-on-task-mchl613dc43f |
| Caméra de l'iPhone comme webcam, numériser un document (Continuity Camera) | Fonction du système proposée dans un champ de fichier. | Safari, Chrome (via macOS) | ○ https://support.apple.com/guide/mac-help/use-continuity-camera-iphone-mac-mchl3b6c3720 |
| Notifications cliquables qui rouvrent l'onglet de la page | Lucium : « un clic ne montre pas forcément son onglet » (`docs/limites-web.md`). | Safari, Chrome, Firefox | ○ https://developer.mozilla.org/docs/Web/API/Notification |
| Pastille de notification sur l'icône d'une application web ajoutée au Dock | Lucium a les PWA ; la pastille du Dock est à vérifier. | Safari 17+, Chrome, Edge | ○ https://support.apple.com/guide/safari/add-a-website-to-the-dock-ibrw1105/mac |

## 14. Plate-forme web et performances

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| WebGPU en production | Le moteur d'Electron peut l'activer ; aucune mention dans `src/` (à mesurer). | Chrome, Edge, Safari 26, Firefox (Windows) | ✓ https://webkit.org/blog/17333/webkit-features-in-safari-26-0/ |
| Web Bluetooth (choix d'un appareil) | Lucium annule les demandes ; USB, HID et série sont disponibles sur demande (`docs/api-materielles.md`). | Chrome, Edge, Opera, Brave | ○ https://developer.chrome.com/docs/capabilities/bluetooth ; état : `docs/limites-web.md` |
| API Gamepad, Web Share, Contact Picker, File System Access | Certaines sont du moteur (à mesurer). | Chrome, Edge | ○ https://developer.chrome.com/docs/capabilities |
| Partage d'un onglet seul avec son son (`getDisplayMedia`) | Lucium propose « écran ou fenêtre » et pas de son partagé sur macOS. | Chrome, Edge, Firefox | ○ https://developer.chrome.com/docs/web-platform/screen-sharing-controls ; état : `docs/limites-web.md` |
| Économiseur d'énergie qui baisse la cadence d'images sur batterie | Lucium a l'économiseur de batterie (20 %) ; la cadence réduite est à vérifier (budget RAM/CPU du projet). | Chrome (Energy Saver), Edge, Safari | ✓ https://developer.chrome.com/blog/memory-and-energy-saver-mode |
| Limiteurs de CPU et de RAM | Rejoint le budget RAM/CPU du projet ; Lucium a la jauge des ressources. | Opera GX | ✓ https://www.opera.com/gx/features/gx-control |
| Accélération matérielle réglable, choix du GPU, rendu ANGLE (Metal) | Réglage local, utile sur batterie. | Chrome, Edge, Firefox | ○ https://support.google.com/chrome/answer/95759 |

## 15. Idées du chef de projet, vérifiées

| Fonction | Pourquoi elle correspond au projet | Navigateur(s) qui l'ont | Source |
|---|---|---|---|
| Statistiques d'usage locales (temps par site et par espace) | Reste sur la machine, donc compatible avec « pas de télémétrie » ; **réserve** : le texte « Aucune statistique collectée » (`src/shared/i18n-fr.ts:661`) est à reformuler avant. | Non trouvé ailleurs | Détails : `~/Downloads/Lucium/c737/verif-23-a.md` et `verif-23-b.md` ; `src/shared/privacy-dashboard.ts:1-3` |
| Notes liées au site entier, rappel automatique sur la page | Les notes d'une page ou d'un espace existent ; l'écart est le lien au site entier. | Vivaldi (notes avec lien de page) | ✓ https://vivaldi.com/desktop/ ; `src/shared/notes.ts:32` |

## 16. Top 10 final

Classement fait sur l'adéquation au projet (vie privée locale, identité Arc, petit coût), puis sur le nombre de navigateurs qui l'ont. Indicatif, rien n'est codé.

| # | Fonction | Raison |
|---|---|---|
| 1 | Blocage des cookies tiers comme réglage propre | Le réglage de vie privée le plus connu (5 navigateurs majeurs), local, et au cœur de la promesse « pas de pistage ». |
| 2 | Interrupteur JavaScript par site | Contrôle fin, simple, dans le panneau du site, local ; 5 navigateurs majeurs. |
| 3 | Préfixes `*`, `^`, `@bookmarks`, `@history` dans la barre de commandes | Prolonge ce qui fait l'identité de Lucium (`>` et `@` existent) à très faible coût. |
| 4 | Permission « cette fois seulement » | Complète les permissions web sans rien envoyer ; changement visible et sûr. |
| 5 | Codes à usage unique (TOTP) dans le coffre local | Rend le coffre complet sans compte ni serveur ; aucune trace aujourd'hui. |
| 6 | Navigation sûre en liste locale, éteinte par défaut | Protection hameçonnage la plus demandée (6 navigateurs majeurs), seule forme compatible avec « rien ne sort sans choix ». |
| 7 | Contournement des redirections de suivi et de AMP | Fonctions de blocage locales, sans service, qui complètent le bloqueur existant. |
| 8 | Effacement de l'historique par plage et purge automatique | Maîtrise de ses données, locale ; manque simple et évident. |
| 9 | Vue d'ensemble des onglets en grille de vignettes | Retrouver une page sans changer la colonne latérale ; fonction optionnelle. |
| 10 | Mises à jour du moteur sans mise à jour de l'app, et avis de mise à jour urgente | Rejoint le but premier du projet : suivre Chromium sans tout casser. |

## 17. Écartées

### Heurte un principe (`GOVERNANCE.md`, `AGENTS.md` §5)

| Fonction | Raison |
|---|---|
| Partager un espace ou un dossier par lien (Arc) ; Espaces de travail partageables (Edge) | Synchronisation et compte par serveur. |
| Section « onglets iCloud » de la page de démarrage Safari | Synchronisation par serveur. |
| Rangement automatique par modèle hébergé (Edge, Arc) | IA en ligne ; le rangement local par site existe déjà. |
| Macros et agents (Opera Aria, Edge Copilot Mode) | Assistant et agent IA. |
| VPN intégré ; relais iCloud Private Relay ; protection de l'IP en navigation privée (Chrome) | Compte, service tiers, parfois offre payante. |
| Fenêtre privée par Tor, nouveau circuit, circuit affiché, isolation par circuit, ponts Tor, sites `.onion`, IPFS | Dépendance réseau ou service non voulu ; hors identité. |
| Gestionnaire de clés d'accès synchronisé (trousseau iCloud, Google, 1Password) ; trousseau iCloud ; Apple Pay et Portefeuille | Compte et synchronisation par serveur ; `AGENTS.md` interdit de lire le trousseau. |
| Partage d'un mot de passe avec un proche ; adresse de courriel masquée (Hide My Email, @duck.com, Relay) | Compte et serveur. |
| Contrôle des fuites de mots de passe (partie « fuite » du Password Monitor) | Requête réseau sans choix explicite ; la partie locale est gardée. |
| Mode de protection « amélioré » (Chrome) ; détection d'arnaque au support technique par modèle ; analyse d'archives protégées côté serveur ; analyse d'un fichier téléchargé par hachage | Envoi de données ou service en ligne. |
| Notifications Web Push (page fermée) | Serveur tiers (service de push du fournisseur). |
| Notifications silencieuses automatiques (Chrome) | Décision fondée sur un service du fournisseur. |
| Préchargement des pages probables | Requêtes réseau non demandées. |
| Contrôle parental / profil supervisé (Family Link, Family Safety) | Compte. |
| Rapport d'audit des événements du navigateur vers un serveur de l'administrateur | Télémétrie. |
| Lens / OCR en ligne (Chrome) ; Duck Player | Service en ligne. |
| Handoff entre appareils Apple | Passe par le compte iCloud. |
| Remplissage automatique du code reçu par SMS ou courriel | Lit des messages d'une autre application ; touche la vie privée. |

### Hors identité (sobre, colonne latérale, extensions personnelles)

| Fonction | Raison |
|---|---|
| Barre d'onglets horizontale, sur n'importe quel bord, sur plusieurs rangées, défilement horizontal | Décision du chef : hors identité ; c'est aussi le rang 1 du fichier d'origine. |
| Piles d'onglets à deux niveaux, piles en accordéon, îlots d'onglets (Tab Islands), écran scindé dans un îlot | Modèles propres à Vivaldi et Opera ; Lucium a dossiers et arbre d'onglets. |
| Groupes d'onglets natifs (nom, couleur, repliable) ; enregistrer un groupe | Doublon des dossiers de Lucium ; les groupes n'existent que pour les extensions (`src/shared/tab-groups.ts`). |
| Page de démarrage à tuiles (Speed Dial), sections de la page de démarrage, dossier de signets en Speed Dial, fond d'écran du nouvel onglet, page d'accueil réglée par URL | Le nouvel onglet ouvre la barre de commandes ; page d'accueil à widgets déjà jugée hors projet (jugement tiré de `docs/competitive-gap-analysis.md`, absent du dépôt). |
| Barre de favoris sous la barre d'outils | Les favoris sont des tuiles dans la colonne latérale. |
| Barre d'état en bas, mode pause (Break Mode) | Fonctions propres à Vivaldi, contraires à la sobriété. |
| Toile libre (Easel) | Exclue explicitement (`docs/roadmap.md`) ; les notes rapides la remplacent. |
| Barre latérale d'applications avec catalogue (Opera) ; lecteur de musique et services audio dans la barre latérale ; playlist hors ligne | Les volets web couvrent le besoin sans catalogue. |
| Mode focus (retire les barres) | Mode compact et plein écran existent. |
| Retour au début, Avance rapide | Niche propre à Vivaldi. |
| Journeys, historique par calendrier, signets intelligents, requêtes enregistrées | Regroupements d'historique propres à Chrome et Firefox ; l'historique par jour existe (`history-days.ts`). |
| Bouton de recherche unifié ; chaînes de commandes ; Page Actions ; recherche par catégorie ; actions à taper dans la barre | La barre de commandes (`>`, `@`) et les Retouches couvrent ces usages. |
| Gestes personnalisés avec formes libres, à bascule (rocker), à la molette, avec Alt | Niche ; six gestes existent, seuls leur nombre d'actions et leur sensibilité sont gardés. |
| `userChrome.css`, Mods d'interface partageables (Zen, Vivaldi) | Casserait à chaque mise à jour de l'interface ; contraire à « mises à jour sans casse ». |
| Thèmes du navigateur installables ; menu « Personnaliser Chrome » ; thème programmé par heure | Lucium a les thèmes d'espace et l'apparence automatique du système. |
| Placer les panneaux à gauche ou à droite indépendamment des onglets | Lucium met la barre d'un seul côté ; réglage de niche. |
| Dictionnaire illustré, outils de grammaire (Edge) | Fonctions propres à Edge ; Microsoft marque les secondes comme retirées. |
| Collections (Edge) ; historique du presse-papiers (Windows) | Retirée d'Edge 149 ; aucun équivalent sur macOS. |
| Réorganiser, fusionner, faire pivoter les pages d'un PDF | Outil d'édition de PDF, hors d'un navigateur sobre. |
| Gestionnaire de profils nommés hors du navigateur ; accès au profil d'un autre navigateur | Lucium a profils, copies datées et export chiffré. |
| Notes sécurisées et pièces d'identité dans le coffre ; cartes de paiement enregistrées | Le coffre garde des identifiants seulement ; les cartes sont des données sensibles. |
| Extensions Manifest V2 avec blocage bloquant ; extensions Firefox (`.xpi`) ; magasins Edge Add-ons et Opera | Lucium reste sur le format Chrome et le Chrome Web Store (`extensions-strategy`). |
| Protection contre le vol de cookies de session (DBSC) | Dépend du site, de Chrome ; macOS « plus tard ». |
| Politiques gérées par l'administrateur ; liste de sites imposée ; mode entreprise (IE mode) ; gestion des extensions par politique ; installateur `.pkg` et MDM | Navigateur personnel, pas d'administration de flotte. |
| Mandataire par script PAC ; page « hors ligne » ludique ; protection des applications contre les pisteurs (Android) | Niche, ou hors macOS. |
| Pages Sécurité et Application des outils de développement ; Lighthouse ; panneaux Performance, limitation, capteurs, Rendu ; enregistreur de parcours ; débogage d'un autre appareil ; page de fonctions expérimentales (`chrome://flags`) | Les outils du moteur Electron suffisent ; un écran de drapeaux casserait à la mise à jour. |
| Écran d'isolation de site ; page de diagnostic du décodage matériel | Information de moteur, hors besoin. |
| Mode de sécurité renforcé sur les sites peu connus (JIT coupé) ; mode Lockdown | Réglage du moteur non pilotable par site ; Lockdown est un mode du système. |
| Widgets du Bureau ; liste de sites interdits protégée par code ; SafeSearch forcée | Hors identité (widgets) ; ces filtres relèvent du contrôle parental, écarté. |
| Niveaux de sécurité Standard / Plus sûr / Très sûr | Lucium a déjà ses niveaux de blocage et d'empreinte ; un niveau « JavaScript coupé » est couvert par l'interrupteur par site. |
| Protection d'empreinte active par défaut pour tous les sites ; force du « farbling » ; bruit sur les signaux WebGPU | Défaut déjà arbitré (éteint) ; Brave a retiré son mode strict ; WebGPU non mesuré. |
| Mode privé renforcé de Safari (« Private Browsing 2.0 ») | La fenêtre privée de Lucium existe ; son renforcement par défaut est couvert par la protection d'empreinte. |
| Gestion des sources de listes de filtres ; niveau « traqueurs sans pubs » distinct | Lucium a les listes personnalisées et les deux interrupteurs du bloqueur (`docs/fonctions.md`). |
| Partitionnement total des cookies (Total Cookie Protection) | Comportement du moteur, pas un choix à exposer. |
| Commande vocale ; préférence de langue des sous-titres | Réglages du système, non du navigateur. |
| Handoff, widgets | Voir ci-dessus. |

### Décision du chef

| Fonction | Raison |
|---|---|
| Export des mots de passe en CSV | Écarté : « Ancien coffre abandonné » (`ancien-coffre-0-2-15-abandonne`) ; seul l'import existe (`src/shared/password-csv.ts`). |
| Barre d'onglets horizontale | Décision du chef (voir ci-dessus). |
| Pack payant ou fonction réservée aux donateurs | Abandonné le 3 nov. 2026 ; Liberapay seul, sans contrepartie. |
| Remplacement de l'agent utilisateur par site | Déjà jugé « à écarter » (dans `docs/competitive-gap-analysis.md`, absent du dépôt) ; conclusion cohérente avec le projet. |
| Assistant IA, « Ask » dans la barre de commandes | Interdit ; seule exception : résumé local par Ollama. |
| Moteur de rendu autre que Chromium (WebKit, Gecko) ; fonctions CSS de WebKit ; limite HDR | Hors de portée d'Electron ; le moteur est un choix déjà fait. |
| Windows et Linux, mode sans fenêtre (headless), pilotage par WebDriver ou drapeau de débogage | macOS seulement pour cette version (3 nov.) ; `AGENTS.md` interdit d'ouvrir une fenêtre sans accord et la politique du débogueur refuse le drapeau. |
| Certificats client (mTLS), cartes à puce | Limite du moteur, documentée (`docs/limites-web.md`). |
| Envoi de l'onglet vers un téléviseur (Cast) | Routeur Cast absent d'Electron (`docs/limites-web.md`). |
| Traduction des sous-titres ou de l'audio (Live Caption) | Hors de portée du moteur ; Apple le fait au niveau du système. |

### Déjà présentes dans Lucium (grep dans `src/` et `docs/fonctions.md`)

| Fonction | Preuve |
|---|---|
| Liste des pages visitées au clic long sur Précédent / Suivant | `navigationHistory` dans `src/main/shell/browser-commands.ts:464` et `src/main/shell/context-menu-toolbar.ts:15`. |
| Menu d'actions d'onglets (ouverts et fermés récemment, avec recherche) | `tab-search`, onglets récemment fermés (`src/shared/closed-history.ts`), archive. |
| Corbeille d'onglets fermés | Rouvrir l'onglet fermé et l'archive existent. |
| Rangement automatique des onglets en dossiers par site | « Ranger les onglets… » (`src/shared/tab-grouping.ts`), local. |
| Blocage du chargement de traqueurs tiers ; bloqueur | `src/shared/blocker.ts` et `docs/fonctions.md`. |
| Traduction automatique à l'arrivée sur un site d'une langue choisie ; `about:translations` | « Langues et sites » dans les réglages ; traduction rapide (`src/shared/translate-quick.ts`). |
| Assistant d'import depuis les autres navigateurs | Guide d'import au premier lancement (README) ; import CSV des mots de passe (`src/shared/password-csv.ts`) ; l'import des cookies est impossible dans Electron. |
| Historique par jour | `src/shared/history-days.ts`. |
| Mode focus, plein écran | Mode compact (`src/shared/compact.ts`) et plein écran. |
| Capture de la page entière, source de la page, menu du Dock, export des signets, gestionnaire de tâches, correcteur orthographique, panneau de signets, résumé local, icônes d'espace, sélecteur d'émojis | Voir « Ce qui a été écarté » du fichier d'origine (§19). |
| Rappel d'onglet, mode concentration, recherche plein texte, position de défilement, export/import d'un espace | Codées depuis, dans les pull requests #188, #190, #189, #187 et #186, intégrées à `main` par la #207 (22 novembre 2026). |
| Passer un espace à un autre Mac sans serveur ; notes d'une page ou d'un espace | Export d'un espace (#186) ; `src/shared/notes.ts:32`. |
