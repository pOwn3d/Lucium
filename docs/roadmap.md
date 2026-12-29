# Feuille de route

Ce que Lucium fait aujourd'hui, ce qui est prévu et ce qui est exclu. Le détail de chaque fonction, avec son réglage et sa valeur par défaut, est dans [`fonctions.md`](fonctions.md) et le [README](../README.fr.md). Ce qui reste à faire se suit dans les issues du dépôt.

## État de la version

- **Version en préparation : 1.1.23** ([`CHANGELOG.md`](../CHANGELOG.md), datée du 17 décembre 2026). Le Mac sort d’abord, sur le canal de test ; Windows et Linux suivent sous le même numéro. Au 17 décembre 2026, la dernière Release GitHub publiée est `v1.1.21` ; la Release de la 1.1.22 est en brouillon.
- **macOS sur Apple silicon** : version stable.
- **Windows et Linux** : bêta non signée (installeur `.exe`, paquets `.deb` et AppImage, x64 et arm64), jointe à la Release GitHub. SmartScreen avertit à l'installation. Les mises à jour se font à la main : il n'y a pas de flux stable pour Windows ni pour Linux ([`plateformes.md`](plateformes.md), §8.3 et §8.5).
- **Mac Intel** : bêta x64 sur le canal de test depuis la 1.1.17, jamais essayée sur un Mac Intel ; Netflix et Touch ID n'y sont pas vérifiés. La 1.1.23 aura elle aussi sa build x64, en bêta ([`plateformes.md`](plateformes.md), §6).

## Disponible (macOS sur Apple silicon)

- **Barre latérale verticale** : espaces avec leur profil isolé et leur thème, favoris, onglets épinglés, dossiers imbriqués, onglets du jour, archivage automatique, glisser-déposer, sélection multiple.
- **Barre de commandes** (⌘T, ⌘L) : adresses, recherche, onglets ouverts et archivés, actions, recherche dans un site, complétion en ligne, suggestions, calculatrice.
- **Fonctions de navigation** : vue scindée (2 à 4 volets), Coup d'œil, Mini-fenêtre pour les liens d'autres applications, Retouches, image dans l'image automatique, contrôles média, captures, éditeur de thème d'espace, fenêtre Réglages, raccourcis modifiables, routage des liens, fenêtres multiples et fenêtre privée.
- **Ajouts de Lucium** : veille et gel des onglets, effacement des données d'un site, bloqueur de publicités et de traqueurs, mode lecture, visionneuse PDF, gestionnaire de mots de passe local, verrouillage, export chiffré, traduction de page sur ce Mac, résumé de page par un modèle local, en option (Ollama sur ce Mac ou sur un ordinateur du réseau local), et les autres options listées dans [`fonctions.md`](fonctions.md).
- **Synchronisation entre vos Mac par un dossier** (à partir de la 1.1.22, désactivée d'usine) : chaque Mac écrit un fichier chiffré dans le dossier que vous choisissez, sans connexion de Lucium ni serveur (principe 5 de [`GOVERNANCE.fr.md`](../GOVERNANCE.fr.md)). Pour passer un profil entier, l'export chiffré et « Restaurer les données… ».
- **Extensions Manifest V3**, non empaquetées ou depuis le Chrome Web Store, avec le panneau latéral, `chrome.debugger`, `chrome.identity`, `chrome.downloads`, la messagerie native et les raccourcis d'extension. L'extension Claude est le cas vérifié du panneau latéral : voir [`compat-extension-claude.md`](compat-extension-claude.md).
- **Import** depuis votre navigateur actuel (signets et historique ; espaces, onglets, dossiers, thèmes, favoris, vues scindées et Retouches quand il les a) ou depuis un fichier de signets.
- **Variante DRM** pour les vidéos protégées : c'est elle que le mainteneur publie ; voir [`drm.md`](drm.md).
- **Téléchargement signé et notarisé** : une image disque `.dmg`, signée avec un Developer ID et notarisée par Apple, publiée sur lucium.app.
- **Mise à jour depuis l'application** (macOS) : Lucium lit le flux de lucium.app, propose la nouvelle version et l'installe après votre clic ; un canal de test est en option (« Recevoir les versions de test »). Voir [`drm.md`](drm.md), section 12.
- **Clés d'accès (passkeys)**, état au 27 décembre 2026 : sur Mac, dans les builds signées depuis la 1.1.22, Lucium sert les clés créées avec Touch ID ; création et connexion ont réussi sur la 1.1.29 installée (`webauthn.io`, un Mac). Ces clés restent sur ce Mac. Une clé de sécurité, un téléphone, deux comptes pour un même site, la fenêtre privée à la main et Windows n'ont pas été essayés ; sous Linux, pas d'authentificateur intégré (vu avec la 1.1.16 en machine virtuelle le 7 décembre 2026), clé de sécurité et téléphone non essayés ([`cles-d-acces.md`](cles-d-acces.md)).

## Prévu

- **Essais à la main de Windows et de Linux** : aucune version de la bêta n'a été essayée à la main sur une machine réelle. Restent à faire, sur de vraies machines x64 et sur un bureau Linux ([`plateformes.md`](plateformes.md), §8.2 et §8.3).
- **Finitions de l'interface** : quelques états restent à finir (dossier épinglé ouvert ou fermé, onglet épinglé actif ou survolé, menus de favori et de dossier, animations, lecteur multimédia, thème clair de la barre de commandes).
- **Extensions** : couverture plus large des API `chrome.*` ([`extensions-compatibilite.md`](extensions-compatibilite.md) dit ce qui marche aujourd'hui).
- **Clés d'accès dans le gestionnaire de mots de passe** : à l'étude ([`cles-d-acces.md`](cles-d-acces.md), section 4).

## Exclu, par décision

- **Assistant IA** : ni discussion, ni agent qui agit sur les pages (principe 2 de [`GOVERNANCE.fr.md`](../GOVERNANCE.fr.md)). Seule exception : un résumé de page par un modèle local, en option.
- **Compte, synchronisation et partage cloud** : ils demandent un service.
- **Favoris « vivants »** (aperçus de messagerie ou d'agenda) : ils exigent des comptes et des API tierces.
- **Traduction de page par un service en ligne** : la traduction se fait sur ce Mac ([`traduction-locale.md`](traduction-locale.md)).
- **Easels et notes de la barre latérale** : exclus. Les « Notes rapides » de Lucium sont une fonction à part, gardée sur ce Mac.
- **Reprendre l'ordre des résultats de la barre de commandes d'un autre navigateur** : le code d'aucun autre navigateur n'est lu ; Lucium applique ses propres règles.

## Impossible dans Electron

Caster, un vrai flou d'arrière-plan derrière la barre de commandes, l'indicateur de caméra et de micro, le retour haptique, l'import des cookies et des mots de passe, et le choix « sur clic » ou « sur ces sites » de l'accès d'une extension aux sites.
