# Mini-fenêtre d'appel — contraintes de la maquette

Maquette : `index.html` (statique ; `?lang=en` pour l'anglais ; rien à lancer). Couleurs : rôles de `src/renderer/tokens.css` seulement. Les contraintes d'usage et les textes FR/EN sont écrits sur la page. Carte LUC-448, note [faisabilité] : variante 3.

## Choix faits
- Entrée « Mini-fenêtre d'appel » dans Fichier, sous « Image dans l'image », présente seulement s'il y a un appel ; un appel : direct ; plusieurs : sous-menu « titre — site », celui déjà sorti est coché (le choisir montre la fenêtre).
- Menu de l'onglet : « Mettre l'appel en mini-fenêtre » / « Ramener l'appel dans l'onglet ».
- Sur un onglet en appel, « Image dans l'image » ouvre aussi la mini-fenêtre (jamais la seule caméra).
- Avertissement de partage : bandeau dans la mini-fenêtre quand Lucium a accordé un partage d'écran (« Compris » le retire jusqu'à la prochaine ouverture) ; ligne permanente à la place de la page dans la grande fenêtre.
- Pas d'état de chargement : la vue est déplacée, rien ne se charge.

## À respecter au développement
- La page est placée **sous** le bandeau (et sous l'avertissement) : `loan.place` reçoit le reste de la fenêtre. Pas de `setAspectRatio`.
- `⌘W` doit être intercepté **aussi sur la page prêtée** (elle a le focus), pas seulement sur le bandeau : sinon il ferme l'onglet de la grande fenêtre et raccroche.
- Fermer = fin « quiet » (aucune pause de la vidéo, contrairement à la vidéo flottante) ; « Revenir à l'onglet » = fin « back ».
- `lendView` rend la vue à toute navigation de document : à essayer sur Zoom (salle d'attente, entrée en réunion), sinon la fenêtre se fermera seule.
- `lendView` refuse (page d'erreur, mode lecture) : notification d'échec, jamais de silence.
- `Page.usesCapture` reste vrai après la fin de l'appel jusqu'à la navigation suivante : l'onglet reste proposé ; un suivi des pistes actives serait plus juste.
- Verrouillage de Lucium ou de l'espace, fermeture de l'onglet, plantage : la vue est rendue, la fenêtre disparaît.
- Clavier : « Montrer la mini-fenêtre » lui donne le focus ; F6 passe du bandeau à la page et retour ; Échap reste à la page. L'ouverture ne vole pas le focus (`showInactive`).
- Taille et position gardées pour la session ; départ en bas à droite de l'écran de la fenêtre, à 16 px.
- Textes : clés nouvelles dans `i18n-fr.ts` et `i18n-en.ts` (et les autres catalogues présents) ; « Revenir à l'onglet » réutilise `floating-video.revenir-a-l-onglet`.

## Non prouvé
Aucun essai en réunion (Meet, Zoom, Teams) ; taille minimale ; comportement des sites en petit ; lecteur d'écran ; Windows et Linux.
