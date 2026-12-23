# Fonds vidéo de Lucium

Les vidéos proposées dans le panneau Fond d'un espace (« Vidéos de Lucium »). Elles sont livrées dans les ressources de l'application pour macOS, Windows et Linux (`electron-builder.yml`, `extraResources` de `mac`, de `win` et de `linux`), lues comme un média de l'utilisateur et jamais écrites ni supprimées (`src/shared/builtin-backgrounds.ts`, `src/main/media-storage.ts`).

Générées pour Lucium avec Higgsfield (abonnement payant du mainteneur), neuf le 6 novembre 2026, cinq les 4 et 5 décembre 2026 et huit le 17 décembre 2026 : une image fixe (GPT Image 2.6), animée en boucle avec la même image au début et à la fin, sans son. Les neuf de novembre sont en plus fondues sur une seconde au raccord (ffmpeg `xfade`) ; les treize de décembre ne sont pas montées.

| Fichier | Scène | Modèle vidéo |
| --- | --- | --- |
| `lucium-aurores-boreales.mp4` | Aurores boréales sur un lac gelé | MiniMax H3 (2K, réduite en 1080×1920) |
| `lucium-temple-brume.mp4` | Temple japonais dans la brume | MiniMax H3 (2K, réduite en 1080×1920) |
| `lucium-serre-lucioles.mp4` | Serre la nuit, pluie et lucioles | MiniMax H3 (2K, réduite en 1080×1920) |
| `lucium-village.mp4` | Village enneigé | Wan 3.0 (720×1280) |
| `lucium-foret.mp4` | Forêt au clair de lune | Wan 3.0 (720×1280) |
| `lucium-montagnes.mp4` | Montagnes dans la brume sous les aurores | Wan 3.0 (720×1280) |
| `lucium-ville-cyberpunk.mp4` | Ville néon sous la pluie | Wan 3.0 (720×1280) |
| `lucium-fonds-marins.mp4` | Méduses dans les fonds marins | Wan 3.0 (720×1280) |
| `lucium-hublot-spatial.mp4` | Planète vue d'un hublot | Wan 3.0 (720×1280) |
| `lucium-taverne.mp4` | Taverne de jeu de rôle en pixel art | Kling 3.0 (720×1276), 4 décembre |
| `lucium-ile-flottante.mp4` | Île flottante au crépuscule | Kling 3.0 (720×1276), 5 décembre |
| `lucium-route-synthwave.mp4` | Route synthwave vers un soleil néon | Kling 3.0 (720×1276), 5 décembre |
| `lucium-chambre-pluie.mp4` | Chambre de joueur sous la pluie | Kling 3.0 (720×1276), 5 décembre |
| `lucium-bateau-pirate.mp4` | Voilier et île au trésor au couchant | Kling 3.0 (720×1276), 5 décembre |
| `lucium-arcade-nuit.mp4` | Salle d'arcade la nuit, bornes allumées | Kling (720×1276), 17 décembre |
| `lucium-blocs-chutants.mp4` | Blocs translucides colorés empilés | Kling (720×1276), 17 décembre |
| `lucium-pixel-plateformes.mp4` | Plateformes flottantes en pixel art au crépuscule | Kling (720×1276), 17 décembre |
| `lucium-console-retro.mp4` | Chambre sombre, vieux téléviseur et console | Kling (720×1276), 17 décembre |
| `lucium-dunes.mp4` | Dunes de sable au crépuscule | Kling (720×1276), 17 décembre |
| `lucium-cerisiers-etang.mp4` | Cerisier en fleurs au bord d'un étang dans la brume | Kling (720×1276), 17 décembre |
| `lucium-lavande.mp4` | Champ de lavande au soleil couchant | Kling (720×1276), 17 décembre |
| `lucium-cascade-mousse.mp4` | Cascade moussue dans une forêt | Kling (720×1276), 17 décembre |

Encodage des neuf de novembre : H.264 `crf 26`, `+faststart`. Les vignettes `lucium-*.jpg` (180×320) sont prises à 2 s de chaque vidéo (pour les treize de décembre, recadrées de quelques points pour tomber en 9:16 : `crop=718:1276,scale=180:320`). Poids des vingt-deux vidéos le 17 décembre 2026 : 32,5 Mio (11,5 pour les neuf, 7,0 pour les cinq, 13,9 pour les huit du 17 décembre) ; le test borne chacune à 3 Mio (la plus lourde fait 2,9) et le total à 34 Mio, relevé de 20 pour les huit nouvelles : elles ajoutent 13,9 Mio, il reste 1,5 Mio de marge.

Chaque vidéo arrive avec un voile noir uni dont la force vient de la mesure de toute sa boucle (`docs/contraste-fonds-video.md`) : si une vidéo change, relancer `node scripts/background-contrast/measure.mjs` et ajuster `MIN_VEIL` dans `src/shared/builtin-backgrounds.ts`.

Aucune vidéo de banque d'images (Mixkit) ici : leur licence permet de s'en servir dans un projet, pas de les redistribuer telles quelles.

## Les aurores, le 23 décembre 2026

Le graphiste du projet a assombri le ciel de `lucium-aurores-boreales.mp4` à partir du fichier de novembre, puis l'a réencodé (même format : H.264, 1080×1920, 24 i/s, 219 images). Le fichier est copié tel quel ; il porte un manifeste C2PA qui nomme Anthropic (Claude), à ne pas retirer (détail dans [`NOTICE-MEDIA.fr.md`](../../NOTICE-MEDIA.fr.md)). Sa vignette est prise à 2 s (`scale=180:320:flags=lanczos`, `-q:v 4`).

## Les cinq de décembre 2026

Image fixe : GPT Image 2.6 « Sunburst » (qualité High, 2K). Animation : Kling 3.0, 720p, 5 s, son coupé, la même image en début et en fin (H.264, 720×1276, 24 i/s, 121 images, 0,9 à 2,1 Mio). Les fichiers sont ceux que le service a rendus : ni réencodés, ni coupés, ni fondus. La première et la dernière image sont proches sans être identiques.

## Les huit du 17 décembre 2026

Quatre fonds « jeux » (aucun nom de jeu, de marque ni de personnage) et quatre fonds nature, choisis parmi douze essais ; quatre autres essais, presque immobiles ou hors lot, ont été laissés de côté. Même format que les cinq de décembre (H.264, 720×1276, 24 i/s, 121 images, 0,6 à 2,9 Mio, sans piste audio). Copiés tels quels depuis `~/Movies/Lucium/fonds-jeux/` et `fonds-nature/` : ni réencodés, ni coupés, ni fondus ; un test fige l'empreinte de chaque fichier. Ils portent les deux mêmes manifestes C2PA (Kling AI, puis Higgsfield AI) ; la version du modèle n'est pas écrite dans les fichiers, le tableau la déduit du format.

## Origine

Ce que le dépôt établit :

- **Outil** : le service en ligne Higgsfield, avec l'abonnement payant du mainteneur. L'image fixe de départ vient du modèle GPT Image 2.6, l'animation du modèle indiqué dans le tableau (MiniMax H3, Wan 3.0 ou Kling 3.0).
- **Date** : le 6 novembre 2026 pour neuf, les 4 et 5 décembre 2026 pour cinq, le 17 décembre 2026 pour huit (date de leurs fichiers).
- **Ce qui a été fait ensuite, dans ce projet** : pour les neuf de novembre, la réduction en 1080×1920 de trois d'entre elles, le fondu d'une seconde au raccord, l'encodage et les vignettes ; pour les treize de décembre, les vignettes seules. Avec ffmpeg.
- **Ce que le dépôt ne contient pas** : les textes donnés au service pour générer les images et les animations (ceux de décembre, y compris ceux du 17, sont gardés par le mainteneur, hors du dépôt), et les fichiers d'origine des neuf de novembre avant le montage.

## Licence : aucune

**Ces quarante-quatre fichiers n'ont aucune licence libre.** Ils ne sont ni sous la GPL-3.0-or-later du reste du dépôt, ni sous une licence Creative Commons. Le mainteneur les distribue avec Lucium (pour macOS, Windows et Linux) en s'appuyant sur les conditions du service de génération, lues dans leur version du 23 octobre 2026 (avant les treize vidéos de décembre), puis relues le 22 décembre 2026 dans leur version du 16 décembre 2026 ; le projet ne promet à personne le droit de les réutiliser. La notice complète est à la racine : [`NOTICE-MEDIA.fr.md`](../../NOTICE-MEDIA.fr.md) (en anglais : [`NOTICE-MEDIA.md`](../../NOTICE-MEDIA.md)).

**Provenance des treize de décembre.** Chaque fichier porte deux manifestes C2PA : le premier, dont l'action de création nomme Kling AI (source `trainedAlgorithmicMedia`), et le manifeste actif, de Higgsfield AI, qui déclare aussi un filigrane (`c2pa.watermarked.unbound`, ni cherché ni lu dans l'image) ; un test fige son empreinte SHA-256 pour qu'il reste tel quel.

**Ne pas réencoder ces fichiers.** Ces conditions interdisent de retirer les signaux de provenance d'un fichier généré : les fichiers du dépôt ne sont pas encodés une nouvelle fois. Si une vidéo doit changer, la refaire depuis le fichier rendu par le service, et l'écrire ici.
