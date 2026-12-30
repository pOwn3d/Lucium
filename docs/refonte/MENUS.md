# Lucium — menus, structure cible

Version 1 · 13 décembre 2026 · pour Lucium 1.1.20 et suivantes.

Ce fichier remplace la liste « Toutes les actions et tous les menus » du document de captures. Chaque menu est décrit dans son ordre final. Aucune action n'est supprimée de l'application et aucune n'est inventée : celles qui quittent le premier niveau vont dans « Plus », dans la barre des menus ou dans la barre de commandes (⌘L), où toutes restent trouvables.

## Règles communes à tous les menus

1. **Premier niveau : 12 entrées au plus**, sans compter les séparateurs ni « Plus ». Au-delà, le reste va dans « Plus ».
2. **Même ordre partout**, en cinq groupes séparés par un filet, sans titre de groupe :
   1. Ouvrir (ouvrir, scinder, dupliquer)
   2. Copier et partager
   3. Organiser (épingler, favori, déplacer)
   4. Personnaliser (renommer, icône, son)
   5. Fermer (toujours en dernier, avant « Plus »)
3. **Une entrée qui ne s'applique pas est masquée, pas grisée.** Exceptions grisées : « Coller » et « Annuler » dans un champ, car l'utilisateur les cherche à leur place.
4. **Pas d'emoji.** Un espace est désigné par son nom, précédé d'une pastille de sa couleur (8 px). Exception : la liste des espaces (changement d'espace) montre l'icône choisie de l'espace (16 px) avant le nom, la pastille suivant le nom ; un espace sans icône garde la pastille seule avant le nom.
5. **Les raccourcis** sont affichés à droite, en `--texte-3`, 12 px. Sous Windows et Linux : `Ctrl`, `Maj`, `Alt` en toutes lettres.
6. **Les entrées destructrices** (Supprimer, Effacer) sont en `--danger`, en fin de leur groupe, et ouvrent un dialogue de niveau « destruction » quand l'action ne peut pas être annulée. Quand elle peut l'être, pas de dialogue : un message avec « Annuler ».
7. **Les menus dessinés par Lucium sont opaques** (`--surface`, ombre `--ombre`, rayon `--r-grand`) et servent aussi pour la page, les liens, les images et les champs, sur les trois systèmes.
8. **Un sous-menu** s'ouvre après 150 ms de survol ou avec → ; il garde son parent ouvert. Profondeur maximale : 2. Seule exception : « Mettre en veille › », « Actualiser automatiquement › », « Me le rappeler › », « Ouvrir dans › », « Déplacer vers la fenêtre › » et « Archiver › » gardent leur sous-menu dans « Plus » du clic droit sur un onglet (décisions du 17/12/2026) ; tout autre sous-menu de « Plus » est mis à plat.
9. **Clavier** : ↑ ↓ parcourent, → ouvre un sous-menu, ← le ferme, Entrée valide, Échap ferme, une lettre saute à la première entrée qui commence par elle.

Légende : **[si]** = affiché seulement si la condition est vraie.

---

## 1. Clics droits de la barre latérale

### 1.1 Onglet du jour (environ 50 entrées → 12 et « Plus »)

```
Ouvrir en vue scindée
Vue scindée avec                ›   (liste des onglets de l'espace, avec icône)
Dupliquer
──
Copier le lien                  ⇧⌘C
Partager                        ›
──
Épingler                        ⌘D
Ajouter aux favoris
Déplacer vers l'espace          ›   (pastille + nom de chaque espace, « Nouvel espace… »)
──
Couper le son                       [si l'onglet joue du son ; « Réactiver le son » s'il est coupé]
Renommer…
──
Fermer l'onglet               ⌘W
Fermer les autres onglets d'Aujourd'hui
Plus                            ›
```

**Plus ›** (14 lignes ; 22 avant la 1.1.23)
```
Mettre en veille                ›   Mettre en veille · Geler · Ne jamais mettre en veille · Garder ce site éveillé
Actualiser automatiquement       ›   Désactivé · 5 s · 10 s · 30 s · 1 min · 2 min · 5 min · 10 min · Personnalisé…
Me le rappeler                  ›   Ce soir · Demain matin · Dans une semaine
Lire plus tard
Ajouter aux signets
──
Changer l'icône…
Couper le son de ce site
Masquer le compteur de messages de ce site     [si le titre contient un compteur]
Mettre l'appel en mini-fenêtre                 [pendant un appel]
──
Ouvrir dans                     ›   Ouvrir dans un autre navigateur… · Ouvrir comme application · Ouvrir dans un conteneur › · Toujours ouvrir … dans ›
Déplacer vers la fenêtre        ›   (autres fenêtres, puis « Nouvelle fenêtre »)
──
Replier les onglets enfants     [si l'onglet a des enfants]
Sortir l'onglet de son parent   [si l'onglet a un parent]
Remplacer l'adresse épinglée par la page actuelle   [onglet épinglé dont l'adresse a changé]
Séparer de l'onglet épinglé                          [onglet épinglé dont l'adresse a changé]
Déplacer vers le haut
Déplacer vers le bas
──
Fermer plusieurs onglets        ›   Fermer les onglets en dessous · Fermer les onglets au-dessus · Fermer les autres onglets · Fermer l'onglet et ses onglets enfants
Effacer les données du site à la fermeture
```

Pourquoi : les 12 entrées gardées sont celles qu'on utilise plusieurs fois par semaine. Un seul geste, un seul mot (1.1.31) : « Fermer l'onglet » range l'onglet dans l'archive, d'où il se rouvre ; « Archive » est le nom du lieu. L'ancienne paire « Archiver » / « Fermer » n'existe plus.

### 1.2 Onglet épinglé

Même structure que 1.1, avec ces différences :
- « Épingler » devient « Désépingler » (⌘D).
- Ajout dans le groupe Organiser : « Revenir à l'adresse épinglée » [si l'adresse a changé].
- Dans « Plus » : « Remplacer l'adresse épinglée par la page actuelle » [si l'adresse a changé], « Séparer de l'onglet épinglé ».
- « Fermer les autres onglets d'Aujourd'hui » est retiré (sans rapport avec un onglet épinglé).

### 1.3 Onglet affiché en vue scindée

Même structure que 1.1. Le groupe Ouvrir devient :
```
Ajouter un onglet à la vue scindée  ›
Retirer de la vue scindée
Disposition                         ›   Côte à côte · En colonne · Grille
Enregistrer comme vue de travail…
```

### 1.4 Sélection de plusieurs onglets

```
Nouveau dossier avec la sélection
──
Copier les liens
Copier les liens en Markdown
──
Épingler 3 onglets
Déplacer vers l'espace              ›
Enregistrer comme session…
──
Fermer 3 onglets
```
Le nombre est toujours écrit dans le libellé.

### 1.5 Dossier (épinglé ou du jour)

```
Nouveau sous-dossier
──
Copier tous les liens
Copier tous les liens en Markdown
──
Mettre au début d'Aujourd'hui        [si le dossier est dans Aujourd'hui]
Transformer en espace
──
Renommer…
Changer l'icône…
──
Archiver le dossier
Supprimer le dossier…                (dialogue : « Garder les onglets » / « Supprimer avec les onglets »)
Plus                                 ›   Dupliquer · Mettre en bas de la liste · Ne jamais réveiller automatiquement
```
Changement : « Supprimer le dossier (garder les onglets) » devient un seul « Supprimer le dossier… » qui pose la question. Le libellé à parenthèse disparaît.

### 1.6 Dossier en direct

Comme 1.5, avec en tête :
```
Actualiser maintenant
Modifier la source…
```
En état d'erreur, « Réessayer » remplace « Actualiser maintenant » et s'affiche en premier.

### 1.7 Favori (tuile du haut)

```
Ouvrir en vue scindée
Ouvrir dans une mini-fenêtre
──
Copier le lien                    ⇧⌘C
Partager                          ›
──
Déplacer vers l'espace            ›
Déplacer vers le haut             [grisé sur le premier favori du profil]
Déplacer vers le bas              [grisé sur le dernier]
──
Renommer…
Revenir à l'adresse épinglée      [si l'adresse a changé]
Couper le son                     [si la page joue du son]
──
Retirer des favoris
```
Changement : « Modifier la page épinglée › » (deux entrées) devient une entrée directe, affichée seulement quand elle sert. « Déplacer vers le haut / le bas » reste au menu (1.1.22) ; au clavier, ⌥↑ / ⌥↓ sur la tuile qui a le focus la déplacent aussi, comme une rangée d'onglet.

### 1.8 Nom de l'espace (barre du bas, piste B) et vide de la barre

```
Personnaliser l'espace…           (nom, icône, couleur, profil : une seule feuille)
Modifier le thème…
──
Nouveau dossier
Nouvel espace…
Gérer les espaces…
──
Barre de cette fenêtre            ›   À gauche · À droite · Icônes seules
──
Fermer les onglets d'Aujourd'hui                     ⇧⌘K
Plus                              ›
```
**Plus ›**
```
Copier le thème · Coller le thème · Appliquer ce thème à tous les espaces
Exporter le thème… · Importer un thème…
──
Volets web                        ›
Masquer l'en-tête de l'espace
Aperçu dans la carte de survol    (coché ou non)
──
Mettre l'espace de côté…
Exporter cet espace… · Importer un espace…
Verrouiller l'espace…
──
Supprimer l'espace…
```
Changements : « Renommer l'espace… » et « Définir le profil » rejoignent « Personnaliser l'espace… » qui les contient déjà. Le menu montrait deux fois la même chose.

### 1.9 En-tête « Aujourd'hui »

```
Nouvel onglet                     ⌘T
Nouveau dossier
──
Actualiser les onglets de cet espace          [si les boutons d'actualisation sont activés]
Actualiser tous les onglets de tous les espaces  [de même]
──
Ranger les onglets…
Fermer les onglets d'Aujourd'hui                     ⇧⌘K
──
Changer le délai d'archivage…     (ouvre Réglages › Onglets et fenêtres, à la bonne ligne)
```
L'en-tête ouvrait jusqu'ici le menu de l'espace : c'était déroutant.

### 1.10 Ligne « Nouvel onglet »

```
Nouvel onglet                     ⌘T
Nouvel onglet privé               [si la fonction est activée]
Nouvelle mini-fenêtre             ⌥⌘N
──
Rouvrir l'onglet fermé            ⇧⌘T
```

### 1.11 Boutons du bas (piste B)

- **Bibliothèque** : un seul bouton à la place de quatre (archive, historique, liste de lecture, fichiers), dont il fallait apprendre les icônes.
  - clic : Archive ⌥⌘A · Historique ⌘Y · Liste de lecture · Fichiers · ── · Ouvrir le dossier des captures ;
  - clic droit : les mêmes, puis Effacer une période… · Vider l'archive (danger) · Tout effacer… (danger).
- **Téléchargements** : Afficher les téléchargements ⇧⌘J · Fichiers · ── · Réglages des téléchargements…
- **Créer** (le carré en pointillés) : clic droit Nouvel espace… · Gérer les espaces…
- **Points d'espace** : le menu de l'espace visé (1.8), sans « Plus ».

---

## 2. Clics droits de la page (dessinés par Lucium, sur les trois systèmes)

### 2.1 Page

```
Précédent                         ⌘[      [masqué s'il n'y a pas de page précédente]
Suivant                           ⌘]      [idem]
Actualiser                        ⌘R
──
Traduire la page…                 [si la page est dans une autre langue]
Résumer la page                   ›   [si la fonction est activée] Court · Normal · Détaillé
Lire à voix haute                 [si la fonction est activée ; « Arrêter la lecture » pendant une lecture]
──
Copier l'adresse                  ⇧⌘C
Créer un raccourci pour ce site…
──
Effacer les données du site…
──
Inspecter l'élément               [si les outils de développement ne sont pas désactivés]
```
Changement : « Précédent » et « Suivant » grisés étaient affichés même sans historique ; ils sont masqués.

### 2.2 Lien

```
Ouvrir dans un nouvel onglet
Ouvrir en arrière-plan
Aperçu (Coup d'œil)               ⇧-clic
Ouvrir dans une mini-fenêtre
──
Copier l'adresse du lien
Code QR de ce lien                [si la fonction est activée]
──
Ouvrir sans l'enregistrer         [si le lien mène à un fichier et que la fonction est activée]
```
Sur un lien dont le texte est sélectionné : les entrées de la sélection (2.4) suivent après un filet.

### 2.3 Image

```
Copier l'image
Copier l'adresse de l'image
Enregistrer l'image sous…
```

### 2.4 Sélection de texte

```
Copier                            ⌘C
Copier en Markdown
Copier le lien vers la sélection
──
Rechercher « … »                  (les 20 premiers caractères, puis « … »)
Traduire la sélection             [si une traduction est possible]
Lire la sélection à voix haute    [si la fonction est activée]
```

### 2.5 Champ de saisie

```
Corrections                       [si le mot est mal orthographié : jusqu'à 3 suggestions en tête]
──
Couper                            ⌘X
Copier                            ⌘C
Coller                            ⌘V      (grisé si le presse-papiers est vide)
Tout sélectionner                 ⌘A
──
Remplir avec un contact           [si le site le permet]
Remplir l'identifiant et le mot de passe   [si le gestionnaire est activé et qu'un mot de passe existe]
Remplir avec de fausses données   [si le mode développeur est actif pour ce site]
```
Changement : « Remplir avec de fausses données » était en tête de tous les champs, en surbrillance. C'est un outil de développement ; il ne s'affiche qu'en mode développeur.

### 2.6 Vidéo et audio

Le menu de la page, précédé de :
```
Lecture / Pause
Couper le son
Image dans l'image
──
```

### 2.7 Barre d'outils

- **Adresse** : Copier l'adresse ⇧⌘C · Copier en Markdown ⌥⇧⌘C · Copier en citation ⌃⇧⌘C · Code QR de cette page · ── · Infos et réglages du site ⇧⌘I
- **Précédent / Suivant** : l'historique de l'onglet, 15 pages au plus, avec icône et titre. Sans historique : rien, pas de bulle « Aucune page précédente ».
- **Vide de la barre d'outils** : Masquer la barre d'outils ⇧⌘D · Mode compact
- **Bouton « Extensions »** (puzzle) : ce n'est plus un menu mais un popover unique sous le bouton (`ExtensionsPopover`, panneau `extmenu`), au style des panneaux : titre « Extensions » · une ligne par extension du profil (icône, nom ; l'épingle à droite, creuse = non épinglée, pleine = épinglée ; un clic sur la ligne ouvre la fenêtre de l'extension ; extension désactivée = ligne atténuée) · filet · Gérer les extensions… (engrenage). Pas de sous-menu ni de coche. Le même popover s'ouvre depuis le bouton « » » des icônes qui ne tiennent pas.
- **Icône d'extension** : nom de l'extension (titre, non cliquable) · ── · Épingler / Désépingler de la barre · Désactiver dans ce profil · Gérer les extensions… · Options [si l'extension en a]

### 2.8 Téléchargement (panneau)

Le premier niveau dépend de l'état, et l'action principale vient en tête :
- **En cours** : Mettre en pause [si la fonction est activée] · Annuler le téléchargement · ── · Afficher dans le Finder · Copier le lien de téléchargement
- **Terminé** : Ouvrir « nom » · Ouvrir avec… · Afficher dans le Finder · ── · Copier le lien de téléchargement · ── · Retirer de la liste · Mettre à la corbeille (danger)
- **En pause** : Reprendre · Annuler le téléchargement · ── · Afficher dans le Finder
- **Échec** : Réessayer · ── · Copier le lien de téléchargement · Retirer de la liste

« Ne plus ouvrir les fichiers .pdf avec Aperçu » passe dans « Ouvrir avec… ».

### 2.9 Lignes des panneaux (Archive, Historique, Lire plus tard, Signets)

Ces lignes n'avaient aucun menu. Désormais :
```
Ouvrir
Ouvrir dans un nouvel onglet
──
Copier le lien
──
Retirer                            (Supprimer pour un signet, en danger)
```

---

## 3. Barre des menus (macOS) · menu dans la fenêtre (Windows, Linux)

Dix menus (29/12/2026, audit UX-28 ; douze auparavant) : les espaces sont un sous-menu d'**Onglets**, le menu **Outils** a rejoint **Page** (le site affiché, puis « Outils › »), et ce qui entre ou sort des données est réuni dans **Fichier › Importer et exporter**. Aucune action n'est nommée deux fois dans la barre, sauf « Nouvel onglet… » (Fichier et Onglets). Aucun menu ne doit dépasser 22 entrées, pour tenir sur un écran de 768 px de haut.

### Lucium
À propos de Lucium · Politique de confidentialité · Partager Lucium · ── · Réglages… ⌘, · Définir comme navigateur par défaut · Rechercher les mises à jour… · Verrouiller maintenant (si le verrouillage est activé) · ── · Services › · ── · Masquer Lucium ⌘H · Masquer les autres ⌥⌘H · Tout afficher · ── · Quitter Lucium ⌘Q · Quitter et garder les fenêtres ⌥⌘Q

### Fichier
Nouvel onglet ⌘T · Nouvelle fenêtre ⌘N · Nouvelle fenêtre privée ⇧⌘N · Nouvel onglet privé · Nouvelle mini-fenêtre ⌥⌘N · Plus de fenêtres › (Fenêtre vierge ⌃⌘N, Nouvelle fenêtre invité) · ── · Ouvrir la barre de commandes ⌘L · ── · Rouvrir l'onglet fermé ⇧⌘T · Rouvrir la fenêtre fermée · Sessions… · Enregistrer la session… · ── · Nouveau profil… · Importer et exporter › · ── · Fermer l'onglet ⌘W · Fermer la fenêtre ⇧⌘W

« Importer et exporter › » : Importer depuis un autre navigateur… · Importer un espace… · Fusionner depuis un fichier… · ── · Exporter les signets (HTML)… · Exporter cet espace… · Exporter l'historique… · Exporter pour un autre Mac… · ── · Restaurer les données… · Synchronisation entre appareils…

### Édition
Menu standard du système. « Rechercher… ⌘F » et « Trouver et remplacer ⌥⌘F » sont au premier niveau ; le reste est dans « Plus de recherche › » (Occurrence suivante, Occurrence précédente, Utiliser la sélection, Aller à la sélection). « Navigation au curseur » est dans Affichage ; « Remplir › » garde sa place. Les entrées toujours grisées des sous-menus Orthographe et Substitutions ne sont plus listées (règle commune 3).

### Affichage
Apparence › · ── · Masquer la barre latérale ⌘S · Barre latérale › (Icônes seules ⌃⌘S, À gauche, À droite, Pour les nouvelles fenêtres ›) · Masquer la barre d'outils ⇧⌘D · Mode compact · Replier les dossiers épinglés · ── · Actualiser la page ⌘R · Actualisation forcée ⇧⌘R · Actualiser les onglets de cet espace · Actualiser tous les onglets de tous les espaces · Actualiser automatiquement › · Plus d'actualisation › (Effacer les cookies et actualiser, Effacer le cache et actualiser, Arrêter le chargement) · ── · Vue scindée › (Ajouter ⌃⇧=, Fermer ce volet ⌃⇧-, Séparer la page, Agrandir, Défilement synchronisé) · ── · Taille réelle ⌘0 · Zoom avant ⌘+ · Zoom arrière ⌘- · Mode lecture · Aperçu mobile · Navigation au curseur F7 · ── · Développeur › · ── · Plein écran ⌃⌘F · Toujours au premier plan

« Activer le mode plein écran » apparaissait deux fois : une seule entrée reste.

### Onglets
Nouvel onglet… ⌘T · Rechercher un onglet… ⇧⌘A · Vue d'ensemble des onglets ⇧⌘O · ── · Épingler l'onglet ⌘D · Dupliquer l'onglet · Couper le son de l'onglet · Révéler l'onglet dans la barre latérale · ── · Nouveau dossier… · Nouveau dossier en direct… · Ranger les onglets… · ── · Onglet suivant ⌥⌘↓ · Onglet précédent ⌥⌘↑ · Onglet suivant (utilisation récente) ⌃Tab · Onglet précédent (utilisation récente) ⌃⇧Tab · Déplacer l'onglet › (vers le haut ⌥⇧⌘↑, vers le bas ⌥⇧⌘↓, vers l'espace suivant, vers l'espace précédent, sortir de son parent) · Aller à un élément › (1 à 9 : ⌘1 à ⌘9) · ── · Fermer les onglets d'Aujourd'hui ⇧⌘K · Réinitialiser les onglets épinglés de cet espace…

Les neuf « Aller à l'élément n » passent dans un sous-menu. Les deux entrées ⌃Tab montrent leur touche et répondent au clic ; la touche elle-même reste aux événements clavier de la fenêtre (le panneau attend que ⌃ soit relâché). Elles sont absentes quand le réglage est éteint.

**Espaces ›** : Nouvel espace… · Personnaliser l'espace… · Modifier le thème… · Changer de profil › · ── · Espace suivant ⌥⌘→ · Espace précédent ⌥⌘← · (liste des espaces : icône 16 px de chaque espace, nom, pastille de couleur 8 px, ⌃1 à ⌃9 ; sans icône, la pastille seule avant le nom) · Gérer les espaces… · ── · Volets web › · Mettre l'espace de côté… · Rouvrir un espace mis de côté ›

### Page
Partager › · Ouvrir dans un autre navigateur… · Ouvrir comme application · ── · Capturer › (Une zone… ⇧⌘2, La partie visible ⌥⌘S, La page entière ⌥⇧⌘S, En mode portrait) · Annoter la page ⌥⌘M · Partager une fenêtre annotée… · ── · Enregistrer sous › (Page web… ⇧⌘S, Markdown…, Exporter en Markdown…, PDF avec l'adresse…) · Imprimer… ⌘P · ── · Traduire › · Code QR de cette page · Image dans l'image · Surveiller › · Résumer › · ── · Lire plus tard · Me le rappeler › · Ajouter aux signets · Ajouter aux favoris · ── · Infos et réglages du site ⇧⌘I · Retoucher ce site… ⇧⌘B · Données du site › (Effacer… ⇧⌘X, Effacer maintenant ⌥⇧⌘X, Cookies par site…) · ── · Outils › (Mots de passe…, Remplir l'identifiant et le mot de passe, Notes… ⇧⌘E, Nouvelle note ⌥⌘E, Signets…, Formateur JSON, Gestionnaire de tâches)

### Historique (ancien « Archive »)
Page précédente ⌘[ · Page suivante ⌘] · ── · Afficher l'historique ⌘Y · Afficher l'archive ⌥⌘A · Afficher les téléchargements ⇧⌘J · Fichiers · Liste de lecture… · Rappels d'onglets › · ── · Vider l'archive… · Effacer l'historique… · Tout effacer… · Nouvelle identité…

### Extensions
Inchangé : (liste des extensions chargées ou « Aucune extension chargée ») · ── · Ouvrir le Chrome Web Store · Ajouter une extension… · Gérer les extensions…

### Fenêtre
Réduire ⌘M · Zoom · Nommer la fenêtre… · ── · Tout ramener au premier plan · (liste des fenêtres)

Le menu porte le rôle système `window` même quand Lucium y nomme ses fenêtres (UX-34) : macOS y ajoute ses propres entrées. Tant que Lucium liste les fenêtres par leur nom, elles sont exclues de la liste du système, pour n'y figurer qu'une fois.

« Réglages », « Téléchargements », « Aide des raccourcis » quittent ce menu : ils sont dans Lucium, Historique et Aide.

### Aide
Rechercher (champ du système) · Découvrir Lucium · Prise en main › (Premiers pas, La fenêtre en 4 repères, Raccourcis clavier essentiels, Premier lancement…, Régler en quelques questions…, Vous venez d'Arc ?) · Aide des raccourcis ⌘/ · Documentation de Lucium · Nouveautés · ── · Signaler un problème… · Dépannage › (État de Lucium…, Enregistrer une trace, Redémarrer sans extensions, Afficher les données, Copier les infos)

---

## 4. Windows et Linux

- Même structure, mêmes libellés. La barre des menus est dans la fenêtre, à gauche de la barre de titre (Linux) ou derrière un bouton « ≡ Menu » en tête de barre latérale (Windows).
- Raccourcis : ⌘ → Ctrl, ⌥ → Alt, ⇧ → Maj, ⌃ → Ctrl quand il n'y a pas de conflit, sinon Ctrl+Alt. Exemple : « Nouvelle fenêtre privée  Ctrl+Maj+N ».
- Sous Windows, Ctrl+Alt est la touche AltGr : aucun raccourci ne pose Ctrl+Alt sur une lettre sans Maj. « Annoter » est donc Ctrl+Alt+Maj+M et le passage dessin/page Ctrl+Alt+Maj+P (UX-08).
- Le clic droit sur l'icône de Lucium (barre des tâches de Windows, lanceur de Linux) propose « Nouvelle fenêtre » et « Nouvelle fenêtre privée », comme le Dock (UX-30).
- Sous Linux, la barre du système est masquée après l'installation du menu : Alt n'en fait pas revenir une seconde (UX-32).
- « Afficher dans le Finder » → « Afficher dans le dossier » (Windows : « Afficher dans l'Explorateur »).
- Un menu plus haut que l'écran défile avec des flèches en haut et en bas ; il ne doit jamais être coupé (constaté sous Linux, menu Fichier).
- Windows n'a pas été capturé : ces règles sont à vérifier sur la première version de test.
