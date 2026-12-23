# Médias générés par intelligence artificielle

[English version](NOTICE-MEDIA.md)

Certains médias distribués avec Lucium ou publiés avec lui n'ont été ni dessinés, ni filmés, ni composés par une personne : ils ont été générés par intelligence artificielle. Cette page dit lesquels, d'où ils viennent, et quelle licence ils ont : aucune. C'est une déclaration du mainteneur, pas un avis juridique.

## Quels médias

| Média | Où | Distribué |
|---|---|---|
| Vingt-deux vidéos de fond et leurs vingt-deux vignettes | `resources/backgrounds/lucium-*.mp4` et `lucium-*.jpg` | Dans ce dépôt et dans l'application pour macOS, Windows et Linux (les « Vidéos de Lucium » du fond d'un espace). |
| La musique du film de présentation | Ni dans ce dépôt, ni dans l'application | Avec le film, sur [lucium.app](https://lucium.app) |

## D'où ils viennent

- **Les vidéos** ont été générées avec le service en ligne Higgsfield (neuf le 6 novembre 2026, cinq les 4 et 5 décembre 2026, huit le 17 décembre 2026, date de leurs fichiers), par l'abonnement payant du mainteneur : une image fixe (modèle GPT Image 2.6), puis son animation (modèle MiniMax H3, Wan 3.0 ou Kling 3.0, selon la vidéo). Pour les neuf de novembre, le projet a ensuite réduit trois d'entre elles, fondu la boucle sur une seconde, encodé les fichiers et pris les vignettes, avec ffmpeg. Le 23 décembre 2026, le graphiste du projet a assombri le ciel des aurores boréales (`aurores-boreales`) à partir de ce fichier et l'a réencodé, pour que le texte de la barre latérale se lise dessus. Pour les cinq de décembre et les huit du 17 décembre, il a seulement pris les vignettes : les vidéos sont les fichiers tels que le service les a rendus. Le tableau des modèles et des réglages est dans [`resources/backgrounds/README.md`](resources/backgrounds/README.md).
- **Contraste du texte sur les vidéos.** La barre latérale pose sur chaque vidéo un voile noir uni pour que son texte blanc se lise (les chiffres sont dans [`docs/contraste-fonds-video.md`](docs/contraste-fonds-video.md)).
- **La musique du film** a été générée avec Higgsfield elle aussi. C'est le mainteneur qui le dit ; le dépôt ne contient ni le fichier, ni la trace de la date et du modèle.
- Les textes donnés au service ne sont pas dans le dépôt, ni les fichiers d'origine des neuf vidéos de novembre.
- Les cinq de décembre ont été animées par Kling 3.0 (720p, 5 secondes, son coupé) : une le 4 décembre, quatre le 5.
- Les huit du 17 décembre (quatre de jeux sans aucun nom de jeu, quatre de nature) ont le même format (720×1276, 5 secondes, sans piste audio) et les deux mêmes manifestes C2PA que les cinq de décembre, dont l'un nomme Kling AI ; la version du modèle n'est pas écrite dans les fichiers, et le dépôt ne contient pas les textes donnés au service.

## Leur licence : aucune

- Ces médias ne sont **pas sous la GPL-3.0-or-later** du code, **pas sous une licence Creative Commons**, ni sous aucune autre licence libre.
- Le mainteneur les distribue avec Lucium (les vidéos : pour macOS, Windows et Linux) en s'appuyant sur les conditions du service, lues dans leur version du 23 octobre 2026, avant les treize vidéos de décembre, puis relues le 22 décembre 2026 dans leur version du 16 décembre 2026 : le service ne revendique pas la propriété de ce qu'il génère, n'en restreint pas l'usage commercial et permet d'en transmettre les droits. Les conditions de chaque modèle utilisé par le service n'ont pas été lues.
- **Ce projet ne donne aucune licence sur ces médias et ne promet aucun droit de les réutiliser.** Savoir si vous pouvez les copier, les modifier ou les distribuer, en dehors de la transmission de Lucium tel quel, dépend des conditions du service et de ses modèles, et de la loi de votre pays. Cette page ne le tranche pas.
- Deux choses que ces conditions interdisent, telles que le mainteneur les a lues : entraîner un modèle avec ces médias, et retirer les signaux de provenance d'un fichier généré.

Si vous distribuez une version modifiée de Lucium sans vouloir dépendre de cela, retirez les quarante-quatre fichiers de `resources/backgrounds/` et leurs entrées de `src/shared/builtin-backgrounds.ts`, la liste que lit l'application.

## Marques de provenance

Des neuf vidéos du 6 novembre 2026, huit sont gardées telles qu'elles ont été montées : elles ne sont pas réencodées, pour que toute marque de provenance qu'elles portent y reste. Ce qui a été lu dans les neuf fichiers le 11 novembre 2026 : aucun relevé de provenance dans le conteneur (pas de manifeste C2PA), et l'étiquette de l'encodeur, ffmpeg. La neuvième, `aurores-boreales`, a été remplacée le 23 décembre 2026 par le fichier assombri et réencodé, copié octet pour octet tel qu'il a été remis. Ce fichier porte un manifeste C2PA que le précédent n'avait pas : il nomme Anthropic (l'assistant Claude) et dit que Claude a fourni le fichier à la demande d'un utilisateur et a pu en créer ou modifier le contenu, l'origine étant de confiance inconnue. Ce n'est pas un relevé de la génération de l'image. Ce qui a été lu le 23 décembre 2026 : l'empreinte du manifeste concorde avec le fichier ; sa signature et sa chaîne de certificats n'ont pas été vérifiées. Il est gardé tel quel. Les cinq vidéos de décembre 2026 et les huit du 17 décembre 2026 sont les fichiers rendus par le service, octet pour octet : chacune porte deux manifestes C2PA. Dans le premier, l'action de création nomme Kling AI et dit que le média vient d'un algorithme entraîné (`trainedAlgorithmicMedia`). Le manifeste actif, de Higgsfield AI, prend le fichier du premier pour parent et déclare aussi un filigrane (`c2pa.watermarked.unbound`). Ce qui a été lu le 5 décembre 2026, sur les cinq vidéos des 4 et 5 décembre seulement : l'empreinte du manifeste actif concorde avec le fichier ; sa signature et sa chaîne de certificats n'ont pas été vérifiées. Une marque cachée dans l'image elle-même, comme ce filigrane déclaré, ne peut pas être lue d'ici. Ne nettoyez pas et ne réencodez pas ces fichiers pour retirer une telle marque.

Les icônes SVG du graphiste `store`, `proxy` et `annotate` portaient des métadonnées C2PA. Elles ont été retirées dans le dépôt (`src/renderer/ui/icons/`) : les fichiers gardés ici n'en portent pas.
