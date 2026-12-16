# Contrastes mesurés : barre latérale, barre de la vue scindée, mini-fenêtre

Relevé du 16 décembre 2026. Chaque case est le **pire** rapport (WCAG 2.2) trouvé sur les couleurs d’espace mesurées, dans les deux apparences. Les tests recalculent ces paires à chaque exécution et échouent sous le seuil : `src/renderer/sidebar-token-contrast.test.ts` et `src/renderer/split-little-contrast.test.ts`. Calcul sur les feuilles et les jetons, sans rendu à l’écran : une image ou une vidéo derrière la barre n’est pas mesurée.

## Barre latérale (`sidebar.css`)

Couleurs : les dix couleurs nommées, noir, blanc, 24 teintes saturées et les vingt thèmes prêts. Seuil : 4,5 : 1.

| Encre | Fond | Clair | Sombre |
|---|---|---|---|
| texte | la couleur de l’espace | 9,51 | 9,34 |
| texte secondaire et glyphes | la couleur de l’espace | 5,68 | 6,90 |
| texte | une ligne au survol | 8,41 | 7,35 |
| texte secondaire et glyphes | une ligne au survol | 5,02 | 5,42 |
| texte | une ligne enfoncée | 7,68 | 6,14 |
| texte secondaire et glyphes | une ligne enfoncée | 4,58 | 4,53 |
| texte | la tuile d’un favori | 14,54 | 7,94 |
| texte secondaire et glyphes | la tuile d’un favori | 7,61 | 5,66 |
| texte | l’onglet affiché | 15,73 | 9,62 |
| texte secondaire et glyphes | l’onglet affiché | 8,24 | 6,86 |

## Barre de la vue scindée (`split-bar.css`)

Couleurs : la couleur par défaut, les dix couleurs nommées et les vingt thèmes prêts. « Renforcé » : contraste augmenté, demandé par le système ou forcé dans les Réglages (le pire des deux apparences).

| Élément | Seuil | Clair | Sombre | Renforcé |
|---|---|---|---|---|
| texte de la barre | 4,5 | 6,67 | 4,62 | 4,62 |
| proportion (« 50/50 »…) | 4,5 | 6,67 | 4,62 | 4,62 |
| proportion au survol | 4,5 | 12,91 | 5,51 | 5,51 |
| proportion choisie | 4,5 | 12,91 | 5,51 | 5,51 |
| contour de la proportion choisie | 3 | 6,67 | 4,62 | 4,62 |
| anneau de focus | 3 | 7,66 | 3,98 | 3,98 |
| bulle « 62 / 38 » | 4,5 | 14,77 | 15,42 | 14,77 |
| bord de la barre, sur l’espace (contraste renforcé) | 3 | — | — | 9,83 |

## Mini-fenêtre (`little.css`)

Couleurs : la couleur par défaut, les dix couleurs nommées et les vingt thèmes prêts. « Renforcé » : contraste augmenté, demandé par le système ou forcé dans les Réglages (le pire des deux apparences).

| Élément | Seuil | Clair | Sombre | Renforcé |
|---|---|---|---|---|
| titre, dans le champ | 4,5 | 8,87 | 7,75 | 7,75 |
| adresse, dans le champ | 4,5 | 4,93 | 4,86 | 7,75 |
| précédent, suivant, actualiser, copier | 3 | 3,10 | 3,27 | 7,75 |
| les mêmes, au survol | 3 | 7,50 | 6,19 | 6,19 |
| leur anneau de focus, dans le champ | 3 | 3,20 | 3,30 | 3,20 |
| « Ouvrir dans la fenêtre » | 4,5 | 4,62 | 5,15 | 4,62 |
| « Ouvrir dans la fenêtre », au survol | 4,5 | 6,12 | 6,61 | 6,12 |
| sa touche (⌘O) | 4,5 | 4,62 | 5,15 | 4,62 |
| sa touche, au survol | 4,5 | 6,12 | 6,61 | 6,12 |
| son anneau de focus | 3 | 4,62 | 5,15 | 4,62 |
| épingle « Garder ouvert » | 3 | 3,10 | 3,27 | 7,75 |
| épingle au survol | 3 | 8,67 | 7,75 | 7,75 |
| épingle enfoncée | 3 | 7,74 | 5,57 | 5,57 |
| anneau de focus de l’épingle | 3 | 3,73 | 4,21 | 3,73 |
| texte du bandeau | 4,5 | 12,64 | 11,23 | 11,23 |
| icône du bandeau | 3 | 3,29 | 4,08 | 11,23 |
| icône d’une fenêtre gardée | 3 | 4,76 | 5,70 | 4,76 |
| lien du bandeau au survol | 4,5 | 10,61 | 8,75 | 8,75 |
| anneau de focus du lien du bandeau | 3 | 4,09 | 4,47 | 4,09 |
