# Contraste des fonds vidéo de Lucium

Généré par `LUCIUM_WRITE_CONTRAST_REPORT=1 pnpm vitest run src/shared/builtin-contrast.test.ts` à partir de `scripts/background-contrast/results.json` (mesures de `scripts/background-contrast/measure.mjs`, ffmpeg seul, aucune application lancée). Ne pas éditer à la main.

## Critère (carte 2062, planche FV03)

- **Rendu** : un voile noir uni, sans flou, sur toute la barre, sous du texte blanc ; aucune ombre de texte. L’onglet à l’écran a une pastille sombre (noir à 55 %).
- **Où** : sous les lignes de la barre, sur trois zones : le texte (4 à 82 % de la largeur), les icônes de gauche (4 à 14 %) et de droite (86 à 96 %). C’est une approximation de `sidebar.css`, sans relevé sur une fenêtre réelle.
- **Quand** : dix images par seconde sur toute la boucle.
- **Quoi** : le **90e centile** de la luminance des pixels de la zone, image par image ; la plus claire est retenue. Seuils : **4,5:1** le texte, **3:1** les icônes.
- **Cadrages mesurés** (5) : **par défaut** : boîte 0.45, vidéo à 50 % ; boîte 0.3, vidéo à 50 % ; boîte 0.6, vidéo à 50 % ; boîte 0.45, vidéo à 25 % ; boîte 0.45, vidéo à 75 %. Les extrêmes ne sont pas mesurés.
- **Plancher** : le voile d’une vidéo ne descend pas sous la valeur livrée tant que les lettres sont claires, réglage de la personne compris. Sous des lettres claires, le voile est aussi toujours uni : « Côté du texte » n’est pas proposé, et un réglage enregistré avec lui est dessiné uni. Avec des lettres sombres choisies à la main, rien n’est imposé.

## Résultat par vidéo, avec le voile livré

La dernière colonne donne la part des pixels sous les lignes, sur toute la boucle et tous les cadrages, où le texte reste sous 4,5:1 : le critère au 90e centile en admet jusqu’à 10 %.

| Vidéo | Voile livré | Pire texte (≥ 4,5) | Sur quoi | Pire icône de gauche (≥ 3) | Icônes de droite sans pastille | Pastille | Avec pastille (≥ 3) | Pixels sous 4,5:1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| aurores-boreales | 25 % | 5.41 | cadrage 0.3 / 50 %, à 3.7 s | 4.07 | 3.86 | 0 % | 3.86 | 4.9 % |
| temple-brume | 15 % | 5.57 | cadrage 0.3 / 50 %, à 2.2 s | 4.52 | 5.96 | 0 % | 5.96 | 3.0 % |
| serre-lucioles | 15 % | 12.10 | cadrage 0.45 / 75 %, à 4.8 s | 9.59 | 6.44 | 0 % | 6.44 | 0.3 % |
| village | 15 % | 7.53 | cadrage 0.45 / 25 %, à 2.5 s | 5.79 | 6.28 | 0 % | 6.28 | 1.3 % |
| foret | 15 % | 10.05 | cadrage 0.45 / 75 %, à 2.8 s | 8.16 | 3.78 | 0 % | 3.78 | 0.7 % |
| montagnes | 15 % | 7.52 | cadrage 0.45 / 75 %, à 3.6 s | 4.64 | 4.60 | 0 % | 4.60 | 2.2 % |
| ville-cyberpunk | 15 % | 9.45 | cadrage 0.45 / 75 %, à 5.2 s | 8.06 | 5.60 | 0 % | 5.60 | 0.8 % |
| fonds-marins | 15 % | 6.85 | cadrage 0.3 / 50 %, à 4.6 s | 5.91 | 6.46 | 0 % | 6.46 | 2.6 % |
| hublot-spatial | 15 % | 15.77 | cadrage 0.3 / 50 %, à 9.2 s | 11.83 | 10.62 | 0 % | 10.62 | 1.0 % |
| taverne | 15 % | 13.79 | cadrage 0.6 / 50 %, à 2.5 s | 5.82 | 9.21 | 0 % | 9.21 | 0.3 % |
| ile-flottante | 35 % | 5.37 | cadrage 0.6 / 50 %, à 3.8 s | 4.35 | 4.17 | 0 % | 4.17 | 0.6 % |
| route-synthwave | 15 % | 10.06 | cadrage 0.3 / 50 %, à 2.4 s | 10.80 | 10.86 | 0 % | 10.86 | 1.8 % |
| chambre-pluie | 15 % | 9.86 | cadrage 0.45 / 75 %, à 2.8 s | 8.48 | 5.73 | 0 % | 5.73 | 0.8 % |
| bateau-pirate | 20 % | 5.02 | cadrage 0.45 / 25 %, à 2.7 s | 3.43 | 4.80 | 0 % | 4.80 | 4.9 % |
| arcade-nuit | 15 % | 12.38 | cadrage 0.45 / 75 %, à 0.8 s | 12.40 | 2.01 | 25 % | 3.15 | 1.0 % |
| blocs-chutants | 35 % | 4.51 | cadrage 0.45 / 75 %, à 1.1 s | 5.46 | 3.29 | 0 % | 3.29 | 5.5 % |
| pixel-plateformes | 30 % | 4.84 | cadrage 0.45 / 75 %, à 4.3 s | 6.00 | 3.46 | 0 % | 3.46 | 5.1 % |
| console-retro | 15 % | 13.58 | cadrage 0.45 / 75 %, à 3.6 s | 12.07 | 2.49 | 15 % | 3.18 | 0.8 % |
| dunes | 15 % | 6.53 | cadrage 0.45 / 75 %, à 0.1 s | 6.58 | 3.13 | 0 % | 3.13 | 1.4 % |
| cerisiers-etang | 45 % | 5.02 | cadrage 0.3 / 50 %, à 4.2 s | 4.25 | 4.27 | 0 % | 4.27 | 0.1 % |
| lavande | 30 % | 4.53 | cadrage 0.45 / 75 %, à 4.9 s | 4.31 | 3.05 | 0 % | 3.05 | 7.6 % |
| cascade-mousse | 15 % | 6.37 | cadrage 0.45 / 75 %, à 1.6 s | 9.45 | 3.48 | 0 % | 3.48 | 2.9 % |

## L’exception des aurores

Décision du chef (22/12) : les reflets les plus vifs des aurores boréales restent sous 4,5:1, ce sont des éclats brefs dans la boucle. Mesuré avec le voile livré (25 %) : 4.9 % des pixels sous les lignes. Le 90e centile, lui, tient les 4,5:1.
