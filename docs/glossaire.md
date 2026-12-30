# Glossaire de l'interface

Un mot par chose, dans les trois catalogues. `src/shared/i18n-glossary.test.ts` vérifie la partie française.

| On écrit | Pas |
|---|---|
| barre de commandes | barre de commande |
| Archive (le lieu) | Archives |
| actualiser (une page, un onglet, l'interface) ; recharger seulement pour une extension relue depuis son dossier | recharger une page |
| fermer (ce que la personne fait à un onglet : il va dans l'archive) ; archiver seulement pour ce que Lucium fait seul (« Archiver les onglets d'Aujourd'hui inactifs ») | archiver l'onglet |
| les onglets d'Aujourd'hui | les onglets du jour |
| code de verrouillage (le verrou de Lucium) ; mot de passe principal (le coffre) ; mot de passe du fichier (une copie ou un export chiffré) ; phrase secrète seulement pour la synchronisation | phrase du verrou, phrase du coffre |
| bloquer (une autorisation demandée par un site) | refuser |
| vider le cache ; « du site » ou « tout le cache », toujours dit | effacer le cache |
| Fichiers (le panneau des fichiers reçus et des captures) | bibliothèque de fichiers |
| Liste de lecture (le lieu), Lire plus tard (l'action) | les deux mots pour la même chose |
| cliquer | toucher (réservé à l'iPhone et au capteur Touch ID) |
| fonction activée / désactivée | allumée / coupée (filtre des fonctions) |
| vous | tu |
| Lucium peut… | Nous pouvons… |

## Garder une page : quatre façons, quatre noms

| Nom | Ce que c'est |
|---|---|
| Favoris | Les tuiles en haut de la barre, les mêmes dans tous les espaces d'un profil. |
| Onglets épinglés | En haut d'un espace ; les signets importés arrivent là. |
| Liste de lecture | Les pages à lire une fois (« Lire plus tard »). |
| Signets | Une bibliothèque avec étiquettes, en option (`bookmarkManager`, éteinte par défaut). |

La feuille d'import les nomme une fois, à la fin d'un import (`KeptWhere`, `src/renderer/ImportSheet.tsx`).
