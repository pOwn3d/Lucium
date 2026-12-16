# Recensement des surfaces visibles (carte 1834, 16 décembre 2026)

Planches : artifact de la refonte (lecture seule). `AutresEcrans`, `Surfaces`, `Panneaux` et `Robustesse` sont celles de la première proposition (page « Avis sur l’interface ») : antérieures aux familles N, P et T. « Suit » est lu dans le code (jetons, composants) et, là où une capture est citée, vu dans un navigateur sans écran avec des données factices. Rien n’a été vu dans l’application.

## Ce que la carte 1834 change

- Les surfaces React chargent `src/renderer/roles.css` : les anciens noms de jetons prennent les rôles de la refonte (accent indigo, neutres, rayons, ombres). C’est une **recoloration**, pas un nouveau dessin.
- Bandeau de capture, sélection de zone, avis du plein écran, sélecteur de blocs Markdown : redessinés. L’info-bulle suit la planche W01 (refonte 5).
- Boutons et champs partagés (`.button`, `.field`, `.card`) aux tailles du § 4.

## Surfaces

| Surface | Planche | Le code la suit | À demander au graphiste |
|---|---|---|---|
| Barre latérale, états d’onglet, barre repliée, fenêtre privée | N01–N06, N13, W04, W10 | Oui (refonte 1) | — |
| Barre de commandes | N10–N12, Y03 | Oui | — |
| Menus contextuels, menus « Plus », barre des menus | T12–T16, T23, MenusComplets | Oui | — |
| Vue scindée : barres de volet, répartition | T17, W09 | Oui (barre de 28 px : décision du 15 décembre) | — |
| Mini-fenêtre, état vide (recherche) | T10 | Oui d’après le code | — |
| Mini-fenêtre, habillage avec une page (barre de 32 px) | aucune (SPEC § 18.6) | Couleurs fixes propres (`little.css`), coins du système | **Planche manquante** |
| Rechercher dans la page | T18 | Oui | — |
| Remplacer dans la page | aucune | Recoloriée | **Planche manquante** |
| Capture d’écran : bandeau et sélection | aucune | Redessiné (§ 4.1, § 4.7) | **Planche à faire ou à valider** |
| Annotation d’une capture (feuille) | aucune (Z01–Z04 : barre sur la page) | Recoloriée, ancienne disposition | **Planche manquante** |
| Barre d’annotation sur la page | T11, Z01–Z04 | Carte 1827, non touchée | — |
| Partage d’écran : palette, sélecteur de source | SPEC § 14 | Oui | Planche manquante (seule la SPEC) |
| Image dans l’image (vidéo flottante) | aucune | Palette fixe d’avant | **Jamais modernisée** |
| Lecteur multimédia de la barre | A02 | Carte avec avancement, −10/+10 s ; image de la vidéo prise dans la page (aucune pochette téléchargée) | Touches média du Mac à vérifier |
| Coup d’œil | SPEC § 18.5 | En-tête de 36 px fait | **Planche manquante** |
| Info-bulles | W01 | Oui (refonte 5) | — |
| Bulle d’adresse du lien, avis et bandeaux | P10 | Oui | — |
| Avis du plein écran | aucune | Redessiné sur P10 | Planche à valider |
| Demandes des sites, mot de passe, fichier dangereux, dialogues | W02, W03, P05–P07 | Oui | — |
| Choix des blocs Markdown (dessiné dans la page) | aucune | Redessiné (cette carte) | **Planche manquante** |
| Feuilles de liste (historique, sessions, cookies, notes) | P01–P04, `Panneaux` | Oui | — |
| Lire plus tard | `Panneaux` | Oui : en-tête, recherche, « Ouvrir », pied ; le code a en plus les dossiers, « Supprimer » et « Lire hors ligne » | — |
| Bibliothèque de fichiers | `Panneaux` | Oui : filtres, « Ouvrir le dossier des captures », « Fermer » | — |
| Archive | `Panneaux` | En partie : en-tête, filtres, jours et pied ; pas de bouton « Rouvrir » sur la ligne choisie (toute la ligne rouvre) | — |
| Signets, mots de passe, données des sites | gabarit seulement (`Surfaces`, P01) | Gabarit suivi, recoloriées | Planches à confirmer (états remplis) |
| Téléchargements | T19 | Oui d’après le code (vu vide) | — |
| Panneau du site, refus des cookies | T22, Y02* | Oui | — |
| Page Extensions, menu et fenêtre d’extension | T06–T09 | Oui d’après le code | — |
| Panneau latéral d’extension, panneau web | SPEC § 14 | En-tête fait | **Planche manquante** (panneau web) |
| Personnaliser l’espace, éditeur de thème, styles, import d’apparence | T20, T21, V01–V03 | Oui d’après le code | — |
| Nouvel espace | P09 | Oui d’après le code | — |
| Gérer les espaces, choix d’icône, icône de dossier | A09–A11 | Redessinés ; symboles et couleur de dossier branchés | — |
| Vues de travail | A12 | Liste ouverte par « Vues de travail… » du « + » | — |
| Renommer | A13, `Surfaces` | Onglet, dossier et nom d’espace sur place ; le favori ouvre une feuille (tuile trop petite pour un champ) | — |
| Éditeur de Retouche (« Retoucher ») | A04 | Vue Style redessinée ; vue Code inchangée | — |
| Gestionnaire de tâches | A07 | Redessiné | — |
| Aperçu mobile | A08 | Barre (appareil, pivoter, quitter) et cadre aux coins arrondis ; pas de 75 %/100 % (le zoom toucherait tout le site) | — |
| Vue d’ensemble des onglets, cycle des onglets | A05, A06 | Redessinées | — |
| Traduction de la page (feuille) | `Robustesse` | Oui, sauf « Traduire », qui reste en secondaire quand « Ouvrir Réglages Système » est proposé | — |
| Traduction : bulle et sélection | aucune | Recoloriée | **Planche manquante** |
| Code QR, visionneuse JSON, actualisation automatique, anneau des ressources | aucune | Recoloriés | **Planche manquante** |
| Onglets morts (« Sites qui ne répondent plus ») | `Robustesse` | Oui, avec « Fermer » en plus d’« Afficher » sur la ligne choisie | — |
| Dossier en direct en erreur (pastille, info-bulle, menu) | `Robustesse` | Oui d’après le code | — |
| Ranger les onglets, import d’Arc ou d’un navigateur | aucune | Gabarits P, recoloriés | Planche à confirmer |
| Aide des raccourcis, Découvrir Lucium, Signaler un problème, Notifications, Arc, Restaurer | W12, W13, H20, H22, H26 | Oui d’après le code | — |
| Réglages | Q01–Q06, R* | Oui ; recoloration des anciens jetons | — |
| Premier lancement, bienvenue, verrouillage, nouveautés, mise à jour | T01–T03, W07, P08 | Oui | — |
| Pages d’erreur, mode lecture | T04, T05, W05, W06 | Oui d’après le code | — |
| « Appel ailleurs » (l’onglet dont l’appel est sorti) | `AutresEcrans` | Oui (`CallAway.tsx`) | — |
| Fenêtre d’appel | A03 | Bandeau, ligne de la barre et commandes d’appel branchés ; pas de partage d’écran (Media Session n’en offre pas) | — |
| Fenêtre « À propos », page des messages | aucune | Recoloriée / non touchée | **Planche manquante** |
