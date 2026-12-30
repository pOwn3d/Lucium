# Documentation

Les documents de ce dossier sont en français. Pour installer, construire et utiliser Lucium, commencer par le [README](../README.fr.md) ; pour contribuer, par [CONTRIBUTING.fr.md](../CONTRIBUTING.fr.md).

## Fonctionner et utiliser

- [venir-d-une-0-2.md](venir-d-une-0-2.md) : passer d'une 0.2.x à la 1.x : ce qui n'est pas repris, ce qui reste sur le disque, comment repartir.
- [reglages.md](reglages.md) : la fenêtre des Réglages en une page (« Pour commencer », la recherche, les préréglages, « Plus de réglages », « Réglages modifiés », les sous-pages, « Fonctions en option »).
- [reglages-en-detail.md](reglages-en-detail.md) : ce que les aides courtes des Réglages ne disent pas : limites, cas à part, ce qui part vers le réseau.
- [fonctions.md](fonctions.md) : chaque fonction optionnelle, son réglage, sa valeur par défaut, ce qu'elle coûte et ce que libère sa désactivation.
- [synchronisation.md](synchronisation.md) : la synchronisation Mac ↔ iPhone sur le réseau local (phase 2 de la version iOS, [ios.md](ios.md) §13) : appairage par QR, TLS 1.3 épinglé, messages, fusion à trois voies, ce qui ne se synchronise jamais ; **spécification, en grande partie implémentée** (Mac et iPhone ; ce qui reste à brancher est dit en tête du document).
- [recherche.md](recherche.md) : la barre de commandes (sources des propositions, mots-clés « ! », calculatrice) et la recherche dans la page.
- [gestionnaire-mots-de-passe.md](gestionnaire-mots-de-passe.md) : le coffre de mots de passe local, son modèle de menace et ses choix.
- [traduction-locale.md](traduction-locale.md) : la traduction des pages sur la machine et l'interface traduite.
- [telechargements-reprise.md](telechargements-reprise.md) : la reprise d'un téléchargement après un redémarrage.
- [api-materielles.md](api-materielles.md) : WebHID, WebUSB et Web Serial.
- [limites-web.md](limites-web.md) : ce que le web fait ailleurs et pas, ou pas tout à fait, dans Lucium (notifications push, Bluetooth, certificats client, partage d'un onglet, popups et cadres).
- [cles-d-acces.md](cles-d-acces.md) : les clés d'accès (passkeys, WebAuthn) : ce qui est établi, ce qui a été mesuré, ce qui reste à mesurer, et la sonde pour le mesurer.
- [accessibilite.md](accessibilite.md) : l'accessibilité de l'interface (lecteur d'écran, clavier).
- [design/annotation-partage-fenetre.md](design/annotation-partage-fenetre.md) : l'annotation de ce que l'on montre pendant le partage d'une fenêtre.
- [design/capture-du-son-d-un-onglet.md](design/capture-du-son-d-un-onglet.md) : le son d'un onglet remis à une extension par une page d'aide et un lien local, et pourquoi pas par une demande de média de la page.
- [roadmap.md](roadmap.md) : ce qui est disponible, prévu ou exclu.

## Extensions

- [extensions-compatibilite.md](extensions-compatibilite.md) : la compatibilité des extensions les plus répandues.
- [etude-extensions.md](etude-extensions.md) : ce qui manque face à Chrome pour les extensions, mesuré le 11 décembre 2026.
- [compat-extension-claude.md](compat-extension-claude.md) : l'extension Claude dans Lucium, un cas réel d'extension à panneau latéral.

## Construire, mesurer et publier

- [architecture.md](architecture.md) : la structure du code, le port moteur et la mise à jour de Chromium sans casse.
- [mise-a-jour-chromium.md](mise-a-jour-chromium.md) : la procédure de mise à jour d'Electron et de Chromium.
- [drm.md](drm.md) : construire et signer la variante DRM (Widevine).
- [plateformes.md](plateformes.md) : Windows, Linux, Mac Intel et Homebrew.
- [signature-windows-candidature.md](signature-windows-candidature.md) : signature de l'installeur Windows par la SignPath Foundation, textes préparés, caducs depuis le 22 décembre 2026 (aucune candidature en cours, rien n’est signé).
- [homebrew.md](homebrew.md) : le cask Homebrew, son générateur (`scripts/make-cask.mjs`) et le tap du projet, `pOwn3d/homebrew-lucium`.
- [performance.md](performance.md) : la mesure de la mémoire et du processeur (`pnpm perf`).
- [comparatif-navigateurs.md](comparatif-navigateurs.md) : le banc de comparaison avec d'autres navigateurs (`pnpm bench:browsers`).
- [licences-tierces.md](licences-tierces.md) : les licences des composants tiers.
- [images/](images/README.md) : les règles des captures d'écran de la documentation.
- [ios.md](ios.md) : l'étude de la version iPhone et iPad (en préparation, non publiée).
- [design/extensions-en-onglet.md](design/extensions-en-onglet.md) : les extensions dans un onglet.
- [community/homebrew.md](community/homebrew.md) : Homebrew, côté communauté.
- [community/code-signing-policy.md](community/code-signing-policy.md) : la politique de signature du code.
- [contraste-fonds-video.md](contraste-fonds-video.md) : le contraste des fonds vidéo.
- [captures-du-site.md](captures-du-site.md) : les captures et le film du site public (`pnpm captures:site`, `pnpm film:site`).
- [demo-state.md](demo-state.md) : le mode démonstration `--demo-state` (écrans impossibles à atteindre sur une machine vierge, données fictives, profil temporaire).

## Études et rapports datés

Chacun est écrit à une date et n'est pas remis à jour : à lire comme l'état du jour, pas comme la description du code d'aujourd'hui. Une étude ne dit pas que la chose est en place.

- [etude-mode-strict-fuseau-langue.md](etude-mode-strict-fuseau-langue.md) : le mode strict, le fuseau et la langue au niveau du moteur (15 décembre 2026).
- [etude-rust.md](etude-rust.md) : passer des parties de Lucium en Rust ; l'avis de l'étude est de ne pas en introduire, la décision est celle du responsable (§ 7).
- [etude-synchro-mac.md](etude-synchro-mac.md) : synchroniser les Mac d'une même personne sans compte ni serveur (carte 1590, 14 décembre 2026) ; étude seule.
- [securite-synchronisation.md](securite-synchronisation.md) : la revue de sécurité de la synchronisation Mac et iPhone (carte 448, 18 et 19 novembre 2026).
- [fonctionnalites-manquantes-2026-11.md](fonctionnalites-manquantes-2026-11.md) : ce qui manque à Lucium face aux autres navigateurs (21 novembre 2026) ; une liste, rien n'est codé.
- [fonctionnalites-manquantes-filtre-2026-11.md](fonctionnalites-manquantes-filtre-2026-11.md) : la même liste, filtrée sur les principes et l'identité du projet (carte 744).
- [maj-auto-windows-linux-2026-11.md](maj-auto-windows-linux-2026-11.md) : les mises à jour automatiques sur Windows et Linux (carte 819, 23 novembre 2026) ; étude seule.
- [signature-windows-signpath-2026-11.md](signature-windows-signpath-2026-11.md) : la signature gratuite de l'installeur Windows par la SignPath Foundation (carte 822, 23 novembre 2026) ; étude seule.

## Communauté (en anglais)

- [community/index.md](community/index.md) : les façons de contribuer et où en parler.
- [community/coming-from-0-2.md](community/coming-from-0-2.md) : la même page en anglais que [venir-d-une-0-2.md](venir-d-une-0-2.md).
- [community/maintainers.md](community/maintainers.md) : la relecture, l'intégration, les réglages du dépôt et son adresse.
- [community/public-repository.md](community/public-repository.md) : comment le dépôt public a été créé, par un seul commit, et ce qui a été contrôlé avant.
- [community/release-process.md](community/release-process.md) : la publication d'une version, la signature et la notarisation.
- [community/translations.md](community/translations.md) : les traductions de l'interface et de la documentation.
