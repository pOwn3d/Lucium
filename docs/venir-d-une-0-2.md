# Je viens d'une version 0.2.x

[English version](community/coming-from-0-2.md)

Depuis la 1.0.0 (11 novembre 2026), Lucium **ne lit pas les données d'une 0.2.x**. Au premier lancement, il ouvre un nouveau profil, vide. Ce n'est pas une panne, et aucune reprise automatique n'est prévue.

## Ce qui change

- Les espaces, les onglets, les favoris, l'historique et les réglages de la 0.2.x n'apparaissent pas.
- Vous êtes déconnecté de tous les sites.
- macOS redemande ses autorisations : caméra, micro, écran, navigateur par défaut.
- Le coffre de mots de passe est vide.
- Les liens de partage des Tweaks et les codes de thème faits avec une 0.2.x ne sont plus lus.

## Ce que deviennent les anciennes données

Le dossier de données de la 0.2.x reste sur votre Mac, sous l'ancien nom du projet, avec son coffre. Lucium 1.x ne le lit pas, ne le modifie pas et ne le supprime pas.

## Repartir

- **Mots de passe** : si vous en aviez fait un export CSV avant la mise à jour, importez-le dans le coffre. Supprimez ensuite ce fichier : il contient vos mots de passe en clair.
- **Favoris** : importez-les depuis un autre navigateur installé, ou depuis un fichier HTML de favoris.
- **Le reste** (espaces, réglages, thèmes, extensions) est à refaire.

Le détail des changements est dans le [journal des versions](../CHANGELOG.fr.md), à la version 1.0.0. Une question : [où demander de l'aide](../SUPPORT.md).
