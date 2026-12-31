# Journal des changements

Les changements visibles de Lucium, en français. C'est ce texte que la feuille « Nouveautés » de l'application montre quand l'interface est en français ; la référence est [CHANGELOG.md](CHANGELOG.md), en anglais, publié avec chaque version. Chaque ligne a son équivalent anglais, avec un titre en gras suivi de deux-points. Une pull request n’écrit pas ici : elle ajoute ses lignes dans [changelog.d/](changelog.d/README.md), un fichier par changement, assemblés à la sortie.

## [1.1.32] - 2026-12-31

La revue de l’interface de la 1.1.31, appliquée : les exceptions par site en un seul endroit, des feuilles, des Réglages et un partage de fenêtre plus clairs. Un téléchargement coupé peut être relancé, le plein écran ne reste plus coincé sous une question, et YouTube ne devrait plus couper une vidéo à cause des règles de Lucium. Le moteur reste Electron 45.5.0 : les correctifs de sécurité de Chromium parus depuis le 24 novembre 2026 n’y sont pas.

### Ajouts

- **Relancer un téléchargement** : un téléchargement coupé qui ne peut pas continuer a maintenant un bouton « Relancer », qui le redemande depuis son lien ; quand seule la page du site peut le relancer, la ligne le dit.

### Changements

- **Exceptions par site** : un seul champ ajoute un site, avec le choix de l’exception, et seuls les types qui ont un site s’affichent, chacun avec sa note (sept groupes et sept champs avant). Les fenêtres surgissantes s’y ajoutent aussi à la main.
- **Annoter une page, en français** : les lettres des formes sont celles de leur nom : R (Rectangle), L (Losange), O (Ovale), F (Flèche) et T (Trait). D et A ne font plus rien ; en anglais et en espagnol, rien ne change.
- **Quitter cette page** : la feuille a l’icône et le pied des autres feuilles.
- **Découvrir** : l’en-tête est sur un fond neutre ; la couleur d’accent reste sur l’icône, le champ actif et le filtre choisi.
- **Liste des espaces** : la pastille de couleur ne reste que pour un espace sans icône.
- **Fenêtre vidéo** : « Recherche de la vidéo… » a le dessin des autres avis.
- **Réglages** : « Retirer », dans les listes, est en gris. Dans « Outils et extensions », le groupe « Outils web » s’appelle « Performances ». La pastille « Nouveau » part après la première visite de la page, et ne dure qu’une version.
- **Bandeaux de cookies sur iPhone et iPad** : l’application dit « bandeaux », comme les réglages du Mac.
- **Bandeaux de cookies sur Mac** : tous les textes français disent « bandeaux », comme sur iPhone et iPad.

### Corrections

- **Réglages › À propos en colonne étroite** : l’adresse d’un lien est raccourcie au lieu d’écraser son libellé.
- **Bouton « Privé » de la barre de commandes** : il revient au bout de la rangée des filtres, dans une fenêtre normale où les onglets privés sont autorisés. La version 1.1.30 n’avait laissé que sa commande et son raccourci.
- **Sites qui préparent le fichier dans le navigateur** : quand la mise à jour d’un tel site restait inachevée, ses téléchargements pouvaient rester bloqués jusqu’au vidage du cache du site ; Lucium termine maintenant cette mise à jour à la visite suivante.
- **Avis du plein écran** : quand l’ordinateur est chargé, l’avis qui nomme le site et la touche Échap apparaît quand même et reste ses cinq secondes, et il ne reste plus à l’écran une fois son temps passé.
- **Plein écran sous une question** : un site qui demande le plein écran pendant qu’une question ou une boîte d’enregistrement est ouverte sur la fenêtre (macOS) y passe désormais une fois cette boîte fermée. Avant, la page se croyait en plein écran, la fenêtre n’y était pas, et ni Échap ni un nouvel essai ne l’en sortaient.
- **Partage d’une fenêtre annotée** : le bouton principal a son libellé dès l’ouverture de la palette (il était vide jusqu’au premier partage), et reste désactivé tant qu’il n’y a aucune fenêtre à choisir.
- **Partage d’une fenêtre annotée** : le choix de la fenêtre se fait dans une feuille de 560 px, avec « Annuler » et « Partager la fenêtre » ; la palette de dessin prend sa place pendant le partage.
- **Demande d’autorisation d’un site** : le contour de « Bloquer » et d’« Autoriser » se voit mieux.
- **Que partager avec un site** : la phrase sous les trois choix ne passe plus sous le champ de recherche.
- **Raccourcis essentiels** : ⌘T s’appelle « Nouvel onglet », comme dans les menus ; la barre de commandes, c’est ⌘L.
- **Gestionnaire de tâches** : la mémoire et le processeur affichent « — » tant qu’ils ne sont pas mesurés, au lieu de 0.
- **Certificat demandé par un site** : un certificat dont l’émetteur n’a pas de nom indique « émetteur inconnu ».
- **Partage d’une fenêtre annotée** : pendant le partage, un bandeau en tête de la palette dit quelle fenêtre choisir dans la visioconférence.
- **Certificat demandé par un site** : sa date d’expiration est la vraie (un jour de 1970 s’affichait).
- **Feuilles et panneaux** : ouverts à la souris, ils ne montrent plus d’anneau de focus sur un bouton ; il revient à la première touche du clavier.
- **Feuilles** : le bouton principal qui attend un choix garde la couleur d’accent, atténuée ; l’icône d’un avertissement est en ambre et « Le supprimer partout » en rouge.
- **Historique, Archive, Fichiers** : les filtres ont le même dessin.
- **Traduction, Synchronisation, Signaler un problème** : un échec dit quoi faire (« Réessayer », les Réglages, le détail).
- **Traduire un texte** : les listes et la case ont le dessin de Lucium, et le texte sa taille.
- **Nouveautés** : la feuille ne s’ouvre plus quand une version n’a pas de notes.
- **Réglages** : « Rétablir » est toujours à côté de « Modifié » ; les choix ont un seul dessin ; les sections de « Plus de réglages » se replient ; « Nouveau » ne dure qu’une version ; les lignes de synchronisation disent leur état ; les notes des raccourcis passent derrière un ⓘ ; les filtres de coût sont à part.
- **Réglages › Clavier et souris** : ⌥⌘P (dessin ou passage, pendant un partage annoté) a son interrupteur, gardé d’un lancement à l’autre (macOS).
- **Annotation et partage** : le choix en cours est marqué d’une coche ; « Tout effacer » répond à ⇧⌥⌘⌫ dans les deux ; la fenêtre partagée n’est plus nommée deux fois.
- **Textes** : un seul nom pour l’onglet utilisé juste avant (⌃⇥), les boutons d’actualisation, la partie visible d’une capture et le Chrome Web Store ; « Activé » et « Désactivé » partout ; un seul onglet muet est dit au singulier.
- **Infos du site** : le contraste de la page se choisit dans une liste, et le bouton a un seul nom, « Infos et réglages du site ».
- **Effacer certains sites en partant** : interrupteur coupé, la liste et les options qui en dépendent sont grisées et en retrait.
- **Vérification de sécurité** : la ligne du moteur propose « Rechercher les mises à jour ».
- **Textes** : un seul nom pour le signal de confidentialité (GPC).
- **Grands textes sur iPhone et iPad** : les images des espaces grandissent avec le texte, et l’indication du champ d’adresse n’est plus coupée.
- **Barre latérale sur iPhone** : un balayage depuis le bord gauche l’ouvre désormais à chaque fois, et VoiceOver ne lit plus le bouton de la barre du bas qu’elle recouvre.
- **Revue de l’interface** : l’Archive vide, la liste de lecture et la liste des contrastes sont plus claires, « Archive » prend sa majuscule, la pastille de profil ne paraît que pour un autre profil et l’état d’une extension se range à droite de sa carte.
- **Réglages** : une section ne répète plus le nom de sa première ligne, les langues toujours traduites et les sites jamais traduits ont chacun leur liste, et un raccourci absent ne ressemble plus à une touche.
- **Partage de fenêtre et réglages** : mêmes six couleurs qu’à l’annotation, bouton d’arrêt plein, syntaxe des filtres derrière « i ».
- **Historique et signets à l’étroit** : l’en-tête passe à la ligne au lieu de sortir de la feuille. Dans l’Historique, le choix entre titres et texte des pages est désormais sous l’en-tête, avec les autres filtres, et reste accessible.
- **Édition › Annuler** : sur macOS, l’action pouvait encore viser un onglet masqué dans un espace sans onglet, avec les outils de développement ou avec la fenêtre flottante d’un appel.
- **Lecture sur YouTube** : YouTube coupait la vidéo avec son message sur les bloqueurs de publicité, parce que les règles de Lucium pour YouTube trahissaient le bloqueur. Elles ne déclenchent plus les contrôles qui coupent la lecture. YouTube change souvent ces contrôles : le message peut revenir.
- **Publicités sur YouTube** : pour la première vidéo d'une page, Lucium ne vidait qu'une des trois listes de publicités que YouTube y écrit. Il vide maintenant les trois. Plus largement, quand plusieurs règles étendues attendent le même objet d'une page, toutes s'appliquent, et plus seulement la dernière.

## [1.1.31] - 2026-12-29

Les corrections d’un audit complet : la barre d’adresse, les autorisations des sites, les scripts, les espaces importés et les extensions sont mieux protégés. Un nouveau profil commence avec l’avertissement des sites dangereux et le blocage des cookies tiers. Un onglet qui garde un texte non envoyé ne se ferme plus sans demander, et les menus, les Réglages et le champ d’adresse sont plus simples. Le moteur reste Electron 45.5.0 : les correctifs de sécurité de Chromium parus depuis le 24 novembre 2026 n’y sont pas.

### Ajouts

- **Ouvrir un fichier** : Fichier › Ouvrir un fichier… (⌘O, Ctrl+O) ouvre dans un onglet une page ou un document du disque.
- **Favori depuis le menu** : Page › Ajouter aux favoris fait ce que faisait le clic droit d’un onglet.
- **Copie quotidienne** : Lucium garde les cinq dernières copies entières de vos données (favoris, signets, Retouches et réglages compris).
- **Journal des erreurs gardé sur la machine** : après un plantage, « Signaler un problème… » peut dire à quel endroit du code les erreurs des lancements précédents sont arrivées. Ni message, ni adresse, rien pendant une fenêtre privée ; rien n'est envoyé, et « Tout effacer » le supprime.
- **Lucium pour iPhone et iPad** : connexion aux pages protégées par mot de passe, menu sur les liens, impression, tirer pour recharger, effacement des données de navigation, et de nouveaux interrupteurs : l’avertissement contre les sites frauduleux (allumé au départ), la position et les liens dans les applications (éteints).
- **Aide quand Lucium ne démarre pas** : après deux lancements de suite qui n'ont pas atteint une fenêtre, Lucium demande avant de rien charger et propose de démarrer sans extensions.
- **Ouvert depuis l'image disque** : Lucium le dit et propose de se déplacer dans le dossier Applications, au lieu d'échouer à sa première mise à jour.
- **Retenir les sites effacés** (Réglages › Vie privée et sécurité) : la liste « Récents » de la feuille « Effacer les données du site » a son interrupteur. Il est éteint dans un profil neuf et reste allumé dans un profil existant ; l’éteindre vide la liste, et « Rétablir » ne touche donc pas à cet interrupteur.
- **Les vidéos protégées se désactivent** (Vie privée et sécurité, version DRM) : à partir du lancement suivant, le service de composants du moteur, nommé dans les réglages, n’est plus contacté ; Netflix et les services du même genre ne lisent alors plus. Éteint sur un profil neuf, qui est interrogé au premier lancement ; un profil existant ne change pas.
- **Synchronisation par un dossier** : un interrupteur, désactivé par défaut, garde la phrase secrète et le code scellés par le trousseau, pour ne plus les ressaisir après un lancement ou un verrouillage.
- **Précédent et Suivant après une relance** : chaque onglet retrouve les pages situées derrière et devant lui. Elles sont écrites sur votre ordinateur seulement, jamais depuis une fenêtre ou un onglet privé, et effacer l'historique les efface aussi.
- **Mises à jour sans clic** : un nouvel interrupteur, éteint par défaut, sous la recherche automatique (macOS, Windows, AppImage) : la version trouvée est téléchargée, vérifiée, puis installée à la fermeture de Lucium.
- **Téléchargements** : La liste reste d’un lancement à l’autre. Rien des fenêtres privées n’y est gardé.
- **Favoris** : Une étoile dans le champ d’adresse garde la page, en un clic. Aussi dans la barre de commandes.
- **Raccourcis** : Réglages › Clavier et souris propose ceux des autres navigateurs : ⌘S enregistre la page, ⌘D l’ajoute aux favoris.
- **Icône de Lucium** : Son clic droit propose une nouvelle fenêtre, privée ou non, sous Windows et Linux.
- **Onglets récents** : ⌃Tab et ⌃⇧Tab figurent dans le menu Onglets.
- **Gestionnaire de tâches** : Vous pouvez recharger ou désactiver une extension trop gourmande.
- **Premier lancement** : « La fenêtre en 4 repères » présente la barre latérale et la barre de commandes. Aussi dans Aide.
- **Import** : Le navigateur du Mac est proposé à l’accueil, avec l’accès qu’il demande. Un CSV de mots de passe s’y importe aussi.
- **Autorisations** : Une page les range par site : cherchez, changez une réponse, ou oubliez tout un site.

### Changements

- **Mises à jour sous Windows et Linux** : Sous Windows et Linux, À propos de Lucium invite désormais à vérifier à la main si une version plus récente existe, et indique le jour où votre copie a été construite.
- **Touches de Windows et Linux** : Alt+Gauche et Alt+Droite, F5, Ctrl+H, Ctrl+J, Ctrl+Maj+Suppr, Alt+D, Ctrl+Page préc. et suiv. et les boutons latéraux de la souris répondent, Ctrl+Maj+I ouvre les outils de développement, et « Quitter et garder les fenêtres » est Ctrl+Alt+Maj+Q sous Windows.
- **Menus et boîtes** : les entrées d’orthographe et de substitutions jamais disponibles ont disparu, et les boîtes du système placent « Annuler » du même côté.
- **Sans garantie** : la fenêtre À propos dit que Lucium est fourni sans garantie, comme le prévoit la GPL.
- **Réglages et accueil** : « Effacer une période de l’historique » demande confirmation ; le premier archivage automatique dit où sont allés les onglets et l’accueil en montre le délai.
- **Mots de passe, sites et verrou** : un bouton ouvre le coffre de mots de passe ; une autorisation de site se change sur sa ligne ; l’écran de verrouillage dit quoi faire si la phrase est oubliée ; la demande d’accès distingue la caméra du micro.
- **Import CSV** : Lucium propose de mettre le fichier importé à la corbeille.
- **Tout effacer** : l’archive des onglets fermés est désormais effacée aussi, et les copies de sauvegarde perdent leurs onglets et leur archive : elles ne peuvent plus les restaurer. Les sessions enregistrées et les espaces mis de côté restent.
- **Sites dangereux** : l’avertissement est désormais activé pour un nouveau profil ; il compare les adresses sur votre ordinateur, sans aucune connexion. Un profil existant garde son réglage.
- **Premier lancement** : un profil neuf choisit, interrupteurs éteints, de lire les vidéos protégées (ce qui demande un module à son éditeur) et de mettre à jour ses extensions sans clic ; rien ne part avant la réponse.
- **Champ d’adresse** : il prend désormais toute la largeur de la barre d’outils en permanence, même pour une adresse sans chemin.
- **Aide › Premiers pas** : ouvre maintenant une page d’aide lisible dans un onglet, avec son sommaire à gauche, au lieu du fichier README brut dans une autre application.
- **Téléchargements sur iPhone et iPad** : Lucium demande avant de télécharger un fichier, et garde sa liste d’un lancement à l’autre.
- **Résumé de page sur cet ordinateur seulement** : le texte d’une page ne part plus vers l’Ollama d’un autre ordinateur de votre réseau. Si vous en aviez réglé un, Ollama est éteint et l’adresse redevient celle de cet ordinateur : rallumez-le dans les Réglages.
- **Les icônes des sites ne sont plus redemandées à chaque lancement.** Lucium les garde dans le profil : un site dont l’onglet dort n’apprend plus que Lucium démarre. La copie part avec les données du site, et avec l’historique si rien ne l’affiche. Sans copie, l’onglet montre une lettre.
- **Effacer un site peut aussi oublier vos choix pour lui** : la feuille « Effacer les données du site » a une case « Réglages du site » (zoom, autorisations, celles des conteneurs comprises, langue, blocage…), cochée dans un profil neuf seulement. « Tout effacer » l’a aussi, quand tous les profils sont effacés. Sans la feuille, ces réglages restent.
- **Cookies tiers** : la protection « Renforcée » les bloque désormais, donc un nouveau profil aussi. Ajoutez une exception si une connexion ou un lecteur en a besoin. Un profil existant garde son réglage ; s’il était à « Renforcée » ou « Stricte », son niveau s’affiche « Personnalisé » jusqu’à un nouveau choix.
- **Vidéos et musique protégées sous Windows et Linux** : Sous Windows et Linux, quand une page demande une lecture protégée (Netflix, Spotify, Prime Video…), Lucium dit désormais une fois que cette version ne la lit pas, et propose d’ouvrir la page dans un autre navigateur.
- **Bouclier** : il se trouve désormais tout à droite du champ d’adresse, après les autres icônes ; sur une page non sécurisée, l’avertissement reste avant l’adresse.
- **Champ d’adresse** : le bouclier reste entier à toute largeur du champ, en navigation privée, page zoomée ou extensions épinglées comprises ; les autres icônes lui cèdent la place. En densité compacte ou aérée, « Non sécurisé » ne déborde plus sur l’adresse.
- **Synchronisation** : au premier lancement, dans les réglages et dans le README, Lucium dit ce qu’elle ne porte pas (historique, mots de passe, cookies et sessions, signets de la bibliothèque, « Lire plus tard »).
- **Mots de passe** : L’avis enregistre en un clic, ou « Jamais pour ce site ». Une clé reste 3 minutes dans l’adresse.
- **Barre latérale** : Le premier ⌘S dit comment la faire revenir. Sans favori, une bande explique où ils iront.
- **Liste de lecture** : La liste a un seul nom ; « Lire plus tard » y range une page.
- **Import** : À la fin, Lucium dit où retrouver vos signets et les quatre façons de garder une page.
- **Boutons** : Ils ont le même aspect dans les panneaux, les Réglages et À propos.
- **Mini-fenêtre** : Elle suit le thème clair ou sombre, avec son choix d’espace et ses téléchargements.
- **Fermer un onglet** : Un geste, un mot : « Fermer » range l'onglet dans l'archive, d'où il se rouvre. La paire « Archiver » et « Fermer » disparaît.
- **Avis d'un onglet fermé** : Il s'affiche une fois par session au lieu de chaque ⌘W.
- **Noms** : Le code de verrouillage, le mot de passe principal du coffre et le mot de passe d'un fichier chiffré ont chacun leur nom, partout.
- **Menus** : Dix menus au lieu de douze, sans action en double. Les espaces sont dans Onglets, les outils dans Page.
- **Importer et exporter** : Tout ce qui entre ou sort des données est réuni dans Fichier.
- **Raccourcis sous Windows** : « Annoter » passe à Ctrl+Alt+Maj+M, car AltGr+M écrit un caractère sur certains claviers.
- **Pied de la barre latérale** : Un bouton « Bibliothèque » réunit l’archive, l’historique, la liste de lecture et les fichiers.
- **Info-bulles** : La même partout, immédiate au clavier. Elle montre aussi les titres coupés.
- **Supprimer un espace** : D’où que vous le fassiez, vous avez dix secondes pour annuler.
- **Téléchargements** : Un clic sur le nom d’un fichier terminé l’ouvre.
- **Petites fenêtres** : La fenêtre descend à 480 pixels de large. « Déplier la barre » fait alors glisser la barre par-dessus la page.
- **Vie privée** : La page s’ouvre sur un sommaire et « Effacer les données… ». Les mots de passe ont leur page.
- **Aides des Réglages** : Quelques phrases courtes, sans jargon. Le détail est dans la documentation.
- **Barre des menus sous Windows** : les menus sont désormais dans une barre centrée en haut de la fenêtre, à côté des boutons du système ; un réglage ramène le bouton Menu.

### Corrections

- **Édition › Annuler** : sur macOS, l’action pouvait viser un onglet masqué au lieu de la page affichée.
- **Archivage automatique** : un onglet qui retient quelque chose (texte saisi et non envoyé, son, appel, téléchargement, page qui demande confirmation au départ, onglet gardé éveillé) n’est plus fermé, et le délai court depuis que vous avez quitté l’onglet, non depuis que vous l’avez sélectionné.
- **Nom d’attente** : un téléchargement s’écrit sous un nom d’attente (`.lcpart`) et prend le sien une fois entier.
- **Téléchargements non demandés** : le deuxième téléchargement qu’un site lance sans clic pose d’abord la question.
- **Windows et Linux** : davantage de types qui s’exécutent ou s’installent font l’objet d’une question avant enregistrement, et ne sont jamais ouverts d’eux-mêmes ; Linux redemande avant d’en ouvrir un depuis la liste.
- **Téléchargements privés** : ils quittent la liste avec le dernier onglet privé ; un nom long garde son extension dans l’avertissement.
- **Mises à jour des extensions** : une réponse illisible du Store n’est plus annoncée « tout est à jour », et les extensions qu’il ne propose plus sont nommées.
- **Exclusions des scripts** : un `@exclude` qui ne peut pas être appliqué fait refuser l’import ; un script déjà importé avec une telle ligne reste dans la liste, éteint, avec la raison.
- **Raccourcis des extensions sous Windows et Linux** : une extension reçoit les touches qu'elle déclare pour votre système, écrites Ctrl et Maj.
- **Fenêtre vidéo flottante sous Windows et Linux** : Ctrl+W la ferme, au lieu de l'onglet derrière.
- **Synchronisation par dossier sous Windows et Linux** : sa rangée est dans les Réglages (jamais essayée sur un vrai PC).
- **AppImage et navigateur par défaut** : Lucium dit qu'une AppImage ne peut pas être choisie, et sa fenêtre porte l'icône.
- **Linux sans trousseau** : la vérification de sécurité dit que les cookies sont chiffrés avec une clé connue.
- **Données** : un fichier que le système refuse de lire reste à sa place, et un incident ancien ne bloque plus le ménage pour toujours.
- **Démarrage et mises à jour** : une panne au démarrage est annoncée, et une copie de profil sautée est dite au lancement suivant.
- **Réseau lent ou coupé** : les listes de blocage sont redemandées vite, et une page qui n’est pas arrivée n’est plus annoncée chargée.
- **Synchronisation** : un onglet épinglé qui affiche une page locale n’est plus supprimé sur les autres Mac, et la session est copiée avant un retrait massif.
- **Jeton GitLab** : il part avec son dernier dossier ou « Tout effacer » de son profil.
- **Mémoire et vitesse** : une lecture de pression mémoire ratée n’endort plus tous les onglets, et les téléchargements chargent moins l’application.
- **Annulation** : un favori retiré et un dossier de « Lire plus tard » supprimé peuvent être récupérés depuis l’avis.
- **Panneaux** : Le panneau Historique dit quand il ne peut ni lire ni effacer, au lieu de charger sans fin. L’archive dit qu’elle garde les 500 dernières pages, le gestionnaire de tâches dit qu’il lit les processus, et la page Extensions vide mène à la boutique.
- **Panneaux** : Un double-clic sur la croix d’un onglet épinglé ne le désépingle plus.
- **Les mêmes mots partout** : les avis annoncent les dix secondes qu’ils durent vraiment, et une même chose porte le même nom (« Archive », « barre de commandes », « actualiser »).
- **Politique de confidentialité de l’application** : elle nomme désormais la synchronisation entre vos appareils et toutes les connexions du README, et ne range plus les suggestions de recherche parmi ce qui part sans action de votre part.
- **Verrouillage de l’écran** : les textes disent que Linux ne le signale pas.
- **`chrome://settings/syncSetup`** : elle mène aux réglages de synchronisation.
- **Mises à jour** : « Régler en quelques questions » allume aussi la recherche automatique sous Windows et Linux ; un flux illisible depuis deux semaines est signalé ; un flux de test servi à l'adresse stable est refusé.
- **Windows et Linux** : l'installation demande d'abord quand le flux ne répond pas, l'installeur ne demande jamais les droits d'administrateur, et Linux télécharge les mises à jour dans le dossier de données.
- **Mises à jour** : une version téléchargée sans clic n'est pas installée à la fermeture tant que le flux ne répond pas.
- **Mises à jour** : un point sur le bouton de la barre latérale dit qu'une version attend, et le dit encore après un redémarrage.
- **Mises à jour** : une version qui apporte des correctifs de sécurité continue d'être proposée après le troisième avis.
- **Mises à jour** : « Régler en quelques questions » propose aussi l'installation sans clic.
- **Fenêtres des pages** : une fenêtre ouverte par une page peut partager l’écran, et demande avant d’ouvrir une autre application.
- **Caméra et appels** : une caméra ou un micro refusé par macOS est maintenant signalé, avec l’endroit où le changer ; un appel qui demande sa fenêtre flottante indique où est l’interrupteur.
- **Liens et impression** : un lien ouvert dans un nouvel onglet garde sa provenance ; l’impression propose A3, Legal, 50 % et 150 %.
- **Formulaires et connexions dans un nouvel onglet ou une mini-fenêtre** : un formulaire envoyé vers l’un ou l’autre garde sa saisie, et une page ouverte par un site peut lui répondre (connexion par un autre service). Les liens cliqués dans une mini-fenêtre, le Coup d’œil et les conteneurs d’une autre session ne sont pas concernés.
- **Date de l’ordinateur avancée** : Lucium demande si la date est juste avant d’archiver des onglets, d’effacer l’historique ancien ou de retirer des autorisations inutilisées.
- **Saisie en cours** : fermer un onglet avec ⌘W, le menu ou un geste demande d’abord votre accord quand sa page demande une confirmation, comme les formulaires qui protègent un brouillon. Fermer une fenêtre le demande dès qu’une de ses pages contient une saisie non envoyée, même dans un onglet gelé.
- Une page effacée de l’historique ne revient plus dans Précédent et Suivant.
- La synchro par dossier dit les changements refusés : horloge en avance.
- **Contrastes et fenêtres claires** : le texte gris reste lisible sur une ligne survolée, le contour des champs et la couleur d’information passent les seuils, et les fenêtres de navigation ne s’ouvrent plus sombres en thème clair.
- **Recharger après un formulaire** : Lucium dit qu’il ne l’envoie pas une seconde fois et propose d’y revenir. Avant, rien ne se passait, sans un mot.
- **Identifiants d’un proxy et HTTPS d’abord** : un site passé en https ne revient plus en http pendant que les identifiants d’un proxy sont demandés.
- **Favoris importés de nouveau** : un favori déplacé dans l’autre navigateur n’arrive plus en double.
- **Import d’un autre navigateur** : l’interface reste réactive pendant la lecture d’un gros historique.
- **Adresse sur iPhone et iPad, pas encore publiés**: un hôte long est désormais coupé par le début, le nom du site reste donc visible ; une page arrivée sans chiffrement porte la mention « Non sécurisé » ; la barre de commandes s’ouvre avec l’adresse courante sélectionnée, et un appui long sur la pastille d’adresse la copie.
- **Liens vers d’autres applications sur iPhone et iPad**: les liens de courriel, de téléphone, de message, FaceTime, App Store et des autres applications demandent désormais avant d’ouvrir l’autre application ; quelques schémas sensibles (installation d’application, accès à distance, réglages du système) ne sont jamais ouverts.
- **Adresse d’une page qui échoue sur iPhone et iPad** : la barre d’adresse nomme désormais l’adresse qui n’a pas pu être chargée, et non le site où vous étiez.
- **Écran d’échec sur iPhone et iPad** : « Recharger » réessaie l’adresse qui a échoué au lieu de recharger la page précédente, qui reste cachée dessous et ne peut plus demander la caméra ou le micro, ouvrir une fenêtre ou un dialogue, ni être partagée, imprimée ou enregistrée.
- Les **copies de sauvegarde** gardent les favoris : restaurer remet les absents.
- Un espace mis de côté garde le jeton GitLab de ses dossiers en direct.
- **Tout effacer** sur un profil laisse les jetons GitLab des autres profils.
- **Supprimer un profil et ses données** retire aussi ses favoris et ses onglets épinglés des copies de la session : en restaurer une ne les remet pas.
- **Signalement et journal d'erreurs sous Windows et Linux** : le nom de votre compte ne reste plus dans les chemins qu'ils gardent.
- **Tout supprimer avec Homebrew** : `brew uninstall --zap` retire aussi les copies datées de votre profil.
- **Après un arrêt inattendu** : la page à l’écran attend votre clic pour se charger : une page qui fait tomber Lucium ne le fait plus à chaque lancement. `--tabs-asleep` demande la même chose à n’importe quel lancement.
- **Suppression d’un profil** : quand ses espaces passent à un autre profil, les adresses que la barre de commandes y avait apprises sont oubliées aussitôt, et non au lancement suivant.
- **Positions de défilement et fenêtres privées** : ouvrir ou utiliser une fenêtre privée n’efface plus les positions de défilement retenues pour les onglets de vos fenêtres normales.
- **Fraîcheur des listes de Navigation sûre** : une version ne peut plus être publiée avec des listes de sites dangereux vieilles de plus de trois jours ; chaque version les renouvelle donc vraiment.
- **Sites dangereux** : les deux listes sont refaites (copie du 29 décembre 2026, elles dataient du 22 novembre), et une version ne peut plus être construite avec des listes de plus de sept jours.
- **Fermer une vue scindée d’onglets épinglés** : la croix au bout de sa ligne ferme bien ses onglets. Quand vous veniez d’utiliser les deux, ils se rechargeaient et restaient à l’écran. ⌘W sur l’un de ces onglets ne le recharge plus non plus : la vue scindée quitte l’écran, et sa ligne reste parmi les onglets épinglés.
- **Très grandes sessions** : une session trop grosse pour être enregistrée ne fige plus Lucium toutes les quelques secondes.
- **Synchronisation par un dossier** : quand le même élément a changé sur deux ordinateurs, vous pouvez comparer les deux versions et rétablir celle qui a été écartée, jusqu’à la fermeture de Lucium.
- **Synchronisation** : un onglet épinglé retiré depuis un autre appareil va aux archives, d’où il se rouvre ; Lucium copie la session avant de retirer un espace supprimé ailleurs.
- **Restaurer les données** : quand la synchronisation est allumée, la question dit que ce qui manque à la copie sera aussi retiré des autres appareils.
- **Synchronisation après un état illisible** : un appareil dont les espaces n’ont pas pu être relus ne fait plus supprimer ceux de vos autres appareils ; il ne fait que reprendre ce qu’ils ont, et vous le dit.
- **Une mise à jour en attente reste visible** : dès qu’une recherche a trouvé une version plus récente, la fenêtre À propos la nomme, même quand l’avis s’est effacé ou ne revient plus.
- **À propos** : Les libellés des liens ne se coupent plus.
- **Boutons éteints** : Ils restent lisibles sur l’écran de verrouillage et dans les signets.
- **Menu Fenêtre** : Il garde les commandes de macOS quand les fenêtres ont un nom.
- **Alt sous Linux** : La touche ne fait plus apparaître un second menu.
- **Chargement** : La ligne sous la barre d’outils s’affiche toujours, même barre latérale masquée.
- **Messages d’erreur** : Ils disent où trouver le détail.
- **Réglages** : Dans une petite fenêtre, un contrôle large passe sous son libellé.
- **Mini-fenêtre** : « Actualiser » reste visible.
- **Coffre qui ne s’ouvre pas** : vous pouvez essayer sa copie précédente, ou le mettre de côté et repartir d’un coffre vide. L’ancien fichier est gardé.
- **Fenêtres indépendantes** : chaque fenêtre retrouve ses propres onglets après un relancement.

### Sécurité

- **Barre d’adresse** : une page pouvait envoyer une fenêtre qu’elle avait ouverte vers une page vide écrite par elle, sous l’adresse du site affiché juste avant.
- **Autorisations des sites** : une fenêtre vide pouvait recevoir ce que vous aviez accordé au site sur lequel la page qui l’avait ouverte était passée, par exemple votre position.
- **Âge du moteur** : le contrôle de sécurité dit quand le moteur du navigateur a été publié. Cette version est construite sur Electron 45.5.0 (24 novembre 2026) : les correctifs de sécurité de Chromium parus depuis n’y sont pas.
- **Scripts et pages sensibles** : les scripts utilisateur, et le JavaScript d’une Retouche importée, ne démarrent plus sur les banques, messageries, sites de santé ou d’administration, ni sur une page à champ de mot de passe ou de carte.
- **Retouches déjà importées** : celle importée avec son script avant cette version ne se reconnaît pas et tourne encore sur les pages sensibles. Supprimez-la puis importez-la à nouveau.
- **Extensions** : dans le Chrome Web Store, `chrome.scripting` n’injecte plus de script ni de style, et les scripts de contenu déclarés des extensions installées depuis le Store en sont écartés (pas ceux d’un dossier chargé à la main ni ceux enregistrés à l’exécution).
- **Ce que font les extensions** : le chargement d’un dossier dit d’abord ce qu’il demande, et un avis signale qu’une extension active son débogueur.
- **Effacer un site ou tout effacer** : les licences de vidéo protégée partent pour chaque site effacé, les noms résolus et le relevé des sites qui exigent une connexion sécurisée sont oubliés aussi.
- **Exports** : les fichiers d’historique, de signets et Markdown ne sont lisibles que par vous.
- **Notifications** : la notification du système après l’effacement des données d’un site ne nomme plus les sites.
- **Global Privacy Control** : les pages lisent aussi le signal dans `navigator.globalPrivacyControl`, en plus de l’en-tête `Sec-GPC`.
- **Suggestions de recherche** : demandées sous le même nom que les pages web, sans nommer Lucium. L’aide du mode Standard dit ce qu’il laisse passer.
- iPhone et iPad : un lien maintenu n’ouvre plus d’aperçu de page ; les adresses copiées et partagées perdent leurs paramètres de suivi ; les adresses privées restent sur l’appareil, hors des journaux et du sélecteur d’applications ; un nom `.local` doit mener au réseau local, et une synchronisation s’arrête quand vous quittez l’écran.
- **Niveau de protection « Stricte »** : il coupe aussi les pings de suivi et n’envoie plus le chemin de la page aux autres sites.
- **Réglages de vie privée** : le blocage des cookies tiers n’atteint pas les service workers.
- **Navigation privée** : une page privée ne peut plus envoyer de notification, sa capture est copiée et non enregistrée, la fermeture prévient aussi pour les onglets privés des fenêtres normales, et le rapport d’erreurs ne nomme jamais un site privé.
- **Espaces importés** : un fichier d’espace écrit par quelqu’un d’autre pouvait exécuter du code dans l’interface de Lucium au moment de renommer un de ses dossiers.
- **Installeurs Windows et Linux** : l’un d’eux n’est publié que si GitHub atteste que le passage de CI de son étiquette l’a construit. La liste des composants nomme le moteur du téléchargement Mac.
- **Mots de passe** : les rappels d’onglets suivent le verrou, les mots de passe et codes copiés sont marqués pour rester hors des historiques de presse-papiers sur chaque système, et une nouvelle phrase secrète demande 12 caractères et ne doit pas être courante.
- **Fenêtres vides et protections** : la fenêtre vide qu’une page ouvre pour s’y écrire reçoit les protections du site qui l’a ouverte, même si cette page part ensuite sur un autre site.
- **Certificat non valide** : « Continuer quand même » n'est plus proposé pour les noms de la liste de préchargement de Chromium (dont des messageries et des banques), même avant une première visite, comme dans les autres navigateurs. Lucium porte une copie datée de la liste et ne télécharge rien.
- **HTTPS d’abord et demandes de mot de passe** : un site qui demande un identifiant en HTTPS n’est plus rechargé en `http://` quand la saisie dure plus de 5 secondes.
- **Retouches et scripts utilisateur** : ils ne s’exécutent plus que dans une page web du site pour lequel ils ont été choisis, jamais dans la page d’une extension ni dans une page d’erreur où un onglet serait passé.
- **Autres applications** : une redirection ou un cadre ne peut plus faire proposer par Lucium l’ouverture d’une session à distance ou le montage d’un disque (`ssh:`, `vnc:`, `smb:`…).
- **Espace importé** : un fichier d’espace n’ouvre que des pages web, ni fichier local ni DevTools.
- **Gardes au lancement** : une copie renommée de l’application, `ELECTRON_DISABLE_SANDBOX` ou un commutateur de même effet qu’un commutateur refusé ne lèvent plus les protections de l’application construite.
- **Caméra et micro** : ils sont désormais demandés et retenus séparément ; un oui au micro ne donne plus la caméra.
- **Autorisations** : une réponse « cette fois » disparaît quand l’onglet passe à un autre site, une page refusée trois fois n’est plus interrogée, et une question système répondue trop vite ne vaut pas un oui.
- **Sites dangereux** : « Continuer quand même » est sous « Avancé ».
- **Pages de Lucium** : ni caméra, ni micro, ni position pour elles, quoi qui demande, et pas d’outils de développement dans l’application construite.
- **Barre d’adresse et bulle de lien** : un fichier local est annoncé « Fichier : », la bulle d’un lien ne montre plus un nom ou un mot de passe écrit avant l’hôte, et le domaine du propriétaire reste visible sous tout suffixe public.
- **Réponses des pages** : une page ne peut plus se dire en appel sans caméra ni micro, et le gestionnaire de mots de passe remplit moins facilement un champ invisible.
- **Documents fabriqués par une page** : quand une page veut afficher un document `blob:`, Lucium le dit désormais au lieu de ne rien faire.

## [1.1.30] - 2026-12-27

Aperçu avant impression, pastille « Fenêtre flottante » sur les vidéos, barre de commandes, feuilles, menus et pages des Réglages redessinés, et la langue ou une taille de fenêtre arrondie demandées à un site. La suppression d’un profil ne reste plus bloquée quand le système ne répond jamais, et les fichiers de mise à jour expirent désormais.

### Ajouts

- **Filtre de concentration** : un mode de concentration de macOS peut afficher un espace de Lucium, une fois ajouté dans les Réglages Système, avec « Commandes par adresse lucium:// » activé.
- **Carte graphique** : un réglage (Extensions et outils) pour les machines Windows et les Mac Intel à deux cartes graphiques : Automatique (par défaut), Économe (intégrée) ou Puissante (dédiée). C’est une demande faite au moteur au lancement suivant, non essayée sur une machine à deux cartes.
- **Aperçu avant impression** : ⌘P (Ctrl+P sous Windows et Linux) montre maintenant les pages avant d’imprimer, avec la destination, les copies, les pages, l’orientation, le format, les marges et l’échelle ; la boîte d’impression du système reste à un clic.
- **Traqueurs bloqués par site** : le panneau du site liste aussi les hôtes bloqués sur ce site depuis l’ouverture de Lucium, gardés en mémoire seulement.
- **Langue demandée à un site** : une langue se choisit site par site depuis le panneau du site (en-tête `Accept-Language`) ; rien ne change tant que vous n’en choisissez pas.
- **Dessiner sans la carte graphique** : un réglage (Extensions et outils), éteint par défaut et pris au lancement suivant, quand l’affichage est abîmé ; les pages et les vidéos sont alors plus lentes.
- **Fichiers JSON et Markdown bruts** : un bandeau propose de les mettre en forme ; le texte brut reste à un clic.
- **Menu des extensions** : chaque extension dit si son manifeste l’active sur le site affiché, et un bouton « ⋯ » ouvre ses réglages.
- **Fenêtre à taille arrondie** : un réglage (Vie privée et sécurité, éteint par défaut) affiche la page à une taille arrondie, pour que les sites lisent moins précisément la taille de la fenêtre.
- **Fenêtre invité** : un court texte dans la barre latérale dit ce qu’elle ne montre pas et ce qu’elle efface.
- **Menu d’une vidéo** : un clic droit sur une vidéo ou un lecteur audio propose d’abord ses commandes : lecture ou pause, son, boucle, enregistrer, copier l’adresse, et pour une vidéo la fenêtre flottante et le plein écran.
- **Pastille « Fenêtre flottante »** : un petit bouton apparaît en haut de la vidéo que vous survolez. Un clic droit le masque sur le site ou pour de bon, et Réglages › Onglets et fenêtres le rétablit. Il n’apparaît pas dans les onglets privés, sur les vidéos courtes ou muettes, ni sur une vidéo intégrée venant d’un autre site.

### Changements

- **Barre d’annotation de page** : en rangée en haut pour les nouveaux profils (les autres gardent leur position) ; un clic sur la poignée ouvre ses options ; formes du laser dans un menu nommé, épaisseur affichée avec la couleur.
- **Tout effacer dans les annotations** : effacé tout de suite, avec « Annuler » qui rend à chaque page ses traits.
- **Adresses en ligne de commande** : sur Mac, les adresses web données au premier lancement du programme s’ouvrent désormais, comme celles d’un second lancement.
- **Ajout d’une extension** : « Annuler » a le focus, la feuille dit que Lucium ne peut pas limiter l’extension à certains sites, et où la désactiver ensuite.
- **Partage d’un onglet** : les onglets sont une liste avec icône, titre, site et espace, sans aperçu.
- **Annotation** : le menu des effacements dit comment en annuler un.
- **Linux et l’iPhone** : un ordinateur sous Linux s’annonce désormais comme tel pendant la synchronisation ; une application iPhone qui n’est pas à jour le refuse.
- **Gros téléchargements** : ils peuvent désormais être demandés en plusieurs requêtes à la fois quand le serveur le permet, sauf si la reprise après redémarrage est activée.
- **Vérification de sécurité** : elle nomme chaque extension avec son état, liste les sites autorisés et dit le niveau de protection.
- **Barre de commandes** : avant la saisie, cinq onglets, trois actions et « Tout voir » ; la ligne d’une adresse montre ses deux actions ; ⌘C copie l’adresse ; « Ouvrir dans une fenêtre privée » (⌥↵) remplace le bouton « Privé », et le mode privé de la barre se lance par sa commande.
- **Résultats** : la barre dit quand rien ne correspond dans vos onglets, signets et historique, et « ↵ copier » montre le résultat d’un calcul.
- **Mini-fenêtre** : groupe « Historique », espace en pastille, rappel des touches, et ⌘↵ ouvre dans la fenêtre principale.
- **Vue d’ensemble des onglets** : domaine sous chaque titre, « Archiver » et « Fermer » au survol, ⌘W ferme sans archiver.
- **Rechercher et remplacer** : options en icônes, ligne de remplacement repliable, rappel seulement sur une page sans champ à modifier.
- **Aperçu mobile et port restreint** : l’aide de l’aperçu passe dans une infobulle « ⓘ », et l’erreur de port dit quoi essayer.
- **Onglets morts** : la feuille dit combien d’onglets ne se sont pas chargés, montre chaque raison en pastille, propose « Plus tard », et un clic sur une ligne montre l’onglet.
- **Barre latérale masquée** : les boutons de fenêtre restent en haut à gauche, devant la barre d’outils.
- **Fenêtre étroite** : sous 900 pixels la barre latérale prend sa largeur minimale, sous 760 elle passe en icônes, sans changer votre réglage.
- **Menu du bouton ☰** : les commandes courantes au premier niveau, puis « Tous les menus ». Sous Windows et Linux, Alt+F ou F10 l’ouvre.
- **Barre des menus sous Linux** : masquée par défaut ; les menus sont sous ☰ et un réglage garde la barre affichée.
- **Demandes d’une page** : la bulle sort du bouclier de la barre d’adresse.
- **Glisser pour scinder** : l’onglet déplacé est entouré, et plus d’aplat sombre quand la page n’a pas d’image.
- **Proportions des volets** : un seul jeu (33/67, 50/50, 60/40, 70/30), dessiné dans le menu, qui n’est plus coupé sous Linux.
- **Téléchargements** : « Bibliothèque de fichiers » et « Effacer la liste » sont au pied du panneau, et un fichier terminé montre un dossier.
- **Connexion au proxy** : la fenêtre est voilée, un œil affiche le mot de passe, et il peut être retenu en mémoire jusqu’à la fermeture de Lucium.
- **Demandes d’un site** : le bouton dit « Toujours autoriser » quand la case est cochée, et la case dit ce qui se passe sans elle.
- **Aperçu d’un lien** : le raccourci est à côté du bouton « Ouvrir dans un onglet ».
- **Recherches par mot-clé** : un champ de recherche et une liste triée par nom.
- **Barre de commandes** : une seule « Taille » à quatre paliers ; la largeur en pourcentage et la taille « Maximale » disparaissent.
- **Rechercher dans la page** : la casse et le mot entier sont toujours dans la barre, les touches de l’occurrence suivante et précédente sont écrites sous le champ, et ⌘G garde ces options.
- **Réglages dans la barre de commandes** : les endroits que les mots désignent sont listés sous « Réglages » avec leur chemin, avant les actions, et la recherche sur le web vient en dernier.
- **Mode lecture** : la barre porte « Texte », « Thème » et « Focus de ligne » ; chaque réglage est dans un panneau, sous son nom et avec sa valeur.
- **Historique** : les visites d’un même site dans une journée tiennent sur une ligne.
- **Actualisation automatique** : durées toutes faites, et une nouvelle actualisation ne touche que l’onglet affiché, sauf si vous en décidez autrement.
- **Import** : le dernier navigateur utilisé est déjà choisi, le résultat tient en quelques chiffres et l’annulation est un lien à gauche.
- **Vérification de sécurité** : la carte dit combien de points relire, et chacun a un bouton « Régler… » qui mène à son réglage.
- **Éditeur de thème** : trois onglets (Thème, Couleur, Arrière-plan), huit thèmes montrés d’abord, « Importer un style… » dans le menu ⋯, et l’application à tous les espaces se fait avec « Terminé ».
- **Fenêtre À propos** : une carte dit si Lucium est à jour et quand il a vérifié, les liens se lisent en liste, et les informations de version donnent celle de macOS.
- **Réglages** : la taille, l’apparence et le côté de la barre latérale se choisissent en un clic, le profil est nommé une fois dans la barre de titre, et les couleurs d’accent portent leur nom.
- **Clavier et gestes** : deux onglets, des raccourcis groupés par genre, et pour chaque geste sa flèche écrite en mots.
- **Pages vides** : les autorisations mémorisées et les pages surveillées disent clairement qu’il n’y a rien encore ; une page surveillée s’arrête avec « Arrêter ». Sans page surveillée, un bouton « Surveiller la page actuelle » l’ajoute.
- **Icônes des menus** : sur Mac, chaque commande des menus Lucium et Édition porte le symbole du système, les textes sont alignés.
- **Fausses données** : « Remplir avec de fausses données » n’apparaît plus que sur un site en mode développeur (Affichage › Développeur).
- **Apparence** : le titre « Apparence demandée aux sites » du menu Affichage n’a plus de deux-points.
- **Réglages de vie privée** : les trois niveaux de protection sont des cartes comparables (« Renforcée » est conseillée) ; l’interrupteur du bloqueur quitte cette page ; la carte du haut nomme les protections actives, sans bilan chiffré.
- **Feuilles et panneaux** : vues de travail, cookies, bibliothèque, guide d’arrivée et panneau du site plus lisibles ; la question du cache dit ce qu’il pèse ; marges, tailles et boutons revus.
- **Gestionnaire de tâches** : il s’ouvre par onglet, replie les tâches de Lucium en une ligne, montre une colonne « État » et la ligne sélectionnée ; l’arrêt d’un processus n’est proposé que dans la vue « Processus ».
- **Mots de passe** : un bandeau compte les mots de passe à changer et les filtre ; import, export et coffre sont sous « ⋯ ».
- **Annotation d’une capture** : les outils sont groupés et le partage passe sous « ⋯ ».
- **Feuille d’une vue de travail** : les dispositions sont des cartes, un aperçu permet de faire glisser le séparateur, les sites se réordonnent par glisser et se choisissent parmi les onglets ouverts, et « Où l’ouvrir » est replié.
- **Aperçu avant impression** : le noir et blanc est une case à cocher, le champ des pages dit comment les écrire et la boîte du système a un vrai bouton.
- **Panneau du site** : noms de tuiles plus courts, sites bloqués sur leur propre ligne, langue demandée au site nommée à côté, et une seule mention quand il n’y a pas de bandeau de cookies.
- **Réglages graphiques** : un bandeau propose de relancer Lucium quand un changement l’attend, et « Carte graphique » est grisée quand on dessine sans elle, ou absente sur une machine à une seule carte.
- **Fenêtre à taille arrondie** : un groupe à part, une description qui annonce les bandes, et l’option du plein écran en retrait dessous.

### Corrections

- **Contraste élevé du système** : « À propos », la page Extensions, la vidéo flottante, la fenêtre d’appel et les barres de dessin suivent maintenant les couleurs du système, et les couleurs de trait restent visibles.
- **Nommer un dossier ou un profil sur iPhone et iPad** : le bouton qui valide se distingue maintenant d’« Annuler ».
- **Mots entiers en très grand texte sur iPhone et iPad** : les réglages, la synchronisation, le moteur de recherche, les licences et la liste des onglets ne coupent plus leurs mots.
- **Grands textes sur iPhone et iPad** : les noms de sites affichés dans les onglets, l’historique, les messages, les listes et les pages d’erreur ne sont plus coupés par une césure, ni « Terminé » dans les onglets.
- **Effacer les données d’un site sur iPhone et iPad** : Lucium vérifie maintenant pendant deux secondes et efface aussi une entrée de cache apparue juste après l’effacement.
- **Fenêtres privées et commandes de lecture** : ce qu’une fenêtre privée ou invité joue n’est plus nommé dans les commandes de lecture du système (titre, artiste, image, site) ; elles affichent « Lucium ».
- **Suppression d’un profil** : quand le système ne répond jamais à l’effacement (une demande de trousseau en attente à l’écran), Lucium cesse d’attendre au bout d’une minute, supprime le profil et dit que ce qui reste de ses données sera effacé au prochain démarrage.
- **Image dans l’image depuis le bouton d’un site** : la fenêtre flottante montre la vidéo choisie par le site, et non une plus grande qui joue sur la même page.
- **Spotlight et favoris** : un onglet ouvert depuis un favori de la barre latérale n’est plus écrit dans l’index de Spotlight, comme le dit déjà le réglage.
- **Messages en vue scindée** : ils ne recouvrent plus la barre de répartition.
- **Raccourci pour ce site** : une adresse locale en http:// est acceptée.
- **Menu d’une page** : le menu du clic droit reste dans la page, sans recouvrir la barre d’outils ni la barre latérale.
- **Recherche « police » dans les Réglages** : la réponse ne dit plus qu’il n’y a pas de choix de police au-dessus du réglage « Police des pages ».
- **Panneau du site** : il s’ouvre désormais sous le bouclier de l’adresse, la flèche sur lui, et non plus à l’extrémité droite de la fenêtre.
- **Gestionnaire de tâches et fenêtres privées** : la page d’une fenêtre privée ou invité peut être arrêtée, avec un avertissement si un formulaire est en cours de saisie.
- **Carte graphique dans les scripts d’arrière-plan** : en protection stricte contre l’empreinte, les workers dédiés d’une page ne lisent plus le nom de votre carte graphique par WebGPU.

### Sécurité

- **Mises à jour urgentes** : la publication peut signaler qu’une mise à jour corrige une faille exploitée, et la notice le dit.
- **Informations de mise à jour anciennes** : les fichiers de mise à jour publiés à partir de cette version valent 90 jours après leur date ; au-delà, Lucium vous prévient qu’une version plus récente existe peut-être. Les fichiers plus anciens ne portent pas de date d’expiration et ne déclenchent pas cet avis.

## [1.1.29] - 2026-12-25

Certificats clients, thèmes de lecture, texte des PDF numérisés, traduction d’un texte saisi ou d’une image, Spotlight et actions de Raccourcis, et pages des Réglages redessinées. Lucium bloque désormais 114 extensions malveillantes connues, et ce que vous effacez ne reste plus dans des copies gardées.

### Ajouts

- **Partager une page annotée** : la barre d’annotation a un bouton « Partager… » ; une feuille montre l’image de la page avec vos dessins, à copier, enregistrer ou partager.
- **Certificats clients** : quand un site demande un certificat, une feuille permet d’en choisir un ou de n’en envoyer aucun ; « sans redemander » est gardé par site et s’oublie dans Réglages › Vie privée et sécurité › Certificats.
- **Conversions d’unités dans la barre de commandes** : « 5 km en m » donne le résultat pour les longueurs, masses, volumes et températures, calculé sur votre machine ; Entrée le copie.
- **Différencier sans la couleur** : quand ce réglage de macOS est actif, les états signalés par la seule couleur gagnent une forme ou un signe.
- **Boutons d’extension en mini-fenêtre et en application web** : cochez-les pour chaque extension dans les Réglages ; rien ne s’affiche avant, et décocher ne limite pas ce qu’une extension peut déjà lire.
- **Raccourcis essentiels** : « Aide › Raccourcis clavier essentiels » ouvre six cartes, qui s’allument quand on presse leur combinaison.
- **Quitter avec des saisies en cours** : quand plusieurs pages ont des saisies non enregistrées, une seule feuille les liste avant de quitter Lucium.
- **Menu « Partager la page »** : copier l’adresse, la copier en Markdown et le code QR (quand l’outil est activé) sont en tête, avant les services de macOS.
- **Image du code QR** : elle peut être copiée ou enregistrée.
- **Police des pages** : choisissez une police du système qui remplace celles des sites, avec des exceptions par site.
- **Partager un onglet dans une réunion** : la feuille propose un onglet (par défaut), une fenêtre ou l’écran entier. Le son n’est plus coché d’avance, et un onglet partagé porte une marque dans la barre latérale.
- **Ajouter une extension** : la feuille dit sur quels sites elle agira, en phrases simples, et que Lucium ne sait pas les limiter ; les noms techniques sont repliés.
- **Texte d’un PDF numérisé** (macOS, Windows, et Linux avec Tesseract et Poppler installés) : un bandeau au-dessus d’un PDF sans texte sélectionnable, sur l’ordinateur ou envoyé par un site, propose de le reconnaître sur l’ordinateur ; copier le texte. En vue scindée, tout reste dans le volet du PDF. La copie où il se sélectionne ne s’enregistre que sur macOS.
- **Thèmes de lecture** : en mode lisible, « Thème » propose Clair, Sépia, Gris, Sombre, Nuit et jusqu’à douze thèmes à vous (fond, texte, liens, police, taille, interligne, largeur), gardés et choisis par profil ; un thème illisible (sous 4,5:1) n’est pas enregistré, et une couleur proche est proposée.
- **Thèmes de lecture sur vos appareils** : avec les réglages cochés dans la synchronisation, les thèmes créés par vous, avec leurs noms, peuvent se synchroniser avec votre iPhone.
- **Rouvrir une fenêtre fermée** : Fichier liste les fenêtres fermées récemment, pour rouvrir celle que vous voulez.
- **Actions de Raccourcis (macOS 13+)** : ouvrir une adresse, nouvel onglet, lire les onglets. Réglage « Commandes par adresse lucium:// », désactivé par défaut.
- **Lecture des onglets par un raccourci** : Lucium demande votre accord à chaque fois, sans les onglets privés ni les espaces verrouillés.
- **Spotlight (macOS)** : une option, désactivée par défaut, retrouve vos onglets et vos signets depuis Spotlight, et sur un second interrupteur votre historique récent. Seuls les titres et les noms des sites sont écrits, jamais un onglet privé ni un espace verrouillé ; la couper vide l’index.
- **Traduire un texte** : une petite fenêtre traduit sur votre ordinateur ce que vous saisissez, collez ou glissez ; depuis un champ, elle peut remettre la traduction à la place de votre sélection.
- **Traduire une image ou une zone** (macOS et Windows) : clic droit sur une image, ou glissez sur une partie de la page ; le texte est lu et traduit sur votre ordinateur, et la traduction est posée sur l'original.
- **Traduction dès l’installation** : le français vers l’anglais et l’anglais vers le français marchent sans rien télécharger. Les fichiers ajoutent environ 79 Mo sur le disque.
- **Texte d’une image sous Linux** : il se copie et se traduit, avec le Tesseract installé sur l’ordinateur.
- **Mises à jour de Lucium pour Windows sur ARM** : une copie ARM64 a désormais sa propre adresse de mise à jour et son propre installeur. Aucune mise à jour n’est encore publiée pour elle.

### Changements

- **Premier lancement** : un seul accueil ; « Voir ce que Lucium sait faire » est à sa dernière étape.
- **⌃Tab** : chaque onglet montre son titre, son icône et son domaine.
- **Barre de commandes** : taper « fermer » ou « quitter » propose « Archiver l’onglet ».
- **Tout effacer** : la confirmation nomme le profil et la période.
- **Contrastes** : boutons désactivés, rouge du thème clair, indication du champ des cookies et, sous Windows à 100 %, texte secondaire en thème clair sont plus lisibles.
- **Police sous Linux** : la police de l’interface est livrée avec Lucium.
- **Lisibilité** : traduction, traduction d’une sélection (avec « Réessayer »), vues de travail, page d’un onglet planté, boutons, textes indicatifs, et À propos sous Windows.
- **Contour des champs** : le contour des champs et la piste d’un interrupteur éteint sont un peu plus marqués, pour rester visibles sur tous les fonds.
- **Certificat non valide** : une page claire met en avant **Revenir en lieu sûr**, puis **Réessayer** ; continuer, le certificat et les détails techniques sont sous **Avancé**, et l’adresse dit *Non sécurisé*.
- **Onglet planté** : la page dit la cause probable, prévient que la saisie non envoyée est perdue et propose d’**ouvrir le gestionnaire de tâches**.
- **⌃Tab** : le panneau est compact, et chaque vignette affiche le titre, l’espace et le site.
- **Effacer les données de navigation** : « Tout effacer » ouvre une feuille avec une période et trois cases (historique, cookies et données des sites, cache), chacune avec sa quantité. Sur une période, seul l’historique s’efface : le moteur ne sait pas dater les cookies ni le cache.
- **Traduction** : « De » et « Vers » sur une ligne, le moteur et « rien n’est envoyé » en une phrase, « Toujours traduire » et « Ne jamais traduire ce site » dans le panneau. La bulle dit « Traduit en … » et l’échec d’une sélection propose une issue.
- Un seul accueil au premier lancement : import, apparence, puis récapitulatif.
- **iPhone et iPad, lisibilité** : les écrans suivent mieux les très grandes tailles de texte, les confirmations y deviennent des feuilles qui défilent, et l’état de la synchronisation se lit sous le nom du Mac.
- **iPhone en paysage** : une seule rangée ; les espaces et les Réglages sont dans le menu « ··· ».
- **iPad** : tenu droit, les outils sont en haut avec l’espace actif ; les Réglages s’ouvrent en deux colonnes avec leurs rubriques.
- **Contraste sur iPhone et iPad** : textes, icônes, anneaux, lettres des tuiles et actions de balayage se lisent mieux, en clair, en sombre et avec « Augmenter le contraste ».
- **iPhone et iPad** : barre latérale de l’iPad aussi en portrait, avec popovers et Réglages en deux colonnes.
- **iPhone et iPad** : écran d’historique par jour, avec suppression d’un balayage et effacement par période.
- **iPhone et iPad** : écrans d’erreur avec une icône et un texte propres à chaque sorte de panne.
- **Fenêtre d’une application web** : la barre garde retour, actualiser et un menu ⋯ (copier l’adresse, ouvrir dans Lucium, actualiser, taille du texte, autorisations) ; hors du site, le domaine est affiché avec « Ouvrir dans Lucium » ; ⌘L montre l’adresse en lecture seule.
- **Signaler un problème** : un champ « Ce qui s’est passé », la taille du rapport, des boutons « Copier le rapport » et « Enregistrer… » ; « Ouvrir la page Communauté » copie le rapport puis le dit.
- **Régler en quelques questions** : huit questions au lieu de la série complète, puis un résumé des huit réponses avant « Appliquer ».
- **Thème de l’espace** : le fond de la barre latérale (aucun, couleur, image ou vidéo) se choisit dans le panneau, avec les vidéos nommées, le cadrage et la lecture.
- **Découvrir Lucium** : le parcours dit où trouver chaque fonction et montre l’avancement ; l’astuce passe à la suivante sans disparaître.
- **Aide des raccourcis** : la recherche annonce qu’elle trouve aussi les touches, et les Réglages l’ouvrent sur leur champ de recherche ; un raccourci vide se lit « Aucun ».
- **« Quitter cette page ? »** : la question et ses boutons disent ce qui va se passer, avec le domaine du site en gras.
- **Fichiers récents** : chaque ligne donne le dossier et l’âge, le type de fichier, et un fichier disparu reste affiché en grisé.
- **Barre d’outils** : la feuille montre chaque bouton une seule fois ; ⌥↑ et ⌥↓ le déplacent, Retour arrière le retire.
- Les suggestions du moteur sont coupées pour un nouveau profil.
- Une seule taille nommée pour la barre de commandes, et le ⌘-clic est un choix.
- **Pages des Réglages redessinées** : Navigation, Téléchargements, Extensions et outils, Clavier et souris, Profils et Fonctions en option suivent les nouvelles planches, avec les raccourcis dessinés en touches, une liste des profils aux boutons nommés et les comptes dans le filtre des fonctions.
- **Suppression d’un profil utilisé** : Lucium demande où ranger ses espaces, puis le supprime.
- Barre d’outils plus courte : capture, vue scindée et développement sont dans « ⋯ ».
- Les téléchargements s’affichent dans la barre pendant qu’il y en a un.
- La bande sous les sites locaux est coupée, sauf à la garder dans les Réglages.
- « Vider le cache et recharger » n’est plus dans la barre par défaut ; il est dans « ⋯ ».
- **Vidéos protégées (variante DRM)** : la requête qui met à jour le module Widevine ne porte plus le nom ni la version de Lucium.

### Corrections

- **Barre de menus sous Linux** : après un changement de langue, une seule barre reste à l’écran.
- **Fenêtres secondaires sous Windows et Linux** : Réglages, À propos, mini-fenêtre et gestionnaire de tâches n’affichent plus de barre de menus.
- **Partage de fenêtre sous Windows et Linux** : le mode passage, qui ne fonctionne que sur un Mac, n’y est plus proposé.
- **Demandes d’autorisation de macOS** : la caméra, le micro et la position sont demandés avec une phrase de Lucium, dans la langue du Mac.
- **Lisibilité des lignes survolées** : le petit texte d’une ligne sous le pointeur garde un contraste suffisant dans le partage de fenêtre, le lecteur multimédia et la page Fonctions.
- **« thème » dans la barre de commandes** : la page d’apparence des Réglages est maintenant proposée.
- **Import de signets** : le compte rendu et son annulation comptent des signets, plus des onglets épinglés.
- **Nouvel espace sur iPhone et iPad** : « Enregistrer » reste inactif tant que le nom est vide.
- **Verrouillage sur iPhone et iPad sans code** : les interrupteurs sont inactifs et l’écran dit pourquoi.
- **Menus du bas de la barre latérale** : chacun se place au-dessus de son bouton, même ouvert au clavier.
- **Demande d’autorisation d’un onglet de conteneur** : elle nomme le conteneur auquel la réponse s’applique.
- **Demande d’autorisation** : le texte ne recouvre plus une très longue adresse.
- **Effacer les données d’un site sur iPhone et iPad** : une entrée de cache encore en cours d’écriture au moment de l’effacement est maintenant effacée aussi.
- **iPhone et iPad** : les liens qui ouvrent une nouvelle fenêtre et les boîtes de dialogue des pages répondent enfin.
- **iPhone et iPad** : les images et l’historique des onglets restent hors de la sauvegarde de l’appareil, et l’inspecteur web est coupé dans les versions diffusées.
- **Téléchargements au nom très long** : sous Linux et macOS, un fichier dont le nom est trop long pour le disque est désormais enregistré sous un nom plus court, avec son extension, au lieu d’échouer.
- **Afficher dans le dossier** : le menu d’un téléchargement suit la langue de l’interface.
- **Navigateur par défaut sous Linux** : le bouton le dit aussi au bureau, ce dont Xfce a besoin pour prendre Lucium comme navigateur.
- **Barre des menus sous Linux après un changement de langue** : la barre est maintenant redessinée à partir de zéro, pour que les mots des deux langues ne soient plus peints les uns sur les autres.
- **Linux et Windows** : la feuille d’annotation ne propose plus d’ouvrir la capture avec Aperçu, une application de macOS, et les quatre proportions des volets tiennent dans leur menu.
- Mini-fenêtre et applications web : les boutons de l’en-tête répondent de nouveau au clic (« Ouvrir dans la fenêtre », copier l’adresse, recharger, punaise).
- Mini-fenêtre : « Ouvrir dans la fenêtre » ne ferme plus une page qui ne peut pas devenir un onglet. La fenêtre reste ouverte et le dit.
- **Texte d’une image sous Windows** : une première lecture lente à démarrer a désormais 150 secondes au lieu de 90 avant d’être abandonnée.
- **Proposition des derniers fichiers** : son réglage dit désormais que les pages déjà ouvertes doivent être actualisées.
- **Listes de filtres** : un échec de mise à jour se dit une seule fois, avec « Réessayer ».
- **Pages de Réglages vides** : une sous-page dont la fonction est coupée le dit et propose de l’activer.
- **Sites sans gestes ni touches Vim** : une liste vide dit comment la remplir.
- **Retouches** : les noms des polices tiennent en entier.
- **Personnaliser la barre d’outils** : la feuille ne dit plus que toute commande retirée reste dans le menu ⋯.
- **Modèles de traduction** : installer une langue n’échoue plus avec « http 406 ».

### Sécurité

- **Icônes des onglets en veille** : l’icône d’un onglet pas encore chargé depuis le lancement est demandée sans cookie ; un site derrière une connexion montre une lettre jusqu’à l’ouverture de l’onglet.
- **Ce que vous effacez ne reste plus dans des copies gardées** : effacer l’historique d’un profil, « Tout effacer », « Nouvelle identité » et la suppression d’un profil suppriment désormais les copies du profil faites avant les mises à jour et nettoient les copies de la session et de l’état. Quand une copie ne peut pas être nettoyée, Lucium le dit.
- **Proxy** : un proxy saisi dans les Réglages retient aussi WebRTC.
- **Fichiers locaux** : une extension sur laquelle vous cliquez ne peut plus les capturer, et une page web ne peut plus y envoyer son onglet.
- **Mises à jour** : sur macOS, une mise à jour préparée qui n’est pas la version offerte est jetée.
- **Lancement** : l’application refuse davantage de commutateurs de la ligne de commande.
- **Des extensions malveillantes sont désormais bloquées** : Lucium refuse, et désactive, 114 extensions qui volent des identités ou des sessions, ou ajoutent une porte dérobée, d’après la liste publiée par [Socket le 13 avril 2026](https://socket.dev/blog/108-chrome-ext-linked-to-data-exfil-session-theft-shared-c2) et [le 23 décembre 2026](https://socket.dev/blog/rust-steam-chrome-extensions). La liste voyage avec l’application ; rien n’est téléchargé ni envoyé.
- **Extensions sur le Chrome Web Store** : les scripts de contenu d’une extension installée depuis la boutique ne s’exécutent plus sur les pages de la boutique. Une extension pour laquelle ce ne peut pas être assuré n’est pas chargée, et sa mise à jour n’est pas appliquée.
- **Carte graphique masquée aussi pour WebGPU** : en protection stricte contre l’empreinte, WebGPU ne nomme plus votre carte graphique, comme c’était déjà le cas pour WebGL.
- **Provenance des fichiers Windows et Linux** : ceux construits désormais se vérifient avec `gh attestation verify`, qui nomme les sources et l’exécution qui les a construits. Ils restent non signés.

## [1.1.28] - 2026-12-24

Capture, Téléchargements et Vue scindée rejoignent la barre d’outils, la page Extensions gagne un onglet Boutique et de meilleurs outils pour déboguer une extension, et l’iPhone et l’iPad ont des écrans d’erreur et un historique plus clairs. Nombreuses corrections sur les mots de passe, les proxys d’extension et le très grand texte.

### Ajouts

- **Déboguer une extension** : copier les détails d’une ligne (niveau, source, emplacement, date et message), voir ce qui a précédé une erreur, filtrer par niveau, avec le nombre de chacun, marquer une erreur « bruit connu » (gardé sur cet ordinateur), et démarrer un service worker arrêté.
- **Onglet Boutique sur la page Extensions** : à côté d’Installées, il affiche le Chrome Web Store dans la page, pour parcourir et ajouter des extensions. Rien n’est contacté avant l’ouverture de l’onglet ; les liens qui sortent de la boutique s’ouvrent dans un onglet.
- **Boutons de la barre d’outils** : Capture, Téléchargements et Vue scindée sont maintenant dans la barre, avant « Plus d’actions » ; chacun se déplace ou se retire dans « Personnaliser la barre d’outils… ».
- **D’autres boutons à ajouter** : Mode lecture, Fenêtre flottante, Traduire, Annoter et Partager attendent dans la palette de « Personnaliser la barre d’outils… ».
- **Plus d’actions** : le menu propose aussi de vider le cache du site, les téléchargements, le mode lecture et la fenêtre flottante.

### Changements

- **Fond aurores boréales** : son ciel est plus sombre, le texte de la barre latérale se lit mieux dessus.
- **Vider le cache d’un site** : le bouton de confirmation dit désormais « Vider et recharger », et la phrase précise que vos cookies et identifiants sont gardés.
- **Effacer les données du site** : le bouton du panneau du site montre désormais une corbeille, comme la feuille qu’il ouvre.
- **Erreurs sur la page Extensions** : elles restent repliées derrière « Afficher les erreurs », leur compte n’est plus une pastille rouge, et seule une ligne dont il est prouvé qu’elle vient de Lucium porte « vient de Lucium ».
- **Proxy d’extension** : un seul repère au pied de la barre latérale remplace le bandeau ; il ouvre une bulle pour arrêter le proxy ou ouvrir l’extension, la page d’erreur du proxy permet aussi de l’arrêter, et le message d’un proxy rendu montre le nom entier de l’extension.
- **Écrans d’erreur sur iPhone et iPad** : chacun propose désormais l’action qui sert (modifier l’adresse ou la chercher, revenir en arrière, supprimer les cookies du site ou réessayer).
- **Historique sur iPhone et iPad** : les pages sont groupées par jour, les adresses se lisent mieux et ne sont plus coupées au milieu d’un nom, et un balayage retire une page après confirmation.
- **Icône d’Annoter** : c’est maintenant un crayon.

### Corrections

- **Extensions et bloqueur** : les requêtes qu’une extension fait elle-même ne sont plus annulées par le bloqueur de Lucium, ce qui donnait des erreurs réseau dans l’extension.
- **Lancement refusé sur Mac** : une boîte dit désormais pourquoi Lucium ne s’ouvre pas, au lieu de se fermer sans un mot.
- **Identifiants du proxy d’extension** : quand le proxy refuse l’identifiant, l’extension est interrogée de nouveau, deux fois au plus. Un mot de passe ainsi refusé n’est pas réessayé pour les autres requêtes pendant une demi-minute.
- **Textes lisibles sur iPhone et iPad** : textes secondaires, aides des champs et libellés des boutons ont le contraste de la version Mac en apparence claire et sombre, et une seule couleur d’accent est utilisée partout.
- **Écran d’appairage sur iPhone** : « Appairer » est maintenant le bouton principal, et le code à comparer s’affiche en deux groupes de trois, sur le Mac aussi.
- **Onglets sur iPhone en paysage** : la liste des onglets a de nouveau de la place, avec une seule barre en haut et deux colonnes.
- **Barre du bas sur iPhone en paysage** : elle tient sur une seule rangée, avec les espaces dans un menu, et se replie quand la page défile vers le bas.
- **Très grand texte sur iPhone et iPad** : les mots ne sont plus coupés au milieu, les puces et le champ de la barre de commandes grandissent avec le texte, et les icônes des lignes sont sur la première ligne.
- **Un code n’est pas un identifiant** : sur un formulaire de connexion, un champ qui demande un code, un code PIN ou un jeton ne reçoit plus votre identifiant et n’est plus enregistré comme tel.
- **Remplissage de l’identifiant seul** : un champ dont le nom désigne un code, un code PIN, un mot de passe ou un jeton reste maintenant vide.
- **Styles prêts** : ils gardent désormais ta densité et ta forme, et ne règlent que le thème, la couleur d’accent et le côté de la barre.
- **Message du fond vidéo** : il ne s’affiche plus quand aucun espace n’a de fond vidéo.

## [1.1.27] - 2026-12-23

On peut personnaliser la barre d’outils par glisser-déposer, vider le cache du site affiché d’un bouton, copier le texte d’une image, enregistrer des styles d’apparence et appairer un iPhone avec des étapes plus claires. S’y ajoutent la densité et la forme de l’interface, une image fixe sous les fonds vidéo quand le Mac économise l’énergie, un gestionnaire de tâches qui liste toutes les fenêtres et de nombreuses corrections d’affichage et de sortie.

### Ajouts

- **Appairage d’un iPhone** : l’adresse et le code se copient d’un clic, et « Nouveau code » en remplace un.
- **Copier et coller dans la barre de commandes** : deux boutons à droite de la ligne de saisie, « Copier l’adresse » (sur une page) et « Coller et aller », qui ouvre l’adresse du presse-papiers ou lance la recherche. Les deux sont aussi dans le filtre « Actions ».
- **Barre d’outils au glisser-déposer** : Actualiser, Infos du site et Extensions se déplacent à la souris dans la barre, ou se retirent en les glissant hors d’elle ; la feuille « Personnaliser la barre d’outils… » a une barre et une palette, au pointeur ou avec Espace et les flèches, annoncées par VoiceOver. Échap annule.
- **Barre d’outils personnalisable** : « Personnaliser la barre d’outils… », dans « Plus d’actions », masque les boutons choisis et place Actualiser, Infos du site et Extensions d’un côté ou de l’autre de l’adresse, au clavier avec Monter et Descendre.
- **Densité et forme de l’interface** : dans Mon Lucium › Interface, « Densité » (Compacte, Standard, Aérée) et « Forme » (Arrondie, Nette). Standard et Arrondie, par défaut, ne changent rien. Les pages web ne sont pas concernées, et le fichier d’apparence emporte les deux réglages.
- **Fonds vidéo en image fixe** : avec « Réduire les animations » (macOS ou Lucium) en mode économie de batterie, en mode économie d’énergie du Mac ou quand sa batterie est faible, la vidéo devient une image fixe, avec la mention « Image fixe » à la place des boutons. Un réglage permet de laisser la vidéo tourner dans ces cas d’économie d’énergie.
- **Erreurs d’appairage sur l’iPhone** : un bouton sous chaque erreur pour réessayer, lire un nouveau code ou ouvrir les réglages d’iOS.
- **Appairage sur l’iPhone** : un écran dit que le Mac est appairé, avec son nom, au lieu de la feuille qui se fermait toute seule.
- **iPhone en espagnol** : toute l’application iPhone, appairage avec un Mac compris, est désormais en espagnol.
- **Connexion en deux étapes** : sur une page qui demande d’abord l’identifiant, le remplissage écrit maintenant l’identifiant seul ; le mot de passe se remplit à l’écran suivant, à votre demande.
- **Plein écran dans son propre Space** : sur macOS, un réglage (éteint par défaut, avec les réglages des fenêtres) envoie la page en plein écran dans un Space à part ; la fenêtre reste à sa place et Échap ramène la page dans son onglet.
- **Vos derniers fichiers quand un site en demande un** : une option, désactivée par défaut, dans Réglages › Téléchargements et fichiers. Une feuille de Lucium propose les derniers téléchargements et captures que le champ accepte ; rien n’est envoyé sans que vous le joigniez, et jamais en navigation privée.
- **Plusieurs mots-clés d’un coup** : « Raccourci pour ce site » accepte plusieurs mots-clés, séparés par des espaces ou des virgules, et nomme ceux déjà pris sans bloquer les autres.
- **Mes styles** : dans le panneau du thème, enregistrez jusqu’à 20 styles d’apparence, renommez-les, exportez-les en fichier de thème et importez-les.
- **Copier le texte d’une image** (macOS et Windows) : un clic droit sur une image propose « Copier le texte de l’image ». La reconnaissance est faite par le système, sur votre ordinateur : rien n’est envoyé. Non disponible sous Linux.
- **Vider le cache du site et recharger** : un bouton à côté d’Actualiser (aussi ⌥⌘R) vide le cache du site affiché puis le recharge, sans toucher aux cookies ni aux identifiants. Une confirmation est demandée avant ; « Annuler » est le choix par défaut.

### Changements

- **Image dans l’image** : la fenêtre flottante reprend sa dernière taille et sa dernière place après un redémarrage de Lucium.
- **Enregistrer un relevé** (panneau des ressources et Gestionnaire de tâches) : un clic écrit le fichier dans Téléchargements, avec un lien pour le montrer dans le Finder. Il liste désormais les domaines des onglets ouverts, jamais leurs titres ni leurs adresses complètes.
- **Dossier de synchronisation refusé** : les Réglages l’expliquent et proposent « Réessayer maintenant ». Après trois échecs de suite, Lucium arrête et dit quoi faire.

### Corrections

- **Appairage d’un iPhone** : un message d’erreur reste lisible, un code expiré et un essai qui échoue sont dits, avec « Nouveau code ».
- **Apparence par espace** : un espace réglé sur « Clair » ou « Sombre » l’est aussi dans la mini-fenêtre ouverte sur la barre de commandes, dans la mini-fenêtre d’appel, sur les infobulles, sur la bulle d’adresse d’un lien et sur l’avis de plein écran, quel que soit le thème de l’ordinateur.
- **Téléchargements avec la barre à droite** : le panneau s’ouvre du côté de la page, reste dans la fenêtre et son en-tête n’est plus tronqué.
- **Accès au disque annoncé** : au premier lancement, l’étape d’import dit quel navigateur demande l’accès complet au disque avant le choix.
- **Jours de la plage de concentration** : les jours choisis se distinguent des autres, et restent lisibles quand l’horaire est éteint.
- **Nouveautés** : le lien de la page À propos ouvre la dernière version publiée, et non la liste des versions.
- **Quitter avec un menu ouvert** : le menu ouvert se ferme à l’apparition de la question.
- **Quitter Lucium en arrière-plan** : sur Mac, Lucium passe au premier plan pour poser sa question, au lieu de la poser sans que vous la voyiez.
- **Textes et aperçu** : titre du panneau des ressources entier, pied de la barre de commandes plus court, question « Quitter » reformulée, « Aperçu en direct » sombre quand l’espace l’est.
- **Boutons désactivés des Réglages** : leur libellé reste lisible en clair comme en sombre.
- **Bouton principal des Réglages enfoncé** : son libellé reste lisible pendant qu’on l’actionne au clavier.
- **Choix segmentés en thème sombre** : dans les Réglages, le segment choisi est désormais plus clair que les autres au lieu d’être plus sombre.
- **Sous-pages des Réglages** : le titre de la page ne s’entoure plus d’un anneau à l’ouverture.
- **Texte net sur un fond vidéo** : l’ombre qui floutait les titres est retirée ; un voile uni passe derrière la barre latérale.
- **Vidéo de fond** : les infobulles de ses commandes s’affichent, dont la raison de la pastille « Image fixe ».
- **Synchronisation par dossier partagé** : un fichier tenu ouvert par Windows ou le réseau n’arrête plus toute la lecture, et une synchronisation qui échoue est désormais signalée dans les Réglages avec son code d’erreur.
- **Vue d’ensemble des onglets** : un site dont l’icône ne charge pas montre sa lettre au lieu d’une image cassée.
- **Gestionnaire de tâches** : les colonnes et les boutons du bas ne sortent plus de la fenêtre.
- **Gestionnaire de tâches** : « Mettre en veille » ne dit plus qu’un onglet est en veille quand il est resté éveillé, « Annuler » après « Fermer l’onglet » le remet dans sa fenêtre et à sa place, et les onglets en veille n’affichent plus d’identifiant de processus négatif.
- **Gestionnaire de tâches** : avec les fenêtres aux onglets indépendants, les onglets de toutes les fenêtres sont désormais nommés, comptés comme dans le relevé, et peuvent être mis en veille ou fermés.
- **« Appliquer à tous les espaces » dans le panneau Thème** : le lien reste lisible quand il n’y a qu’un espace et qu’il est inactif.
- **Panneau du thème** : il se ferme quand vous cliquez à côté, sur la page ou la barre latérale, et garde votre choix.
- **Capture de page entière d’une page zoomée** : l’image n’est plus coupée à droite ni en bas quand la page est zoomée, et la fenêtre de capture s’élargit pour prendre un bloc défilant dont le contenu est plus large que lui.
- **Proxy d’une extension VPN retirée** : désinstaller ou désactiver l’extension qui pilote le proxy rend maintenant la connexion, au lieu de laisser toutes les pages du profil bloquées, et un message le dit. Une route qu’une version précédente avait laissée bloquée est rendue au premier lancement.
- **Arrêter le proxy d’une extension VPN** : l’icône en forme de bouclier reste maintenant au pied de la barre latérale tant que le proxy sert, et un clic fait revenir le bandeau avec « Arrêter ». Les fenêtres privées ne l’affichent pas.
- **Réglages ouverts sur l’icône de l’application** : la grille des icônes s’affiche juste sous l’aperçu en direct, au lieu de rester plus bas dans la fenêtre.
- **Bouton d’effacement des Réglages** : il reste maintenant rouge au survol et à l’appui.
- **Liens du panneau de thème en sombre** : ils restent lisibles au survol.

### Limites connues

- **Capture de page entière d’un bloc plafonné** : elle peut encore couper à droite un bloc défilant que la page plafonne et centre avec `max-width`.
- **Bouclier du proxy en fenêtre privée** : les fenêtres privées ne l’affichent pas.

## [1.1.26] - 2026-12-21

On peut regarder dans un dossier fermé sans l’ouvrir, suivre les demandes de fusion GitLab dans les dossiers en direct, ouvrir les liens e-mail dans sa messagerie web et enregistrer l’état des ressources dans un fichier local. La synchronisation par dossier demande maintenant le code d’appairage et la phrase, et plusieurs protections sont renforcées : imports, téléchargements, extensions, icônes de site, pages locales et effacement des données.

### Ajouts

- **Regarder dans un dossier fermé** : posez le pointeur sur un dossier fermé de la barre latérale, ou rejoignez-le au clavier, et une carte liste ses onglets (titres et sites). Tapez pour chercher par titre ou adresse, cliquez un onglet pour l’afficher sans ouvrir le dossier ; Échap ferme la carte.
- **Demandes de fusion GitLab dans les dossiers en direct** : un dossier en direct peut suivre les demandes de fusion ouvertes d’un projet de gitlab.com ou d’un hôte GitLab que vous nommez, ou, avec un jeton d’accès personnel gardé scellé par le trousseau de ce Mac, les vôtres. Le jeton est facultatif et ne va qu’à cet hôte ; les dossiers en direct restent désactivés par défaut.
- **Enregistrer l’état des ressources** : un bouton du panneau des ressources écrit un fichier local avec la mémoire de chaque processus, le nombre d’onglets et la version, sans aucun titre ni adresse.
- **Liens e-mail dans votre messagerie web** : dans Réglages › Navigation, donnez l’adresse de votre messagerie web et un clic sur un lien e-mail l’y ouvre. Éteint par défaut.

### Changements

- **Synchronisation par dossier en deux étapes** : le premier appareil choisit le dossier et saisit une phrase une seule fois, puis Lucium affiche un code d’appairage à copier. L’appareil suivant colle le code et saisit la même phrase : il faut les deux pour ouvrir le dossier.
- **Les anciens groupes par dossier se rejoignent toujours** : un groupe créé avant la 1.1.26 n’a qu’une phrase ou qu’un code d’appairage. Le lien « Mon groupe n’a pas de code », sous le champ du code, le rejoint avec cette seule moitié.

### Corrections

- **Lucium ne s’ouvrait plus sur macOS (1.1.25)** : le contrôle de ses propres fichiers au lancement ne savait pas lire l’archive de l’application et arrêtait le lancement sans rien dire. Une 1.1.25 déjà installée ne peut pas se mettre à jour seule : installez cette version à la main.
- **Panneau Mots de passe après un verrouillage automatique** : quand le coffre se verrouille seul alors que le panneau reste ouvert, le panneau se vide en quinze secondes au plus, sans attendre que la fenêtre reprenne le focus.
- **Page qui lit une permission en boucle** : le navigateur n’est plus interrogé qu’une fois par seconde et par permission, si bien qu’une page qui lit `Notification.permission` sans arrêt ne ralentit plus l’interface.
- **Sélecteur de partage d’écran** : la feuille attend une demi-seconde avant de prendre une réponse, et la touche Entrée maintenue ne partage jamais ; une touche ou un clic parasite à son ouverture ne peut plus partager tout l’écran.
- **Échap dans l’éditeur de Retouches** : la touche referme de nouveau l’éditeur quand le clavier n’y est plus, par exemple après avoir renommé une Retouche.

### Sécurité

- **Clés privées dans les pull requests** : l’analyse des secrets échoue aussi sur une clé privée (`.p8` d’Apple, `.p12`, clé SSH) qu’aucun service ne peut vérifier.
- **Effacer les données oublie les exceptions de certificat** : tout effacer, ou supprimer un profil, oublie désormais aussi les sites acceptés avec « Continuer quand même » (dans le profil et dans ses conteneurs) et coupe les connexions ouvertes : ils sont redemandés.
- **Version d’extension contrôlée avant l’installation** : un paquet dont la version du manifeste n’est pas faite d’un à quatre nombres séparés par des points est refusé avant d’être décompressé.
- **Noms de téléchargement** : les caractères qui réordonnent un nom à l’écran ne sont plus affichés ni gardés dans le nom proposé, un fichier ne peut plus faire passer son extension pour une autre.
- **Signets importés** : un signet ou une adresse d’historique qui contient un mot de passe (`https://nom:motdepasse@hôte/`) est écarté au lieu d’être copié.
- **Imports depuis d’autres navigateurs** : un fichier de signets imbriqué à l’excès, ou de plus de 16 Mo (8 Mo pour une session), est refusé avant d’être lu.
- **Import de l’historique** : une base d’historique dont la table est une table virtuelle est refusée.
- **Pages locales et votre machine** : un script d’une page ouverte depuis un fichier ne peut plus envoyer d’écriture (toute méthode autre que GET et HEAD) vers votre ordinateur ou votre réseau local ; la requête est refusée avant de partir. Un formulaire envoyé par la page part toujours, comme depuis n’importe quel site.
- **Icônes de site** : le téléchargement d’une icône n’envoie jamais les cookies du profil à un autre hôte que celui de la page, et une redirection n’est suivie que vers un hôte public ou celui de la page, trois sauts au plus.

## [1.1.25] - 2026-12-21

Un appel en cours peut passer en fenêtre flottante quand on quitte son onglet, chaque espace peut avoir son propre moteur de recherche, et les raccourcis de site acceptent un mot-clé qui commence par une virgule et une liste de 200. La synchronisation entre appareils gagne un code d’appairage et se prépare pour Windows et l’iPhone (pas encore essayée). Les exports restent privés, les adresses synchronisées ne portent aucun identifiant, et l’application construite vérifie au lancement les scripts qu’elle garde à côté de son archive.

### Ajouts

- **Appel en fenêtre flottante** : quitter l’onglet d’un appel en cours fait passer sa page dans la fenêtre flottante, jamais en navigation privée ni sur un espace verrouillé ; un réglage permet de le couper.
- **Raccourcis de site** : un mot-clé peut commencer par une virgule, un même site répond ainsi à « net » et à « ,net » (une ligne par mot-clé).
- **Raccourcis de site** : la liste en contient désormais jusqu’à 200 (50 auparavant), et un ajout refusé parce qu’elle est pleine est maintenant signalé.
- **Un moteur de recherche par espace** : le panneau de personnalisation d’un espace permet de choisir son moteur pour la barre de commande et la barre d’adresse ; « Celui du profil » revient au moteur du profil. Les fenêtres privées et les automatismes ne changent pas, et le choix reste sur ce Mac.
- **Code d’appairage pour le dossier de synchronisation** : le premier appareil tire un code de 128 bits et l’affiche ; les autres le collent pour rejoindre le groupe, sans serveur ni compte. Le code est la clé du groupe : gardé en mémoire seulement, jamais écrit ni envoyé. « Changer le code » en tire un nouveau. La phrase secrète marche toujours pour un ancien groupe.
- **Synchro par dossier, prête pour Windows** : Aide › « Synchronisation entre appareils… » ouvre la page de synchronisation sur tous les systèmes, et un dossier d’un lecteur (`C:\…`) ou d’un partage réseau est accepté. Pas encore essayé sur un PC : l’essai entre un Mac et Windows reste à faire.
- **PC Windows vers iPhone en réseau local, prêt** : le contrat de synchronisation accepte un PC Windows à côté du Mac, et la page des réglages dit de répondre à la question du pare-feu de Windows (Lucium n’ajoute lui-même aucune règle). Pas encore essayé sur un PC ni sur un iPhone : l’essai reste à faire.
- **Vidéos de fond sous Windows** : les vingt-deux vidéos de Lucium pour le fond d’un espace, et leurs vignettes, sont désormais dans le paquet Windows, comme sur macOS et Linux.

### Changements

- **Règle de synchronisation élargie** : la synchronisation par un dossier, sans serveur ni compte, est permise entre tous les appareils d’une même personne. Le dossier sous Windows et trois appareils ou plus sont prévus, pas construits.

### Corrections

- **Langue de la page d’erreur** : la page affichée quand un site ne se charge pas déclare désormais la langue de l’interface ; un lecteur d’écran la lit avec la bonne voix en anglais et en espagnol.
- **Feuille de partage dans la mauvaise langue** : « Partager avec … » s’affiche dans la langue de l’interface dès sa première ouverture, au lieu de montrer de l’anglais un instant.
- **La synchronisation à trois appareils ne rebat plus vos onglets** : quand un Mac, un PC Windows et un iPhone se rencontrent deux à deux, l’ordre des onglets est le même partout et ne bouge plus tant que rien ne change. Un champ dont le nom évoque un cookie, une session, un mot de passe ou un jeton n’est jamais envoyé ni accepté par la synchronisation.
- **Scripts utilisateur des extensions après une coupure** : ce qu’une extension enregistre est désormais écrit sur le disque avant de remplacer le fichier gardé.

### Sécurité

- **Exports gardés privés** : un fichier de données ou d’espace exporté n’est plus lisible que par vous, même lorsqu’il remplace un ancien fichier, et un export qui échoue ne détruit plus le précédent.
- **Les adresses synchronisées ne portent aucun identifiant** : une adresse avec un nom d’utilisateur et un mot de passe n’est plus envoyée ni acceptée par la synchronisation, et les paramètres qui contiennent un jeton (`token`, `access_token`, `code`, `key`, `sig`, `session`…) sont retirés, dans les deux sens.
- **Scripts à côté de l’archive vérifiés au lancement** : l’application construite compare désormais les scripts que `app.asar` laisse en dehors (les preloads des pages) avec l’empreinte SHA-256 que l’archive en garde, et ne démarre pas si l’un d’eux a été modifié. Sur macOS seulement pour l’instant.

## [1.1.24] - 2026-12-18

Un lien peut s’ouvrir en vue scindée, toute page web peut passer en fenêtre flottante, la carte d’un onglet survolé s’ouvre à côté de la barre latérale avec les actions rapides de votre choix, et chaque espace peut régler la vitesse de son fond vidéo. La vidéo flottante retrouve toutes ses commandes dans une seule barre, les chiffres du processeur donnent désormais la part du processeur entier, et Lucium écrit moins souvent sur le disque et se télécharge plus léger.

Cette version est publiée pour macOS sur puce Apple seulement : Windows et Linux (bêta non signée) restent en 1.1.23, et il n’y en a pas de version Intel (x64).

### Ajouts

- **Annuler une capture de page entière** : la capture d’une page très haute montre sa progression au bout d’une seconde, avec un bouton Annuler ; Échap annule aussi, et rien n’est enregistré.
- **Lien en vue scindée** : le menu d’un lien l’ouvre à côté de la page affichée.
- **Changer le mot de passe** : chaque identifiant https du panneau des mots de passe a un bouton qui ouvre la page du site pour le changer ; aucune requête avant le clic.
- **Afficher en fenêtre flottante** : le menu d’un onglet web met sa page dans une fenêtre qui reste au premier plan, même sans caméra ni micro.
- **Sites en fenêtre flottante** : Réglages › Onglets et fenêtres › Fenêtre flottante ; quitter l’onglet d’un site listé l’ouvre tout seul.
- **Actions de la carte** : choisissez parmi quatorze actions du clic droit, et leur ordre (Réglages › Onglets et fenêtres) ; au-delà de cinq, les autres sont sous « ⋯ ». « Fermer l’onglet » reste toujours là.
- **Réglages de l’infobulle d’onglet** : l’infobulle d’un onglet survolé peut être désactivée, et son image de la page aussi.
- **Galerie des Retouches** : les réglages du partage des Retouches mènent à la galerie de lucium.app, ouverte dans un onglet au clic.
- **Vitesse du fond vidéo** : dans « Personnaliser l’espace », un curseur la règle de 0,25× à 2× pour chaque espace.

### Changements

- **Historique écrit moins souvent** : les visites sont écrites sur le disque au bout de 30 secondes au lieu de 2, et toujours à la fermeture ; un plantage peut perdre les 30 dernières secondes de visites, tandis que ce que vous effacez reste écrit en 2 secondes.
- **Fenêtres plus légères** : chaque fenêtre de l’interface ne charge plus que les textes de la langue affichée, au lieu des trois.
- **Téléchargement allégé** : l’application n’embarque plus les fichiers sources ni les cartes de sources des bibliothèques qu’elle utilise.
- **Chiffres du processeur** : le panneau des ressources, le Gestionnaire de tâches et la carte d’un onglet donnent la part du processeur entier (100 % : tous les cœurs sont occupés), et non plus d’un seul cœur.
- **Moins d’écritures sur le disque** : une page qui change sans cesse de titre ou d’icône ne fait plus réécrire tout l’état chaque seconde ; ces seuls changements sont écrits en 15 secondes au plus, et toujours à la fermeture.
- **Carte de survol d’un onglet** : elle s’ouvre à côté de la barre latérale, sur la page, avec l’image de la page, une ligne pour le site et sa mémoire, et des boutons en icônes.
- **Retouche importée désactivée** : depuis un fichier ou un lien collé, elle arrive désactivée, CSS compris ; vous l’activez après l’avoir vue. Cela vaut aussi pour un fichier de plusieurs Retouches : réimporter votre sauvegarde « Tout exporter » les rend toutes désactivées.

### Corrections

- **Lecteur multimédia sur un long direct** : −10 s et +10 s ne sont plus proposés quand le direct annonce une durée inventée (Twitch), où le saut pouvait figer la vidéo.
- **L’image dans l’image automatique continue après « Revenir à l’onglet »** : reprendre une vidéo dans son onglet était compté comme une fermeture de la fenêtre flottante, et après deux fois ce site (Twitch, par exemple) ne flottait plus de lui-même jusqu’à ce que l’on quitte Lucium.
- **Image dans l’image sur un direct** : « Revenir au direct » ne fige plus la vidéo. Il n’est plus proposé sur les longs directs de Twitch, et ailleurs seulement si la vidéo est en retard et que tout est déjà téléchargé jusqu’au direct.
- **Image dans l’image, de nouveau une seule barre en bas** : dans la fenêtre vidéo flottante, toutes les commandes (lecture ou pause, son, −10 s et +10 s, retour au direct, vitesse, premier plan, plein écran, retour à l’onglet, fermer) sont revenues dans une seule barre au pied, comme en 1.1.20, sur les vidéos enregistrées et les directs ; la barre de progression reste.
- **Image dans l’image** : « Recherche de la vidéo… » ne reste plus affiché sur une vidéo qui joue ; la fenêtre flottante reçoit son état sans qu’il faille la survoler.
- **Panneau des ressources** : « Autres processus » dit maintenant combien d’onglets éveillés il contient et la mémoire qu’ils prennent.
- **Défilement du panneau des ressources** : le panneau défile à la molette et au trackpad où que soit le pointeur, et au clavier jusqu’à son dernier bouton.
- **Panneau des ressources** : sur une ligne d’onglet survolée ou sélectionnée au clavier, les chiffres de mémoire et de processeur ne dépassent plus autour des boutons de mise en veille et de fermeture.
- **Feuilles des Réglages** : une feuille comme celle de la phrase du verrou est centrée sous la barre de titre et son voile couvre toute la fenêtre.
- **Feuilles avec une autre taille de panneaux** : avec des panneaux agrandis ou réduits, les feuilles de la fenêtre principale sont de nouveau centrées sur la page.
- **Infobulle d’onglet fermée trop tôt** : amener le pointeur sur l’infobulle d’un onglet ne la ferme plus et ne la remplace plus par celle de l’onglet voisin.
- **Gestionnaire de tâches à sa plus petite taille** : les processus restent listés et la colonne Mémoire n’est plus coupée ; la hauteur minimale de la fenêtre est un peu relevée.
- **Ce Mac** : sur macOS, toutes les phrases qui parlent de la machine disent désormais « ce Mac » ; Windows et Linux gardent « cet ordinateur ».

## [1.1.23] - 2026-12-17

La fenêtre flottante d’une vidéo gagne un bouton plein écran, une vraie barre de progression et un bouton de vitesse, et un long direct Twitch redevient un direct. Huit nouvelles vidéos de Lucium peuvent servir de fond à un espace. Le menu « Plus » d’un onglet ouvre la mise en veille, l’actualisation automatique et le rappel en sous-menus, et les deux boutons d’une demande de permission ont le même poids. De nombreuses petites corrections de lisibilité issues de la revue du graphiste sur la 1.1.22, et des contrôles du moteur qui n’échouent plus par moments.

Windows et Linux restent une bêta non signée, sans mise à jour automatique stable : téléchargez la nouvelle version à la main. Ce que cette version ajoute n’a pas été essayé sur une vraie machine Windows ou Linux. Les Mac Intel (x64) restent une bêta, jamais essayée sur un Mac Intel.

### Ajouts

- **Image dans l’image, un bouton plein écran** : la fenêtre flottante d’une vidéo a un bouton (et la touche F) qui remplit la zone utile de l’écran ; le même bouton, F ou Échap lui rend sa place et sa taille.
- **Huit nouvelles vidéos de Lucium pour le fond d’un espace** : quatre dans l’esprit des salles de jeux et quatre de nature (dunes, cerisiers, lavande, cascade), chacune avec son voile et la couleur de son texte.

### Changements

- **Menu d’un onglet, « Plus »** : « Mettre en veille », « Actualiser automatiquement » et « Me le rappeler » s’ouvrent en sous-menus au lieu d’étaler leurs choix dans la liste ; rien n’est retiré.
- **Menu d’un onglet, ordre de « Plus »** : les groupes suivent l’ordre du graphiste (veille, actualisation, rappel, lire plus tard ; icône et site ; fenêtres ; ordre ; archive), et « Mettre en veille » a un séparateur avant ses deux repères « garder éveillé ».
- **Demande de permission d’un site** : « Autoriser » et « Refuser » ont le même poids (deux boutons secondaires), aucune des deux réponses n’est mise en avant.
- **« Ce Mac » sur macOS** : les phrases qui parlent de la machine disent de nouveau « ce Mac » sur macOS, et gardent « cet ordinateur » sur Windows et Linux.
- **Menu de capture** : le menu sort désormais de « Capturer » dans le menu ⋯, avec pour chaque action une icône, une aide d’une ligne et les touches du raccourci affichées une à une, une ligne sur ce qui suit, et une nouvelle entrée « Ouvrir le dossier des captures » ; la page entière est grisée sur un PDF, avec la raison écrite.
- **Anneau des ressources** : le panneau tient dans la barre latérale : titre sur une ligne, site sous le nom de l’onglet, veille et fermeture au survol, plus de fine jauge.
- **Menu « Plus » d’un onglet plus court** : les archivages sont sous « Archiver › » et les façons d’ouvrir une page sous « Ouvrir dans › ». Aucune commande n’est retirée.

### Corrections

- **Contrôles du moteur qui échouaient par moments** : les contrôles des fenêtres verrouillées, de la bulle du lecteur média et de l’export Markdown privé attendent maintenant l’état réel de la fenêtre (la page montrée, l’instant où le pointeur est vu, le clavier tenu par la barre) au lieu de son titre ou d’un délai fixe.
- **Texte dans les petites fenêtres** : les fenêtres Réglages, À propos, d’appel, vidéo flottante et mini-fenêtre réduisent leur texte jusqu’à 3 px quand on les rend plus petites que leur taille d’ouverture (jamais sous 11 px) ; à leur taille d’ouverture, rien ne change.
- **Minuterie d’annotation** : la durée de l’effacement automatique est maintenant un badge en bas à droite de l’icône de la minuterie.
- **Panneau Thème** : il se range quand une annotation commence, au lieu de rester sur la page.
- **Aperçu vidéo du panneau Thème** : une vidéo fournie avec Lucium (la route synthwave, par exemple) montre son image jusqu’à ce que sa première image soit dessinée, au lieu d’une boîte vide.
- **Menu Fenêtre** : « Minimize » et « Bring All to Front » sont maintenant écrits dans la langue de l’interface.
- **Avertissement au lancement** : le journal ne signale plus 11 écouteurs de la fermeture (MaxListenersExceededWarning) ; ils étaient attendus, pas une fuite.
- **Pied de la barre latérale sur une image ou une vidéo** : le nom de l’espace et les boutons du bas se posent maintenant sur l’image, comme le reste de la barre, et se lisent aussi bien en clair qu’en sombre.
- **Pied des Réglages** : « Aucun réglage modifié » et « Rien n’a été modifié dans cette catégorie » sont écrits en texte secondaire, plus dans un gris presque invisible.
- **Infobulles des boutons du bas de la barre latérale** : elles se placent au-dessus du nom de l’espace sans le cacher, et ne dépassent plus la largeur de la barre.
- **Page d’erreur** : survoler « Réessayer » n’affiche plus d’adresse interne dans la bulle de lien.
- **Contrôles à segments en thème sombre** : le segment choisi est maintenant le plus clair, avec un bord, et non le plus sombre.
- **Panneau Téléchargements** : l’en-tête tient sur une ligne, « Tout effacer » et « Bibliothèque de fichiers » côte à côte.
- **Panneau Thème de l’espace** : les noms de thèmes ne sont plus coupés au milieu d’un mot (deux lignes au plus, nom entier en infobulle), et « Teinte » et « Texture » se lisent mieux.
- **Barre d’annotation de page** : elle se place à 12 px à l’intérieur de la page, du côté choisi dans « Position de la barre », et ne recouvre plus la barre latérale.
- **Image dans l’image, une vraie barre de progression et la vitesse** : dans la fenêtre flottante d’une vidéo, la barre de progression du bas se clique, se glisse et se règle aux flèches du clavier pour aller à n’importe quel point d’une vidéo enregistrée, et un bouton de vitesse (de 0,5× à 2×) rejoint le temps. Un direct garde « En direct » et n’a pas de barre de progression.
- **Image dans l’image, un long direct Twitch redevient un direct** : un direct dont le lecteur annonce une durée finie absurde (un direct en cours depuis des heures sur Twitch) est reconnu comme direct : plus de ±10 s, plus de temps restant inventé, plus de barre de progression, « En direct » à la place.
- **Boutons à droite d’une rangée sur une vidéo de Lucium** : chacun reçoit un fond sombre à lui, de 0 à 40 % selon la vidéo, pour que son icône se lise sur une image claire.
- **Gestionnaire de tâches dans une petite fenêtre** : le texte suit la largeur de la fenêtre au lieu de rester grand, le filtre et les boutons du pied ne se chevauchent plus, et les colonnes « Espace » et « ID du processus » s’effacent quand la fenêtre est étroite.
- **Panneau des ressources** : les cartes « Libérer maintenant » restent lisibles quand il n’y a rien à libérer, le panneau fait jusqu’à 320 px sans jamais dépasser la barre latérale, avec son titre sur une ligne, le nom de l’onglet l’emporte sur son lieu et son adresse, et « Tout replier » a l’allure d’un lien discret.
- **Capture de la page entière** : une page de plus de 16 000 px est désormais capturée en entier, par bandes assemblées dans une seule image, y compris sur un écran Retina (les bandes sont découpées selon l'échelle de l'écran) ; seule une très large borne de sécurité (100 000 pixels d'écran de haut, 250 millions de pixels) la coupe encore, et le dit.
- **Capture de la page entière sur un PDF** : « Capturer la page entière » est désormais grisée sur un PDF ouvert depuis une adresse web, et non plus seulement sur l’adresse propre du visionneur.
- **Image dans l’image, commandes lisibles sur toute vidéo** : dans la fenêtre vidéo flottante, chaque commande (−10 s, pause, +10 s, son, boutons du haut) a son propre fond sombre, et le temps, le titre, la vitesse et la barre de progression reposent sur un panneau sombre : tout se lit sur une vidéo blanche, jaune ou noire.
- **Image dans l’image** : le bandeau « Recherche de la vidéo… » ne s’affiche plus par-dessus une vidéo déjà en lecture dans la fenêtre flottante ; il n’apparaît que tant qu’aucune vidéo n’a été trouvée.
- **Panneau des ressources** : les cartes « Libérer maintenant » sans rien à libérer ne sont plus estompées en thème sombre ; leur texte atteint au moins 4,5:1 dans les deux thèmes.
- **Largeur du champ d’adresse** : le champ d’adresse remplit toute la barre entre le cadenas et le bouton lien ; un clic n’importe où dedans ouvre la saisie.

### Limites connues

- **Icône de l’application dans le sélecteur ⌘Tab** : l’icône choisie dans les Réglages s’affiche dans le Dock, le Finder et le Launchpad, mais le sélecteur d’applications ⌘Tab garde l’icône d’origine (macOS la lit dans le paquet signé, que Lucium ne modifie pas) ; les Réglages le disent désormais.

## [1.1.22] - 2026-12-16

La nouvelle interface gagne le reste de la fenêtre : barre latérale, feuilles, menus, vue scindée, captures et fenêtres flottantes. Aussi : retrouver une page par le texte qu’elle contenait (désactivé d’usine), des styles prêts et des couleurs d’accent dans « Mon Lucium », la synchronisation entre vos Mac par un dossier que vous choisissez (désactivée d’usine), et le retour de la jauge mémoire. Sécurité : avec la recherche dans le contenu des pages activée, les versions 1.1.6 à 1.1.21 écrivaient sur le disque le texte lu en fenêtre privée ; cette version l’efface au lancement.

Les Mac Intel (x64) restent une bêta, jamais essayée sur un Mac Intel ; Netflix et Touch ID n’y sont pas vérifiés.

Windows et Linux restent une bêta non signée, sans mise à jour automatique stable : téléchargez la nouvelle version à la main. Ce que cette version ajoute n’a pas été essayé sur une vraie machine Windows ou Linux. Si vous venez de la 1.1.16, ce que les sections 1.1.17 à 1.1.21 ci-dessous disent de votre système est nouveau pour vous aussi.

### Ajouts

- **Styles prêts** : quatre styles dans « Mon Lucium » (thème, couleur d’accent, côté de la barre), votre apparence gardée comme style, et un retour à l’apparence d’avant.
- **Couleur d’accent** : six couleurs, lisibles en clair et en sombre.
- **Couleurs des espaces** : « Mon Lucium » dit lesquelles se lisent mal, et une alerte avec « Corriger » apparaît dans le panneau Thème et dans « Personnaliser l’espace ». Sur un thème « auto », « Corriger » vaut pour l’apparence affichée et y fixe le thème ; les couleurs que Lucium donne à un nouvel espace ne sont pas signalées.
- **Apparence en fichier** : export et import, avec un aperçu de ce qui change avant d’appliquer ; rien n’est envoyé.
- **Bandeaux de cookies refusés pour vous** : un nouveau profil clique sur « Refuser » chez les plateformes de consentement connues, jamais sur « Accepter » ; un bandeau sans bouton de refus sûr est masqué. Les profils existants gardent leur comportement ; les réglages et le panneau du site proposent Refuser pour moi, Masquer ou Laisser.
- **Jauge mémoire de retour** : le rond après Téléchargements et son panneau « Ressources » reviennent (les pages les plus gourmandes, désormais avec leur adresse sous leur nom, mise en veille, fermeture, « Libérer maintenant »), avec leur réglage dans Réglages › Mon Lucium ; la jauge est allumée d’origine, comme en 1.1.20.
- **Retrouver une page par ce qu’elle disait** : la barre de commandes liste les pages visitées dont le texte contient les mots tapés, et le panneau Historique gagne le choix « Texte des pages » avec filtres d’espace et de date ; coupé par défaut, proposé à la bienvenue et dans « Nouveautés ».
- **Réglage de la recherche dans les pages** : sites exclus, espaces un par un, taille de l’index et effacement confirmé ; le texte reste sur cet ordinateur et s’efface avec l’historique.
- **Lire plus tard** : chaque page montre sa durée de lecture estimée et son avancement, et « Tout marquer comme lu » marque toute la liste.
- **Dossiers en direct** : les articles non ouverts sont en gras avec un point, et le dossier compte les nouveautés.
- **Import** : le rapport d’un import propose « Ouvrir l’espace importé ».
- **Page hors ligne** : elle se recharge seule quand la connexion revient.
- **Actualiser depuis le menu d’Aujourd’hui** : un clic droit sur « Aujourd’hui » propose d’actualiser les onglets de cet espace, ou tous les onglets de tous les espaces.
- **Synchroniser ses Mac par un dossier** : dans Réglages › Téléchargements et fichiers › Synchronisation, chaque Mac écrit un fichier chiffré dans le dossier que vous choisissez (espaces, dossiers, favoris et onglets épinglés), sans aucune connexion de Lucium ; désactivé par défaut.

### Changements

- **Panneau Thème** : une rangée de thèmes prêts, « Tous les thèmes » pour la liste complète, la couleur avant l’arrière-plan média, et la vraie barre latérale sert d’aperçu au survol.
- **Espace à la couleur par défaut, en sombre** : sa pastille et sa tuile prennent un violet plus clair, visible sur la barre.
- **Captures et mini-fenêtre redessinées** : La zone de capture, la feuille d’annotation et la mini-fenêtre suivent le nouveau dessin : dimensions et touches affichées pendant le choix de la zone, date de la capture au-dessus, et bandeau d’archivage en bas de la mini-fenêtre, que l’on peut fermer.
- **Actions sous la zone choisie** : Une zone capturée propose Copier, Annoter, Enregistrer… et Annuler ; la feuille d’annotation ouvre aussi la capture dans la Bibliothèque.
- **Jauge mémoire, panneau web et avis** : La jauge mémoire dit son niveau (normal, élevé à partir de 25 %, très élevé au-delà de 50 %) en mots et en couleur, le panneau web a une rangée des sites de l’espace, et un avis à lire et à traiter s’affiche en carte au centre de la page.
- **Panneau web, avis et mémoire complétés** : Le panneau web se recule, s’actualise et s’ouvre dans un onglet, les avis en carte passent un par un, et la jauge mémoire met en veille d’un coup les onglets listés.
- **Surfaces autour de la page redessinées** : Remplacer, Coup d’œil, le choix des blocs Markdown, l’avis de plein écran, la traduction, l’actualisation automatique, la vue JSON et « À propos » suivent le nouveau dessin. Remplacer affiche « x sur y » et le nombre de remplacements que ferait « Tout ».
- **Options ajoutées** : « Mot entier » dans Remplacer, actualisation seulement quand l’onglet est visible, part de page traduite, compte des blocs Markdown (navigation et publicité exclues au départ), « Enregistrer… » dans la vue JSON, état des mises à jour dans « À propos ».
- **Grille des onglets** : Suppr ou ⌫ sur une carte archive l’onglet, comme ⌘W, au lieu de le fermer sans trace.
- **Page Extensions** : elle utilise la largeur de la fenêtre, avec une à trois colonnes de cartes, et la pastille « Activée » reste à côté d’un nom long.
- **Boutons Archives et Historique** : leur clic droit propose aussi Vider l’archive et Tout effacer, avec la même confirmation que la barre des menus.
- **Navigation au curseur** : l’entrée passe du menu Édition au menu Affichage.
- **Index du texte des pages** : seules les pages servies en HTTPS sont gardées (celles en HTTP déjà gardées sont retirées), et les espaces verrouillés restent hors des résultats.
- **Barre latérale d’une fenêtre privée** : une carte « Navigation privée » dit ce que la fenêtre ne garde pas ; le nom de l’espace, sans effet ici, est retiré, et « Fenêtre privée » est écrit en bas.
- **Bienvenue** : les trois étapes tiennent dans une feuille plus étroite, avec l’étape dans son en-tête ; « Suivant » a le focus clavier et « Plus tard » est un bouton texte.
- **Pages d’erreur** : une étiquette dit ce qui s’est passé ; la page de certificat montre d’abord « Retour en lieu sûr », « Continuer quand même… » redemande une confirmation, et le certificat se déplie sous « Détails du certificat ».
- **Mode lecture** : une nouvelle barre, aux couleurs de Lucium, avec un nom sur chaque bouton ; « Quitter » est un bouton.
- **Extensions** : une page plus légère avec un en-tête titré, des étiquettes d’état avec icône et « Supprimer » en rouge ; le menu a un état vide illustré ; la fenêtre d’une extension a les coins arrondis.
- **Barre d’annotation** : plus courte ; formes, couleurs (noir en plus, touches 1 à 6) et épaisseur dans des menus à côté.
- **Actions d’annotation** : « Effacer » demande confirmation pour toutes les pages, « Quitter » devient « Terminé ».
- **Astuce d’annotation** : une bulle à côté de la barre, fermée par « Compris » ; les info-bulles montrent les touches.
- La minuterie et le bouton « Position » ouvrent chacun un menu à côté de la barre : la durée de l'effacement automatique (ou désactivé), et le bord de la fenêtre où poser la barre.
- **Linux et Windows** : sous Linux, la barre des menus est dessinée dans la fenêtre, au-dessus de la page (Alt montre toujours celle du système), le titre du menu ouvert reste surligné et en gras et une fenêtre étroite ajoute un bouton « » » qui réunit tous les menus ; sous Windows, le bouton « ≡ » ouvre les menus dessinés par Lucium.
- **Info-bulles** : celles de la barre d’outils, de la barre des volets et de la barre repliée partagent un style, sous le bouton (à côté d’une tuile de la barre repliée), après une demi-seconde puis aussitôt pour la suivante. Les autres ne changent pas.
- **Demandes des sites** : la demande montre le nom du site en entier et la case « retenir » au pied de la carte.
- **Onglets et pages d’erreur** : les onglets gelés ou en échec portent une pastille sur leur icône, les pages d’erreur nomment le cas plus précisément, et celle d’un onglet planté propose « Signaler un problème… ».
- **Barre repliée** : les tuiles portent les pastilles de veille, de gel et d’erreur, leur info-bulle ajoute le domaine, et le lecteur d’écran annonce « onglet 2 sur 5 ».
- **Guide d’arrivée** : il passe sur deux colonnes et son bouton principal mène à l’import.
- **Détails** : l’écran verrouillé dit que les fichiers ne sont pas chiffrés, le glisser-déposer dans la barre latérale montre un trait d’accent, et les longs noms de fichiers gardent leur extension dans les téléchargements et la bibliothèque.
- **Accessibilité** : des contours plus nets en contraste renforcé, un fondu plus court avec les animations réduites, et un nom plus complet pour la jauge de mémoire de la barre repliée.
- **Couleurs de la barre latérale** : nouvelle palette, texte lisible sur tout espace.
- **Vue scindée** : les barres des volets touchent le haut de la fenêtre.
- **Menus** : la ligne choisie prend un accent doux, les coins font 10 px, les entrées indisponibles sont grises, et le menu ⋯ s’ouvre sous son bouton.
- **Tout archiver** : « Vider les onglets du jour » change de nom dans les menus et la barre de commandes, et le menu Affichage propose les deux actualisations (cet espace, tous les espaces), comme la barre latérale.
- **Mini-fenêtre** : même langage que la barre de commandes, ligne choisie en accent doux, et une ligne qui dit comment voir des suggestions.
- **Panneau du site** : mêmes tuiles, au style des menus ; « Capturer » ouvre son sous-menu (zone, partie visible, page entière) ; les états sont des pastilles avec une icône.
- **Panneau du site** : en sombre, les tuiles d’actions ressortent du fond au lieu de s’y enfoncer.
- **Vidéo flottante** : des commandes redessinées, avec le retour à l’onglet, l’épingle, le volume et la fermeture.
- **Vue d’ensemble des onglets** : des cartes sur quatre colonnes. Fermer une carte archive désormais l’onglet (il est retrouvable dans l’Archive) au lieu de le jeter.
- **Ctrl+Tab** : une rangée d’aperçus, avec le titre, le site et l’espace de l’onglet choisi.
- **Gestionnaire de tâches** : la mémoire d’abord, une colonne Espace, les onglets en veille à la fin, et une confirmation avant d’arrêter un onglet à la saisie non envoyée.
- **Lecteur de la barre latérale** : une carte avec l’avancement, −10 s et +10 s ; une lecture en pause depuis dix minutes est retirée.
- **Gérer les espaces** : les actions d’un espace sont réunies dans un menu « ⋯ », avec ses raccourcis clavier : renommer, changer l’icône, les couleurs ou le profil, dupliquer.
- **Retoucher** : les polices sont nommées, la taille et la casse affichent leur valeur, « Réinitialiser » est au pied du panneau.
- **Icônes** : des symboles de Lucium pour les espaces et les dossiers, une couleur de dossier, le choix s’ouvre sous l’icône de l’espace ; « Aucune icône » remet l’initiale.
- **Renommer** : « Renommer » écrit directement sur la ligne d’un onglet ou sur le nom de l’espace en tête de barre ; les touches sont écrites dessous.
- **Fenêtre d’appel et aperçu mobile** : la barre latérale dit où est l’appel, avec micro, caméra et raccrocher quand le site les propose ; l’aperçu mobile a une barre pour choisir le téléphone et le pivoter.
- **Vues de travail** : une liste, ouverte depuis le « + ».
- **Libellés** : « Archivée après … » sur la mini-fenêtre ; « Tout prendre » et « Tout exclure » dans le choix des blocs Markdown.
- **Signets, Lire plus tard et Bibliothèque de fichiers** : une ligne par élément, les autres actions sous « ⋯ », des filtres en puces, et un message clair avec « Réessayer » quand les fichiers ne peuvent pas être listés.
- **Mots de passe** : un écran simple pour ouvrir le coffre, la recherche en tête, les mots de passe faibles ou réutilisés signalés en toutes lettres, et « Nouveau » en pied.
- **Ranger les onglets et Onglets morts** : une ligne par dossier ou onglet, la raison écrite, et le bouton principal dit ce qu’il va faire.
- **Dossiers en direct et imports** : un dossier en direct montre son flux, sa dernière mise à jour et « Actualiser » ; après un import, un rapport dit ce qui est arrivé et ce qui a été laissé de côté.
- **Lire plus tard** : « Lire » ouvre la page en mode lecture.
- **Onglets morts** : « Essayer » et « Tout essayer » rechargent les pages ; celles qui répondent quittent la liste. La raison est écrite avant l’adresse, et Entrée archive.
- **Clavier** : Tab parcourt toute la feuille, le focus reste en place après une action de « ⋯ », et le filtre des mots de passe le prend à l’ouverture du coffre.
- **Corrections** : un import de barre latérale avec ses espaces annonce des onglets épinglés et non des signets ; fonction coupée, un dossier en direct redevient un dossier ordinaire.
- **Rechercher dans la page** : la barre prend la forme d’une bulle, avec des boutons de 30 px.
- **Capture d’écran** : le bandeau de choix de la zone prend les boutons et la surface de la nouvelle interface, et la sélection la couleur d’accent.
- **Petites surfaces** : l’info-bulle, l’avis du plein écran et le choix des blocs en Markdown suivent le nouveau dessin, en clair et en sombre.
- **Couleurs et formes** : les Réglages, les panneaux et les feuilles prennent les couleurs, les boutons et les arrondis de la nouvelle interface ; l’accent y est indigo, ou celui choisi dans « Mon Lucium ».
- **Feuilles** : historique, notes, sessions, cookies et les autres feuilles se posent sous la barre d’outils à une même taille, avec le même en-tête, des filtres en pastilles et des lignes de 44 px.
- **Historique** : sous « Tout », les pages sont regroupées par jour.
- **Sessions** : « Enregistrer » attend un nom, une recherche apparaît dès qu’une session existe, et « Réglages des copies… » mène aux réglages des copies automatiques.
- **Cookies** : « Nettoyer… » devient « Effacer les cookies… », et un bouton « Garder » ajoute un site à la liste gardée.
- **Nouveautés** : toutes les rubriques s’affichent d’un coup, avec un filtre à droite de l’en-tête.
- **Nouvel espace** : l’aperçu tient sur une ligne et la raison du bouton inactif est écrite sous le nom.
- **Boutons inactifs** : un fond uni et un texte lisible au lieu d’un bouton estompé.
- **Bibliothèque de fichiers** : ce que contient la liste est écrit dessous, sans bouton d’information.
- **Quitter et Tout effacer** : les deux questions sont dessinées par Lucium, comme ses menus, avec ce qui sera effacé en liste.
- **Phrase secrète** : demandée dans le même dialogue que les autres questions ; quand vous en choisissez une, sa longueur est comptée sous le champ.
- **Avis** : au milieu du bas de la page, sombres dans les deux thèmes ; une confirmation montre une coche et part après 3 secondes, une action reste 10 secondes.
- **Bandeaux** : l’avis sur les suggestions de recherche passe en tête de la barre de commandes, et l’alerte de contraste du thème prend la même forme.
- **Lucium verrouillé** : aucune question ne s’affiche plus par-dessus l’écran de verrouillage. ⌘Q passe par la boîte du système, et une demande d’un site ou d’une extension est refusée.
- **Téléchargements** : chaque ligne montre son état, le temps restant et un seul bouton principal ; « Ouvrir » et les autres commandes sont au clic droit, et un double clic ou Entrée ou Espace sur le nom d’un fichier terminé l’ouvre.
- **Vue scindée** : en-têtes de volet de 32 px avec des boutons plus grands, volet actif mieux marqué, barre de répartition en bulle.
- **Boutons d’actualisation** : « tout actualiser » est dessiné par deux flèches en boucle, et l’actualisation de l’espace par une flèche autour d’un carré : les deux ne se confondent plus.
- **Mon Lucium** : la page « Apparence » des Réglages change de nom et réunit l’interface, la barre latérale, l’icône de l’application et l’apparence des sites, sous un aperçu en direct de votre fenêtre qui reste en haut.
- **Vérification de sécurité** : elle s’ouvre depuis une carte en tête de « Vie privée et sécurité », qui dit combien de points sont à relire.
- **Réglages plus lisibles** : titres de section sans filet, rangées plus hautes, lien vers la catégorie à côté du titre dans « Pour commencer », et ⌘[ pour revenir d’une sous-page.
- **Barre latérale** : l’en-tête d’Aujourd’hui réunit ses commandes sur une ligne (ranger, tout archiver, archive), les boutons d’actualisation restent en haut de la barre, l’onglet affiché est en relief, les dossiers montrent leur compteur et un chevron, et le bas de barre place les espaces au-dessus des outils.
- **Replier la barre** : son bouton montre un chevron vers le bord de la fenêtre, et non plus le même dessin que « Masquer la barre latérale ».
- **Barre repliée** : elle liste désormais les onglets du jour, avec les actualisations et « Tout archiver » en haut, et « Lire plus tard » et la jauge mémoire en bas.
- **Carte de survol d’un onglet** : elle s’affiche après une demi-seconde, ne couvre plus son onglet, écrit « Épinglé » à côté du nom et garde ses quatre actions ; la légende des marques et l’aide au renommage sont retirées.
- **Barre de commandes** : la ligne choisie est un fond doux avec sa touche à droite, les filtres sont en pastilles, « Privé » garde son libellé, le bandeau des suggestions tient sur une ligne et ne s’affiche qu’une fois.
- **Fenêtre vide** : une seule action, Nouvel onglet.
- **Focus clavier** : l’anneau prend la couleur d’accent.
- **Ranger les onglets** : le bouton a sa propre icône et vient en premier dans l’en-tête d’Aujourd’hui, où il apparaît au survol ; la barre repliée l’a aussi.

### Corrections

- **Barre d’adresse** : un clic n’importe où dedans ouvre maintenant la saisie, et plus seulement un clic sur le texte de l’adresse, dans la barre d’outils comme dans les barres d’une vue scindée.
- **Certificat d’un site valide** : la feuille « Certificat » du panneau du site montre désormais qui a émis le certificat d’une page HTTPS chargée normalement, ses dates et son empreinte SHA-256, au lieu de dire qu’il n’a pas pu être lu.
- **Longues entrées de menu** : les menus dessinés par Lucium écrivent désormais leurs entrées les plus longues en entier, en français et en espagnol.
- **Ordre des favoris** : le menu d’un favori propose de nouveau « Déplacer vers le haut » et « Déplacer vers le bas », et ⌥↑ / ⌥↓ (Alt+↑ / Alt+↓ sous Windows et Linux) déplacent la tuile qui a le focus.
- **Vider l’archive en fenêtre privée** : l’entrée y est grisée, et elle agit désormais sur la fenêtre au premier plan, et non sur la principale.
- **Icône d’un onglet** : quand une page déclare plusieurs icônes, l’onglet montre celle qu’un navigateur choisirait (la bonne taille, sinon la dernière déclarée), et non plus la première dans l’ordre alphabétique des adresses.
- **Clés d’accès et Touch ID** : les versions signées gèrent de nouveau les clés d’accès avec Touch ID, gardées sur ce Mac. Une fenêtre privée propose une clé de sécurité ou un téléphone, sans rien créer sur accounts.google.com, accounts.youtube.com ni dans un cadre du réseau. Un cadre vide fait par un site le peut encore : clé perdue à la fermeture.
- **Phrase d’un export chiffré** : la boîte qui la demande est centrée sur la page, comme les autres feuilles.
- **Import depuis un autre navigateur** : le contenu de la feuille ne touche plus ses bords.
- **Onglet affiché dans un dossier replié** : sa ligne apparaît désormais sous le dossier, qui reste replié et porte le gris de l’onglet courant (de même sous une branche repliée de l’arbre des onglets).
- **Petites fenêtres et interface agrandie** : la taille minimale d’une fenêtre suit maintenant la taille de l’interface, la barre d’outils n’est plus coupée à 150 % ni à 200 %.
- **Barres étroites** : dans une barre d’outils, un volet ou une bulle de partage étroits, « Extensions », « Plus d’actions » et « Fermer ce volet » restent accessibles.
- **Fenêtres basses** : une boîte de confirmation défile, ses boutons toujours en bas.
- **Panneau latéral** : dans une petite fenêtre, un panneau d’extension ou un volet web ne recouvre plus la barre latérale.
- **Barre latérale large** : dans une fenêtre étroite elle est dessinée moins large (le choix est conservé) : les boutons de la barre d’outils restent accessibles et une page non sécurisée garde son signe d’alerte près du nom du site (sauf dans la barre la plus étroite, fenêtre minimale avec un panneau ouvert).
- **Écrans ultra larges** : le tableau du gestionnaire de tâches ne s’étire plus sur tout l’écran.
- **Offre de mise à jour avec Lucium verrouillé** : la question est maintenant posée dans une boîte du système au lieu d’être perdue.
- **Boutons du fond vidéo** : Pause / Lire et « Toujours lire » (∞) reviennent au pied de la barre latérale, cachés sous la vidéo depuis la 1.1.21 ; de même le champ d’adresse, les favoris et les lecteurs de médias.
- **Question posée à l’ouverture d’une fenêtre** : la boîte d’une page affichée avant que la fenêtre soit prête apparaît désormais, au lieu de laisser la page bloquée.
- **Gomme** : la page entière ne se teinte plus quand le pointeur est sur son fond, qu’un clic ne gomme pas.
- **Extensions agissant sur un onglet placé derrière celui affiché** : leurs clics et leurs frappes passent désormais, et sous Linux et Windows leurs captures aussi.
- **Fenêtres surgissantes des extensions sous Windows** : une fenêtre demandée plus grande que tout écran reste dans la limite, cadre compris.
- **Messagerie native sous Windows** : un programme avec lequel une extension dialogue démarre désormais quand il est inscrit comme fichier `.bat` ou `.cmd`.
- **Notifications des extensions** : une notification qu’une extension efface ou remplace sort aussitôt de sa liste, aussi sous Linux et Windows.
- **Barre latérale d’une fenêtre invité** : elle ne dit plus « Navigation privée » ni « Fenêtre privée » ; son nom, « Invité », est de nouveau en bas.
- **Gomme dans l’éditeur de retouche** : quand un site a déjà une retouche enregistrée, la ligne « Gomme » n’est plus cachée sous le bas de l’éditeur.
- **Page d’options d’une extension** : ouverte depuis un autre profil, elle ne fait plus basculer la fenêtre où vous êtes vers un espace de ce profil ; elle s’ouvre dans une fenêtre qui le montre déjà, quand il y en a une.
- **Image d’un espace dans la barre latérale** : l’image ou les lettres d’un espace s’affichent de nouveau en entier au pied de la barre, au lieu d’une fine bande.
- **Capture en mode portrait sous Windows et Linux** : l’image est de nouveau enregistrée. Elle ne pouvait pas être composée sur un écran moins haut que le portrait.
- **Sélecteur d’espaces de la mini fenêtre sous Linux** : il ne se referme plus dès son ouverture.

### Sécurité

- **Fenêtres privées et recherche dans le contenu des pages** : de la 1.1.6 à la 1.1.21, recherche activée, le texte lu en fenêtre privée était écrit sur le disque. Ce n’est plus le cas : Lucium l’efface au lancement, du profil et de ses propres copies faites avant mise à jour, même interrompues. Vos copies et sauvegardes (Time Machine) ne sont pas touchées.
- **Retouches partagées et sites sensibles** : une Retouche visant le domaine parent d’une banque, d’une messagerie ou d’un site de santé (google.com, live.com) est désormais signalée, les sites listés avec « www. » sont reconnus, et un site écrit avec un « www. » répété est refusé.

## [1.1.21] - 2026-12-16

Une interface redessinée : menus, feuilles, bulles et panneaux dessinés par Lucium lui-même, une fenêtre Réglages avec un aperçu en direct, une barre latérale plus calme, et un panneau du site qui redonne ses actions sous forme de tuiles. Nouveau aussi : une barre de commandes qui peut prendre jusqu’à 90 % de la fenêtre, des fichiers de Retouche faits par quelqu’un d’autre que l’on lit en entier avant de les accepter (un seul site chacun, désactivés), un haut-parleur sur le bouton du son d’un onglet qui en émet, le certificat d’une page dont le certificat a été refusé, un paquet .rpm pour Fedora, et un fichier pour emporter vos données d’un Mac à l’autre.

Les Mac Intel (x64) restent en bêta, jamais essayée sur un Mac Intel ; Netflix et Touch ID n’y sont pas vérifiés.

Windows et Linux restent une bêta non signée, sans mise à jour automatique stable : téléchargez la nouvelle version à la main. Les nouveautés de cette version n’y ont pas été essayées sur une vraie machine. Si vous venez de la 1.1.16, ce que les sections 1.1.17 à 1.1.20 ci-dessous disent de votre système est nouveau pour vous aussi.

Windows et Linux n’ont ni Touch ID ni le trousseau de macOS (le coffre, coordonnées comprises, s’ouvre avec sa phrase secrète seulement), ni la traduction du système, ni l’app Raccourcis et AppleScript, ni deux des sources d’import du Mac (dont le navigateur livré avec macOS), ni l’icône du Dock ou l’effet de verre, ni le menu de partage du système, et la vidéo protégée (Netflix) n’y est pas attendue.

### Ajouts

- **« Copier l’adresse » dans la barre de commandes** : tapez-le pour copier l’adresse de l’onglet affiché ; la barre reste ouverte et dit que la copie est faite.
- **« Ouvrir ici » dans la barre de commandes** : la ligne d’un onglet ouvert dans un autre espace a un bouton qui en ouvre une copie dans l’espace courant, sans déplacer l’onglet ni changer d’espace ou de fenêtre.
- **Largeur de la barre de commandes en part de la fenêtre** : Réglages › Apparence de la barre de commandes › Largeur en % de la fenêtre (20 à 90 %), pour les écrans ultra-larges. Le texte et les lignes grandissent avec elle, et la barre ne dépasse jamais la fenêtre. « Rétablir » redonne la main à la taille.
- **Barre de commandes plus grande pour les écrans ultra-larges** : Réglages › Apparence de la barre de commandes › Taille propose une nouvelle taille « Immense (XXL) », environ un quart plus grande que XL ; la barre ne dépasse toujours pas la fenêtre.
- **Fichiers de retouche dans les Réglages** : déposez un fichier `.lucium-boost` sur la nouvelle zone pour lire toute la retouche (auteur, avant / après, CSS, sites) avant son arrivée, désactivée.
- **Sites sensibles signalés** : une retouche visant une banque, une messagerie, la santé, un gestionnaire de mots de passe le dit avant l’import.
- **Retouches importées dans la liste** : elles disent qui les a faites, non vérifié, et se suppriment depuis leur menu.
- **Retouches de la communauté, le modèle** : Lucium lit un fichier de Retouche fait par quelqu’un d’autre (CSS et réglages seulement : pas de JavaScript, aucune adresse, un seul site, 200 Ko au plus), le montre en entier et l’installe désactivé. Deux écrans s’en servent : la zone des fichiers de Retouche des réglages et le double-clic sur un fichier.
- **Un fichier de retouche s’ouvre d’un double-clic** : un fichier `.lucium-boost` ouvert avec Lucium (Finder, Explorateur, « Ouvrir avec », ou en ligne de commande) affiche la feuille d’import des Réglages, avec la retouche en entier et l’interrupteur coupé. Ouvrir un fichier ne l’active jamais.
- **Progression des téléchargements sur l’icône** : pendant qu’un fichier se télécharge, l’icône de Lucium dans le Dock ou la barre des tâches montre la progression globale. Les téléchargements des fenêtres et onglets privés n’y apparaissent jamais.
- **Formulaires pour les extensions** : `chrome.webRequest` donne un formulaire envoyé (urlencoded et multipart) en `formData` aux extensions qui le demandent.
- **Règles sur les en-têtes d’une réponse** : les règles de `declarativeNetRequest` peuvent dépendre des en-têtes de la réponse (`responseHeaders`, `excludedResponseHeaders`).
- **Compteur sur le bouton de l’extension** : `setExtensionActionOptions` affiche le nombre d’actions des règles sur un onglet dans le badge du bouton de l’extension.
- **Redémarrer sans extensions** a désormais sa fiche dans Découvrir Lucium.
- **Adresse d’un lien survolé** : pendant que le pointeur est sur un lien, son adresse s’affiche dans une bulle en bas à gauche de la page (en bas à droite si le pointeur y est), et disparaît dès qu’il le quitte.
- **Profil d’un espace sur iPhone et iPad** : on peut maintenant le changer depuis la fiche de l’espace. Ses onglets se rechargent avec les cookies du nouveau profil.
- **Un paquet .rpm pour Fedora (x64)** : installé avec `dnf`, il se met à jour comme le .deb (Lucium le signale, avec la commande, et ne l’installe jamais). Essayé en conteneurs Fedora, pas sur un vrai bureau Fedora.
- **Entre deux Mac, par un fichier** : « Aide › Exporter pour un autre Mac… » écrit un fichier chiffré par une phrase que vous choisissez, « Aide › Fusionner depuis un fichier… » le fusionne sur l’autre Mac après un résumé et une copie de vos données. Ce que seul ce Mac a est gardé ; rien ne passe par le réseau. Sur macOS seulement.
- **Quitter et garder les fenêtres** : une nouvelle entrée du menu Lucium (⌥⌘Q) quitte et ramène les fenêtres au prochain lancement, quel que soit le réglage.
- **Clic droit sur la barre latérale** : l’en-tête « Aujourd’hui », la ligne « Nouvel onglet » et les boutons du bas ont maintenant un menu.
- **Réglages depuis un clic droit** : « Changer le délai d’archivage… » et « Réglages des téléchargements… » ouvrent les Réglages sur leur ligne, éclairée un instant.
- **Certificat du site** : un bouton « Certificat » sur la ligne de la connexion du panneau du site. Pour l’instant il couvre une page dont le certificat a été refusé (à qui il est émis et par qui, ses dates, ses empreintes et la raison du refus) et une page en http (la feuille dit qu’elle n’en a pas).
- **Icône dans la liste des espaces** : le menu de changement d’espace montre maintenant l’icône de chaque espace (émoji, lettres colorées ou image) avant son nom ; la pastille de couleur suit le nom.
- **Proportions de la vue scindée** : un double-clic sur le séparateur de deux panneaux, ou Entrée, ouvre un sélecteur : 50/50, 60/40, 70/30, 1/3 et « Inverser les côtés ».
- **Bulle des proportions** : pendant que vous faites glisser le séparateur, une bulle affiche les proportions, par exemple « 62 / 38 ».
- **Fuseau horaire et langue génériques** : nouvelle option du mode strict de la protection contre l’empreinte, coupée par défaut. Les sites protégés lisent l’heure UTC et l’anglais américain, demandés au moteur pour la page, ses cadres et ses workers dédiés, sans réécrire de fonction dans la page.
- **Contraste dans l’éditeur de thème** : quand la couleur de l’espace est trop pâle pour se lire en texte sur sa propre teinte, l’éditeur dit « Ce texte manque de contraste. » et « Corriger » la remplace par la couleur la plus proche qui se lit.
- **Composant message** : le kit de l’interface a le message de la remise (une ligne de 60 caractères, trois empilés au plus, 5 s ou 8 s avec une action, en bas à gauche de la zone de page), prêt pour les écrans qui montrent encore leur avis dans la barre latérale.
- **Windows sur ARM** : un installeur ARM64 natif est préparé à côté de l’installeur x64 ; comme lui, il n’est pas signé.

### Changements

- **Palette d’annotation du partage de fenêtre** : c’est maintenant un popover sans barre de titre, que l’on déplace par son en-tête. Son bouton ou Échap la ferme, termine le partage et rend le clavier à la fenêtre où vous étiez. Elle reste au-dessus des autres fenêtres, hors de la barre des tâches, du menu Fenêtre et de Mission Control.
- **Palette d’annotation du partage de fenêtre** : elle prend l’allure d’un popover de Lucium de 280 px de large, aux couleurs du thème. Ses contrôles font au moins 26 px de haut et ses textes au moins 12 px. Les outils tiennent sur deux rangées.
- **Largeur de la barre de commandes** : « Auto » est de 46 % de la zone de page, entre 560 et 1200 px, et un pourcentage choisi dans les réglages s’arrête aussi à 1200 px. La colonne d’aperçu demande une barre d’au moins 900 px et en prend 40 %.
- **Réglages de la barre de commandes** : les tailles S à XXL sont une rangée de lettres qui règlent le texte, le curseur de largeur garde sa valeur dans une case fixe avec « Rétablir » à côté du libellé, et le bouton « Privé », quand il est actif, est l’inverse de la fenêtre au lieu de l’accent.
- **Commandes de la barre de commandes** : chaque commande a son icône, le suffixe « — Action » disparaît et le raccourci est dessiné en touches à droite de la ligne.
- **Actions de page** : rechercher, traduire, capturer, annoter, la retouche, partager, les notes et la vue scindée sont dans le menu « Plus d’actions », en liste.
- **Fenêtre privée** : elle passe au premier plan avec le focus et montre son propre état vide, « Navigation privée », avec un nouvel onglet privé. Sa barre latérale ne dit plus « Aucun onglet du jour ».
- **Barre de commandes privée** : elle écarte les commandes sans objet : nouvel espace, vider Aujourd’hui, modifier l’espace et son thème.
- **Mode compact** : l’adresse remonte en tête de la barre latérale flottante, dans un champ de 28 px sous Précédent et Actualiser, avec le cadenas et l’étoile des favoris ; l’onglet affiché garde son titre.
- **Boîtes de confirmation** : les questions des réglages et de l’éditeur de Retouches (supprimer, effacer, rétablir) utilisent désormais le même dialogue que le reste de l’interface : même fond, même voile, mêmes boutons, même focus et même Échap.
- **Retour après « Essayer » dans Découvrir Lucium** : quand « Essayer » ferme le panneau pour laisser essayer une fonction, un message propose « Revenir à la liste » pendant trente secondes, et le panneau se rouvre d’un clic ou au clavier.
- **Menus déroulants dessinés par Lucium** : les menus des Réglages, des panneaux, des feuilles et de « Partager une fenêtre » sont ceux de Lucium, suivent le thème et se manient au clavier (flèches, Début et Fin, première lettre, Entrée, Échap). Les valeurs ne changent pas.
- **Menu du clic droit dans une page** : Lucium le dessine lui-même, avec douze entrées au plus (le reste sous « Plus »), puis celles des extensions ; sur macOS, « Menu du système… » ouvre en dernier le menu de macOS (Saisie automatique, Services, outils d’écriture).
- **Menus de la barre latérale et de la barre d’outils** : Lucium les dessine lui-même, comme le menu d’une page : douze entrées au plus, le reste sous « Plus » (qui n’ouvre aucun sous-menu à son tour), « Archiver l’onglet » et « Fermer l’onglet » toujours au premier niveau.
- **Menus longs** : un menu plus haut que la fenêtre défile avec une flèche en haut et en bas, et il se ferme quand un raccourci change d’onglet.
- **Menu de Précédent et Suivant** : il liste 15 pages au plus, et ne s’ouvre plus quand il n’y a aucune page où aller.
- **Extensions dans le menu d’une page** : l’entrée d’une extension porte l’icône de l’extension.
- **« E-mail » écrit d’une seule façon** : les textes en français n’emploient plus « courriel » ni « adresse mail ».
- **Fenêtre vide** : une fenêtre sans onglet montre le nom de son espace, « Rien d’ouvert pour l’instant. », « Nouvel onglet » avec son raccourci, « Importer depuis un navigateur » et « Découvrir Lucium ».
- **Premier lancement** : la case « Ensuite, régler le reste… » devient le lien « Régler le reste en quelques questions… » de la fenêtre vide.
- **Espagnol** : les textes de la fenêtre vide ont été écrits sans relecteur hispanophone.
- **Panneau des extensions** : les lignes font 36 px, les extensions épinglées passent d’abord puis les autres par ordre alphabétique, et la liste défile au-delà de huit. Sans extension installée, le panneau dit « Aucune extension », propose un bouton qui ouvre le Chrome Web Store dans un onglet et garde « Gérer les extensions… » en bas.
- **Bouton « Extensions »** : un seul panneau sous le bouton, à la place du menu et de son sous-menu. Chaque extension a sa ligne (son icône, son nom) : un clic ouvre sa fenêtre, et l’épingle à droite l’ajoute à la barre d’outils ou l’en retire. « Gérer les extensions… » est en bas, après un filet. Une extension désactivée est atténuée.
- **Premier lancement** : le guide est une feuille de 440 px avec « Étape 1 sur 3 » et trois segments, les navigateurs en cartes, l’apparence en sélecteur segmenté, les couleurs nommées sous leurs pastilles, et deux interrupteurs pour la protection (le bloqueur et les bannières de cookies).
- **Boutons du premier lancement** : « Plus tard » est à gauche du pied, « Retour » et « Commencer » à droite. La bienvenue de Aide › Premier lancement reprend la même feuille.
- **Phrase du verrou et export d’un espace** : la phrase du verrou est une feuille de 420 px avec sa jauge de force et ses deux règles lues en direct, et l’avertissement que le verrou ne chiffre aucun fichier ; l’export d’un espace tient en une seule feuille (chiffré ou non, la phrase deux fois) au lieu d’une question du système puis d’un panneau.
- **Sites qui ne répondent plus** : le message dit « 3 sites ne répondent plus » avec un seul bouton « Voir » ; un dossier en direct en échec porte une pastille `!` et le mot « Erreur » (la cause dans son info-bulle), et son menu propose « Réessayer » en premier.
- **Traduire cette page** : une feuille de 300 px avec les deux menus et « Annuler » / « Traduire » ; quand le système n’a pas la paire de langues, un avertissement le dit et « Ouvrir Réglages Système » devient le bouton principal, l’autre moteur (Bergamot) et les modèles étant repliés dessous.
- **Glisser un onglet sur la page** : le côté ou le coin visé prend la couleur d’accent et dit ce que fait le dépôt (« Scinder à droite », « Passer en grille ») ; le voile ne bouge plus quand les animations sont réduites.
- **Fenêtre de bienvenue** : les trois étapes sont plus calmes. Les cartes de l’étape 1 n’affichent que le nom du navigateur, et la carte choisie a un fin contour d’accent et une pastille cochée. La fenêtre s’ouvre sans anneau de focus sur « Suivant » et la liste ne défile plus dans la fenêtre.
- **Les surfaces flottantes suivent la fenêtre** : la barre de commandes, les feuilles, les popovers, les menus et le panneau du site prennent l’apparence de la fenêtre sur laquelle ils s’ouvrent (celle de l’espace s’il impose clair ou sombre, sinon celle de l’application). Seuls les Réglages suivent l’application seule.
- **Personnaliser l’espace** : la touche « Échap » dessinée au pied disparaît ; Échap se lit dans l’info-bulle de « Terminé ».
- **Coup d’œil** : le bouton principal s’appelle maintenant « Ouvrir en onglet ».
- **Panneau du bouclier** : la rangée d’extensions n’y est plus ; elles restent dans le popover du bouton puzzle.
- **Popover des retouches** : il fait 480 px de large dans toutes les vues, la vue Style comprise, et ne saute plus quand on change de vue.
- **Aide des réglages** : une aide de 90 caractères ou moins reste dans sa ligne sans « i » ; une aide plus longue garde sa première phrase dans la ligne et le reste derrière le « i ».
- **Couleurs de la refonte, ajoutées à côté des anciennes** : les nouveaux rôles et couleurs d'espace sont dans les jetons ; seuls l'anneau de focus, le contour d'un contrôle et le texte d'aide changent.
- **Historique : « Aujourd’hui · Tout » à la place de la colonne des jours** : le panneau Historique liste un seul ensemble de pages sous un choix « Aujourd’hui » / « Tout » (il s’ouvre sur « Tout » quand rien n’a été visité aujourd’hui), et son pied ne garde que « Effacer une période… ».
- **Textes très longs** : une recherche dans l’historique de plus de 500 caractères ne propose plus de résultat, et la barre d’adresse ignore un envoi de plus de 65 536 caractères.
- **Une seule famille d’icônes** : la barre de commandes et les petites marques de la barre latérale (fermer, chevrons, plus, archive, gel, bouclier, téléchargement, coche, avertissement, actualiser) utilisent désormais les mêmes icônes au trait que le reste de l’interface, avec le même trait en clair et en sombre.
- **Une seule famille d’icônes** : la plupart des icônes restantes (Réglages, feuilles, panneaux, barre d’outils, recherche dans la page, mini-fenêtre) reprennent les mêmes icônes au trait que le reste de l’interface, avec le même trait en clair et en sombre.
- **Erreurs de l’export Markdown** : le message brut du système ou de la page est désormais introduit par « Détail : ».
- **Barre des menus en douze menus** : « Page » et « Outils » sont nouveaux, « Archive » devient « Historique », et « Fichier » ne garde que les nouveaux onglets et fenêtres, les sessions et la fermeture. Les entrées rares d’« Affichage » et d’« Onglets » passent en sous-menus. Aucune action perdue, aucun raccourci changé.
- **La suggestion de taille des panneaux** s’affiche maintenant avec les autres messages, en bas à gauche, et non plus à une place à part.
- **Menus Lucium et Aide** : « Partager Lucium » et « Politique de confidentialité » passent dans Aide.
- **Les textes d’aide suivent les nouveaux menus** : les lignes d’aide, le guide et les documents nomment les entrées par leur place dans les douze menus (« Page › Capturer », « Outils › Mots de passe… », « Historique › Afficher l’historique »…).
- **Menus du clic droit de la barre latérale** : les menus d’un onglet, d’un onglet épinglé, d’un favori, d’un dossier et d’un espace suivent les mêmes cinq groupes (ouvrir, copier et partager, organiser, personnaliser, archiver et fermer), avec douze entrées au plus et le reste dans « Plus ».
- **Supprimer un dossier** : « Supprimer le dossier… » demande maintenant s’il faut garder les onglets ou les supprimer avec le dossier.
- **Avis en bas à gauche de la page** : l’avis qui s’affichait au pied de la barre latérale (annuler, erreur, progression) s’affiche désormais dans le composant de message, en bas à gauche de la zone de page, au-dessus de la page. Il reste tant que le pointeur le survole, et son action et sa croix fonctionnent comme avant.
- **Mini-fenêtre** : la barre du haut est plus fine (32 px) et ses boutons font 24 px. Le bouton principal s’appelle « Ouvrir dans la fenêtre » ; l’espace visé reste indiqué dans son info-bulle.
- **Fenêtres et boîtes de dialogue** : « Quitter ce site ? », la demande d’appairage d’un iPhone, « Effacer les données du site », « Cookies par site » et « Partager avec… » ont désormais le même fond, le même voile, les mêmes boutons, le même focus et la même touche Échap que les autres fenêtres.
- **Fenêtres de même facture** : « Notifications récentes », « Importer depuis un autre navigateur » et la fenêtre du dossier en direct reprennent la feuille commune : même fond, mêmes boutons, même focus et même Échap que les autres fenêtres.
- **Petits éditeurs de même facture** : les éditeurs d’un onglet, d’un favori, d’un espace, du nom de la fenêtre, du rechargement d’une page, du code QR et d’autres reprennent la feuille commune, et ceux accrochés à un élément la bulle commune : même fond, mêmes boutons, même focus et même Échap que les autres fenêtres.
- **Mise à jour disponible** : « Lucium {version} est disponible » devient une feuille de Lucium (la version utilisée, la taille du téléchargement, trois points des nouveautés au plus) avec « Toutes les nouveautés », « Plus tard » et « Télécharger et installer ». La boîte du système reste quand un autre panneau est ouvert.
- **Données d’une version plus récente** : annoncées dans une feuille d’avertissement, avec une note sur la copie complète faite avant tout changement et « Afficher la copie dans le Finder » (l’Explorateur de fichiers, le dossier). Le chemin du fichier n’est plus écrit dans le texte. Une boîte de dialogue reste quand la feuille ne peut pas s’afficher.
- **Autorisations d’une extension** : une feuille de 460 px, une étiquette « Sensible » ou « Accès étendu » sur les lignes qui en ont besoin, le profil concerné, et « Refuser » / « Autoriser » pour une autorisation demandée plus tard.
- **Panneau latéral** : son en-tête fait 36 px, suit le thème, et montre la première lettre de l’extension dans une tuile avant son nom, avec le même bouton de fermeture que le reste de l’interface.
- **Avis de rendu sans carte graphique (Linux)** : « Ne plus me le dire » est la croix du message, à côté de « Relancer Lucium », au lieu d’un second bouton de texte.
- **Écrans ponctuels, nouveau dessin** : « Signaler un problème », « Nouveautés » et l'aide des raccourcis utilisent la feuille de la nouvelle interface. « Signaler un problème » a « Copier » et « Enregistrer… » à gauche du pied et « Ouvrir la page Communauté » en action principale ; les nouveautés montrent leurs rubriques en sélecteur segmenté.
- **« Découvrir Lucium » et le popover des téléchargements** : « Découvrir Lucium » est plus étroit, avec son icône et un bouton « Fermer » dans le pied. Le popover des téléchargements prend le rayon et l'en-tête des autres popovers, avec les icônes de la famille et un état vide.
- **Modifier l'onglet** : seuls le nom et l'icône restent ; l'adresse se change dans la barre d'adresse. « Nommer la fenêtre », « Code QR », « Traduire » et « Dossier en direct » gardent leur entrée ailleurs. La grille montre 24 emojis, puis « Tous les émojis… » et « Choisir une image… ».
- **Panneaux Archive et Sessions** : Archive a « Vider l’archive… » au pied, avec une confirmation d’abord ; Sessions a un bouton d’info dans son en-tête et « Copies automatiques… » au pied, qui mène aux copies.
- **Panneaux** : Historique, Archive, Notes, Sessions, Signets, Espaces et la Bibliothèque partagent le même cadre de feuille (icône, titre, compteur en texte simple, recherche, un pied avec un seul bouton « Fermer »), Lire plus tard et Cookies sont des feuilles avec un état vide, et les titres de groupe ne sont plus en capitales.
- **Pages d’erreur** : un seul gabarit pour toutes les pages d’erreur, avec une tuile d’icône, un bouton principal, un bouton secondaire et les détails techniques repliés.
- **Recherche dans la page** : une barre flottante avec un compteur, et « Aucun résultat » annoncé à voix haute quand rien ne correspond.
- **Bande des sites locaux et sites sans réponse** : dessinés avec les jetons de la nouvelle interface.
- **Écran de verrouillage et sélecteur de partage d’écran** : dessinés avec les jetons de la nouvelle interface.
- **Feuilles et listes** : elles sont assombries par le même voile et centrées sur la zone de page, ou sur la fenêtre si cette zone fait moins de 560 px.
- **Bouton Fermer** : « Fermer » est un bouton secondaire dans tous les panneaux.
- **États vides** : « Aucun téléchargement », « Rien à lire plus tard », « Aucun fichier » ; une action sans objet, comme « Tout effacer… », est masquée.
- **Champs de recherche** : ils disent « Rechercher » seul et font au moins 220 px de large.
- **Éditeur de Retouches** : un popover de 360 px, des contrôles de 26 px au moins, un texte de 12 px au moins, et « Exporter… » seulement s’il y a quelque chose à exporter.
- **Suggestion de taille** : « Les panneaux vous semblent trop petits ? » n’apparaît jamais pendant la première session.
- **Apparence claire** : la barre de commandes, le panneau du site et la fenêtre des téléchargements sont désormais clairs en apparence claire, toujours teintés par la page située derrière.
- **États vides** : la tuile de l’icône est neutre, sans la couleur d’accent.
- **Fenêtre des mots de passe** : « Mots de passe… » utilise désormais la même fenêtre que les autres (fond, voile, boutons, focus, touche Échap). Ses formulaires ne sont plus imbriqués ; Entrée crée, déverrouille ou enregistre comme avant.
- **Avis sur vos fichiers** : chaque message est traduit en phrases entières, sans morceaux assemblés ; le texte affiché ne change pas.
- **Comptes dans les messages** : les messages et boutons qui comptent des onglets, des liens ou des pages affichent désormais le nombre même pour un seul (« 1 onglet archivé »).
- **Bandeau du proxy** : le bandeau du proxy qu’une extension impose à votre profil se masque désormais tout seul après quelques secondes et ne revient pas avant le prochain lancement, même si l’extension change de proxy. « Arrêter » reste utilisable tant qu’il est affiché ; le proxy lui-même ne change pas.
- **Un seul verbe pour recharger** : en français, pages, onglets et interface disent désormais partout « Actualiser ».
- **Liste des sites sensibles** : deux domaines erronés de la liste sont corrigés (le compte formation et la messagerie Orange), et un sous-domaine comme `login.paypal.com` compte désormais comme son site listé, ce qui n'est pas le cas des noms qui y ressemblent.
- **Fenêtre des Réglages** : elle s’ouvre en 920 × 760, se réduit jusqu’à 720 × 520, retient sa taille et sa place, et garde sa colonne à 720 px à côté de la navigation.
- **Fonctions en option** : les étiquettes de coût sont à côté de chaque nom, la phrase sur le coût n’est dite qu’une fois, et le « i » n’apparaît que pour une aide longue.
- **Choix et focus** : un bouton choisi est dessiné en relief, jamais en anneau, et un champ montre son anneau clavier à la place de son contour.
- **Pages des Réglages** : « Rétablir les valeurs par défaut » se masque si rien n’a changé, Retouches a un glyphe neutre, et le guide de « Pour commencer » tient en une phrase.
- **Réglages, redessinés page par page** : l’aide longue d’une ligne ou d’un groupe se trouve maintenant derrière un petit « i » à droite de son nom et s’ouvre dans une bulle, au lieu d’un lien « En savoir plus » répété sur chaque ligne.
- **Réglages modifiés** : un réglage qui n’est pas à sa valeur par défaut porte l’étiquette « Modifié », écrite en toutes lettres, à côté de « Rétablir » ; la barre latérale perd ses points et mesure 200 px, et « Réglages modifiés » affiche son nombre en simple texte.
- **Profil et recherche dans les Réglages** : la mention « profil « … » » sous chaque ligne est remplacée par une seule ligne en tête de page, « Pour le profil « … » ». Les compteurs après les titres des groupes disparaissent, et les mots trouvés par une recherche sont surlignés en accent doux.
- **Taille de l’interface** : un curseur de 220 px avec ses crans à 100, 110, 125 et 150 %.
- **Réglages : l’aperçu en direct remplace « Voir l’effet »** : les lignes d’Apparence, d’Onglets et fenêtres et de Pour commencer n’ont plus de bouton « Voir l’effet » ; la carte « Aperçu en direct » en tête de ces pages montre le changement au fur et à mesure.
- **« Fonctions en option » dans les Réglages** : chaque thème est une section repliable qui dit combien de ses fonctions sont allumées ; seule la première est ouverte au départ, et ce que vous ouvrez ou fermez est retenu.
- **Filtrer les fonctions en option** : un champ « Filtrer les fonctions » et des étiquettes de coût (Sans coût, Mémoire, Réseau, Disque, Minuteur, Programme, Événements) gardent les lignes qui y répondent et ouvrent les sections qui en ont. Une ligne dit son coût par des étiquettes, et la page dit une fois qu’une fonction coupée ne coûte rien.
- **« Aperçu en direct » dans les Réglages** : Pour commencer, Apparence et Onglets et fenêtres s’ouvrent sur une petite fenêtre dessinée d’après vos réglages (côté de la barre latérale, thème clair ou sombre, barres masquées, mode compact), qui change avec eux. Un lecteur d’écran est informé de ce qu’elle montre.
- **Réglages** : la page « Recherche », où l’on règle la taille, la forme et la largeur en % de la barre de commandes, affiche maintenant en tête la carte « Aperçu en direct », avec la barre dessinée comme vous la réglez.
- **Partager avec un site** : la feuille n’écrit plus les touches du clavier sous ses boutons. Les flèches, Entrée, Échap et la recherche au clavier marchent comme avant.
- **Onglet affiché** : tout onglet affiché, épinglé ou du jour, se détache maintenant en relief dans la barre latérale (un fond à lui, un fin contour et une petite ombre) au lieu d’un lavis de couleur.
- **Dossiers de la barre latérale** : un dossier ouvert est un seul bloc teinté, et chaque dossier, ouvert ou fermé, indique le nombre de liens qu’il contient (ceux des dossiers qu’il renferme compris). Un lecteur d’écran annonce « 3 liens » après le nom. L’anneau du clavier d’une ligne de dossier est celui de Lucium.
- **Onglet épinglé affiché** : il est en relief (surface, contour et ombre légère, titre en semi-gras) au lieu d’être teinté. Les onglets du jour ne changent pas.
- **Favoris** : un favori s’éclaire sous le pointeur avec le même fond qu’une ligne. La bulle du nom et l’anneau du clavier restent ce qu’ils étaient.
- **Lecteur multimédia** : il suit le thème clair et le thème sombre au lieu du bleu nuit fixe, avec l’anneau du clavier sur ses boutons et son curseur. Un lecteur d’écran l’annonce « Lecteur : titre, site ».
- **« Aujourd’hui » dans la barre latérale** : le titre est écrit en casse normale (12 px, semi-gras) au lieu de capitales espacées, et le contenu d’un dossier est décalé pour s’aligner sous son nom.
- **Bas de la barre latérale** : deux rangées. Au-dessus, le nom de l’espace (un clic ouvre la liste des espaces, un clic droit son menu) et un point par espace, ou un compteur « 1 / 10 » au-delà de six espaces. En dessous, Archives, Historique, Bibliothèque, Lire plus tard, Téléchargements et « Nouvel espace ».
- **Icône des téléchargements** : l’anneau disparaît. L’icône remplit une ligne sous sa flèche pendant qu’un fichier arrive (un petit segment la parcourt quand la taille est inconnue, et reste immobile avec moins d’animations), devient verte à la fin et rouge en cas d’échec, et son nom dit combien arrivent et où ils en sont.
- **Lecteur multimédia** : une rangée de 40 px avec la vignette du site, le titre et le site, puis précédent, lecture ou pause et suivant. La vitesse, l’image dans l’image, le volume et la croix restent, une rangée plus bas, au pointeur ou au clavier.
- **Lecteur multimédia dans une petite fenêtre** : la rangée se replie en un bouton du bas qui ouvre les mêmes commandes dans une fenêtre flottante.
- **Barre en icônes seules** : 52 px de large, avec la tuile de l’espace, les outils et le bouton du lecteur empilés en bas.
- **En-tête d’Aujourd’hui** : il tient sur une seule ligne, et « Tout archiver » ne devient une icône que lorsque ses mots ne tiennent plus ; les onglets privés n’y sont plus comptés (ils ont leur section).
- **Pied de la barre latérale** : les outils sont dans l’ordre Archives, Historique, Lire plus tard, Bibliothèque, Téléchargements, et Téléchargements vient en dernier.
- **Menus** : aucune ligne n’est allumée quand un menu s’ouvre à la souris, ils font de 200 à 320 px sans couper un libellé, et « Fermer l’onglet » n’est plus rouge.
- **Dossiers** : un nouveau dossier ouvre son nom à la saisie, et un dossier vide n’affiche plus « 0 ».
- **Fenêtre sans onglet** : la zone de page prend la couleur de la fenêtre, pas celle de l’espace.
- **Mesures de la barre latérale** : la barre fait 280 px de large par défaut (une largeur que vous avez choisie est gardée), ses lignes font 32 px de haut (28 en mode compact) avec une icône de 16 px et un texte de 13 px, les favoris sont des tuiles de 36 px, et un filet sépare les onglets épinglés d’Aujourd’hui.
- **Onglets en veille** : le titre garde sa couleur normale ; l’icône est atténuée et porte une petite lune, et l’info-bulle dit « En veille : se recharge à l’ouverture ».
- **Boutons d’une ligne** : toujours dans le même ordre (vidéo flottante, son, fermer) ; seul le bouton de son reste visible au repos, les autres viennent avec le pointeur, le focus du clavier et l’onglet affiché.
- **Aujourd’hui** : l’en-tête dit « Aujourd’hui » et le nombre d’onglets, ceux rangés dans les dossiers d’Aujourd’hui compris, avec « dont 2 dans des dossiers » dans l’info-bulle ; sous 240 px, « Tout archiver » devient un bouton-icône.
- **Bouton de son d’un onglet qui joue** : les trois barres grises laissent place à un haut-parleur avec ses ondes, puis à un haut-parleur barré une fois l’onglet muet. Les deux états se distinguent par la forme et la pastille, et l’info-bulle dit « Couper le son de cet onglet » / « Réactiver le son de cet onglet ».
- **Panneau du site** : le pied n’affiche plus que l’état de la connexion (le lien « Réglages du site… » et le bouton « Effacer ? » disparaissent, leurs fonctions restent dans les sections au-dessus et dans les Réglages), et le panneau est plus large pour qu’aucune réponse d’une liste ne soit coupée.
- **Actions rapides du panneau du site** : le bouclier montre de nouveau ses actions de page en tuiles tout en haut, au-dessus de « Blocage » : rechercher, capturer, la retouche, partager, la vue scindée et les autres. Le panneau fait de nouveau 420 px.
- **Panneau du bouclier à la couleur de l’espace** : le panneau « Infos et protection du site » prend la couleur de l’espace depuis lequel on l’ouvre : sa carte, ses tuiles et les pastilles des réglages actifs la suivent, en clair comme en sombre.
- **Demandes d'un site, nouveau dessin** : quand un site demande votre position, la caméra, le micro, les notifications, d'ouvrir une autre application ou un identifiant, la question est un popover sous l'adresse, intitulé « {site} veut… » avec l'icône de ce qu'il demande.
- **Répondre à un site** : « Refuser » vient en premier et a le focus, « Autoriser » attend toujours une demi-seconde avant de compter, et Échap ou un clic à côté refuse. La page reste utilisable à côté, y compris pendant une demande d'identifiant.
- **Boîtes d'une page** (`alert`, `confirm`, `prompt`) : le dialogue de l'interface, avec « {site} demande : » au-dessus du texte de la page. Il se lit pareil pour les trois boîtes (il disait « {site} indique : » pour `alert` et `confirm`).
- **Page qui ne répond plus** : son avis montre l'adresse comme les autres pages d'erreur, et les détails techniques sont repliés à la fin.
- **Couleur d’un espace** : un espace de couleur personnalisée reçoit maintenant les mêmes quatre teintes que les dix couleurs nommées (teinte de la barre, icône d’un espace inactif, couleur pleine de l’espace actif et ce qui s’y dessine), par le même calcul. La couleur enregistrée ne change pas.
- **Couleur d’espace en aplat** : la fenêtre et l’aperçu d’un thème peignent une seule couleur, la première couleur de l’espace adoucie, au lieu d’un dégradé ; un espace enregistré avec un dégradé garde ses couleurs et s’affiche avec la première. Le contraste du texte de la barre latérale est mesuré sur cette couleur.
- **Une seule porte vers l’espace** : le bouton d’espace en bas ouvre un popover unique, avec les espaces et les actions de l’espace actif. L’en-tête au-dessus des onglets est masqué par défaut.
- **Glisser un onglet sur la page** : la zone qui montre où l’onglet ira n’apparaît qu’après 150 ms sur la page ; un onglet qui ne fait que traverser la page n’ouvre plus de case au passage. Avec « Réduire les animations », la zone prend sa place sans mouvement.
- **Vue scindée, nouvelle apparence** : le séparateur entre deux panneaux est un trait fin, et sa poignée n’apparaît que sous le pointeur ou au clavier. Le panneau actif a un contour discret à la place de l’accent. Dans la barre de disposition, la proportion choisie n’est plus dessinée en accent.
- **Mini-fenêtre** : « Ouvrir dans » devient le bouton principal, à l’accent de l’espace, et les boutons du champ d’adresse font 24 px.
- **Coup d’œil** : la barre fait 36 px de haut et les coins sont plus arrondis.
- **Vue scindée, barre de chaque volet** : la barre au-dessus de chaque volet est plus légère (28 px) : l’icône et le domaine du site, puis « Agrandir ce volet », « Plus d’actions » et « Fermer ce volet ». Ces boutons restent visibles dans le volet actif, et sous le pointeur dans l’autre. Un clic sur le domaine permet toujours de modifier l’adresse.
- Aucune fonction n’est retirée : Précédent, Suivant et les pages derrière eux, Actualiser, Modifier l’adresse, Annoter, Toutes les notes, Traduction de la page, Contraste de la page, Infos et réglages du site, les extensions et le retour à la taille réelle sont dans « Plus d’actions », avec les options de la vue scindée.
- **Vue scindée en apparence claire** : la barre au-dessus de chaque panneau est désormais claire, comme le reste de la fenêtre.
- **Éditeur de thème** : la fenêtre est d’une seule couleur unie, les réglages du dégradé disparaissent (deuxième et troisième couleurs, harmonie, direction, intensité). Les thèmes enregistrés gardent leurs données et s’exportent à l’identique.
- **Thèmes importés** : un thème collé ou importé depuis un fichier dont la couleur se lit mal indique maintenant, une fois, qu’il a été ajusté pour rester lisible.
- **Les vingt thèmes prêts** : chacun donne maintenant son fond et son accent aux rôles de l’interface redessinée, et les fonds restent ceux de la palette.
- **Contraste des thèmes** : chaque texte, anneau de focus et contour qu’un thème dessine tient le contraste du dessin (4,5:1 pour un texte, 3:1 pour un anneau de focus ou un contour) : une couleur qui ne se lisait pas est déplacée, le moins qu’il faut.
- **Champ d’adresse** : l’adresse est maintenant un champ aligné à gauche, avec un cadenas pour une page arrivée en https et un avertissement pour une page qui ne l’est pas, le zoom et le bouton de copie en bout de champ, et « Navigation privée » avec un masque avant l’adresse d’une page privée.
- **Barre de commandes** : une rangée de filtres (Tout, Onglets, Signets, Historique, Actions) que ⇥ parcourt, un pied de trois rappels au plus, et l’aperçu seulement pour un calcul ou une page.
- **Espaces et recherches vides dans la barre de commandes** : le nom d’un espace n’apparaît que sur un onglet d’un autre espace, et une phrase vient sous une recherche à laquelle aucun onglet, signet ni page de l’historique ne répond.
- **Barre d’outils** : la rangée de boutons de page entre l’adresse et « Extensions » disparaît (Retoucher, Partager, Annoter, Traduire…). Chaque action est désormais une tuile en haut du panneau du bouclier (« Infos et réglages du site ») ; les raccourcis et les entrées de menu ne changent pas.
- **Extensions épinglées dans la barre d’outils** : leurs icônes sont désormais après un filet, juste avant « Extensions », et une extension sans icône montre sa première lettre sur une tuile de la couleur d’accent au lieu d’un carré gris.
- **Barre d’outils** : les boutons font 28 px et prennent les icônes de la nouvelle famille. « Actualiser » devient « Arrêter le chargement » pendant le chargement de la page.
- **Opacité de la fenêtre** : l’opacité de la barre latérale va désormais de 85 % à 100 % (elle descendait jusqu’à 40 %). En dessous de 85 %, le contraste du texte dépendait trop du bureau derrière la fenêtre. Une valeur plus basse déjà enregistrée est ramenée à 85 % ; la fenêtre reste opaque tant qu’aucun matériau n’est choisi.
- **Un seul site par retouche importée** : un fichier de retouche qui vise tous les sites (`*`), un joker (`*.example.com`) ou plusieurs sites est désormais refusé avec une phrase claire, et la feuille d’import nomme le site unique que la retouche modifie.
- **Raccourcis globaux sous Wayland** : sous Linux avec Wayland, les réglages des raccourcis de la mini-fenêtre et de l’annotation, la barre d’annotation et la commande de partage disent désormais que le raccourci peut rester sans effet. Non essayé sur un vrai bureau Wayland.
- **Libellés anglais plus naturels** : en anglais, le réglage de l’apparence des sites, l’activation des Retouches et la mention d’une extension désactivée dans le rapport de problème sont reformulés.
- **Nom de l’espace dans la liste des fenêtres** : le menu Fenêtre, « Déplacer vers la fenêtre » et les titres de fenêtre listés par le système affichent « Espace — titre », sauf en fenêtre privée, invité ou verrouillée.
- **Police de l’interface sous Windows et Linux** : les écrans qui ne sont pas encore passés à la nouvelle interface prennent aussi Segoe UI Variable sous Windows, et Cantarell ou Noto Sans sous Linux, comme les autres.
- **Bouton du menu sous Windows** : le bouton « ≡ » est désormais en tête de la barre latérale quand elle est affichée ; il passe dans la barre d’outils quand la barre latérale est masquée ou pliée en colonne d’icônes.

### Suppressions

- **Jauge mémoire** : le rond gris après Téléchargements et son panneau disparaissent, avec leur réglage dans Réglages ; un fichier enregistré qui contient encore ce réglage se charge sans lui.
- **Boutons de la barre de commandes** : « Notifications », « Copier », « Coller » et « Raccourcis » ne sont plus dans la barre ; « Notifications récentes » reste une action à taper, et le champ copie et colle avec les touches du système.

### Corrections

- **Boutons rouges au survol** : le texte d’un bouton destructif discret atteint désormais 4,5 : 1 quand le pointeur est dessus, en clair comme en sombre.
- **Menus des lignes au clavier** : la touche Menu et Maj+F10 ouvrent désormais le menu d’un onglet, d’un onglet de vue scindée, d’un dossier, d’un favori, d’un espace, d’une carte de la grille et d’un téléchargement, comme un clic droit.
- **Champs et interrupteurs bien visibles** : le contour d’un champ et la piste d’un interrupteur éteint atteignent 3 : 1 contre ce qui les entoure, en clair comme en sombre (Réglages, panneaux, traduction, données du site, Retouches).
- **Rechargement automatique d’un onglet** : les chiffres du compte à rebours ne sont plus estompés, et le bouton est nommé avec le temps restant, pas seulement avec son action.
- **Dossiers en direct au clavier** : quand aucun onglet n’est à l’écran, Tab atteint désormais le premier élément d’un dossier en direct.
- **Luminosité d’une couleur au clavier** : l’éditeur de thème a un curseur Luminosité à côté de Saturation, sur la même plage que le pavé de couleurs.
- **Interface agrandie** : au-delà de 125 %, les icônes de 16 px sont dessinées à 20 px.
- **Onglet dont l’appel est sorti** : les mots sont ceux de la maquette, et les deux boutons gardent leur apparence au survol.
- **Capture de la page entière** : une page qui défile dans un bloc est maintenant capturée depuis le haut de ce bloc, avec ce qui ne se charge qu’une fois à l’écran.
- **Barre de commandes centrée sur la page** : la barre se place au milieu de la zone de page, et non de toute la fenêtre, que la barre latérale soit ouverte, fermée ou à droite.
- **Barre de commandes** : le bouton « Privé » retrouve ses lunettes sur une carte étroite ; il s'affichait en carré gris vide. Il reste nommé « Privé » pour un lecteur d'écran.
- **Barre de commandes sur un onglet privé** : quand on clique l’adresse d’un onglet privé, le bouton « Privé » de la barre est désormais activé, pour savoir que l’onglet est privé. Il s’ouvrait auparavant décoché.
- **Taille du texte de la barre de commandes** : quand la largeur est réglée en part de la fenêtre, le texte et les lignes suivent désormais le réglage « Taille » (S à XXL) au lieu de grandir avec la largeur de la fenêtre.
- **Découvrir Lucium tient dans la fenêtre** : le panneau ne dépasse plus le bord bas, ses boutons « Essayer » et « Régler » ont la même taille, et les étapes du parcours s’alignent sur leurs cases.
- **Téléchargements à plusieurs fenêtres** : la demande « Enregistrer sous », ou celle d’un fichier exécutable, s’ouvre maintenant sur la fenêtre de la page qui a lancé le téléchargement.
- **Connexion et gestionnaire de mots de passe des extensions** : `chrome.identity.getAuthToken` et les autres appels de compte répondent par une erreur claire (Lucium n’a pas de compte de navigateur) au lieu de planter, et une extension qui tente d’éteindre le gestionnaire de mots de passe apprend clairement qu’elle ne le peut pas.
- **Mots-clés d’extension** : quand le réglage est actif, ce que vous tapez après le mot-clé d’une extension n’est plus envoyé au moteur de recherche pour les suggestions.
- **Avertissement du proxy d’extension** : il précise que les onglets privés, les fenêtres privées et les conteneurs concernés sont ceux du profil, et que l’adresse gardée est l’adresse IP.
- **Couper le son d’un favori** : « Couper le son », dans le menu d’une tuile de favori, agit désormais quand le favori a une page ouverte, et devient « Réactiver le son » une fois le son coupé.
- **Bibliothèque de fichiers en fenêtre étroite** : les noms de fichiers s’affichent en entier, la taille passe dessous et la note de bas de liste est courte.
- **Recherche dans la page** : le rectangle bleu qui restait autour du champ de recherche, dans la pastille arrondie, a disparu. Une règle générale de focus clavier le dessinait sur le champ lui-même ; seule la pastille montre désormais le focus, et le mode contraste forcé garde son contour.
- **Guide de premier lancement** : le guide, l’accueil ou les nouveautés pouvaient parfois ne jamais s’ouvrir au lancement.
- **Contraste élevé** : le favori actif, la ligne courante de la vue scindée, le profil courant, la carte sélectionnée et les anneaux de focus restent visibles.
- **Comptes et erreurs dans votre langue** : le journal du moteur et les onglets visibles disent « 1 ligne » et « 1 onglet » au lieu de « 1 lignes », et le refus d’une extension qui demande l’historique quand cet interrupteur est coupé s’écrit dans la langue de l’interface.
- **Info-bulles des boutons-icônes** : hors des Réglages et des barres, l’info-bulle d’un bouton-icône dit maintenant ce que lit un lecteur d’écran, suivi au plus de son raccourci : la note à supprimer, l’onglet à archiver ou à fermer, l’espace à déplacer, la couleur d’un thème et son code.
- **Info-bulles de la barre d’outils et de la mini-fenêtre** : Précédent, Suivant, Actualiser, Annoter la page, Contraste de la page, Traduction de la page, les points des espaces, la copie de l’adresse et le repli de la liste des espaces montrent maintenant le nom que dit un lecteur d’écran, puis le raccourci.
- **Paquet pour Mac Intel** : l’application pour Mac Intel n’embarque plus un composant destiné aux Mac Apple silicon.
- **Synchronisation sur iPhone et iPad** : quand elle change le profil d’un espace, ses onglets ouverts se rechargent avec les cookies du nouveau profil, et non plus avec ceux de l’ancien.
- **Quitter un site** : en anglais, le bouton qui quitte une page demandant confirmation affiche « Leave » au lieu de « Quit ».
- **Demande « Réseau local » sur Mac** : macOS affiche maintenant la phrase en français, en anglais ou en espagnol, selon la langue du Mac, au lieu du seul français.
- **Mini-fenêtre** : trois textes qui l’appelaient « petite fenêtre » emploient maintenant son nom.
- **Aperçu mobile sur une page zoomée** : la mention et le bouton qui quitte l’aperçu restent à côté du téléphone au lieu de passer dessous.
- **Windows et Linux, les bons mots** : sous Windows, le menu d’un téléchargement parle de la corbeille sous son nom (en anglais, « Move to Recycle Bin »). Sous Windows et Linux, le message de synchronisation ne parle plus de trousseau.
- **Aperçu mobile en vue scindée** : chaque volet en aperçu montre désormais sa mention et le bouton qui quitte l’aperçu, quand il reste de la place à côté du téléphone.
- **Popups** : l’aide de « Sites qui ne répondent plus » retrouve sa marge, la confirmation et le renommage d’une retouche dans le panneau du site sont mis en forme, et les deux boutons de la palette de partage passent à la ligne au lieu de déborder de ses 280 px.
- **Mots-clés d’extension en onglet privé** : avec un onglet privé à l’écran, ↩ n’envoie plus à l’extension le texte tapé après un mot-clé, et la barre de commandes n’y propose plus cette ligne.
- **Navigation privée** : une adresse d’une fenêtre ou d’un onglet privé ne s’ouvre plus en mini-fenêtre normale.
- **Bandeau du proxy** : la ligne « Proxy : … Arrêter » au-dessus du bouton d'espace est centrée dans sa rangée et alignée sur les marges du pied de la barre latérale ; « Arrêter » et le bouton de réduction gardent une cible de 24 px.
- **Accessibilité de la nouvelle interface** : avec « Augmenter le contraste », les lignes et le texte le plus discret des nouveaux composants prennent les valeurs renforcées et l'anneau de focus s'épaissit ; avec « Réduire les animations », les menus, feuilles et messages apparaissent en fondu sans bouger.
- **Contraste élevé** : les menus, feuilles, dialogues, interrupteurs et états choisis gardent un bord ou une marque.
- **Fenêtre en verre** : activer « Réduire la transparence » ou « Augmenter le contraste » dans les réglages d'accessibilité de Lucium rend la fenêtre opaque, quels que soient le matériau et l'opacité choisis.
- **Grandes tailles d'interface** : l'en-tête et le pied des feuilles, des dialogues et des popovers passent à la ligne au lieu d'être coupés.
- **Lecteurs d'écran** : le bouton qui arrête la capture du son d'un onglet par une extension a désormais le même nom et la même info-bulle, et dit qui capture dans sa description.
- **Champs de recherche des panneaux** : le second rectangle bleu autour du texte dans le champ de recherche arrondi (À lire plus tard, Cookies, Raccourcis, Fonctions) a disparu. Seul le champ arrondi montre désormais le focus, et son contour reste en contraste forcé.
- **Champs des Réglages plus lisibles** : les champs de texte des Réglages ont le fond blanc des autres champs, où leur contour se voit mieux en clair.
- **Aperçu en direct des Réglages** : la fenêtre de la carte suit désormais la taille de l’interface, la bordure, l’opacité et le contour de la fenêtre, ainsi que la carte de la barre de commandes (taille, forme, largeur en pourcentage), et plus seulement la barre latérale, la barre d’outils et le thème.
- **Feuilles ouvertes depuis les Réglages** : la feuille « Phrase du verrou » et les boîtes de confirmation sont désormais dessinées au-dessus de la page : les lignes des Réglages ne transparaissent plus à travers, et la page derrière est atténuée.
- **Taille de la fenêtre des Réglages** : sur un grand écran, la fenêtre des Réglages n’est plus agrandie par « Automatique » dans « Taille des fenêtres et des panneaux » ; elle reste à 100 % sauf si vous choisissez une taille pour l’écran.
- **Feuilles et dialogues centrés sur la page** : les confirmations, les feuilles et les questions se placent au milieu de la zone de page, et non de toute la fenêtre, que la barre latérale soit ouverte, fermée ou à droite.
- **Panneau du bouclier et Réglages** : les tuiles du panneau ont toutes la même hauteur (« Rechercher dans la page » n’agrandit plus sa rangée), et le curseur de largeur de la barre de commandes affiche « Auto » pour que la ligne ne bouge plus.
- **Barre latérale sur une image ou une vidéo** : l’image se voit nette, comme avant la refonte. Plus de voile automatique, de flou ni d’estompe sombre par-dessus ; un voile réglé par vous dans le panneau Fond est gardé. Les boutons d’une vidéo n’ont plus de flou non plus.
- **Contraste élevé dans la barre latérale** : sous le pointeur, le nom d’un favori et le nombre de liens d’un dossier restent lisibles à 4,5:1 sur toutes les couleurs d’espace, « Sable » et « Rose » en sombre compris.
- **Menus de la barre latérale au clavier** : le menu d’« Aujourd’hui », de « Nouvel onglet » et des boutons du bas de la barre latérale s’ouvre aussi avec la touche Menu et Maj+F10, comme le clic droit.
- **Dossier ouvert dans la barre latérale** : un dossier ouvert n’est plus enfermé dans un panneau gris ; ses onglets reviennent sur le fond de la barre, décalés de 16 px, comme avant.
- **Infos du site sur petit écran** : le panneau ne sort plus par le bas de la fenêtre ; sa liste défile et son pied reste visible.
- **« Space » en anglais** : dans l’interface anglaise, les espaces de Lucium prennent partout une majuscule.
- **Barre de la vue scindée** : la barre de commandes ouverte pour le second volet d’une vue scindée est maintenant centrée comme les autres, au lieu d’être collée au bord droit de la fenêtre.
- **Vue scindée et mini-fenêtre, contrastes** : le texte de la proportion choisie reste lisible, le contour du focus de la mini-fenêtre prend l’accent de l’espace, « Ouvrir dans la fenêtre » fonce au survol.
- **Vue scindée avec un onglet épinglé ou d’un autre espace** : le choisir dans la liste du volet de droite ouvre désormais une copie de sa page dans l’espace courant, à côté de la page affichée, et laisse l’original en place. Une page qui ne peut pas être scindée le dit maintenant.
- **Sous-menus des menus** : « Vue scindée avec… », « Déplacer vers l’espace », « Déplacer vers la fenêtre » et les autres s’ouvrent à côté de leur ligne, à gauche si la place manque, et non plus sous le menu.
- **Barre d’outils, champ d’adresse** : le champ occupe toute la rangée entre les boutons de gauche et ceux de droite, avec une marge de chaque côté ; il ne peut plus recouvrir un bouton.
- **Couleur de la barre d’adresse** : la barre garde la couleur de votre thème Lucium et ne passe plus du blanc au noir selon la page visitée (sa couleur de thème déclarée). Elle reste la même en thème clair, sombre ou forcé, et le texte reste lisible.
- **Raccourcis dans les infobulles de la barre d’outils sous Windows et Linux** : les infobulles disent maintenant le raccourci de leur commande, en toutes lettres après le texte (« Actualiser la page (Ctrl+R) »), comme sur macOS avec les touches. Rien ne change sur macOS.
- **Fenêtre translucide** : la fenêtre est dessinée opaque quand macOS a « Réduire la transparence » ou « Augmenter le contraste » activé, quel que soit le réglage de l’application.
- **Notifications sous Windows** : Lucium dit désormais à Windows quelle application il est, avec l’identifiant de ses raccourcis installés, pour que ses notifications lui soient rattachées.
- **Réglages, « Pour commencer » et Téléchargements** : les deux pages disent de nouveau pour quel profil sont leurs réglages.
- **Lecteur média après la fermeture d’un autre** : le lecteur qui glisse sous le pointeur se déplie au premier mouvement, et son bouton de volume redevient accessible.
- **Contenu des paquets Mac et Windows** : ils ne portent de nouveau que l’application. Une build d’essai de cette version, jamais publiée, emballait aussi les sources, les documents et les tests du projet.

### Sécurité

- **Espaces verrouillés** : les onglets d’un espace verrouillé n’indiquent plus les adresses bloquées ni leur nombre.
- **Fichiers de bureau à distance et archives Python** : les téléchargements `.rdp`, `.pyz` et `.pyzw` sont désormais traités comme des fichiers exécutables, donc jamais ouverts par une application mémorisée ni sans être d’abord enregistrés.
- **Fonds d’espace** : une image n’est acceptée que si son contenu correspond à son type. Un fichier renommé avec la mauvaise extension (un PNG nommé `.jpg`, par exemple) est maintenant refusé.
- **Téléchargements sous Windows** : le moteur marquait déjà un fichier téléchargé comme venu d’Internet ; Lucium remplace maintenant cette marque par une version sans adresse complète (au plus le nom du site, aucune depuis une fenêtre privée), et la pose dès que le téléchargement est en cours.

### Limites connues

- **Fuseau et langue génériques** : un service worker sans page de son site lit vos vraies valeurs ; quand la page qui les tenait part, son processus les relit un court instant ; une extension qui débogue la page les retire à ses cadres. Mesuré sur macOS seulement.

## [1.1.20] - 2026-12-12

Copiez une adresse depuis la barre de commandes, glissez un téléchargement ou une capture hors de Lucium, et gardez sous vos sites en développement leur adresse complète et quatre outils. Les extensions proposent leurs suggestions dans la barre de commandes, et l’import reprend aussi les espaces d’un navigateur basé sur Gecko. Nouveau aussi : le copier-coller et le clic droit rendus à un site, un site rendu muet pour de bon, une copie hors ligne dans « Lire plus tard », un aperçu mobile, une bibliothèque de fichiers et une page ouverte dans un autre navigateur.

Les Mac Intel (x64) restent en bêta, jamais essayée sur un Mac Intel ; Netflix et Touch ID n’y sont pas vérifiés.

Windows et Linux restent une bêta non signée, sans mise à jour automatique stable : téléchargez la nouvelle version à la main. Les nouveautés de cette version n’y ont pas été essayées sur une vraie machine. Si vous venez de la 1.1.16, ce que les sections 1.1.17 à 1.1.19 ci-dessous disent de votre système est nouveau pour vous aussi.

Windows et Linux n’ont ni Touch ID ni le trousseau de macOS (le coffre, coordonnées comprises, s’ouvre avec sa phrase secrète seulement), ni la traduction du système, ni l’app Raccourcis et AppleScript, ni deux des sources d’import du Mac (dont le navigateur livré avec macOS), ni l’icône du Dock ou l’effet de verre, ni le menu de partage du système, et la vidéo protégée (Netflix) n’y est pas attendue.

### Ajouts

- **Copier une adresse depuis la barre de commandes** : sur une ligne qui mène à une page (onglet ouvert, historique, signet, lire plus tard, archive), ⇧⌘C copie son adresse, et la colonne d’aperçu le propose en bouton.
- **Ouvrir une copie ici** : sur un onglet ouvert, ⌘↩ et un bouton de la colonne d’aperçu ouvrent son adresse dans un nouvel onglet de l’espace courant, sans aller à l’onglet.
- **Glisser un téléchargement ou une capture hors de Lucium** : un téléchargement terminé, ou la vignette d’une capture en cours d’annotation, se glisse sur une page, dans un dossier ou un courriel.
- **Suggestions d’un mot-clé d’extension** : après son mot-clé et un espace, la barre de commandes liste ce que l’extension propose pour votre texte. Quand le réglage est actif (désactivé par défaut), l’extension reçoit ce texte pendant la frappe, et plus seulement à Entrée, jamais depuis une fenêtre privée ni sur un onglet privé.
- **Import des espaces d’un navigateur basé sur Gecko** : pour celui qui garde des espaces et des essentiels, ses espaces, essentiels (en favoris), onglets épinglés et dossiers arrivent avec les signets et l’historique, avec un compte rendu, et rien n’est écrit dans son profil.
- **Bande des sites locaux** : sous un site en développement (localhost, 127.0.0.1, ::1, .local, .test, ou un site en mode développeur), son adresse complète avec le port et quatre boutons : outils de développement, recharger sans cache, effacer les données du site, copier l’adresse. Elle se coupe dans Réglages › Onglets et fenêtres.
- **Aperçu mobile** : Affichage › Aperçu mobile montre la page d’un onglet à la largeur d’un téléphone (390 × 844), sans toucher aux autres onglets ; la même entrée, ou la barre de commandes, la remet en grand.
- **Bibliothèque de fichiers** : les téléchargements, les captures et les exports dans une seule liste, à ouvrir ou à afficher dans leur dossier (menu Archive, barre de commande, panneau des téléchargements). Les fenêtres privées n’y ont pas accès.
- **Copier, coller et clic droit par site** : sur un site qui les bloque, la ligne « Copier, coller et clic droit » d’Infos et réglages du site les rétablit ; coupée par défaut, mémorisée pour ce site seul.
- **Un navigateur de plus à l’import** : sous macOS, un navigateur basé sur Chromium qui range ses profils un dossier plus bas que les autres est maintenant trouvé tout seul, sous le nom de son application, avec ses signets et son historique.
- **Couper le son d’un site pour de bon** : « Couper le son de ce site », au menu d’un onglet ou dans Infos et réglages du site, rend muets ses onglets ouverts et les suivants, jusqu’à ce que vous reveniez dessus là ou dans les Réglages. La navigation privée ne suit pas cette liste.
- **Ouvrir dans un autre navigateur** : depuis le menu Fichier ou le menu d’un onglet, l’adresse de la page part vers un autre navigateur installé sur votre ordinateur, pour un site qui refuse Lucium ; depuis un onglet privé, une confirmation est demandée.
- **Copie hors ligne dans « Lire plus tard »** : en option, le texte de l’article reste sur votre ordinateur, lisible sans réseau. Rien en privé ni en espace verrouillé.

### Changements

- **Fenêtre des nouveautés** : redessinée, avec le résumé de la version et un onglet par rubrique (ajouts, corrections, sécurité…) qui liste tous ses changements.

### Corrections

- **Copie du profil avant une mise à jour** : les pages indexées juste avant la mise à jour sont désormais dans la copie.
- **Règles d’extension sur le contenu d’une page** : un bouton qu’une extension montre seulement là où la page contient un élément donné (`declarativeContent` avec `css`) n’est plus actif que sur ces pages, et suit la page quand elle change. L’extension n’apprend rien de la page. Les éléments placés dans des cadres ne sont pas regardés.
- **Guide de premier lancement sur une machine lente** : le guide, ou les nouveautés d’une mise à jour, ne sont plus perdus quand l’interface met plus de temps que d’habitude à être prête.

## [1.1.19] - 2026-12-11

Le partage d’écran demande désormais une autorisation plus stricte : mettez à jour. Et des extensions qui marchent mieux : AdBlock et Adblock Plus démarrent, une extension VPN peut piloter le proxy d’un profil si vous l’autorisez, et une mini-fenêtre d’appel garde votre visio au premier plan.

Les Mac Intel (x64) restent en bêta, jamais essayée sur un Mac Intel ; Netflix et Touch ID n’y sont pas vérifiés.

Windows et Linux restent une bêta non signée, sans mise à jour automatique stable : téléchargez la nouvelle version à la main. Les nouveautés de cette version n’y ont pas été essayées sur une vraie machine. Si vous venez de la 1.1.16, ce que les sections 1.1.17 et 1.1.18 ci-dessous disent de votre système est nouveau pour vous aussi.

Windows et Linux n’ont ni Touch ID ni le trousseau de macOS (le coffre, coordonnées comprises, s’ouvre avec sa phrase secrète seulement), ni la traduction du système, ni l’app Raccourcis et AppleScript, ni deux des sources d’import du Mac (dont le navigateur livré avec macOS), ni l’icône du Dock ou l’effet de verre, ni le menu de partage du système, et la vidéo protégée (Netflix) n’y est pas attendue.

### Ajouts

- **Mini-fenêtre d’appel** : Fichier › Mini-fenêtre d’appel, ou le menu de l’onglet, met la page entière d’une visio (participants et boutons du site) dans une petite fenêtre au premier plan ; la fermer ne raccroche pas. Pas en fenêtre privée.
- **Extensions** : une extension peut demander une copie complète d’une page (`pageCapture`) ou couper et rétablir JavaScript sur un site (`contentSettings`). Lucium vous pose la question à chaque fois.
- **Règles d’une extension qui montrent son bouton** : une extension peut maintenant n’activer son bouton que sur les pages qu’elle nomme (`declarativeContent`).
- **Extensions VPN** : vous pouvez laisser une extension piloter le proxy d’un profil, à l’installation (case cochée) ou sur sa carte (Autoriser). Les fenêtres privées et les conteneurs de ce profil y passent aussi, pas les autres profils, et la barre latérale le dit tant qu’un proxy est actif.
- **Extensions** : la liste des polices, la recherche sur le web, la lecture à voix haute avec les voix de votre ordinateur, la partition de cookies d'une page et la liste « Lire plus tard » répondent désormais à une extension qui déclare la permission correspondante.
- **Nouvel onglet** : une extension peut afficher sa page sur un nouvel onglet, une fois que vous l'avez autorisée dans ses détails.
- **Scripts utilisateur** : une extension comme Tampermonkey peut exécuter vos scripts si vous activez « Autoriser les scripts utilisateur » dans ses détails ; l’interrupteur est éteint par défaut, et rien ne s’exécute en navigation privée.
- **Bandeau du proxy** : réduisez-le en une icône en bas de la barre latérale, le proxy restant actif. Une erreur du proxy le rouvre.

### Changements

- **Image dans l’image et visios** : un onglet qui a reçu la caméra, le micro ou l’écran ne fait plus flotter de vidéo tout seul quand vous le quittez, et « Image dans l’image » ouvre pour lui la mini-fenêtre d’appel.

### Corrections

- **AdBlock et Adblock Plus** : les deux extensions démarrent.
- **Extensions et identifiants** : une extension à qui vous avez accordé de répondre aux demandes d'identifiants (gestionnaire de mots de passe, VPN) le fait maintenant quand une page ou un proxy les demande.
- **Historique et favoris suivis par les extensions** : elles sont maintenant averties des visites, des suppressions et des changements.
- **Extensions anciennes (Manifest V2)** : elles apprennent leur installation, reçoivent leurs événements et le résultat des scripts qu’elles lancent.
- **Panneau latéral d’une extension** : elle peut maintenant le fermer et savoir de quel côté il est.
- **Groupes d’onglets** : un groupe créé annonce aussi son titre et sa couleur aux extensions.
- **Réponses données aux extensions** : dupliquer un onglet fonctionne, et les notifications, le bouton de la barre et les cadres d’une page répondent avec la vraie valeur au lieu d’une valeur vide ou inventée.
- **Désactiver une autre extension** : une extension qui le demande s’entend maintenant répondre non, au lieu de paraître réussir.
- **Ordre des onglets vu par les extensions** : c’est maintenant celui de la barre latérale, et les extensions sont averties quand un onglet bouge.
- **Boutons désactivés par leur extension** : ils sont grisés et un clic ne fait rien.
- **Connexion demandée dans la fenêtre ou une page d’une extension** : les identifiants que donne l’extension sont maintenant envoyés au serveur.
- **Précédent et suivant demandés par une extension** : ils disent maintenant quand il n’y a pas de page où aller.
- **1Password et Grammarly** : ces extensions démarrent sans erreur quand aucune page n’est encore ouverte.
- **Extensions VPN** : deux connexions demandées au même instant ne laissent plus une page attendre jusqu’à ce que Lucium vous interroge.
- **Extensions VPN** : Surfshark ne s’arrête plus sur « Something went wrong » quand vous appuyez sur Connexion.
- **Extensions** : elles sont maintenant prévenues quand l’onglet affiché change, quand le zoom change, quand une fenêtre est déplacée ou redimensionnée, quand vous quittez Lucium puis y revenez, quand une page ne se charge pas et quand seule la partie après `#` d’une adresse change.
- **Espace d’une mini-fenêtre** : ouverte depuis un favori ou une page d’erreur d’une autre fenêtre, elle prend désormais l’espace de cette fenêtre ; fermée après un changement d’espace, sa page est archivée dans l’espace pour lequel elle a été ouverte.
- **Recherche dans le contenu des pages** : une page indexée pendant que Lucium se ferme est désormais enregistrée, même quand le système force la fermeture (macOS et Linux).
- **Recherche dans le contenu des pages** : l’enregistrement de l’index ne fige plus Lucium un instant pendant la navigation.
- **Proxy HTTPS** : s’y connecter n’annonce plus à tort une connexion non chiffrée.
- **Extensions VPN** : au lancement, la connexion attend l’extension, et la page d’erreur du proxy la nomme.
- **Chrome Web Store** : le bouton dit « Ajouter à Lucium », et les scripts de page sont complets dès l’installation.
- **Onglet rouvert** : au lancement il attend les extensions, il ne reste plus blanc ni sans scripts utilisateur.
- **Onglet rouvert sous une extension VPN** : un onglet remis en place attend le proxy de sa session, sa première requête ne part donc plus par votre propre adresse.
- **Windows** : éteindre, redémarrer ou fermer la session avec Lucium ouvert enregistre désormais ce qui était encore en mémoire (espaces et onglets, historique, recherche dans le contenu des pages).
- **Fenêtres vues par les extensions** : la liste des fenêtres qu’une extension lit donne maintenant l’adresse et le titre des onglets ouverts depuis, au lieu de valeurs vides.
- **Fermer un onglet depuis une extension** : une extension peut maintenant fermer un onglet dont la page a été mise en veille ; il ne reste plus dans la barre latérale.

### Sécurité

- **Accords des extensions** : restaurer un fichier d’état ne peut plus autoriser une extension (scripts utilisateur, nouvel onglet, capture du son, proxy), et désinstaller une extension retire l’accord de piloter le proxy sans que les pages repassent en direct.
- **Pendant qu’un VPN en extension est connecté**, la détection des moteurs de recherche est suspendue, et le paquet d’une extension installée dans ce profil est téléchargé par le proxy.
- **Panneaux latéraux** : une extension ne peut ouvrir son panneau que juste après un clic ou une touche de votre part.
- **Aucun retour silencieux** : si le proxy est injoignable ou que l’extension s’arrête, les pages échouent au lieu d’utiliser votre adresse, jusqu’à ce que vous l’arrêtiez.
- **Privé par profil** : chaque profil a sa session privée ; avec un VPN, un conteneur peut avoir ses cookies par profil.
- **Code dans les pages** : un script utilisateur peut lire et modifier tout ce que vous voyez et saisissez sur les sites auxquels l’extension a accès, mots de passe compris ; n’autorisez que des scripts de confiance.
- **Fenêtres des extensions au verrouillage** : la fenêtre d’un bouton d’extension et la fenêtre de connexion qu’une extension ouvre se ferment désormais quand Lucium ou leur espace se verrouille, et aucune ne s’ouvre sous le verrou.
- **Annotation d’un espace verrouillé** : elle s’arrête, avec sa barre, quand l’espace montré par sa fenêtre se verrouille.
- **Mini-fenêtre d’un espace verrouillé** : elle se ferme désormais quand son espace se verrouille, et aucune ne s’ouvre pour un espace verrouillé ; un lien envoyé par une autre application va alors dans un onglet de cet espace.
- **Effacer un profil** vide aussi ses sessions de conteneur.
- **Restaurer un fichier** ne réactive plus une extension désactivée sur cet ordinateur.
- **Partage d’écran** : il demande désormais une autorisation plus stricte. Mettez à jour.

### Limites connues

- **Capture de l’écran** : aucune extension ne reçoit d’image de votre écran (`desktopCapture`). Les enregistreurs d’écran en extension ne fonctionnent pas.
- **Cadres** : les scripts utilisateur ne s’exécutent que dans le cadre principal d’une page, pas dans les cadres qu’elle contient.

## [1.1.18] - 2026-12-08

Vos coordonnées remplies à la demande, un mode privé dans la barre de commandes, des repères et un carnet dans Découvrir Lucium, et des corrections, dont beaucoup pour Windows et Linux.

Pour le Mac, cette version apporte aussi deux choses que les versions Mac 1.1.17 n’avaient pas : l’avis du raccourci de mini-fenêtre pris ailleurs, et la liste, dans une copie du profil, des fichiers que le système a refusé de lire.

Les Mac Intel (x64) restent en bêta, jamais essayée sur un Mac Intel ; Netflix et Touch ID n’y sont pas vérifiés.

Au 8 décembre 2026, la bêta Windows et Linux 1.1.17 n’avait pas été proposée au téléchargement ni à la mise à jour : si vous venez de la 1.1.16, ce que la section 1.1.17 ci-dessous dit de votre système est nouveau pour vous aussi.

Windows et Linux restent une bêta non signée. Ils n’ont ni Touch ID ni le trousseau de macOS (le coffre, coordonnées comprises, s’ouvre avec sa phrase secrète seulement), ni la traduction du système, ni l’app Raccourcis et AppleScript, ni deux des sources d’import du Mac (dont le navigateur livré avec macOS), ni l’icône du Dock ou l’effet de verre, ni le menu de partage du système, et la vidéo protégée (Netflix) n’y est pas attendue. Ce que cette version ajoute n’a pas été essayé sur une vraie machine Windows ou Linux.

### Ajouts

- **Remplir vos coordonnées** : éteint par défaut (Réglages › Vie privée et sécurité › Mots de passe) ; gestionnaire requis. Une fiche (nom, adresse, téléphone, courriel) chiffrée dans son coffre, écrite au clic droit dans les champs visibles et déclarés, après accord. Effaçable. Une ancienne version qui réécrit le coffre la perd.
- **Mode privé dans la barre de commandes** (macOS, Windows, Linux) : un bouton « Privé » ouvre ce que vous tapez dans un onglet privé, et ⇧⌘↵ (Ctrl+Maj+Entrée) la ligne choisie. Activé, rien n’est enregistré ni envoyé aux suggestions. Absent d’une fenêtre privée, d’une mini-fenêtre, de la vue scindée, ou si les onglets privés sont interdits.
- **Repères et carnet de découverte** (désactivés par défaut) : dans Découvrir Lucium, les cartes peuvent dire « Essayée » ou « Connue », deux filtres les trient, et un carnet de 30 fiches en six familles se remplit au fil de l’eau, avec un titre par famille. Seule la liste de ces cartes est gardée, sur cet ordinateur, sans date.

### Changements

- **Première recherche dans le contenu des pages plus rapide** : avec « Rechercher dans le contenu des pages », la première recherche après un lancement fige beaucoup moins Lucium quand l’index est gros. Les résultats sont les mêmes.

### Corrections

- **Raccourci d’annotation pris ailleurs** : quand le système refuse ⌥⌘M (Ctrl+Alt+M sous Windows et Linux) pour toute application, Réglages › Clavier et souris le dit maintenant au lieu d’annoncer qu’il annote la page. Le réglage reste activé.
- **Touches affichées par les menus du clic droit** (Windows et Linux en bêta) : les menus d’un onglet et de la barre latérale montrent les raccourcis de votre système, et non plus une touche de macOS qui n’y faisait rien, ou autre chose. Non essayé sur machine réelle.
- **Import refusé par le système** (bêta Windows et Linux) : la feuille ne parle plus de macOS et ne propose plus les Réglages Système ; elle dit que l’accès au dossier est refusé et propose de choisir le fichier.
- **Noms des navigateurs à l’import** (bêta Windows) : la feuille montre désormais chaque navigateur sous le nom que son programme se donne, au lieu d’un libellé générique. Non essayé sur une vraie machine.
- **Extensions qui complètent `browser`** : une extension comme Wanteeed ne s’arrête plus au démarrage sur « Cannot read properties of undefined (reading 'onClicked') ». Ce qu’elle ajoute à `browser` est désormais gardé.
- **Barre d’annotation sous Windows et Linux** (bêta) : elle nomme les touches de votre système, Ctrl+Alt+Retour arrière efface désormais la page (avec Maj, toutes les pages), et l’astuce du premier usage a plus de place.
- **Versions d’essai et dérivés à l’import** (Windows, Linux en bêta) : les versions bêta, nightly, dev et canary des navigateurs, et plusieurs dérivés, sont proposés quand leur profil est trouvé ; sous Linux, sous leur propre nom quand leur entrée de menu est trouvée. Non essayé sur une vraie machine.
- **Message d’import en petite fenêtre** : la raison d’un import refusé n’est plus cachée sous les boutons.
- **Onglet privé en apparence claire** : le titre d’un onglet privé d’une fenêtre normale, surtout l’onglet actif, est de nouveau lisible.
- **Recherche des Réglages** : la rangée du raccourci de la mini-fenêtre ne s’écrit plus un mot par ligne par-dessus son lien.
- **Saisie dans une page lente à répondre** : Lucium ne recharge plus de lui-même une page qui n’a pas dit si une saisie y est en cours (« Actualiser tous les onglets » et actualisation automatique). L’onglet reste tel quel, et la notification d’« Actualiser tous les onglets » le compte.

## [1.1.17] - 2026-12-07

Une interface en espagnol, une copie de votre profil avant une mise à jour, la navigation privée depuis la barre latérale, un export CSV de l’historique, un redémarrage sans extensions et une première bêta pour les Mac Intel.

Les versions Mac sont construites depuis l’étiquette `v1.1.17`. La bêta Windows et Linux du même numéro est construite ensuite, depuis l’étiquette `winlinux-1.1.17` : elle contient en plus ce qu’ajoutent les lignes marquées Windows ou Linux, et deux choses que les versions Mac 1.1.17 n’ont pas : l’avis du raccourci de mini-fenêtre pris ailleurs, et la liste, dans une copie du profil, des fichiers que le système a refusé de lire.

### Ajouts

- **Ouvrir des fichiers avec Lucium** (Windows, Linux en bêta) : « Ouvrir avec » le propose pour HTML, PDF et images. Le .deb Linux déclare aussi les adresses lucium:// (refusées tant que le réglage est éteint). L’AppImage n’enregistre rien seule.
- **« Ouvrir avec… » sous Windows et Linux** (non essayé sur machine réelle) : un téléchargement s’ouvre avec un .exe ou une application .desktop installée. Refusés : fichiers exécutables, cmd, PowerShell et autres interpréteurs, .exe téléchargés, entrées liées, gio absent.
- **Pastille des pages non lues** (Windows, Linux) : le réglage y agit maintenant : un point sur le bouton de la barre des tâches sous Windows, le nombre sur les docks Linux compatibles Unity.
- **Dessin sans la carte graphique** (Windows, Linux) : Lucium le dit là aussi, une fois par lancement, avec « Relancer Lucium » — jamais de lui-même.
- **Copie du profil avant une mise à jour** (sauf .deb) : avant que Lucium installe une mise à jour, il garde ici une copie datée de vos données (deux gardées, sans caches, 2 Go au plus). Prise app ouverte : cookies et stockages de sites peut-être incomplets ; fichiers refusés listés. Voir Réglages › À propos.
- **Navigation privée en un clic** : le menu du « + » de la barre latérale propose « Nouvelle fenêtre privée » (⇧⌘N) et « Nouvel onglet privé ». Absents d’une fenêtre privée ; l’onglet suit « Autoriser les onglets privés ». Rien n’est enregistré.
- **Interface en espagnol** : Réglages › Pour commencer › Langue propose maintenant Español (espagnol neutre, « tú »), et « Automatique » le choisit quand le Mac est en espagnol. Le catalogue a été écrit et relu par des agents, pas encore par un locuteur natif : les corrections de formulation sont bienvenues (voir docs/community/translations.md).
- **Export de l’historique** : Fichier › Exporter l’historique… écrit les pages visitées du profil de la fenêtre (titre, adresse, nombre de visites, dernière visite) dans un fichier CSV choisi, en clair. Absent en navigation privée ; les pages vues seulement dans un espace verrouillé sont laissées.
- **Redémarrage sans extensions** : Aide › Dépannage › Redémarrer sans extensions ouvre Lucium pour une session sans charger d’extension, pour savoir si l’une d’elles pose problème. Vos extensions et leurs réglages restent intacts.
- **Mac Intel, bêta** (x64) : une première version séparée pour les Mac Intel. Elle n’a pas été essayée sur un vrai Mac Intel, et la vidéo protégée (Netflix) n’y est pas vérifiée.

### Changements

- **Écarts entre systèmes** : la version Mac sort d’abord, Windows et Linux suivent sous le même numéro. Mac Intel : bêta, Netflix et Touch ID non vérifiés. Windows et Linux : bêta non signée, sans Touch ID, vidéo protégée non attendue.
- **Bouton lune retiré** : le bouton ajouté en 1.1.16 à côté de l’anneau mémoire de la barre latérale disparaît ; le panneau ouvert par l’anneau propose la même action.
- **Contraste élevé et cibles de clic** : en couleurs forcées, les principales surfaces ont maintenant un contour et les éléments choisis une marque ; plusieurs petites commandes font au moins 24 × 24 pixels.

### Corrections

- **Vidéo de la barre latérale restée en pause** : une vidéo de fond mise en pause à cause de la charge repart après deux minutes sous le seuil haut, même quand de nombreux onglets occupent le navigateur.
- **Barres qui ne suivaient plus la page** : avec « Bloquer les bannières de cookies » et des listes pas prêtes, les en-têtes collants et la barre de la visionneuse JSON partaient avec le défilement, et le clavier ne défilait plus sur certaines pages anciennes. Seule une page à bannière connue est désormais débloquée.
- **Avertissement de l’export de l’historique** : sous Windows et Linux, Lucium dit maintenant, avant de demander où enregistrer, que le fichier CSV contient titres et adresses des pages en clair, sans chiffrement, et laisse annuler. macOS le disait déjà.
- **Les modèles de traduction se téléchargent de nouveau** : le catalogue public des modèles de traduction a renommé les champs qui désignent les langues, et Lucium répondait n’avoir de modèle pour aucune paire. Il lit désormais les nouveaux noms.
- **Plus de réglages sans effet** (Windows, Linux) : verre, Dock, Touch ID, traduction système et icône ne sont plus proposés. « Touch ID à chaque remplissage » resté coché ne bloque plus : le coffre reste protégé par sa phrase.
- **Économie de batterie** (Windows) : la charge de la batterie est maintenant lue, le mode peut donc s’enclencher seul quand elle est faible.
- **Téléchargements** (Linux) : deux fichiers dont les noms ne diffèrent que par la casse ne reçoivent plus de « (1) » inutile.
- **AppImage Linux, redémarrage** : « Redémarrer sans extensions » fermait Lucium sans le rouvrir. Il redémarre maintenant, avec les mêmes options.
- **Noms des navigateurs à l’import** (Linux) : la feuille d’import et son compte rendu donnent à chaque navigateur le nom que lui donne le système (son fichier `.desktop`), au lieu d’un libellé générique comme « Navigateur basé sur Chromium (2) ». Sans ce fichier, le libellé reste.
- **Raccourci de la mini-fenêtre pris ailleurs** : quand une autre application détient les touches du raccourci global, Réglages › Clavier et souris le dit maintenant au lieu d’annoncer qu’il ouvre une mini-fenêtre. Le réglage reste activé.
- **Raccourcis sous Windows et Linux** : les mini-fenêtres et applications web répondent à Ctrl+O, Ctrl+R et aux autres touches Ctrl, outils de développement compris. Réglages › Raccourcis voit les conflits avec les défauts du système. Un raccourci d’onglet récent saisi avec Ctrl fonctionne.

## [1.1.16] - 2026-12-05

Correctif de sécurité : le moteur Chromium ferme CVE-2026-125350, une faille déjà exploitée. Aussi : notes liées à un site, vitesse de lecture, gestes en plus et de nombreuses corrections.

### Ajouts

- **Notes liées à un site, avec des captures** : une note peut être liée à un site, avec un avis à l’ouverture de ses pages (désactivable), et tenir jusqu’à cinq captures. Tout reste sur l’ordinateur, jamais en privé. Une version antérieure de Lucium met de côté le nouveau fichier des notes.
- **Notifications des pages** : un clic sur la notification d’une page amène maintenant son onglet devant (jamais pour un onglet privé ou verrouillé).
- **Pastille du Dock** : sur macOS, éteinte par défaut, le nombre de pages non lues sur l’icône de Lucium.
- **iPhone comme webcam** : sur macOS, Lucium déclare maintenant la caméra de continuité.
- **Vitesse de lecture** : le lecteur multimédia de la barre latérale règle la vitesse d’un onglet, de 0,5× à 2×.
- **Gestes de souris en plus** : chacune des six formes peut recevoir une autre action, dont fermer les autres onglets du jour, épingler l’onglet et rechercher dans la page ; la longueur minimale d’un trait se règle de 12 à 64 pixels.
- **Navigation au curseur** : un curseur dans le texte des pages, déplacé au clavier ; éteinte par défaut, activée par F7 ou dans les Réglages, sans redémarrage.
- **Libérer maintenant en un clic** : un bouton à côté de l’anneau mémoire de la barre latérale met en veille les onglets cachés au niveau Moyen et ouvre le panneau avec le résultat et « Annuler ».
- **Menu d’une sélection** : « Copier le lien vers la sélection » copie un lien qui ouvre la page sur le texte choisi ; « Traduire la sélection » le traduit sur cet ordinateur, dans une bulle, sans toucher à la page.
- **Enregistrer une page** : « Enregistrer la page sous… » peut écrire un seul fichier MHTML ; « Enregistrer en PDF avec l’adresse » a des réglages de marges et de fond.
- **Rendu sans la carte graphique** : sous macOS, Lucium dit quand le moteur a abandonné l’accélération graphique (il peut alors être lent), une fois par lancement, avec « Relancer Lucium » — jamais de lui-même. « État de Lucium » et son rapport montrent l’état.
- **Cinq nouvelles vidéos de Lucium** : taverne en pixel art, île flottante, route synthwave, chambre sous la pluie et voilier au couchant rejoignent le panneau Fond d’un espace, sous macOS et Linux.

### Changements

- **Logo et icônes** : le dessin du logo et les icônes qui en sont tirées sont désormais sous GPL-3.0-or-later ; le nom et le logo restent réservés, comme marques, aux builds officielles (`TRADEMARKS.fr.md`).
- **Windows, vidéos de fond** : la version Windows ne contient plus les vidéos de Lucium pour le fond d’un espace (elles ne sont sous aucune licence libre). Un espace réglé sur l’une d’elles montre sa couleur ; vos images et vidéos marchent comme avant. macOS et Linux ne changent pas.

### Corrections

- **Feuille d’autorisation d’une extension, « Autoriser »** : quand une extension installée demande une autorisation de plus, le bouton est maintenant grisé pendant la demi-seconde où un oui n’est pas pris, au lieu de paraître actif.
- **Fenêtre d’une extension partie sur le web** : quand la fenêtre de l’icône d’une extension se rendait elle-même à une adresse web, la page s’y affichait, sans barre d’adresse. La fenêtre reste désormais sur les pages de son extension ; après un clic, l’adresse web s’ouvre en onglet. La page cachée que Lucium garde pour une extension ne peut pas la quitter non plus.
- **Extensions bloquées au premier écran** : une extension qui redemandait des sites déjà accordés (certaines extensions VPN) essuyait un refus et sa fenêtre se fermait. Comme sur la plateforme des extensions, le chemin écrit dans une permission de site ne compte plus.
- **Extensions et capture d’onglet** : comme sur la plateforme des extensions, une extension ne peut capturer un onglet qu’avec `<all_urls>` ou après un clic (`activeTab`) ; un accès à tous les sites écrit autrement (`https://*/*`, `*://*/*`) ne suffit plus. Une extension qui a déjà tous les sites et demande `<all_urls>` fait maintenant apparaître la question.
- **Extensions, accès accordé auparavant** : Une autorisation `<all_urls>` accordée auparavant au titre d’un tel motif n’est plus tenue après la mise à jour ; la page de l’extension le signale.
- **Fenêtres ouvertes par une extension** : un lien ou un `window.open` dans la fenêtre de l’icône d’une extension (ou dans la page d’arrière-plan d’une extension ancienne) ouvrait une fenêtre nue, sans barre d’adresse. Un lien web, ou une page de cette extension, s’ouvre désormais en onglet après un clic ; le reste est refusé.
- **« Quitter » qui ne quittait pas** : sur une page qui demande confirmation, une réponse donnée avant que la page ait fini de refuser pouvait vous y laisser ; la navigation demandée part désormais une fois la page prête.
- **Liens ouverts par une fenêtre vide** : sur certaines boutiques, un clic sur un produit ouvrait un onglet vide aussitôt refermé, et rien d’autre. La page reçoit désormais la fenêtre qu’elle ouvre, et l’onglet reste jusqu’à ce que la page l’envoie à son adresse.
- **Autorisation demandée depuis la fenêtre d’une extension** : la feuille s’ouvrait sous cette fenêtre, qui cachait « Autoriser ». La fenêtre s’efface désormais le temps de répondre puis revient avec la réponse, et « Autoriser » ne compte pas pendant la première demi-seconde.
- **Windows et Linux, « Rechercher les mises à jour… » sans rien de publié** : au lieu de « La vérification a échoué : Réponse 404 », Lucium dit qu’aucune mise à jour n’est publiée pour cette installation et propose la page Télécharger.
- **Windows, données qui ne s’enregistraient pas** : quand un autre programme (un antivirus, par exemple) tenait un instant ouvert un fichier de Lucium, l’enregistrement échouait et c’était annoncé ; il attend désormais que le fichier soit libéré.
- **Réglages modifiés sur un profil neuf** : l’avis sur la taille des panneaux ne compte plus comme un réglage que vous avez changé, et « Rétablir les valeurs par défaut » ne le fait plus revenir.
- **« Annuler » sur l’alerte de mot de passe en http** : sur une page qui envoie ses champs par son script à la validation du formulaire, le mot de passe partait malgré « Annuler ». Un envoi refusé n’atteint plus ni le script de la page ni la proposition d’enregistrer le mot de passe. Les envois que la page fait sans valider le formulaire ne sont toujours pas vus.
- **Page blanche avant le Chrome Web Store ou YouTube** : avec « Bloquer les bannières de cookies », la page de consentement affichée d’abord était masquée et le site demandé restait inaccessible. Le formulaire s’affiche désormais et vous y répondez vous-même ; sous Windows, Linux et macOS.
- **Dépendances du `.deb` Linux** : sur un Ubuntu ou un Debian minimal, `apt` installait le paquet et Lucium ne démarrait pas (`libasound.so.2` absente). Le paquet déclare désormais les bibliothèques dont il a besoin.
- **Visionneuse JSON, sélection en « Brut »** : « Tout sélectionner » ne prend plus que le texte JSON, sans les libellés de la barre ni du pied, et le vide sous la barre a disparu.
- **Visionneuse JSON, « Brut »** : la barre reste en haut, au-dessus du texte ; sur une longue réponse, il n’est plus nécessaire de descendre jusqu’en bas pour revenir à « Formaté ».
- **Langue des feuilles après une mise à jour** : avec l’interface en anglais, « Nouveautés » (titre, texte et boutons) et d’autres feuilles, comme « Quitter ce site ? », pouvaient s’ouvrir en français tant qu’aucun autre panneau n’avait été ouvert.
- **Windows et Linux, téléchargements et partage** : le bouton qui montre un fichier téléchargé ne parle plus du « Finder » (libellé court dans la bulle de la mini-fenêtre, où « Téléchargé » n’est plus tronqué), et les entrées « Partager », qui ne fonctionnent que sur macOS, ne sont plus proposées.
- **Windows et Linux, textes qui parlaient du Mac** : les textes nommant le Mac, le Dock, le Finder, les Réglages Système, Touch ID ou la traduction système conviennent à votre système, les réglages propres à macOS le disent, et le bilan de sécurité n’y juge plus bon « Touch ID avant chaque remplissage ».
- **Fermer la fenêtre principale (Windows et Linux)** : « Quitter Lucium ? » est maintenant demandé si « Avertir avant de quitter » est actif, et toujours pendant un téléchargement, au lieu de quitter aussitôt avec toutes les fenêtres.

### Sécurité

- **Moteur Chromium mis à jour** : Electron 45.5.0 (Chromium 156.0.8078.109) corrige CVE-2026-125350, une faille déjà exploitée sur le web, avec d’autres correctifs de sécurité de Chromium. Les correctifs parus en amont après cette version n’y sont pas encore.

## [1.1.15] - 2026-12-04

Cette version ajoute un formateur et une visionneuse JSON (en option) et un nouveau sélecteur de partage d’écran, corrige les zones de dépôt de la vue scindée qui pouvaient ne pas s’ouvrir, et fait lire à l’alerte de mot de passe en http l’adresse où part le formulaire. Elle remplace la 1.1.14, restée sur le canal de test.

### Ajouts

- **Un sélecteur « Partager… » plus complet pour le partage d’écran** : une feuille remplace le menu (gardé sous Linux Wayland) : aperçus (écrans, premières fenêtres), recherche, flèches et Entrée, fenêtre de la réunion en dernier, dernier choix présélectionné. Fenêtres privées jamais proposées.
- **Formateur JSON** : une fonction en option (coupée par défaut) ajoute Fichier › Formateur JSON… et un bouton au panneau du site : validez, indentez ou compactez un JSON, puis copiez-le. Tout reste sur cet ordinateur, rien n’est gardé. Les nombres restent tels quels ; une erreur montre sa ligne et sa colonne.
- **Visionneuse JSON** : une fonction en option (coupée par défaut) affiche une page JSON (réponse d’une API, fichier `.json`) en arbre repliable, avec recherche et copie d’une valeur ou de son chemin. L’adresse ne change pas ; « Brut » redonne le texte.

### Corrections

- **Alerte de mot de passe en http** : son script manquait de la 1.1.6 à la 1.1.13 ; la 1.1.14 jugeait un formulaire envoyé par son bouton ou Entrée sur l’adresse de sa page : depuis une page https ou un fichier local, aucune question. Le script est livré et lit où part le formulaire.
- **Choix dans la barre de commande** : la ligne choisie avec les flèches reste surlignée quand les suggestions de recherche arrivent en retard ; Entrée n’ouvre plus la suggestion venue à sa place.
- **Glisser-déposer de la vue scindée** : les zones de dépôt s’ouvrent même quand la photo d’une page lourde tarde ; le voile attend 300 ms au plus, puis s’ouvre avec une carte unie, et un refus est journalisé avec sa raison.
- **Visionneuse JSON sur les pages d’API** : elle s’affiche sur les réponses `application/json`, qui restaient en texte brut avec la case « Impression élégante » de Chromium. La case est masquée en vue formatée et revient avec « Brut ».

## [1.1.14] - 2026-12-04

Publiée sur le canal de test seulement, jamais sur le canal stable. Ses changements arrivent pour tous avec la 1.1.15 et y sont listés, avec le correctif de l’alerte de mot de passe en http, que la 1.1.14 jugeait sur l’adresse de la page pour un formulaire envoyé par son bouton ou Entrée.

## [1.1.13] - 2026-12-03

Publiée sur le canal de test seulement, jamais sur le canal stable. Ses changements arrivent pour tous avec la 1.1.15 et y sont listés, avec les correctifs de l’alerte de mot de passe en http qui lui manquaient.

## [1.1.12] - 2026-12-02

Publiée sur le canal de test seulement, jamais sur le canal stable. Ses changements arrivent pour tous avec la 1.1.15 et y sont listés, avec le correctif de la visionneuse JSON sur les pages d’API qui lui manquait.

## [1.1.11] - 2026-11-27

Cette version ajoute un réglage pour masquer le compteur de messages d’un site, corrige la fenêtre qui restait à l’écran quand on en sortait le dernier onglet, et met à jour les outils de développement et de construction.

### Ajouts

- **Compteur de messages par site** : une ligne « Compteur de messages » dans le panneau du site masque le nombre de non-lus et la marque sur les onglets de ce site, quand son titre les donne mal. Les autres sites le gardent ; un clic le rétablit. La même case est dans le menu du clic droit d’un onglet, section Personnaliser.

### Corrections

- **Glisser le dernier onglet d’une fenêtre** : la fenêtre d’origine se ferme au lieu de garder son ancienne page à l’écran. Une fenêtre qui garde un onglet reste ouverte, comme la fenêtre principale.

## [1.1.10] - 2026-11-25

Cette version complète le panneau Ressources (trois forces pour « Libérer maintenant », autres processus, tri par processeur, pause automatique du fond vidéo, sections repliables) et corrige l’installeur Windows laissé après la mise à jour et l’AppImage Linux qui ne se relançait pas.

### Ajouts

- **Ressources : autres processus et tri par processeur** : le panneau ajoute une ligne « Autres processus » (graphique, interface, onglets non listés) pour que les lignes retombent sur le total, et un tri Mémoire ou Processeur.
- **Pause automatique du fond vidéo** : la vidéo d’un espace s’arrête seule pendant un appel (caméra, micro ou écran) ou quand le Mac est très sollicité, avec un message, et reprend à la fin. Réglage dans Apparence, activé par défaut.
- **Libérer la mémoire en trois forces** : le panneau Ressources propose Faible, Moyen et Fort, avec les onglets pris et la mémoire libérée. Fort prend aussi les épinglés et les sites gardés éveillés. « Annuler » pendant 15 secondes. Appels, téléchargements et texte non envoyé sont toujours épargnés.
- **Ressources : plus d’onglets, et un délai par onglet** : le panneau peut lister jusqu’à dix onglets (« Voir plus ») pour trouver ce qui use le processeur, et « Libérer maintenant » n’attend plus une page qui ne répond pas : cet onglet reste éveillé et l’exécution continue.
- **Libérer maintenant tient le coup sur un Mac chargé** : les onglets sont interrogés puis mis en veille par groupes de quatre, avec 9 secondes par étape au lieu de 3 pour tout. Le résultat (« N sur M mis en veille » et les raisons) reste affiché à la réouverture du panneau, jusqu’à ce que vous le masquiez.
- **Ressources : sections repliables** : dans le panneau, la liste d’onglets, « Autres processus » et « Libérer maintenant » se replient d’un chevron, ou tous d’un coup ; les textes longs sont derrière « Détails », sauf l’avertissement de Fort, visible dès que vous le visez. Gardé tant que la fenêtre vit.

### Corrections

- **Windows, installeur laissé après la mise à jour** : l’installeur de 134 Mo restait dans le dossier temporaire. Le nouveau Lucium le retire maintenant à son démarrage.
- **AppImage Linux, relance après une mise à jour** : après « Installer et relancer », Lucium se fermait sans revenir, car le nouvel AppImage mourait quand le runtime de l’ancien se terminait. Il est maintenant lancé par un assistant détaché qui attend la fin de l’ancienne copie.

## [1.1.9] - 2026-11-24

Cette version fait de « amener toutes les fenêtres au premier plan » un réglage (activé par défaut), ouvre le fichier nommé au lancement sous Windows et Linux, et corrige l’AppImage arm64 qui demandait une bibliothèque que personne n’avait.

### Corrections

- **Windows et Linux, ouvrir un fichier depuis l’extérieur de Lucium** : un fichier nommé au lancement (double-clic, « Ouvrir avec ») s’ouvre dans un onglet, et les chemins réseau (`\\serveur\partage`) sont refusés ; Lucium dit aussi quand il ne peut pas savoir s’il est le navigateur par défaut, au lieu de deviner.
- **L’AppImage Linux démarre sans paquet en plus** : l’AppImage arm64 affichait « error while loading shared libraries: libz.so » et rien d’autre sur un Ubuntu sans le paquet zlib1g-dev. Elle est maintenant empaquetée avec un runtime statique, qui ne demande aucune bibliothèque au système.

### Ajouts

- **Amener toutes les fenêtres au premier plan, désormais un réglage** : sur macOS, « Amener toutes les fenêtres au premier plan » (Réglages › Onglets et fenêtres, Autres réglages des fenêtres) est activé par défaut, comme en 1.1.8 ; désactivé, un clic sur le Dock ou ⌘⇥ ne ramène que la dernière fenêtre utilisée.

## [1.1.8] - 2026-11-23

Cette version ramène toutes les fenêtres de Lucium devant quand on passe à l'application, améliore la fenêtre flottante d'une vidéo (plus de barre de défilement, et on la déplace par la vidéo) et apporte la mise à jour de Windows par Lucium lui-même, éteinte par défaut.

### Ajouts

- **Windows, mises à jour par Lucium** : « Rechercher les mises à jour… » lit le flux signé de Windows ; après votre clic, Lucium télécharge l’installeur, ne le garde que si sa taille et son SHA-256 sont ceux du flux signé, et le lance en silence après un second clic. Rien ne se lance sans vos clics.
- **Windows, recherche automatique (éteinte par défaut)** : un interrupteur à part dans Réglages › À propos et mises à jour, éteint pour tout le monde ; allumé, Lucium demande chaque jour à lucium.app s’il existe une version plus récente. Rien n’est téléchargé sans votre clic.
- **Linux, mises à jour par Lucium** : un AppImage télécharge son successeur à côté de lui après votre clic, ne le garde que si sa taille et son SHA-256 sont les bons, et se remplace après un second clic ; un .deb reçoit la commande exacte, sans être installé. Recherche automatique éteinte par défaut.

### Corrections

- **Clic sur le Dock ou passage à Lucium : toutes les fenêtres au premier plan** : sur macOS, un clic sur l'icône du Dock ramène toutes les fenêtres devant, minimisées comprises ; passer à Lucium par ⌘⇥ ou un clic remonte aussi les fenêtres affichées, sans prendre le focus.
- **Image dans l'image, plus de barre de défilement, et la fenêtre se déplace par sa vidéo** : la fenêtre flottante d'une vidéo YouTube ou Netflix n'affiche plus la barre de défilement de la page, qui ne défile plus. On la déplace en saisissant n'importe quelle partie de la vidéo, plus seulement sa bande du haut.

## [1.1.7] - 2026-11-23

Cette version corrige la fenêtre flottante d'une vidéo : elle ne montre plus qu'une barre, celle de Lucium, et plus les contrôles du lecteur du site.

### Corrections

- **Image dans l'image, une seule barre** : dans la fenêtre flottante d'une vidéo (un direct Twitch, par exemple), il ne reste que la barre de Lucium : pause, volume, direct ou position, et retour à l'onglet. Les contrôles du site et l'en-tête sont masqués.
- **Image dans l'image, plus de fenêtre noire sur une grande page Twitch** : quand la vidéo occupait presque toute la fenêtre (Twitch connecté, chat replié), la fenêtre flottante pouvait rester noire et l'onglet, une fois la vidéo rendue, n'affichait plus le lecteur. Le lecteur est désormais seulement la boîte autour de la vidéo, jamais la page qui l'entoure.

## [1.1.6] - 2026-11-23

Cette version apporte une navigation plus sûre et plus privée (navigation sûre, protection du réseau, cookies tiers, interrupteur JavaScript par site, avertissements avant un risque), de nouvelles façons de travailler (rappels d’onglets, mode concentration, recherche dans le contenu des pages visitées, vue d’ensemble des onglets, un espace exporté vers un autre Mac) et un panneau Découvrir Lucium avec un conseil du jour.

### Ajouts

- **Toujours au premier plan** : Affichage › Toujours au premier plan garde la fenêtre au-dessus de celles des autres applications, pour la garder en vue pendant qu’on travaille ailleurs. Le choix est propre à chaque fenêtre, décoché à chaque lancement ; rien ne tourne tant qu’il est coupé.
- **Rouvrir la dernière fenêtre fermée** : Fichier › Rouvrir la dernière fenêtre fermée ramène la dernière fenêtre fermée, au même endroit, avec son nom et l’onglet qu’elle montrait. Les dix dernières sont gardées en mémoire seulement, perdues à la sortie. Jamais les fenêtres privées ou invité ; rien ne s’ouvre application verrouillée.
- **Reprendre où vous en étiez ?** : Après un arrêt anormal de Lucium (plantage, coupure de courant), une feuille au lancement suivant liste les onglets du jour : décochez ceux dont vous ne voulez plus, ils vont à l’archive (« Annuler » les ramène). Onglets épinglés et privés non proposés ; jamais après une sortie normale.
- **Verrou des fenêtres privées** : Réglages › Vie privée et sécurité › Options du verrouillage › « Verrouiller les fenêtres privées après » : Jamais, 1, 5, 15, 30 minutes. Une fenêtre privée laissée seule (ni clic ni touche, ou en arrière-plan) se couvre de l’écran de verrouillage et demande la phrase ou Touch ID. Exige une phrase de verrouillage.
- **Options de ligne de commande pour les fenêtres** : Avec « Commandes par adresse » activé, `--new-window` ouvre une fenêtre avec la barre de commandes et `--private-window` une fenêtre privée, depuis un second lancement du programme ou le premier. Réglage coupé, elles sont ignorées ; une application verrouillée n’ouvre aucune fenêtre.
- **Contournement des redirections de suivi et des pages AMP** : Réglages › Vie privée et sécurité › Plus de réglages › « Contourner les redirections de suivi et les pages AMP », désactivé par défaut. Un lien qui passe par un redirecteur de suivi ou une page AMP ouvre l’adresse du site, par un calcul local ; aucune requête. Une liste de sites garde leurs liens tels quels.
- **Effacer l’historique d’une période, ou ne le garder qu’un temps** : Historique (⌘Y) › « Effacer une période… » (dernière heure, aujourd’hui, 7 jours, 4 semaines, tout), annulable quelques secondes. Réglages › Vie privée et sécurité › Historique et données › « Garder l’historique » (7, 30, 90 jours, un an) oublie les pages anciennes. Coupé par défaut ; tout reste sur ce Mac.
- **Vue d’ensemble des onglets** : Onglets › Vue d’ensemble des onglets (⇧⌘O) ouvre une grille de vignettes des onglets ouverts, avec recherche, fermeture et déplacement vers un autre espace. Désactivée par défaut.
- **Navigation sûre** : Réglages › Vie privée et sécurité › Navigation sûre. Avant d’ouvrir une page, Lucium compare son hôte à une liste de sites d’hameçonnage et de logiciels malveillants livrée avec l’application, et prévient d’abord. Désactivée par défaut ; la comparaison se fait sur votre Mac, rien n’est envoyé ni téléchargé.
- **Astuce du jour et « Parcours de découverte »** : en tête de Découvrir Lucium, une astuce par jour (jamais deux fois le même jour, désactivable d’un clic) et quatre étapes à cocher pour bien commencer. Tout reste sur ce Mac ; rien n’est compté ni envoyé.
- **Tout effacer en un geste** : Archive › Tout effacer… et la barre de commandes effacent cookies, stockage, cache et historique du profil (ou de tous), sauf les sites listés ; « Nouvelle identité… » ferme aussi ses onglets et ouvre une fenêtre. Option : effacer tous les sites à la fermeture. Les conteneurs restent.
- **API d’extensions et liste de blocage** : `chrome.management.getAll`, `chrome.sessions` (onglets fermés, jamais privés ; coupé avec l’interrupteur des données), `getMatchedRules`, corps de requête. Une extension listée est refusée et éteinte, sans réseau ; liste livrée vide.
- **Découvrir Lucium** : Aide › Découvrir Lucium, la barre de commandes et un bouton de « Pour commencer », de la bienvenue et des nouveautés ouvrent un panneau qui montre toutes les fonctions de Lucium, par tâche, avec où les trouver, leur raccourci, « Essayer » et « Régler ». Rien n’est compté ni envoyé.
- **Démos animées dans Découvrir Lucium** : huit cartes (rappels, mode concentration, Markdown, codes à usage unique, vue scindée, captures…) montrent une courte scène qui boucle, avec un texte et un bouton de pause. Elle reste fixe si vous demandez moins de mouvement. Rien n’est téléchargé.
- **Plus de cartes dans Découvrir Lucium** : fenêtre invité, mettre un espace de côté, nommer la fenêtre, lecture à voix haute, et les commandes de tous les jours (rouvrir le dernier onglet fermé, couper le son, épingler ou dupliquer un onglet, enregistrer en PDF, imprimer, zoom), chacune avec son chemin de menu exact.
- **Un espace vers un autre Mac** : Espaces › Exporter cet espace… enregistre un espace avec ses onglets, ses dossiers et son archive dans un fichier, chiffré par une phrase secrète si vous le voulez ; Espaces › Importer un espace… l’ajoute sur un autre Mac, sans serveur. Ni cookies, ni mots de passe.
- **Position de défilement retrouvée après un redémarrage** : Réglages › Onglets et fenêtres › « Retrouver la position de défilement des onglets », désactivé par défaut. Un onglet revient là où sa page était défilée. Seuls un nombre par onglet et son adresse sont gardés, sur votre Mac ; jamais la page, rien pour les onglets privés.
- **Rappel d’onglet** : clic droit sur un onglet › Me le rappeler › Ce soir, Demain matin ou Dans une semaine. L’onglet revient à l’heure dite, dans son espace, avec une notification. Fichier › Rappels d’onglets les liste. Désactivable dans Réglages › Fonctions en option.
- **Recherche dans le contenu des pages visitées** : garde en local le texte des pages lues pour retrouver une page par une phrase, dans l’Historique (Réglages › Vie privée et sécurité › Plus de réglages). Désactivée par défaut ; rien n’est gardé quand l’historique est coupé ; jamais en navigation privée ni mots de passe ; rien n’est envoyé.
- **Mode concentration** : Réglages › Fonctions en option › Mode concentration garde une liste de sites fermés pendant un minuteur (25 minutes par défaut) ou une plage horaire de la semaine. Un site bloqué affiche une page claire, avec « Faire une pause de 15 minutes » pour en sortir. Désactivé par défaut ; rien ne quitte votre Mac.
- **Préfixes signets et historique dans la barre de commandes** : tapez `*` ou `^` seul ou suivi d’une espace (`* recette`), ou `@bookmarks` / `@history`, pour ne chercher que dans vos signets ou dans l’historique. Une recherche comme `*.example.com` ou `^2`, et un mot-clé de moteur perso qui commence par `*` ou `^`, restent ce qu’ils étaient. Sans texte, la barre les liste. Tout reste sur ce Mac.
- **Protection du réseau** : trois nouveaux réglages, tous éteints. Bloquer les pings de suivi, ne donner aux autres sites que l’origine de la page (sans chemin), et n’ouvrir que des sites en HTTPS, avec une page d’avertissement et « Continuer en HTTP ».
- **Avertissements avant un risque** : trois réglages, activés par défaut, décidés sur votre Mac. Une boîte avant d’enregistrer un programme ou un script, une page d’avertissement pour une adresse tapée à une lettre d’un site connu, et une question avant d’envoyer un mot de passe vers une adresse `http:`.
- **Bloquer les cookies tiers** : Réglages › Vie privée et sécurité › Cookies tiers. Un contenu d’un autre site que l’onglet ne reçoit plus vos cookies et ne peut plus en déposer, WebSocket compris. Désactivé par défaut, avec une liste de sites où ils restent acceptés. `document.cookie` des scripts n’est pas touché.
- **Interrupteur JavaScript par site** : une ligne « JavaScript » du panneau du site coupe les scripts d’un site. La page se recharge sans aucun script, et un avis ou la ligne les rétablit en un clic. Coupé pour aucun site par défaut ; les pages de Lucium ne sont jamais concernées.
- **Enregistrer la page en Markdown** : Fichier › Enregistrer la page en Markdown… et la barre de commandes enregistrent le contenu principal de la page en un clic : un fichier `.md` et un dossier `<nom>-images/` à côté. Un onglet privé demande d’abord ; un dossier existant n’est jamais réutilisé (`-2`) .
- **L’export Markdown charge les images paresseuses** : la page est d’abord parcourue de haut en bas, comme « Page entière » (80 pas au plus, position rendue), pour que les images chargées au défilement soient récupérées ; le message dit combien n’avaient toujours pas d’adresse.
- **Les rappels gardent le conteneur** : un onglet mis de côté avec « Me le rappeler » revient dans le conteneur où il était, tant que ce conteneur existe.
- **Codes à usage unique (TOTP) dans le coffre de mots de passe** : un identifiant peut garder la clé de ses codes de double authentification (clé en base32 ou adresse `otpauth://`). Le panneau montre le code avec son compte à rebours et le copie, effacé après 30 secondes. La clé reste chiffrée dans le coffre et n’est jamais journalisée. RFC 6238, rien n’est rempli dans une page.
- **Soin du coffre** : mots de passe faibles et réutilisés signalés ; « Copier le mot de passe » s’efface après 30 secondes et au verrouillage ; Touch ID possible à chaque remplissage ; « Ne plus proposer pour ce site » écarte des sites. Une entrée se remplit aussi sur son jumeau `www.`. Rien ne quitte ton Mac.
- **Recherche dans la page : casse, mots entiers, accents** : avec « Recherche avancée dans la page » activée, la barre de recherche a quatre boutons : casse, mots entiers, accents et expression régulière. Mots entiers écarte « chat » dans « chatte » ; accents distingue e et é. Désactivée, la barre ne change pas.
- **Moteur de recherche des fenêtres privées** : Réglages › Navigation › « Moteur des fenêtres privées ». Vide par défaut, les fenêtres privées suivent le moteur des autres fenêtres. Choisi, elles seules l’utilisent ; ce que vous tapez n’est toujours pas envoyé pour des suggestions, et aucune requête n’est ajoutée.
- **Oublier les autorisations des sites non visités** : Réglages › Vie privée et sécurité, éteint par défaut. Les réponses (caméra, micro…) d’un site non visité depuis 30 à 365 jours sont reprises, et une notice nomme les sites. Un jour de visite par site est gardé, jamais en privé ; effacer l’historique l’efface.
- **Hôtes bloqués sur cette page** : le panneau du site liste, page par page, les hôtes arrêtés par le bloqueur (100 au plus). La liste reste en mémoire, se vide à chaque navigation et n’existe jamais pour un onglet privé.
- **Avis de sécurité urgent** : quand le fichier de versions signé annonce qu’une version corrige une faille, la notice de mise à jour le dit et ignore son plafond de trois affichages. Aucune requête de plus ; la fréquence des recherches ne change pas.
- **Vérification de sécurité** : Réglages › Vie privée et sécurité › Vérification de sécurité relit, sans rien modifier, vos extensions, autorisations retenues, protections, mises à jour et coffre, avec un raccourci vers chaque réglage. Seuls des décomptes s’affichent ; rien n’est mesuré ni envoyé.

### Changements

- **Image dans l’image dans la fenêtre de Lucium, aussi depuis le site** : le bouton d’un site (Twitch, YouTube…) et l’image automatique ouvrent la fenêtre flottante de Lucium, plus celle du système. Un direct affiche « EN DIRECT », sans ligne de progression ni ±10 s. Un interrupteur de Réglages › Onglets et fenêtres le coupe pour le bouton du site.
- **Demande de permission, « Autoriser cette fois »** : « Se souvenir pour ce site » décochée, le bouton se lit « Autoriser cette fois ». Ce oui était déjà gardé pour l’onglet seul et oublié avec sa page, jamais écrit ni envoyé. Les onglets privés gardent « Autoriser ».

### Corrections

- **Direct à durée finie** : un direct dont le lecteur annonce une durée finie qui grandit (Twitch) est reconnu comme direct dans la fenêtre flottante de Lucium : les boutons ±10 s sont masqués.
- **Classement de la barre de commandes d’un profil perdu** : quand les espaces d’un profil manquant reviennent au profil par défaut, le classement de la barre de commandes de ce profil disparaît avec lui, comme il le faisait déjà au lancement suivant.
- **Capture de la page entière qui fait défiler la page** : « Page entière » parcourt désormais la page de haut en bas avant la capture : un site qui défile dans un panneau à lui est capturé en entier, les images paresseuses sont chargées et un en-tête fixe n’apparaît qu’une fois. Une page plus haute que 16 000 pixels est coupée là, et Lucium le dit.

## [1.1.5] - 2026-11-20

Votre iPhone peut maintenant se synchroniser avec votre Mac, directement et sans serveur, et leurs onglets du jour peuvent être partagés. Sous Windows, la fenêtre dessine sa propre barre de titre, et Windows et Linux disent qu’ils se mettent à jour à la main.

### Ajouts

- **Synchronisation avec votre iPhone** : Réglages › Téléchargements et fichiers › Synchronisation appaire un iPhone par code QR ou à saisir, avec Autoriser ou Refuser sur le Mac. Désactivée par défaut. Une fois appairé, l’iPhone se synchronise seul, chaque minute ou à votre rythme, suppressions comprises. Cookies et mots de passe ne sont jamais envoyés.
- **Onglets du jour partagés avec votre iPhone** : une catégorie « Onglets du jour » de la page Synchronisation, désactivée par défaut et à cocher sur les deux appareils. Ouvrir ou fermer un onglet du jour sur l’un fait de même sur l’autre à l’échange suivant. Adresses et titres sont envoyés, jamais cookies ni connexions.

### Changements

- **Windows et Linux, mises à jour à la main** : ces versions ne portent pas d’adresse de mises à jour et n’installent rien, et Lucium le dit maintenant. « Rechercher les mises à jour… » et la fenêtre À propos proposent la page de téléchargement de lucium.app, et les Réglages affichent une phrase à la place de l’interrupteur automatique. macOS ne change pas
- **Windows, une seule barre** : les fenêtres du navigateur et celles d’un site ouvert comme application dessinent leur propre barre de titre. Les trois boutons de Windows sont posés sur la barre d’outils, aux couleurs du thème, et un bouton ☰ à son début ouvre le menu. La mini-fenêtre et les Réglages gardent la barre de Windows.

### Corrections

- **Linux, AppImage sur Ubuntu 24.04** : lancée depuis le gestionnaire de fichiers, l’AppImage n’ouvrait rien : Ubuntu restreint ce dont le bac à sable a besoin, et Lucium, qui ne s’en passe jamais, ne le disait que dans un terminal. Elle affiche maintenant une boîte qui dit pourquoi et conseille le paquet .deb. Le bac à sable reste toujours actif
- **Barre de menus, réouverture d’un onglet fermé** : « Rouvrir le dernier onglet fermé » pouvait rester grisé après l’archivage d’un onglet, quand le menu devait changer pendant sa construction. Un changement demandé pendant une reconstruction est maintenant noté, et le menu est relu une fois en place.

## [1.1.4] - 2026-11-18

Un onglet mis en veille se réveille avec ses pages Précédent et Suivant, une extension faite de pages seules ouvre sa fenêtre tout de suite, et le cadrage d’une vidéo de fond en hauteur garde son cadre sur la vidéo. La permission additionnelle pour l’App Store est ajoutée à la licence.

### Ajouts

- **Licence, App Store** : une seconde permission additionnelle (GPL version 3, article 7) permet au mainteneur de distribuer l’application iPhone et iPad par l’App Store d’Apple et TestFlight, ses sources restant complètes sous GPL. Texte : `ADDITIONAL-PERMISSION-APP-STORE.txt` et `NOTICE`. L’application n’est pas encore publiée.

### Corrections

- **Onglets en veille, Précédent et Suivant** : un onglet mis en veille pour libérer sa mémoire ne gardait que son adresse et se réveillait sans la liste des pages parcourues. La liste était lue une fois la page déjà fermée. Elle est maintenant lue juste avant la fermeture, et l’onglet se réveille avec ses pages Précédent et Suivant.
- **Windows, liens sous un nom de fichier** : les fichiers que Lucium écrit (état, historique, coffre, téléchargements) et un téléchargement qui reprend ne sont plus ouverts à travers un lien laissé sous leur nom. Windows ne peut pas faire refuser un lien à `open` : le nom est maintenant regardé d’abord.
- **Navigateur par défaut, Windows** : les Réglages ne disent plus que Lucium est le navigateur par défaut quand Windows ouvre les liens dans un autre. L’état est celui que Windows garde pour http et https, relu à votre retour, et « Définir comme navigateur par défaut » ouvre les Paramètres de Windows sur Lucium, où le choix vous revient.
- **Dictionnaires du correcteur, Windows et Linux** : Chromium ne télécharge plus, au premier lancement et correcteur éteint, le dictionnaire de la langue du système depuis son CDN. Une session démarre sans langue : rien n’est téléchargé avant que vous activiez l’orthographe dans le menu Édition.
- **Fond vidéo, cadrage** : dans « Personnaliser l’espace… », l’image fixe de « Cadrage de la vidéo » était étirée à la largeur du panneau pour une vidéo plus haute que large (les neuf vidéos fournies sont en 9:16), et son cadre sortait de la vidéo. L’image garde maintenant la forme de la vidéo.
- **Extensions sans service worker** : un clic sur l’icône d’une extension faite de pages seules (une fenêtre contextuelle, pas de worker en arrière-plan) ouvre sa fenêtre tout de suite et non après 10 secondes, et Lucium n’écrit plus d’échec de démarrage pour elle. Il lit le manifeste, qui dit qu’il n’y a aucun worker à attendre.

## [1.1.3] - 2026-11-17

Un lien glissé d’une autre application s’ouvre dans un nouvel onglet, « Ouvrir avec » propose Lucium pour les PDF et les images, un dossier peut porter un emoji, et la mini-fenêtre s’ouvre au centre et au premier plan. Une icône de site piégée ne peut plus figer Lucium, et la boîte de mise à jour nomme la version réellement téléchargée.

### Ajouts

- **Liens déposés sur une fenêtre** : un lien glissé d’une autre application (un message, un document, un terminal) sur une fenêtre de Lucium s’ouvre dans un nouvel onglet, dans l’espace affiché. Seules les adresses http et https sans nom ni mot de passe s’ouvrent, dix au plus ; une notification dit combien ont été laissées de côté.
- **Ouvrir avec** : « Ouvrir avec » du Finder propose Lucium pour les documents PDF et les images (PNG, JPEG, GIF, WebP, SVG), jamais comme application par défaut.
- **Icônes de dossier** : « Changer l’icône… » dans le menu d’un dossier lui met un emoji à la place du dessin, avec le sélecteur des espaces, pour un dossier créé à la main comme pour un dossier en direct. « Retirer l’icône » rend le dessin ; sans emoji, rien ne change.

### Changements

- **Mini-fenêtre centrée et au premier plan** : une mini-fenêtre s’ouvre au milieu de l’écran d’où vient le lien (celui du pointeur pour un lien d’une autre application) et reste au-dessus des autres fenêtres. « Nouvelle mini-fenêtre » s’ouvre là aussi. Elle ne passe pas encore au-dessus d’une application en plein écran.

### Corrections

- **Icônes de site** : un fichier d’icône piégé, un kilooctet de commentaires à la suite, pouvait figer Lucium : la vérification qui distingue une icône vectorielle d’une page d’erreur prenait un temps exponentiel. Elle lit maintenant le début du fichier en temps linéaire.
- **Fenêtre invité, langue** : une fenêtre invité utilise désormais la langue d’interface choisie dans la fenêtre principale, et non celle du système. Sur un Mac en anglais dont l’interface est réglée en français, elle passait la barre des menus et ses propres messages en anglais dès qu’elle prenait le focus.
- **Icône de l’application, autres profils** : un second Lucium lancé sur un autre profil (test, capture, mesure) ne retire plus l’icône choisie dans votre profil de l’application. Seul le profil qui l’a posée la retire, quand il revient à l’icône par défaut.
- **Mise à jour, version annoncée et retrait** : après « Installer », la boîte et le retrait d’une version suivent la version que Squirrel a réellement téléchargée, et non celle de l’offre lue plus tôt. Une version publiée entre l’offre et le clic était annoncée comme l’ancienne.

## [1.1.2] - 2026-11-17

La connexion sur accounts.google.com et accounts.youtube.com ne reste plus sur une page blanche après une redirection, comme elle le pouvait dans la 1.1.1.

### Corrections

- **Connexion aux comptes, page blanche** : sur accounts.google.com et accounts.youtube.com, une connexion qui passait par une redirection pouvait rester sur une page blanche. L’identité du moteur ne change plus qu’au départ d’une navigation ; une redirection vers ces hôtes, ou depuis eux, est annulée et relancée comme une navigation à part.

## [1.1.1] - 2026-11-16

Un bouton ouvre la page Extensions depuis le panneau du site, un cadre choisit la zone visible d’une vidéo de fond, et un script qu’une extension injecte après un clic sur son icône retrouve chrome.runtime, chrome.storage et les messages. Des comptes refusés sur accounts.google.com s’y connectent.

### Ajouts

- **Page Extensions, en un clic depuis le panneau du site** : la rangée des extensions du panneau du site se termine par un bouton en pièce de puzzle qui ouvre la page Extensions dans un onglet (celle que désigne chrome://extensions), à côté de « + » et du dossier, que le Web Store soit activé ou non.
- **Fond vidéo, choisir la zone visible** : une vidéo plus large ou plus haute que la barre latérale s’affiche entière, dans « Personnaliser l’espace » et l’éditeur de thème, avec un cadre de la forme de la barre. On le fait glisser, ou on le déplace avec les flèches, pour choisir la zone visible ; « Recentrer la vidéo » revient au milieu. Gardé par espace.

### Changements

- **Liste des suffixes publics** : mise à jour. Une Retouche partagée (lien ou fichier) visant `kawasaki.jp` ou `compute.amazonaws.com`, qui désignent chacun une famille entière de sites, est maintenant refusée, comme l’était déjà celle qui vise `co.uk` ou `github.io`.

### Corrections

- **Extensions, script injecté après un clic** : un script qu’une extension injecte dans un onglet remis d’un clic sur son icône (`activeTab`) a maintenant `chrome.runtime`, `chrome.storage` et les messages avec son worker, comme le dit l’API des extensions. Avant, il n’en avait aucun : le script devait être déclaré au manifeste.
- **Journal des extensions** : une page d’extension sans isolation de contexte (document hors écran, page d’arrière-plan d’un Manifest V2) ne remplit plus « Erreurs et journal » de chrome://extensions de cinq avertissements qui ne sont pas les siens : quatre sur contextBridge, un de la bibliothèque d’extensions.
- **Connexion aux comptes** : sur accounts.google.com et accounts.youtube.com, Lucium montre l’identité propre du moteur (son user agent, pas de `window.chrome.app`, aucun indice client ajouté), non celle d’un navigateur ordinaire. Des comptes refusés là (« Ce navigateur ou cette application ne sont peut-être pas sécurisés ») s’y connectent.

## [1.1.0] - 2026-11-13

### Ajouts

- **Vues de travail** : une tuile après les favoris ouvre en un clic, en vue scindée, 2 à 4 sites choisis à l’avance, à leur place et dans leurs proportions ; un second clic la ramène telle qu’on l’a laissée. On l’enregistre par le clic droit d’un onglet de la vue scindée ou le menu « + » ; la barre de commandes et le Dock la proposent aussi.
- **Proxy d’un profil, onglets qui n’en profitent pas** : un onglet en conteneur ou un onglet privé sort par le proxy général, jamais par celui de son profil. Quand son profil a un proxy qui envoie le trafic autrement, l’onglet porte une petite marque, avec une infobulle qui dit pourquoi.
- **Annotation de la page, touches d’une seule lettre** : un interrupteur « Touches d’une seule lettre pour annoter », allumé par défaut, dans Réglages › Fonctions en option. Coupé, les lettres des outils, E et X (qui efface toutes les pages de la session) ne font rien et la page les garde ; les boutons de la barre, ⌘Z, ⌥⌘⌫, ⇧⌥⌘⌫ et Échap restent.
- **Réglages plus simples** : une recherche qui comprend vos mots, des préréglages, rien de caché. La fenêtre a une barre latérale ; chaque page montre en haut ce qui compte et range le reste dans « Plus de réglages », qui dit ce qu’il contient.
- **Réglages, Pour commencer** : la première page réunit les choix des premières minutes (thème, taille, moteur, protection, mots de passe, lancement, veille, archivage, téléchargements, langue, navigateur par défaut, import), ceux de leur catégorie, pas des copies. Le guide « Régler en quelques questions » n’a plus que cette entrée.
- **Réglages, préréglages** : « Niveau de protection » (Standard, Renforcée, Stricte), la mise en veille, le lancement et les liens venus d’autres applications se règlent d’un choix qui écrit plusieurs valeurs, en tête de leur page. Une notice dit combien ont changé, avec « Annuler » ; « Personnalisé » quand rien ne correspond.
- **Réglages modifiés** : une rangée qui n’est plus à sa valeur par défaut porte un point et « Rétablir », qui remet aussi tous les réglages d’un préréglage, et sa page un point. « Réglages modifiés », au pied de la barre latérale, les montre tous avec leur contrôle et « Tout rétablir » ; chaque retour au défaut s’annule pendant 8 s.
- **Réglages, Fonctions en option** : les 29 fonctions à ajouter (arbre d’onglets, conteneurs, volets web, notes, code QR…) quittent leur catégorie pour cette page : une ligne chacune, avec la première phrase de ce qu’elle fait, son coût dit en une phrase et « En savoir plus ». Les autres rangées ne portent plus de repère de coût.
- **Réglages, sous-pages** : les listes et les éditeurs (sites gardés éveillés, exceptions par site, listes de filtres, DNS chiffré et proxy, autorisations mémorisées, raccourcis clavier…) s’ouvrent sur une page à part, depuis une rangée qui dit leur état (« 3 sites »). Le retour ou Échap ramène à cette rangée ; la recherche les trouve toujours.
- **Fonctions en option, filtre** : « Toutes / Allumées / Coupées », au-dessus du catalogue, ne garde que les fonctions dans un état, dans l’ordre des thèmes, et dit combien de lignes il montre ; les flèches le règlent. Un résultat de recherche vers une fonction cachée repasse sur « Toutes ».
- **Fond d’un espace, voile automatique** : une image ou une vidéo que vous ajoutez reçoit un voile réglé d’après sa clarté, sombre avec un texte clair ou clair avec un texte sombre, pour que le titre des onglets, même en veille, reste lisible (4,5:1). Un réglage à la main est gardé ; « Revenir au réglage automatique » mesure de nouveau.
- **Image dans l’image des appels vidéo** : le bouton d’un site de visioconférence qui ouvre une petite fenêtre au-dessus des autres, avec ses boutons (micro, caméra, raccrocher), l’ouvre. Elle garde la session du site et se ferme avec sa page. À l’essai et coupée par défaut (Fonctions en option) : coupée, la demande échoue comme avant, sans onglet.
- **Extensions, écouteurs bloquants** : les écouteurs bloquants `chrome.webRequest` d’une extension Manifest V2 chargée depuis un dossier agissent : annulation, redirection (vers le web ou ses fichiers), en-têtes ajoutés ou retirés, identifiants d’une connexion. Une requête les attend une seconde au plus ; en Manifest V3, ils restent informés seulement.
- **Notes, toutes les notes** : sous l’en-tête du panneau, « Cette page », « Cet espace » et « Toutes » choisissent ce que montre la liste, avec son compte et sa recherche. Le panneau s’ouvre sur la page quand elle a des notes, sinon sur toutes ; chaque note dit à quoi elle est liée et s’ouvre sans changer d’onglet.
- **Notes, un seul bouton dans la barre** : le bouton « Nouvelle note » disparaît ; « Toutes les notes » reste et ouvre le panneau sur « Toutes », où l’on crée aussi une note (Fichier › Nouvelle note et ⌥⌘E marchent toujours). Un interrupteur dans Réglages › Fonctions en option, sous Notes ; jamais en fenêtre privée.
- **Fichiers du disque** : une page, un PDF, une image, un texte ou une vidéo s’ouvre dans un onglet par un double-clic dans le Finder, « Ouvrir avec Lucium » ou l’icône du Dock, et quand on la dépose sur une fenêtre (dix au plus à la fois). Un type qu’un onglet téléchargerait est refusé, avec un message.
- **Extensions, son d’un onglet** : une extension peut capter le son d’un onglet (`chrome.tabCapture`), jamais son image : sous-titres d’une visio, enregistreur. Éteint pour chaque extension tant que vous ne l’avez pas autorisée dans ses détails ; l’onglet devient muet pour vous, porte un repère et s’arrête depuis là. Un réglage coupe tout.

### Changements

- **Contraste avec la fenêtre translucide ou un voile très léger** : l’aide de « Effet de verre de la fenêtre », de « Opacité de la barre latérale » et d’un voile réglé à la main dit que le contraste minimal du texte n’y est plus garanti. Le voile automatique d’un fond ajouté le garde.
- **Barres de défilement, comme le dit le Mac** : quand « Toujours afficher les barres de défilement » est réglé (Réglages Système › Apparence), les listes qui cachent leur barre (onglets de la barre latérale, espaces, sélecteur d’onglets, résultats de la mini-fenêtre…) la montrent. Lucium suit le réglage quand il change.
- **Notices avec une action, une durée et une pause** : « Annuler », « Rouvrir » et les autres restent 8 secondes partout (barre latérale, Réglages, suppressions des listes, recherche d’onglets, gestionnaire de tâches, barre de commandes après ⇧⌫ ; c’était 5, 6 ou 8) et attendent tant que le pointeur ou le focus est dessus, puis reprennent avec le temps restant.
- **Nouveaux profils, protection Renforcée par défaut** : un profil neuf bloque aussi les bannières de cookies, retire les paramètres de suivi des adresses ouvertes et copiées, et envoie le signal Global Privacy Control. Un profil d’avant garde ses choix et a Standard pour référence : rien n’y est marqué « modifié », et « Rétablir » ramène à Standard.
- **Réglages, barre latérale** : les tuiles deviennent une barre latérale : « Pour commencer », huit catégories (Apparence, Onglets et fenêtres, Navigation, Vie privée et sécurité, Téléchargements et fichiers, Extensions et outils, Clavier et souris, Profils), « Fonctions en option » et « À propos et mises à jour ». Les anciennes adresses suivent.
- **Réglages, Plus de réglages** : le choix « Essentiel / Tous les réglages » disparaît. Chaque page range ce qui n’est pas en haut dans un seul repli à son pied, « Plus de réglages », dont la ligne nomme les groupes qu’il contient : plus aucun réglage n’est caché sans que la page le dise.
- **Recherche des Réglages** : elle ignore les mots courants (« taille du texte », « ne pas me suivre »), cherche au début des mots, lit les choix des menus (« mode sombre »), comprend les tournures usuelles en français et en anglais, met le meilleur résultat en tête (Entrée l’ouvre) et dit où trouver ce qui n’est pas un réglage.
- **Réglages, textes** : chaque réglage dit son aide en une ligne ; le détail (mécanisme, limites, cas à part) passe derrière « En savoir plus », qui garde le texte d’avant en entier. Les notes des groupes suivent la même règle, et un message qui renvoie aux Réglages écrit le chemin d’après les noms des pages.
- **Réglages, noms** : « Garder l’historique des pages visitées » remplace « Ne jamais enregistrer l’historique » et s’allume quand l’historique est gardé, dans Profils aussi. Le verrouillage, le signal GPC et les pop-up sont nommés par ce qu’ils font ; deux groupes deviennent « Pistage et HTTPS » et « Empreinte et règles étendues ».
- **Lecture automatique, un réglage par site** : l’interrupteur « Un réglage pour chaque site », un réglage d’un réglage, disparaît. Le choix d’un site s’applique toujours et « Infos et réglages du site » le propose toujours ; un profil qui l’avait coupé retrouve les choix déjà faits, listés dans Autorisations mémorisées.
- **chrome://flags** : l’adresse ouvre « Fonctions en option », où sont les fonctions à ajouter, au lieu de « Pour commencer ».
- **Régler en quelques questions, un seul nom** : « Configuration rapide » disparaît. Le menu Aide, la barre de commandes, la feuille d’import et le premier lancement nomment le guide comme sa carte, « Régler en quelques questions » ; la recherche le trouve toujours sous « configuration rapide ».
- **Réglages, la dernière page** : Réglages… (⌘,) rouvre la fenêtre sur la page et la sous-page qu’elle montrait à sa fermeture, tant que Lucium reste ouvert, et la laisse où elle est quand elle est déjà ouverte ; « Pour commencer » la première fois. Un menu, un lien ou une adresse ouvrent toujours leur place. Rien n’est écrit sur le disque.
- **Réglages, côté de la barre latérale** : un menu « À gauche / À droite », nommé « Côté de la barre latérale », remplace l’interrupteur « Placer la barre latérale à droite de la fenêtre », dans Apparence et sur « Pour commencer ». Le réglage enregistré ne change pas.
- **Raccourcis clavier, « Réinitialiser » sur une ligne** : « Annuler la réinitialisation » reste proposé 8 secondes au lieu de 6, comme « Annuler » après « Rétablir » dans les Réglages.
- **Lecture et pause, un seul dessin** : la vidéo flottante, la vidéo de fond d’un espace, la pause et la reprise d’un téléchargement et la carte animée d’un réglage montrent les icônes Lecture et Pause du lecteur multimédia, au lieu d’en dessiner chacune une à sa façon.
- **Des milliers d’onglets** : la barre de commandes s’ouvre et répond à chaque touche sans attendre, même avec des milliers d’onglets dans un espace (jusqu’à un dixième de seconde par touche). Chaque changement d’un onglet et le lancement coûtent aussi moins quand il y a beaucoup d’onglets, d’espaces et de favoris.

- **Page Extensions, dossier Manifest V2** : la page Extensions charge, recharge et empaquette un dossier en Manifest V2, comme le faisait déjà Réglages › Extensions, et avertit sur la carte, sous « Détails » et au chargement que le format est ancien et que certaines fonctions peuvent manquer. Le Chrome Web Store n’installe toujours que du Manifest V3.
- **Application plus légère** : React n’est plus dans `app.asar`, où l’interface l’a déjà dans ses paquets et que le processus principal ne charge jamais (8 Mo de moins).
- **Image dans l’image automatique, plus tôt** : une vidéo que l’on regarde flotte quand on quitte son onglet après 2 secondes de lecture au lieu de 3, pour qu’un direct qu’on vient d’ouvrir (sur Twitch, par exemple) flotte tout de suite.
- **Page Extensions, dans un onglet** : `chrome://extensions` (et `/?id=<id>`, `/shortcuts`) s’ouvre dans un onglet de la fenêtre, avec la même page, et non plus dans une fenêtre à part ; un onglet qui la montre déjà est sélectionné. Pas en fenêtre privée ou invitée. Aucune page web ne peut l’ouvrir ni la lire, et les extensions ne l’atteignent pas.

### Suppressions

- **Import depuis un navigateur à barre latérale, Retouches** : la catégorie « Retouches » disparaît de cet import et du premier lancement. Ce navigateur ne garde pas ses retouches de sites sur le Mac : elle n’importait jamais rien. « Importer une Retouche… » reste pour les fichiers de Lucium.

### Corrections

- **Aide › État de Lucium** : le menu ouvre « À propos et mises à jour » sur le groupe « État de Lucium », déplie « Plus de réglages » et y pose le focus, au lieu du groupe « À propos ». Le bouton « Voir le journal » d’une erreur interne y mène aussi, et un lien vers un groupe des Réglages met le focus sur son titre.
- **Sites et suffixes publics** : Lucium lit maintenant la liste exacte des suffixes publics pour ses propres décisions (tiers du bloqueur en mode Standard, entrées voisines du coffre, liens d’une fenêtre d’application). La liste compacte qu’il lisait prenait quelques domaines ordinaires pour des suffixes (`q8x.io`) et coupait un tel site en deux.
- **Fenêtres aux onglets indépendants** : supprimer un conteneur ferme aussi ses onglets dans les autres fenêtres ; « Exporter les données » écrit les onglets de toutes les fenêtres ; un site à effacer à la fermeture ne l’est qu’à la fermeture de son dernier onglet, toutes fenêtres comprises ; un import ne remplace plus un onglet d’une autre fenêtre.
- **Effacer à la fermeture** : quand une seule action vide plus de vingt sites de la liste (un espace supprimé, « Vider les onglets du jour »), tous sont effacés, et non les vingt premiers.
- **Coup d’œil pour les liens vers d’autres sites** : « Ouvrir le lien dans un nouvel onglet », dans le menu d’un lien, ouvre un onglet, comme il le dit, au lieu d’un Coup d’œil quand l’option est allumée.
- **Enregistrer en PDF avec l’adresse** : le nom proposé garde tout le titre de la page ; une « / » ou un « : » y devient un tiret (« AC/DC » donne « AC-DC.pdf »), au lieu de ne garder que ce qui suit la dernière « / ».
- **Fenêtres aux onglets indépendants, signets** : « Exporter les signets (HTML) », avec les onglets du jour, écrit ceux de toutes les fenêtres, comme « Exporter les données », et non plus ceux de la seule fenêtre qui exporte.
- **Fenêtres aux onglets indépendants, « Gérer les espaces »** : le nombre d’onglets de chaque espace, celui du titre et celui de la notice de suppression comptent les onglets de toutes les fenêtres, que la suppression ou la mise de côté de l’espace ferment aussi.
- **Fenêtres aux onglets indépendants, vues scindées** : une vue scindée dont un volet passe dans une autre fenêtre (glissé, ou épinglé puis désépinglé ailleurs) reste à la fenêtre qui en garde le plus de volets, ou se défait, au lieu de disparaître des deux fenêtres en gardant ses onglets liés.
- **Extensions, `chrome.downloads`** : la fin d’un téléchargement (`endTime`) est le moment où il s’est terminé, et non plus celui où l’extension pose la question.
- **Capture de la page entière** : une page très large est coupée à 16 000 pixels de large, comme elle l’était déjà en hauteur, au lieu d’une image qui pouvait épuiser la mémoire.
- **Traduction, langue de la page** : la langue d’une page quittée avant d’avoir été lue n’est plus prise pour celle de la page suivante, qui proposait alors de traduire depuis une autre langue que la sienne.
- **Clavier, onglets et barres d’outils** : dans l’éditeur de Retouches, les flèches vont d’onglet en onglet (Style, Code, puis CSS, JS, Gomme) ; dans la barre d’annotation, de bouton en bouton. Tab ne s’arrête que sur l’onglet affiché. Les commandes de la vidéo flottante ne sont plus annoncées comme barre d’outils : les flèches y déplacent la lecture.
- **Éditeur de Retouches, le champ du code** : une ligne sous le CSS et le JavaScript dit que Tab y ajoute deux espaces, et comment quitter le champ (⇧Tab, ou Échap pour revenir à Style). Un lecteur d’écran la lit avec le champ.
- **Éditeur de Retouches, les Retouches du site** : la croix qui supprime une Retouche est une cible de 24 pixels à côté de son nom, et non plus de 22 pixels posée sur le bord du nom, où un clic pouvait ouvrir la Retouche à la place.
- **Lecteur multimédia et vidéo flottante, contraste** : le bouton pause d’un onglet coupé, qui met toujours en pause, est dessiné à 3:1 et n’est plus annoncé comme indisponible. « EN DIRECT » est écrit sur un rouge plus sombre (5,2:1), et la bande derrière le nom du site reste sombre jusqu’au pied du nom, qui garde 4,5:1 sur une image blanche.
- **Capture d’une zone, au clavier** : une flèche montre une zone au milieu de la fenêtre, les flèches la déplacent, ⇧ et les flèches la redimensionnent, Entrée la capture. La barre le dit, et les boutons Page entière et Fenêtre visible nomment leur touche, 2 et 3.
- **Annoter une capture, au clavier** : l’image est un arrêt de Tab. Les flèches y déplacent un point (⇧ pour aller plus vite), Entrée y commence puis termine une forme, ou ouvre le champ du texte, et Échap annule la forme en cours. Une ligne sous l’image le dit.
- **Réglages, icônes colorées avec « Augmenter le contraste »** : les pastilles bleue, verte, rouge et violette des rangées prennent les variantes accessibles de ces couleurs, comme macOS les dessine alors ; le pictogramme blanc se lit à 4,4:1 ou plus, au lieu de 2:1 à 3,6:1.
- **Réglages, « Rétablir » au clavier** : après « Rétablir » sur une rangée, une page ou « Tout rétablir », le focus va à « Annuler » de la notice, qui reste au-delà de ses 8 secondes tant qu’il y est ; le focus restait sur rien, hors d’atteinte d’« Annuler ». « Annuler » ramène le focus à la rangée.
- **Fonctions en option, le filtre** : sous « Allumées » ou « Coupées », une fonction basculée garde sa ligne, et le focus du clavier sur son interrupteur, jusqu’au changement de filtre. La ligne partait aussitôt, et le focus avec elle.
- **« Quitter ce site ? », une page qui se recharge elle-même** : une page qui navigue d’elle-même juste après avoir été ouverte depuis la barre d’adresse est demandée avec la boîte du système, comme toute page qui part d’elle-même ; « Quitter » ne recharge plus l’adresse tapée à la place de la navigation de la page.

- **Dossiers, début d’Aujourd’hui** : un dossier se glisse en haut d’Aujourd’hui, sous la ligne « Nouvel onglet » et au-dessus des onglets du jour, ou s’y place depuis son menu (« Mettre au début d’Aujourd’hui ») ; il y reste après un redémarrage. Un dossier sous les onglets du jour ne pouvait que remonter au-dessus de l’en-tête d’Aujourd’hui.

- **Extensions, document hors écran** : une demande de micro ou de caméra, faite depuis un document hors écran d’une extension, est refusée avec un message au lieu de faire quitter Lucium.

### Sécurité

- **Une page en plein écran** : quand une page prend toute la fenêtre (une vidéo, un jeu, un diaporama), un avis posé dessus dit quelques secondes de quel site il s’agit et qu’Échap quitte le plein écran. Une page pouvait sinon dessiner sa propre barre latérale et sa propre barre d’adresse, et se faire passer pour un autre site.
- **Scripts utilisateur, lecture du code** : les lignes longues d’un script reviennent à la ligne dans la boîte qui le montre avant l’ajout et dans sa liste ; du code placé après une longue suite d’espaces ne reste plus caché au-delà du bord droit.
- **« Quitter ce site ? »** : après « Rester », une page qui veut repartir d’elle-même, sans clic ni touche de votre part depuis, reste où elle est, sans boîte. Un site qui se recharge depuis son propre gestionnaire ne peut plus garder l’application figée derrière cette boîte.
- **Extensions, `chrome.debugger`** : la session d’une extension sur une page est coupée avant qu’une redirection n’emmène la page à une adresse que l’extension ne peut pas déboguer (le Chrome Web Store), et non plus seulement à son arrivée.
- **Liens vers une autre application dans un cadre** : un lien `mailto:`, `tel:` ou vers une autre application demandé par un cadre d’un autre site que l’onglet (une publicité, un widget) reçoit la question simple, qui nomme le site de ce cadre : sans case « Toujours ouvrir… », et le oui gardé pour la page ne vaut pas pour lui.
- **Boîtes `alert()` et `confirm()` des pages** : elles passent par la boîte de Lucium, comme `prompt()` : elle nomme le site, et celle d’un onglet en arrière-plan attend que vous l’affichiez au lieu de s’ouvrir par-dessus l’onglet affiché. Les cadres d’une page et les fenêtres qui ne sont pas des onglets gardent la feuille de macOS.
- **Indices du client sur la page elle-même** : la requête d’une page et celle de ses cadres portent désormais `Sec-CH-UA`, `Sec-CH-UA-Mobile` et `Sec-CH-UA-Platform`, avec les valeurs que Chromium met déjà sur leurs images et leurs scripts. En les comparant, un site ne voit plus un navigateur qu’aucun Chromium n’est ; rien de plus n’est envoyé.
- **Extensions, `activeTab`** : une extension à qui un clic prêtait une page pouvait lire celle où elle envoyait ensuite l’onglet (script demandé juste après `chrome.tabs.update`), sans permission d’hôte. Chaque script vérifie l’origine prêtée dans la page qui l’exécute ; une feuille de style, à son insertion. Le défaut était déjà dans la 1.0.1, la version stable jusqu’ici : passez à la 1.1.0.

## [1.0.1] - 2026-11-12

### Ajouts

- **Infos et réglages du site, extensions** : à côté de « + », qui ouvre le Chrome Web Store, une tuile en forme de dossier charge une extension non empaquetée (un dossier avec un `manifest.json`). Avec beaucoup d'extensions, la rangée passe à la ligne au lieu de couper des tuiles.
- **Infos et réglages du site, menu d'une extension** : un clic droit sur sa tuile, son bouton ⋯, la touche Menu ou Maj+F10 ouvrent un menu pour la désactiver ou l'activer, recharger un dossier, la gérer, ou la retirer après une question. Une extension désactivée reste dans la rangée, atténuée et barrée ; un clic ouvre son menu.

### Changements

- **Icône de l'application** : l'icône choisie dans Réglages › Général › Icône reste celle du Dock, du Finder et du Launchpad quand Lucium est fermé ; pour cela, Lucium la pose sur le fichier de l'application. Il la retire avant d'installer une mise à jour et la remet au lancement suivant.

### Corrections

- **Infos et réglages du site, extensions** : 12 px d’air sous la rangée des tuiles d’extensions, pour que la ligne au-dessus du pied du panneau ne les touche plus.
- **Infos et réglages du site, pied du panneau** : une longue ligne de sécurité (« Non sécurisé : certificat non valide accepté ») et « Réglages du site… » ne se coupent plus en débordant de leur pastille de 32 px ; la ligne grandit avec son texte et les éléments passent sur une seconde rangée quand ils ne tiennent pas.
- **Extension chargée depuis un dossier** : « Retirer » sur son dossier, dans Réglages › Outils et extensions › Extensions, la décharge tout de suite de tous les profils : elle quitte la barre d'outils, le menu Extensions et le panneau du site. Elle y restait jusqu'au lancement suivant. Le dossier et les données de l'extension ne sont pas touchés.
- **Infobulles** : un en-tête, une ligne ou un bouton dont le nom est déjà écrit n'a plus d'infobulle qui le répète et cache le haut de la ligne du dessous (« Replier la section Blocage » sur « Blocage », dans Infos et réglages du site). Un peu d'air sépare aussi l'en-tête d'une section repliable de son contenu.
- **Extensions retirées** : une extension tout juste retirée d’un profil dont une page ou un service worker envoie encore un écouteur ne provoque plus d’erreur dans le processus principal ; le message tardif est ignoré et noté dans le journal.

## [1.0.0] - 2026-11-11

### Changements

- **Nouveau départ sous le nom Lucium** : cette version ne lit pas les données d'une 0.2.x. Elle ouvre un nouveau dossier de données, vide, vous êtes déconnecté de tous les sites, macOS redemande ses autorisations (caméra, micro, écran, navigateur par défaut…), et les mots de passe se réimportent depuis un export CSV fait avant la mise à jour.
- **Liens de partage** : le lien d'une Retouche commence par `lucboost1_` et le code d'un thème par `luc1_`. Les liens et les codes faits avec une version 0.2.x ne sont plus lus : copiez-les de nouveau depuis cette version.
- **Extensions** : les règles réseau des extensions (`declarativeNetRequest` : un bloqueur de contenu, un éditeur d'en-têtes) et leurs écouteurs `chrome.webRequest` s'appliquent, après les protections de Lucium. La page des extensions ne prévient plus que sous une extension qui bloque depuis son code (`webRequestBlocking`).
- **Extensions avec activeTab** : une extension qui a `activeTab` et `scripting` sans permission d'hôte peut exécuter son script dans l'onglet après un clic sur son icône, jusqu'à ce que l'onglet change de site. Ce script a la page, pas les API `chrome.*`.
- **Autorisations facultatives des extensions** : quand une extension demande une autorisation que son manifeste donne comme facultative, juste après un clic ou une touche, Lucium vous pose la question avec la fiche de l'installation. Votre accord vaut pour le profil, et se retire dans la page Extensions (Détails). Sans clic, la demande est refusée.
- **Extension chargée depuis un dossier** : un dossier dont le manifeste liste plus de 512 autorisations, sites ou pages de scripts est refusé, comme un paquet du Chrome Web Store. Il était chargé, et le moteur appliquait la liste entière sans qu'elle soit montrée.
- **Raccourcis des extensions** : un raccourci proposé par une extension et déjà pris par un raccourci de Lucium ou d'une autre extension n'est plus affiché comme actif dans le menu Extensions, et la page des extensions dit qu'il ne répond pas.
- **Page des extensions** : « Effacer », sous la liste, n'oublie plus que les lignes affichées à cet endroit. Il vidait le journal de toutes les extensions, dans tous les profils.
- **Tableau des connexions** : le README dit ce que la variante DRM envoie à chaque lancement au service de mise à jour des composants de son moteur pour le module Widevine (données de comptage du protocole de Chromium ; aucun réglage ne l'arrête), et que la recherche de mises à jour du Chrome Web Store porte un identifiant de session.
- **Résumé de page** : il ne passe plus que par un modèle local, Ollama (toujours en option, éteint par défaut). Les fournisseurs en ligne (OpenAI, Mistral, OpenRouter, Anthropic) et leurs clés sont retirés ; un réglage qui en désignait un retombe sur « éteint ».
- **Résumé de page, Ollama sur le réseau local** : l'adresse d'Ollama peut être celle d'un autre ordinateur de votre réseau local, par son adresse IP privée (jamais un hôte public). Les Réglages disent alors que le texte de la page quitte ce Mac, en clair sur le réseau local ; une page privée n'y est jamais envoyée.
- **Résumé de page, nom en `.local` et Tailscale** : l'adresse d'Ollama accepte aussi un nom en `.local` (`mon-mac.local`) et la plage `100.64` à `100.127`. Un nom est vérifié à chaque envoi : la requête part vers l'adresse privée trouvée, et rien ne part s'il mène ailleurs. Un hôte public reste refusé.
- **Menu Fichier, « Résumer la page »** : avec Ollama sur un autre ordinateur, les trois entrées du résumé sont grisées quand l'onglet affiché est privé, au lieu d'ouvrir un onglet qui répondait par un refus.
- **Certificat client** : quand un site demande un certificat pour vous identifier, Lucium le dit par un avis dans sa fenêtre, qui nomme le site, à la place de la notification du système. Lucium n'en présente toujours aucun.
- **Retour à une version précédente** : au premier lancement d'une autre version que celle qui a enregistré vos espaces, onglets et réglages, Lucium en garde une copie avant d'y toucher. Une version plus ancienne vous dit où est cette copie ; de retour sur la version récente, Aide › Restaurer les données… la reprend.
- **Proxy d'un profil** : les Réglages disent que le proxy propre à un profil ne vaut pas pour ses onglets privés ni pour ses conteneurs, qui sortent par le proxy général (ou sans proxy s'il n'y en a pas).
- **Typographie française** : une ligne ne commence plus par « ? », « : », « ; », « ! », un guillemet fermant, un « % » ou une unité. Les textes français prennent leurs espaces insécables à l'affichage, et les recherches trouvent toujours un libellé tapé avec des espaces ordinaires.
- **Un nom par chose** : le panneau du site s'appelle partout « Infos et réglages du site » ; un espace est « mis de côté » puis « rouvert » dans tous les panneaux, comme dans le menu ; « Replier la barre » remplace « Coller la barre », et « Nouvelle capture » remplace « Refaire » à côté d'Annuler et Rétablir.
- **Réglages › Général** : l'interrupteur « Guide du premier lancement » est retiré. Il ne décidait rien : le guide s'ouvre seul sur un profil neuf, qui n'a que les réglages par défaut. Le guide et Aide › Premier lancement… restent.
- **Fond d'un espace** : le bouton dit « Ajouter un média… » et les messages parlent d'import, plus de « chargement » : le fichier ne quitte pas le Mac.
- **Clés d'accès (passkeys)** : le README dit de ne pas compter dessus dans Lucium et de garder une autre méthode de connexion. `docs/cles-d-acces.md` dit ce qui est établi (pas d'autorisation d'Apple pour le trousseau iCloud, pas de fenêtre de choix), ce qui reste à mesurer, et fournit une page de mesure (`pnpm probe:passkeys`).
- **Contenu du paquet** : l'application de démonstration d'Electron (`default_app.asar`), copiée avec le moteur de la variante DRM et jamais chargée, n'est plus livrée.
- **Installation d'une build** : le script de build garde les 3 copies les plus récentes de l'application précédente (`lucium-app-backups`) et supprime les plus anciennes ; `LUCIUM_APP_BACKUPS_KEEP` change ce nombre. Elles s'accumulaient sans limite, environ 300 Mo chacune.
- **Protection contre l'empreinte numérique** : elle s'applique aussi aux cadres d'une page (d'un autre site, `about:blank` et `srcdoc` compris), à ses workers et à ses service workers. Les workers partagés ne sont pas couverts ; seul le mode strict les retire. Tant qu'une extension débogue une page, ses cadres et ses workers ne sont pas protégés.
- **Publication** : une version retirée du canal de test (`--withdraw`) ne passe plus sur le canal stable tant que la même archive n'a pas été republiée sur le canal de test ; l'attente repart de cette republication, et `--security-fix` ne lève pas ce refus.
- **Vérification de l'application** : `pnpm verify:app` compare la signature à l'équipe des builds officielles, `9A9AUX9UHT`, que le README publie avec la commande pour la lire ; `--team` ou `LUCIUM_TEAM_ID` en nomme une autre. L'équipe n'est plus lue dans la signature vérifiée ; `--any-team` garde cette lecture pour examiner une copie.
- **Licence, vidéos protégées** : une permission additionnelle (GPL version 3, article 7) autorise à combiner et à distribuer Lucium avec le module Widevine et le moteur qui le charge. Son texte est dans `ADDITIONAL-PERMISSION.txt` et dans `NOTICE` ; il attend la relecture d'un juriste.
- **Nom et logo** : le logo est réservé aux builds officielles. Le dessin (`scripts/logo/fan-logo.ts`) et les icônes de l'application ne sont plus sous GPL ; `TRADEMARKS.fr.md` dit ce qui reste permis et ce qu'une version modifiée doit remplacer.
- **Vidéos de fond et musique du film** : elles ont été générées par IA avec Higgsfield. `NOTICE-MEDIA.fr.md` le dit : elles ne sont ni sous GPL ni sous Creative Commons, et le projet ne promet aucun droit de les réutiliser.
- **Export du dépôt public, fichiers hors GPL** : l'export est refusé si le logo, ses icônes ou les médias générés partent sans le document qui dit leur licence, ou si `NOTICE` ne nomme pas ce document ; la liste des fichiers non lus marque chacun d'eux.
- **Export du dépôt public** : le contrôle des textes reconnaît les renvois aux rapports internes des relectures suivantes et aux hypothèses, et le compte rendu liste les fichiers binaires exportés (images, vidéos, polices, PDF, archives), qu'aucune règle ne lit, pour qu'ils soient regardés avant l'envoi.
- **Publication, version déjà offerte** : avant tout envoi, le flux en place est lu. Une version que le canal offre déjà avec une autre archive est refusée (son fichier serait remplacé sous le flux, et toute installation échouerait), comme une version inférieure à celle qui est offerte.
- **Publication, image disque** : l'image doit contenir l'application de l'archive. `make-dmg.mjs` écrit avec elle un relevé (la somme de l'image et celle de l'exécutable qu'elle contient), et la publication refuse une image restée d'une construction précédente du même numéro, ou sans son relevé.
- **Relevé de construction** : un fichier que Git ne suit pas, dans un dossier que la construction lit (`src`, `resources`, `native`, `build`), compte maintenant comme un arbre modifié. Il peut être dans l'archive sans être dans le commit : le relevé le dit, et la publication refuse l'archive.
- **`verify-app`, helper de traduction** : le contrôle lit maintenant l'identifiant sous lequel le helper est signé et le protocole que son bundle annonce, ce que Lucium exige avant de le lancer. Signé autrement, la traduction par macOS était indisponible chez tous, sans message.
- **Export du dépôt public, premières lectures** : le contrôle des textes reconnaît aussi un renvoi à un rapport interne dont il ne connaît pas l'axe et qui ne porte pas de numéro de relecture ; les noms de sommes, d'encodages et de normes de cette forme ne sont pas touchés.
- **Effacer les données du site, vidéo protégée** : les licences de vidéo protégée (DRM) du site sont effacées aussi quand les cookies et les quatre types de stockage sont cochés, ce qui est le choix par défaut. La feuille dit si elles partent ou si elles restent, et la réponse a sa ligne « Licences de vidéo protégée ».
- **Effacer les données du site, sous-domaines** : avec « Sous-domaines », le stockage de tous les sous-domaines qui ont des données dans le profil part, même ceux qu'aucun onglet n'a montrés. La réponse a une ligne « Sous-domaines » : le nombre trouvé, ou un échec si la liste n'a pas pu être lue.
- **Conteneurs supprimés** : le dossier d'un conteneur supprimé, que Lucium gardait tant qu'une copie de l'état faite avant une restauration le nommait, est supprimé au lancement quand rien n'y a été écrit depuis 30 jours. Le journal le note.
- **Barre d'annotation** : elle suit l'apparence claire ou sombre, comme le reste de l'interface, au lieu de rester un panneau blanc.
- **Second raccourci** : cinq commandes dont le raccourci ne se tape pas tel quel sur un clavier français, ou que macOS et des sites utilisent aussi, gardent ce raccourci et en ont un second : ⌃⌘← et ⌃⌘→ (page précédente, suivante), ⌥⌘K (aide des raccourcis), ⌃⌘X (effacer les données du site), ⌃⌘1 à ⌃⌘9 (espaces).
- **Menu Extensions** : « Effacer les données du domaine » est retiré. L'entrée faisait la même chose que « Effacer les données du site maintenant » du menu Archive (⌥⇧⌘X), qui reste.
- **Version retirée : l’application le dit.** Quand la version installée a été retirée, Lucium affiche « Cette version a été retirée » et indique la version à installer, dans l’avis de mise à jour et dans « Rechercher les mises à jour… ». La liste des versions retirées est lue dans le flux de mise à jour déjà consulté : aucune requête de plus.
- **« Mode lisible » devient « Contraste de la page »** : le bouton à trois modes qui assombrit ou éclaircit une page entière change de nom, dans les menus, les Réglages et la barre de commandes, où « mode lisible » le trouve encore. Le mode lecture, qui montre l'article seul, garde le sien. Aucun réglage n'est perdu.
- **Sessions et Signets, comme les autres listes** : une session ou un signet supprimé quitte la liste aussitôt et se reprend avec « Annuler » ou ⌘Z (huit secondes pour une session, six pour un signet), au lieu d'un second clic de confirmation. ↑ et ↓ passent d'une ligne à l'autre, et un clic sur une ligne restaure la session ou ouvre le signet.
- **Barre d'annotation, couleur de l'espace** : les boutons enfoncés de la barre et l'aperçu des zones où la déposer prennent la couleur d'accent de l'espace affiché dans la fenêtre annotée, en clair comme en sombre, au lieu d'un bleu fixe.
- **Effacement automatique des annotations** : les traits d'une page annotée peuvent s'effacer seuls, en fondu, après 3, 5, 10, 20 ou 30 secondes sans nouveau trait ni clic ; ⌘Z les rétablit. Le bouton minuterie de la barre, avant Annuler, choisit la durée ; le réglage est aussi dans Réglages › Outils et extensions. Désactivé par défaut.
- **Permission additionnelle dans l'application** : le fichier `ADDITIONAL-PERMISSION.txt` (la permission de l'article 7 de la GPL pour le module Widevine) est livré dans l'application, à côté de `LICENSE` et de `NOTICE`, qui en reprenait déjà le texte.

### Corrections

- **Infos et réglages du site, Retouches** : la ligne d'une Retouche a trois boutons distincts, toujours visibles : Modifier (un crayon, ouvre l'éditeur), Exporter (si le partage des Retouches est activé) et Supprimer (une corbeille, rouge au survol). Ils se dessinaient les uns sur les autres. Pour renommer, double-cliquez sur le nom ou appuyez sur F2.
- **Menus des Réglages** : un menu prend la largeur de la valeur qu'il affiche ; une valeur longue n'est plus coupée sous les flèches (« Automatique (langue du système) », « Téléchargements », « Après 12 heures »…). Dans Profils, le texte d'introduction ne colle plus au cadre « Régler en quelques questions ».
- **Effacer l'historique, espace mis de côté** : effacer l'historique d'un profil efface aussi les pages précédentes gardées avec les onglets archivés d'un espace mis de côté. Elles restaient dans le fichier d'état.
- **Fenêtre privée** : la demande d'autorisation d'un site (position, partage d'écran…) s'ouvre de nouveau dans le panneau de la fenêtre, et la réponse reste en mémoire pour cette fenêtre, au lieu d'une boîte du système qui ne retenait rien.
- **Champ des panneaux** : un panneau avec un champ (Modifier l'onglet…) ouvert au lancement de la fenêtre y place de nouveau le curseur ; ce qui est tapé aussitôt n'est plus perdu.
- **Recherche dans un site** : une recherche qu'un site de votre machine déclare en http (`localhost`, `127.0.0.1`) est de nouveau gardée après « Ajouter » ; la notice disait « Recherche ajoutée » sans rien ajouter.
- **Barre de commandes** : avec « Mots-clés avec « ! » » désactivé, « !mot-clé » ne lance plus de recherche dans un site, même pour un de vos mots-clés ; le mot-clé sans « ! » marche toujours.
- **Textes de licence** : l'application contient maintenant la licence d'Electron, les avis de Chromium, l'avis de droit d'auteur de Lucium et la liste des composants npm avec leurs licences, à côté du texte de la GPL. La version précédente était distribuée sans les deux premiers.
- **Boîtes de confirmation en anglais** : le bouton qui renonce (fermer une fenêtre de plusieurs onglets, effacer l'historique, vider l'archive, retirer une extension, choisir un appareil) s'appelle « Cancel » ; il disait « Undo », comme si l'action était déjà faite.
- **Raccourcis clavier** : l'enregistrement d'un raccourci retient la lettre tapée, quelle que soit la disposition du clavier. Sur un clavier AZERTY, ⌘A s'enregistrait « ⌘Q », la lettre qu'un clavier américain a à cet endroit. Une touche qu'un raccourci ne sait pas nommer (« ù », « $ ») n'en fait plus un autre.
- **Sélecteur d'onglets** : un raccourci ⌥ + lettre donné au sélecteur d'onglets (⌃Tab par défaut) répond sur un clavier AZERTY. ⌥A y donne « æ » : Lucium lisait la lettre qu'un clavier américain a à cet endroit, et le raccourci restait muet.
- **Sélecteur d'onglets, touche tapée tôt** : Échap, ou ⌃ relâché, à l'instant où le panneau de ⌃Tab apparaît n'est plus perdu. Le panneau restait affiché : Échap n'annulait rien, et relâcher ⌃ ouvrait ensuite l'onglet sélectionné.
- **Raccourcis réservés** : donner à une commande ⌘Q, ⌘C, ⌥⌘M ou le raccourci d'une extension est refusé, avec le nom de ce qui le tient. Avant, rien n'était dit et l'une des deux cessait de répondre. ⌘⌫ et ⌘⌦ peuvent maintenant être enregistrés comme raccourcis.
- **Raccourci en double** : quand deux commandes gardent le même raccourci, le menu le donne à celle que vous avez réglée en dernier. Avant, les deux le portaient, et celle qui répondait n'était pas toujours celle que vous veniez de régler.
- **Notes sous les raccourcis** : Réglages › Raccourcis dit sous un raccourci quand des sites l'utilisent aussi (⇧⌘X, ⌘/, ⌘]…), quand macOS le garde (⌃1 à ⌃9 avec Mission Control) et quand votre clavier ne donne pas sa touche seule (⌘[ et ⌘/ sur un clavier AZERTY).
- **Raccourcis dans les bulles** : les bulles de la barre d'outils, de la barre latérale et de la mini-fenêtre, et les lignes de la barre de commandes, affichent le raccourci tel que vous l'avez réglé. « Capturer une zone » affichait ⌥⌘Z, qui n'a jamais été son raccourci (c'est ⇧⌘2).
- **Annotation** : quand ⌥⌘P est déjà tenu par l'autre fonction d'annotation de Lucium (une page, ou une fenêtre partagée), la note le dit, au lieu de « déjà pris par une autre application ».
- **Lancement** : fermer la fenêtre dans la seconde qui suit le lancement n'écrit plus d'« erreur interne » dans le journal ; la feuille du premier lancement n'est plus ouverte sur une fenêtre déjà fermée.
- **Contrastes** : sur un site qui colore la barre d'outils (bleu, rouge ou vert de marque), les boutons et l'adresse prennent une encre foncée, lisible ; le panneau « Infos et réglages du site » et la fenêtre des téléchargements ont un fond plus sombre ; le bouton principal du guide de premier lancement se lit en apparence sombre.
- **Onglets ouverts par une extension** : un onglet qu'une extension ouvre en arrière-plan reste en arrière-plan. Il prenait la place de l'onglet affiché, et sa fermeture montrait l'onglet voisin au lieu de celui que vous regardiez (un volet d'extension pouvait aussi se fermer).
- **Volet latéral d'une extension** : il ne se ferme plus quand une autre extension règle son propre volet (ce qu'une extension fait à chaque redémarrage), ni quand sa propre extension le règle pour un onglet que vous ne regardez pas.
- **Extension qui envoie un onglet ailleurs** : `chrome.tabs.update` avec une adresse répond dès que la page commence à charger, comme le prévoit l'API des extensions. Il attendait la page et, si l'onglet chargeait encore la précédente, l'extension ne recevait rien et voyait une erreur dans sa console.
- **Icônes d'extensions** : quand la fenêtre est étroite, le menu du bouton » (les icônes en trop) compte l'écart entre deux icônes ; l'adresse garde ses 180 px au lieu d'être réduite par des icônes qui ne tenaient pas.
- **Onglet privé** : l'adresse ou la recherche tapée dans la barre de commandes au-dessus d'un onglet privé n'est plus comptée dans le classement de la barre, qui est enregistré avec vos onglets. Rien de ce qui y est tapé ou choisi n'est gardé.
- **Classement de la barre de commandes par profil** : les pages que vous choisissez souvent dans la barre remontent dans le profil où vous les avez choisies, et dans aucun autre. Effacer l'historique d'un profil ne vide que son classement. L'ancien classement, commun à tous les profils, repart de zéro.
- **Page oubliée, classement de la barre de commandes** : une page oubliée dans l'historique (⇧⌫ dans la barre, le panneau Historique, « Oublier ce jour ») quitte aussi le classement de la barre, où son adresse restait enregistrée. « Annuler » après ⇧⌫ la remet dans le classement, avec son rang.
- **Profil nommé « Private »** : il ne prend plus l'identifiant réservé à la fenêtre privée. Et si un tel profil existe déjà, une fenêtre privée n'utilise plus son moteur de recherche, son dossier de téléchargement ni son nom : elle suit le profil par défaut.
- **Suggestions de recherche** : ce que vous tapez dans la barre de commandes au-dessus d'un onglet privé, ou dans une fenêtre privée, ne part plus vers le moteur de recherche pour obtenir des suggestions. Les propositions de votre Mac restent : onglets ouverts, commandes, calculatrice.
- **Notifications des sites** : un site jamais autorisé ni refusé lit de nouveau « pas encore demandé » au lieu de « refusé », et peut proposer ses notifications. Après « Autoriser » sans « Se souvenir pour ce site », il lit « autorisé » jusqu'à la fermeture de l'onglet. Rien n'est gardé dans une fenêtre ou un onglet privé.
- **Bouton de paiement ou de connexion dans un cadre** : un clic sur un bouton placé dans un cadre d'un autre site (paiement, « Se connecter avec… ») ouvre de nouveau sa fenêtre. Elle était bloquée avec la notice « sans clic de votre part ». Un cadre qui n'a pas été cliqué n'ouvre toujours rien, et un clic ouvre une seule fenêtre.
- **Protection contre l'empreinte** : la fenêtre vide qu'une page ouvre pour y écrire (`window.open('')`) reçoit la même protection et les mêmes scriptlets que la page qui l'a ouverte. Elle n'en recevait aucune. Les cadres d'une page ne sont toujours pas couverts.
- **Traduction locale** : la mémoire de la session garde les traductions site par site. Un site ne peut plus savoir, par la vitesse d'une traduction, si une phrase a déjà été traduite ailleurs. Elle se vide aussi quand vous effacez les données d'un profil ou d'un site, ou l'historique.
- **Phrase secrète demandée pendant une autre question** : la demande de phrase secrète (restauration d'une exportation chiffrée) n'est plus perdue quand une boîte de page ou la relecture d'une extension passe avant elle ; elle s'ouvre ensuite.
- **Résumé d'un onglet privé** : le résumé s'ouvre dans un onglet privé lui aussi. Il s'ouvrait dans un onglet ordinaire, et le titre de la page privée était enregistré avec vos onglets.
- **Onglet privé et réglages par site** : le site d'un onglet privé n'est plus écrit dans les réglages enregistrés par « Désactiver les gestes de souris sur ce site », « Toujours autoriser sur ce site » (fenêtres bloquées) et « Désactiver le bloqueur pour ce site ». Ces choix n'y sont plus offerts.
- **Onglets privés, conteneurs et plusieurs fenêtres** : le Coup d'œil d'un lien s'ouvre dans le contexte de l'onglet où est le lien (vue scindée comprise), « Effacer le cache et actualiser » vide le cache de l'onglet affiché, et effacer les données d'un profil recharge ses onglets dans toutes les fenêtres.
- **Boîtes de confirmation** : Tab reste sur les boutons de la boîte au lieu d'atteindre les réglages placés derrière elle ; la boîte grandit avec son message, qui ne passe plus sous les boutons quand il fait quatre lignes.
- **Lecteur d'écran** : le bouton qui ferme le panneau latéral et, quand la barre d'outils est masquée, Précédent, Suivant, Recharger, les infos du site et l'étoile des favoris sont lus par leur nom et non par un caractère. Dans les Réglages, l'aide et le « i » d'une ligne sont lus avec son contrôle.
- **Clavier** : la largeur du panneau latéral se règle aux flèches ; le menu « + » et le menu du titre d'une Retouche se parcourent aux flèches et l'entrée choisie est lue ; le « i » des Réglages s'atteint avec Tab et affiche sa phrase ; le champ de recherche des raccourcis montre le focus.
- **Panneaux** : après la suppression d'un signet ou des cookies d'un site, le focus revient au panneau et Échap le ferme de nouveau.
- **Lecteur multimédia** : au clavier, la rangée du titre (« Image dans l'image », « Fermer ») s'ouvre quand le focus entre dans la barre ; Tab ne s'arrête plus sur des boutons invisibles.
- **Contrastes de la barre latérale** : le texte secondaire (onglets en veille, « Nouvel onglet », « Aujourd'hui », noms des favoris) est mesuré sur la couleur réelle de l'espace et se lit sur toutes, dont « Sable » et « Jaune » en apparence sombre. De même pour la page vide, la barre d'une vue scindée et l'en-tête de la Mini-fenêtre.
- **Fenêtre privée** : l'adresse de la barre d'outils se lit mieux sur son fond bleu.
- **« Toujours augmenter le contraste »** : le réglage renforce aussi les gris de la barre latérale et les contours des panneaux et des Réglages, comme le fait le réglage de macOS. Il n'agissait que sur une partie des couleurs.
- **Petits textes** : l'emplacement d'un résultat choisi dans la barre de commandes, l'aide d'un encadré des Réglages, les marques de coût, un raccourci désactivé et les lettres des raccourcis de la barre d'annotation sont plus lisibles.
- **Interface en anglais** : la feuille « Créer un raccourci pour ce site » disait ses erreurs en français, le bouton de taille de l'éditeur de Retouches affichait « Taille », et une fenêtre surgissante sans adresse s'intitulait « adresse inconnue ». Les trois suivent la langue de l'interface.
- **Anglais** : le verrou et Touch ID disent « passphrase » partout, la page des extensions dit « Allow in Private Windows », et l'aide de création d'espace ne conseille plus un mot français ; les icônes proposées d'après le nom connaissent les mots anglais (« vacation », « work », « school »).
- **Aide › Premiers pas** : ouvre le README en français quand l'interface est en français (il s'ouvrait en anglais). La documentation technique d'Aide › Documentation reste en français, et le réglage de la langue le dit.
- **Cookies par site** : « 1 n'a pas pu l'être », « sauf 1 site gardé » : les phrases s'accordent avec leur nombre ; la question avant de tout retirer est claire quand la liste « Garder toujours » est vide, et un profil sans cookie n'affiche plus « aucun cookie sur 0 site. ».
- **Réglages › Listes de filtres** : la note sur la syntaxe des filtres tient en une phrase ; elle était coupée en trois colonnes autour de `##+js(…)`.
- **Créer un raccourci pour ce site** : la feuille ne s'affiche qu'une fois les raccourcis existants connus ; un enregistrement trop tôt aurait remplacé toute la liste.
- **Veille** : un onglet réveillé retrouve ses pages précédentes et suivantes. Avant, la mise en veille qui libère la mémoire (le mode par défaut) et la fenêtre principale refermée vidaient les boutons Précédent et Suivant. La liste reste en mémoire : après une relance de Lucium, un onglet repart de sa seule adresse.
- **Conteneurs d'onglets** : après Aide › Restaurer les données…, un conteneur créé depuis l'export garde ses cookies et son stockage tant que la copie faite avant la restauration existe. Avant, le lancement suivant les effaçait, et remettre cette copie rendait un conteneur vide.
- **Historique et cookies par site** : changer d'espace pendant que le panneau est ouvert ne fait plus agir « Oublier », « Oublier ce jour » ou « Nettoyer » sur un autre profil que celui de la liste affichée. Le panneau relit la liste du nouveau profil, et la confirmation « Effacer les données de navigation » se referme.
- **Notes** : une note qui contient un lien `mailto:` avec un `%` mal formé (une adresse collée depuis une page en Latin-1, un `.md` importé) s'ouvre de nouveau. Avant, elle ne pouvait plus être lue, modifiée ni exportée, seulement supprimée.
- **Effacer les données d'un profil** : ses onglets se rechargent dans toutes les fenêtres, pas seulement dans celle d'où part l'effacement. Avant, une autre fenêtre continuait d'afficher une page encore connectée.
- **Fond d'un espace** : « Supprimer » laisse sur le disque l'image ou la vidéo qu'une copie de session, une copie faite avant une restauration ou un autre espace nomme encore, pour que la restauration de cette copie retrouve son fond. Le fichier part à un lancement suivant, quand plus rien ne le nomme.
- **Extensions, performance** : avec une extension installée, chaque page web ne lit plus deux fois le script qui donne leurs API aux extensions (il ne tourne plus que dans leurs pages), et ce script pèse 18 Ko au lieu de 952 Ko : les workers et les pages d'extension démarrent sans lire les textes de l'interface.
- **Contraste de la page, images de fond** : en Sombre ou en Clair, une image de fond déclarée par une feuille de style rangée dans un autre dossier que la page (`url(../img/x.png)`) est cherchée à partir de l'adresse de cette feuille, et plus de celle de la page : l'image manquait, et le site recevait une demande pour un fichier inexistant.
- **IPv6 dans la version officielle** : le README ne dit plus que la version officielle désactive l'IPv6 et qu'un site qui ne répond qu'en IPv6 ne s'y charge pas. Le commutateur posé pour cela (`--disable-ipv6`) n'est plus lu par Chromium : il ne changeait rien, et il est retiré.
- **Questions des sites** : garder l'écran allumé pendant un appel ou une vidéo, conserver ses données hors ligne et les envoyer au retour du réseau ne font plus l'objet d'une question. Les autres demandes sont posées en clair (cookies dans une page intégrée, réseau local, polices, sortie audio…), et plus par leur nom technique.
- **Liens vers une autre application** : un lien « Ouvrir dans l'application » (Zoom, Teams, Slack, VS Code, Spotify…) ne reste plus sans effet. Lucium demande si le site peut ouvrir l'application, en nommant le type de lien (`zoommtg:`), à chaque fois ; si aucune application ne répond, une notice le dit.
- **Liens vers une autre application, « Toujours ouvrir »** : après un clic sur un tel lien, la question propose la case « Toujours ouvrir les liens de ce type depuis ce site ». Le oui vaut pour ce site et ce type de lien seulement, jamais pour un onglet privé, et se retire dans Réglages › Vie privée et sécurité, avec les autorisations des sites.
- **Signaler un problème** : le rapport tient dans le formulaire de la page Communauté du site (16 000 caractères au plus ; le formulaire en accepte 20 000 et aucun fichier). Quand le journal est plein, les lignes les plus récentes sont gardées et le rapport dit combien de plus anciennes sont laissées de côté.
- **Installer une extension** : dans la feuille qui liste ce que l'extension demande, Tab reste entre « Annuler » et le bouton d'ajout. Il atteignait les commandes de la fenêtre restées sous le voile, où Espace agissait sur ce qu'on ne voit pas.
- **Question laissée sans réponse** : ouvrir un panneau (la barre de commandes, les téléchargements…) par-dessus une demande de permission, une connexion demandée par un serveur, la relecture d'une extension ou une phrase secrète ne la fait plus disparaître. Elle revient à la fermeture du panneau ; avant, la page attendait sans fin.
- **Onglet déplacé ou parti sur un autre site** : « Créer un raccourci pour ce site » propose le site que l'onglet affiche, plus celui de son ouverture. Un lien qui ouvre un onglet et « Rechercher la sélection » l'ouvrent dans l'espace où se trouve l'onglet, plus dans celui où il avait été créé.
- **Téléchargements d'un onglet privé ou d'un conteneur** : « Ouvrir sans l'enregistrer » n'y garde plus le fichier pour de bon, « Demander où enregistrer chaque fichier » y pose sa question, et le fichier va dans le dossier de téléchargement du profil de l'espace. Ces trois réglages n'y étaient pas appliqués.
- **Onglet privé dans la barre de commandes** : ⌘↩ sur la ligne d'un onglet privé ouvre sa page dans un nouvel onglet privé. Elle s'ouvrait dans un onglet ordinaire, et son adresse entrait dans l'état enregistré et dans l'historique.
- **Annuler un oubli dans la barre de commandes** : après ⇧⌫ sur une page de l'historique, la barre propose « Annuler » pendant cinq secondes (le bouton, ou ⌘Z). La page revient dans l'historique telle qu'elle était, avec son titre, ses visites et sa date.
- **Coup d'œil** : « Copier l'adresse » retire les paramètres de suivi quand le réglage « Retirer les paramètres de suivi des liens copiés » est actif, comme les autres copies d'adresse. Si la copie échoue, une notice le dit.
- **Personnaliser l'espace** : « Rétablir » remet aussi le fond de l'espace (l'image ou la vidéo, son voile, la couleur du texte) tel qu'il était à l'ouverture du panneau, et retire un fond ajouté à un espace qui n'en avait pas. Le bouton s'active quand seul le fond a changé.
- **Recherche dans un site** : dans la barre de commandes, ce que vous tapez après la pastille d'un site (« YouTube », un mot-clé à vous) n'est plus envoyé lettre après lettre au moteur de recherche par défaut pour ses suggestions. Seul le site choisi reçoit la recherche, à l'envoi.
- **Signets** : modifier un signet avec une adresse refusée (pas une page web, ou déjà celle d'un autre signet) laisse le formulaire ouvert et dit pourquoi sous le champ de l'adresse, que les lecteurs d'écran lisent avec lui. Avant, le formulaire se fermait et la modification était perdue sans message.
- **Éditeur de thème** : Échap et « Réinitialiser » retirent le fond ajouté à un espace qui n'en avait pas à l'ouverture du panneau. Le fond restait.
- **Panneau des ressources** : tant que le pointeur est sur la liste, les lignes gardent leur place et seuls les chiffres changent. Elles se reclassaient toutes les 2 s, et ☾ ou ✕ pouvait agir sur un autre onglet que celui visé.
- **Import depuis un autre navigateur** : pendant la lecture, le navigateur, le profil et les cases à cocher ne se changent plus. L'aperçu qui arrivait pouvait ne plus correspondre à ce qui était coché, et « Confirmer l'import » importait autre chose que ce que la feuille montrait.
- **Global Privacy Control** : l'en-tête `Sec-GPC: 1` part aussi avec l'ouverture d'une connexion WebSocket. Il n'accompagnait que les requêtes http et https d'une page.
- **Global Privacy Control, requêtes de Lucium** : quand le réglage est activé, `Sec-GPC: 1` part aussi avec ce que Lucium demande lui-même : les versions, les listes de filtres, les icônes des sites, le catalogue de traduction et le Chrome Web Store. Seules les pages le portaient.
- **Copies automatiques** : la copie « À la fermeture » est faite aussi quand le Mac s'éteint et que Lucium doit s'arrêter sans attendre. Elle manquait dans ce cas ; vos onglets, eux, étaient bien enregistrés.
- **Interface qui ne répond plus** : quand l'interface s'arrête plusieurs fois de suite et n'est plus rechargée, une notification du Mac le dit et rappelle que vos onglets sont enregistrés. La fenêtre restait vide, sans un mot.
- **Traduction locale** : un modèle posé à la main puis remplacé retraduit les textes déjà vus, au lieu de resservir ceux de l'ancien modèle jusqu'à la fermeture. Dans un dossier des modèles choisi par vous, un sous-dossier nommé comme une paire de langues qui n'est pas un modèle n'est plus supprimé : il est mis de côté.
- **Exporter les données** : le panneau dit aussi ce que l'export ne contient pas (scripts utilisateur, listes de filtres, images et fonds des espaces), que les notes n'y vont que si leur fonction est activée, et que les réglages nomment des sites. Le README dit ce que l'effacement d'un site laisse (vidéos protégées).
- **Textes de l'interface** : une centaine de phrases relues, en français et en anglais : accords et pluriels (« 12 messages non lus »), phrases obscures réécrites, vocabulaire du code retiré, noms des volets de macOS tels que le système les écrit, adresses d'exemple en example.org.
- **Menus** : « Imprimer… », « Enregistrer la page sous… », « Nouveau profil… » et « Renommer l'espace… » ont leurs points de suspension ; « Replier les dossiers épinglés » et « Vider les onglets du jour » disent ce qu'ils font.
- **Menu Affichage** : « Caster », qui ne pouvait qu'annoncer que la fonction n'existe pas, est retiré avec sa boîte. Pour afficher une page sur un autre écran, utilisez la recopie d'écran de macOS ; l'aide le dit. « Notifications récentes » n'est plus au milieu des commandes d'actualisation.
- **Lecteur d'écran, langue** : la mini-fenêtre, les barres de l'annotation et du partage de fenêtre et la vue partagée annoncent leur langue. En interface anglaise, elles étaient lues avec la voix française.
- **Lecteur d'écran, noms et états** : l'icône de globe d'une page sans icône n'est plus lue avant le titre ; le chargement et la pastille de messages non lus d'un onglet sont annoncés ; deux lignes du panneau du site sont des interrupteurs ; la feuille « Raccourci pour ce site » est une boîte de dialogue nommée.
- **Clavier** : dans la feuille des raccourcis, Tab ne s'arrête plus sur chacune des trente lignes ; dans la vidéo flottante, Espace sur un bouton atteint au clavier active ce bouton (« Fermer » ferme) au lieu de mettre en pause.
- **Contrastes** : la lettre qui remplace une icône absente, les textes d'une extension désactivée, le détail de la ligne choisie dans la mini-fenêtre et la recherche d'onglets, et les touches des infobulles atteignent 4,5:1.
- **Lecteur d'écran, boutons répétés** : dans les Réglages et l'historique, « Retirer », « Modifier », « Oublier » ou « Désinstaller » disent sur quoi ils agissent (« Retirer exemple.fr »). Dans la liste des boutons, ils portaient tous le même nom.
- **Lecteur d'écran, noms** : le filtre de « Lire plus tard » a un nom, les pastilles du voile et du texte d'un fond d'espace se nomment par leur couleur et non par un code, le journal de l'onglet Moteur est annoncé. « Afficher », « Lire » et « Pause » ne sont plus lus « enfoncé ».
- **Écran de verrouillage** : pendant un délai d'attente, le message est lu une fois. Il était relu à chaque seconde du compte à rebours.
- **Champs refusés** : dans cinq formulaires (sites jamais bloqués, sites gardés au nettoyage des cookies, adresse d'un moteur de recherche…), le champ en erreur est relié à son message, qui est relu quand on revient sur le champ.
- **Barre de commandes** : le nombre de résultats est annoncé au lecteur d'écran, et ⇧Tab quitte le champ même quand une recherche de site est proposée.
- **Clavier, suite** : ⇧F10 sur « Précédent » ou « Suivant » ouvre la liste des pages de l'onglet ; les flèches parcourent les groupes de choix (icône de l'application, voile, harmonie du thème, icône d'un onglet) ; Échap referme une infobulle ; au premier lancement, le titre de l'étape affichée prend le focus.
- **Lancement** : les restes d'un import interrompu sont nettoyés trente secondes après le lancement, et non plus avant l'affichage de la première fenêtre.
- **Vidéos protégées** : quand le module Widevine arrive après les deux minutes d'attente (connexion lente), une seconde notice dit que les vidéos se lisent, au lieu de laisser la première annoncer une panne qui n'en est plus une.
- **Traces dans les pages** : les repères de liens des touches Vim, la Gomme, la vidéo flottante, un script utilisateur en échec et l'erreur qui arrête un script bloqué ne laissent plus dans la page ni balise, ni variable, ni attribut, ni message au nom du navigateur. Un site pouvait s'en servir pour reconnaître Lucium.
- **Tracé des gestes de souris** : une règle de style de la page ne peut plus le masquer ni le déplacer.
- **Effacer les données d'un profil** : les cookies de la session de l'interface partent aussi, avec les icônes. Rien dans les Réglages ne les effaçait.
- **Certificat client** : quand un serveur en demande un (mTLS, carte à puce), une notification dit que Lucium n'en présente aucun et que la connexion peut échouer, une fois par serveur. Seul le journal le notait.
- **Extensions** : `Object.defineProperty`, retenu pendant le chargement d'une extension sans certaines permissions, lui est toujours rendu intact, même quand la bibliothèque d'extensions s'arrête en route.
- **Interface en anglais** : les textes anglais sont relus. Les tournures calquées du français sont réécrites, une chose garde un seul mot (« log », « backup », « turned off », « Picture in Picture »), les menus et les commandes sont en casse de titre, les infobulles et les boutons des pages d'erreur en casse de phrase.
- **Un nom par chose, suite** : « Copier l'adresse » remplace « Copier l'URL », « Rechercher les mises à jour » est le seul verbe, « export » remplace « exportation », les menus disent « Fermer le volet web » et « Retirer un volet web », et la barre de la vue scindée dit « Défilement synchronisé » comme le menu.
- **Touches et gestes dans les textes** : « ⇧-clic », « ⌥⌘-clic », « ⌘Z » et « ⇧F10 » s'écrivent avec les signes du clavier du Mac, dans l'ordre des menus (« ⌃⇧Tab »), au lieu de « Maj + clic », « Cmd/Ctrl+Z » ou « touche Menu », qu'un Mac n'a pas.
- **Phrases accordées avec leur nombre** : les boîtes « Vider l'archive » et « Supprimer l'espace », la question de la restauration des données et trois notices accordent la phrase avec le nombre. Elles disaient « 1 onglet(s) seront fermés ».
- **Gestionnaire de tâches** : la part de processeur s'écrit dans la langue de l'interface, « 6,4 % » en français et « 6.4% » en anglais. Elle s'écrivait « 6.4 % » dans les deux.
- **Tailles, pourcentages et dates en anglais** : avec l'interface en anglais, un téléchargement s'écrit « 3.4 MB » et « 12 KB/s » (et non « 3,4 Mo »), le zoom d'un site, la taille d'une Retouche et la taille de l'interface « 110% », la date d'un élément de dossier vivant et celle du pied d'un PDF enregistré sont en anglais.
- **Nom automatique d'une session, en anglais** : il écrit le mois en lettres, « Session from 10 Nov 2026 at 14:32 ». « 10/11/2026 » se lisait 10 novembre ou 11 octobre selon le lecteur. Le nom français ne change pas.
- **Un nom par chose, suite** : en anglais, les onglets du jour sont partout « Today tabs » (plus « tabs of the day »), l'infobulle des flèches dit « Back » et « Forward » comme le menu, et une phrase française reprise ailleurs a la même traduction. En français, les notes de mise à jour disent « cette version » et non « cette build ».
- **Raccourci pour un site** : la feuille « Créer un raccourci pour ce site… » énonce la règle du mot-clé et celle de l'adresse avec les phrases des Réglages. Les deux formulaires refusaient la même saisie avec deux règles dites autrement.
- **Autorisations d'une extension** : la feuille d'installation dit « Lire vos favoris et vos onglets épinglés » pour l'API des signets, qui ne modifie rien dans Lucium. Elle disait « Lire et modifier vos favoris ».
- **Proposition de mise à jour** : les notes ne sont plus coupées au milieu d'un mot, mais après un titre entier. Avec l'interface en anglais, elles sont en anglais et « Télécharger manuellement » ouvre la page de téléchargement en anglais. Elles étaient en français pour tout le monde.
- **Copies de session** : une copie faite avec « Faire une copie maintenant » et celle d'avant une restauration ne sont plus supprimées par les copies automatiques suivantes. Elles sont comptées à part : les dix plus récentes restent. Le nombre des Réglages ne vaut que pour les copies automatiques.
- **Fichier d'état mis de côté** : les copies automatiques de la session perdue ne sont plus chassées par celles de l'état neuf. L'avis de lancement vous envoie les chercher : elles restent dans Fichier › Sessions… tant que le fichier mis de côté existe.
- **Image d'un espace ou d'un onglet** : elle n'est plus supprimée du disque tant qu'une copie de session ou la copie faite avant une restauration la nomme. Remettre cette copie ramène l'image ; avant, l'espace revenait avec son emoji.
- **Profil manquant** : avant de remettre les espaces sur le profil par défaut, Lucium copie le fichier d'état, et la boîte nomme cette copie. Si le dossier du profil revient, Aide › Restaurer les données… remet chaque espace sur son profil.
- **Restaurer les données** : la question dit ce qu'un export ne contient pas (historique, cookies, mots de passe, scripts utilisateur, règles de vos listes de filtres, images et fonds des espaces).
- **Emoji d'un espace** : un fichier d'état modifié à la main ou un import ne peut plus mettre un mot à la place de l'emoji d'un espace. Un seul emoji, une seule lettre ou un seul chiffre sont gardés ; le reste devient ✨.
- **Sites en IPv6** : un site ouvert par son adresse IPv6 (`http://[::1]:3000`) peut être ajouté aux sites gardés éveillés et aux sites sans blocage. L'adresse était refusée comme invalide.
- **Extensions du magasin** : leur dossier, dans les données de Lucium, n'est plus lisible par les autres comptes de ce Mac, comme le reste du dossier.
- **Apparence automatique** : le Coup d'œil, l'éditeur de thème, la mini-fenêtre et la feuille « Nouvel espace » suivent le passage de macOS du clair au sombre pendant qu'ils sont ouverts. Ils gardaient l'apparence qu'ils avaient à l'ouverture jusqu'à ce qu'autre chose les redessine.
- **Fond d'un espace** : l'aperçu montre le fichier que l'espace a maintenant. Après deux changements de fond rapprochés, la lecture du premier fichier, arrivée en retard, pouvait remplacer l'aperçu du second.
- **Extensions, écouteur bloquant** : une extension qui pose un écouteur `webRequest` « blocking » en est avertie dans sa console, et le journal de Lucium le note : l'écouteur est informé des requêtes, mais sa réponse n'est pas appliquée. Rien ne le disait.
- **Mise à jour d'une extension acceptée** : si la nouvelle version ne peut pas être mise en place (disque plein, dossier protégé), la version installée est rechargée aussitôt et un message le dit. L'extension restait arrêtée jusqu'au lancement suivant, sans explication.
- **Contraste de la page** : sur une page qui change une couleur sans fin par script, le moteur n'écrit plus une règle de plus à chaque valeur. À 5 000 règles il cesse de lire les éléments (les feuilles recolorées restent), et ses mémoires de couleurs et d'images sont bornées.
- **Reprise des téléchargements, fichier terminé** : un téléchargement qui se termine pendant la fermeture de la fenêtre ne laisse plus son enregistrement, et un fichier aussi long que le téléchargement entier n'est jamais tronqué ni supprimé (reprise, ligne retirée, 72 heures, réglage désactivé). Il pouvait passer pour un fichier partiel et être supprimé.
- **Reprise des téléchargements, fichier des enregistrements** : une écriture qui échoue ne laisse plus de `download-resume.json.tmp` à côté du fichier, et désactiver le réglage retire celui qui restait. Cette copie gardait les adresses des téléchargements, jetons compris.
- **Icône d'un onglet privé** : une icône de plus de 256 Ko est refusée avant d'être lue en entier, et une icône lente ne se pose plus sur la page où l'onglet est allé entre-temps.
- **Fenêtre de connexion d'une extension** : ses boîtes de dialogue répétées peuvent être coupées, et elle ne joue aucun son sans geste, même cachée. ⌘W ferme cette fenêtre et ⌘R la recharge, au lieu d'agir sur l'onglet derrière.
- **Export Markdown, notice** : la ligne qui dit qu'un contenu n'a pas été converti suit la langue de l'interface. Elle était toujours en français.
- **Pages surveillées** : le texte est lu hors de portée de la page et coupé à 200 000 caractères par Lucium lui-même. Une page pouvait en remettre des dizaines de mégaoctets à chaque passage.
- **Extensions du Web Store, manifeste** : quand Lucium ajoute son script aux scripts de contenu d'une extension, le manifeste est remplacé d'un seul geste, et un manifeste tronqué est refait depuis la copie gardée à côté. Un arrêt au milieu laissait une extension qui ne se chargeait plus avant d'être réinstallée.
- **Recherche par expression régulière** : une page qui remet plus de texte qu'une recherche n'en lit (4 millions de caractères) est refusée avant que l'expression tourne.
- **Traduction locale, page quittée** : une traduction qui attendait son tour, ou qui interrogeait macOS sur les langues, ne se lance plus si l'onglet est passé à une autre page ou si l'original a été demandé. L'autre page était traduite avec les mauvaises langues, et ses phrases rangées sous le premier site.
- **Traduction locale, « Arrêter »** : « Arrêter » pendant le chargement d'un modèle arrête ce chargement aussitôt. Le panneau répondait « occupé » et les autres traductions attendaient la fin du chargement, jusqu'à deux minutes.
- **Raccourcis des extensions, noms de touches** : une touche suggérée nommée comme un membre que tout objet possède (`constructor`, `toString`) n'est plus prise pour une touche. Le menu Extensions et les Réglages recevaient un raccourci qui ne voulait rien dire ; le menu n'accepte plus que des modificateurs et une touche.
- **Textes en anglais** : avec l'interface en anglais, quatre textes restaient en français : le dossier des favoris donné aux extensions, le nom d'un groupe d'onglets sans titre, le nom par défaut d'un dossier en direct, et le détail « Action » du rechargement automatique dans la barre de commandes.
- **Identification HTTP sans chiffrement** : avec le schéma Digest sur une connexion en clair, le panneau prévient maintenant que la connexion n'est pas chiffrée, avec un texte à lui : le mot de passe n'est pas envoyé tel quel, mais ce qui est envoyé peut suffire à le retrouver.
- **Coller dans une note** : coller un bloc de code fait de dizaines de milliers de lignes vides suivies d'un caractère ne fige plus la fenêtre. Le bloc est d'abord coupé à la taille d'un collage, et ses fins de ligne en trop sont retirées sans expression régulière.
- **Copie de session illisible** : quand la réparation d'une copie de session ou d'un fichier à restaurer échoue, la raison est écrite dans le journal, et la copie est écartée pour ce motif. Avant, l'erreur disparaissait et la copie était dite « sans espace ni onglet utilisable ».
- **Dossiers imbriqués par milliers** : un fichier d'état, un export ou une copie de session où des milliers de dossiers sont chacun dans le précédent se lit sans erreur de pile ; les dossiers sont ramenés à quatre niveaux. Lucium lit au plus 5 000 dossiers d'un fichier, les premiers.
- **Retouches avec un script** : le script que vous tapez est gardé au fil de la frappe comme un brouillon à part : rien n'est perdu si Lucium se ferme, et aucune page n'exécute un script à moitié tapé. Les pages exécutent le dernier script enregistré (« Enregistrer le script ») ; « Lancer l'aperçu » essaie le brouillon une fois dans la page affichée.
- **Gomme** : une modification faite dans le panneau de la Retouche pendant que la Gomme est active n'efface plus les éléments que vous venez de masquer.
- **Précédent et Suivant** : un clic droit ou un ⌃-clic sur ces boutons n'arme plus l'appui long. Le menu des pages ne peut plus s'ouvrir une seconde fois après avoir été refermé.
- **Réglages, cartes animées** : le dessin d'une carte est caché aux lecteurs d'écran, qui en lisaient les mots à la suite (fausse adresse, touches, états « avant » et « après »). Le nom de la carte et sa légende disent l'effet.
- **Son d'un onglet** : pour un lecteur d'écran, le bouton s'appelle « Couper le son de l'onglet » et dit s'il est enfoncé. Il portait le nom de l'état (« Son coupé »), sans dire qu'un appui rétablit le son.
- **Réglages › Outils web** : le titre « Résumé de page par un modèle local » n'est plus écrit deux fois de suite.
- **Test de connexion à Ollama** : si la demande n'aboutit pas, le bouton revient et la ligne dit l'échec. Il restait grisé sur « Test de la connexion… » jusqu'à la réouverture du volet.
- **Mini-fenêtre et application web, en anglais** : avec l'interface en anglais, l'en-tête d'un site ouvert comme application, le sélecteur d'espaces et le plateau de téléchargements de la mini-fenêtre ne restent plus en français, et un lecteur d'écran ne les lit plus avec la voix française.
- **Lire plus tard, suppressions annulables** : une page supprimée, ou la liste vidée, se reprend pendant six secondes avec « Annuler », comme dans les notes. À la confirmation de « Tout effacer », « Annuler » prend la place du premier bouton : un double-clic ne vide plus rien.
- **Lire plus tard, dossiers au clavier** : deux boutons montent et descendent une page dans son dossier (seul le glisser-déposer le permettait), et le champ « Nouveau dossier » a un nom pour les lecteurs d'écran.
- **Notes, texte abandonné** : une note quittée avec un texte non enregistré (Échap, « Annuler », « Terminé ») se reprend pendant six secondes. « Terminé » abandonne d'abord la note et laisse le panneau ouvert ; un second clic le ferme.
- **Cookies d'un site, modèle de traduction** : « Supprimer » demande un second clic avant de retirer les cookies d'un site ou un modèle de traduction, comme « Nettoyer » le fait déjà.
- **DNS chiffré, « Autre adresse »** : l'adresse est enregistrée quand vous quittez le champ ou appuyez sur Entrée, et plus à chaque frappe : les adresses de passage (`https://d/`, un autre domaine) ne sont plus mises en service. Une adresse refusée dit pourquoi, et que la précédente reste utilisée.
- **Demandes qui échouent** : le gestionnaire de tâches dit pourquoi sa liste est vide ou pourquoi un processus n'a pas pu être arrêté ; la feuille « Nouvel espace » ne reste plus sur « Création… » ; « Définir comme navigateur par défaut » de l'accueil ne reste plus grisé ; « Trouver et remplacer » dit qu'un remplacement a échoué.
- **Textes et tris** : en anglais, le panneau de traduction écrit « Models folder: » sans espace avant les deux-points ; les extensions des Réglages et les espaces du gestionnaire de tâches sont triés selon la langue de l'interface.
- **Barre de commandes, ⇧⌫** : la touche n'oublie une page de l'historique que si sa ligne a été choisie aux flèches ; pendant la frappe, elle efface une lettre. La barre dit que la page est oubliée, et le dit aussi quand l'oubli ou la lecture de l'historique échoue.
- **Mots de passe, générateur** : la longueur se tape au clavier. Elle était ramenée entre 8 et 128 à chaque frappe (« 3 » donnait 8, puis « 2 » donnait 82) ; elle l'est maintenant en quittant le champ ou sur « Générer ».
- **Mots de passe, trop d'essais** : le délai d'attente se décompte à l'écran et « Déverrouiller » reste éteint jusqu'à son terme. Le nombre restait figé, et un essai fait trop tôt partait pour être refusé.
- **Mots de passe, verrouillage** : ce qui a été tapé pendant que le coffre était ouvert (phrase actuelle, nouvelle, d'export ou de suppression, mot de passe généré) est effacé de la page dès que le coffre est verrouillé.
- **Messages d'erreur** : « Effacer les données du site », Réglages › Verrouillage et la page des extensions montrent la phrase de l'erreur, sans le préfixe technique « Error invoking remote method… » ni le nom du canal.
- **Premier lancement** : pendant l'import, « Plus tard », Échap et un clic hors de la feuille ne la ferment plus : le compte rendu et « Annuler l'import » ne sont plus perdus. Deux clics rapprochés ne lancent qu'un import, et des choix qui n'ont pas pu être enregistrés sont dits.
- **Panneau des ressources** : « Onglet mis en veille » et « Onglet fermé » ne sont dits qu'une fois la chose faite. Pour un onglet refusé ou une demande perdue, le panneau dit que l'onglet n'a pas pu être mis en veille ou fermé.
- **Partage de fenêtre annoté** : quand une demande de la fenêtre de commande échoue (liste des fenêtres, démarrage, arrêt, mode passage, outil), elle le dit au lieu de garder « Partage en cours », et l'erreur arrive dans État de Lucium.
- **Réglages, Contrôle du trafic aérien** : à l'ouverture, le curseur est dans le champ du site. Il était sur « Retirer » de la première règle, qu'Entrée supprimait.
- **Effacer les données du site, limite** : au-delà de 20 sites, ceux qui sont collés ou tapés en trop sont refusés tout de suite, avec la phrase qui le dit. Une longue liste devenait autant d'étiquettes et de demandes de comptage des cookies.
- **Personnaliser l'espace, profil** : choisir un autre profil pour un espace qui a des onglets demande une confirmation, puisque tous ses onglets sont rechargés et déconnectés de leurs sites. Le choix dans le menu s'appliquait aussitôt.
- **Accessibilité** : la liste des profils est un groupe de boutons qui disent lequel est affiché ; la confirmation d'effacement garde le focus ; les aides des cases d'« Effacer les données du site », la raison d'un bouton éteint et le nom de l'espace d'un onglet dans la barre de commandes sont lus.
- **Échecs dits** : un profil qui n'a pas pu être créé et un dossier de téléchargement qui n'a pas pu être choisi le disent à l'écran, au lieu d'un bouton qui ne fait rien.
- **Page des extensions, journal** : un journal ouvert qui reçoit des lignes ne fait défiler que sa propre liste, et seulement si vous étiez à la fin. La page ne bouge plus, et la lecture de lignes plus anciennes n'est plus interrompue.
- **Panneaux fermés** : un panneau fermé est retiré aussitôt de la mémoire de l'interface. Le mot de passe tapé, la capture ou la liste qu'il montrait ne restent plus jusqu'à l'ouverture du panneau suivant, et une suppression qui attendait « Annuler » (page de l'historique, espace) est faite dès la fermeture.
- **Panneau qui ne se dessine pas** : un panneau qui échoue à se dessiner ferme son calque, et la question qu'il portait (autorisation, identification) reçoit un refus. Il laissait un calque vide par-dessus la fenêtre et une question sans réponse.
- **Infos et réglages du site, fermeture** : un panneau ouvert juste après Échap sur ce panneau (barre de commandes, recherche dans la page) ne se referme plus tout seul.
- **Réglages › Raccourcis** : « Tout réinitialiser » peut être annulé, ce qui rend les raccourcis que vous aviez choisis. Chaque touche est annoncée avec le nom de sa commande, et le menu « Plus d'actions » se pilote au clavier (flèches, Échap).
- **Listes de filtres personnalisées** : « Retirer » demande confirmation avant de supprimer la liste et ses règles. Un échec du retrait ou de la mise à jour des listes est dit dans les Réglages.
- **Annotation de capture** : « Nouvelle capture » demande confirmation quand la capture porte des annotations, comme « Abandonner ». Un clic à côté de « Rétablir » ne perd plus le dessin.
- **Historique, « Oublier ce jour »** : toutes les pages du jour sont oubliées, et plus seulement celles que le panneau avait chargées. Le panneau dit quand il n'affiche que les 500 pages les plus récentes.
- **Modifier l'onglet** : ouvrir « Code QR », « Traduire », « Nommer la fenêtre » ou « Dossier en direct » n'envoie plus l'onglet vers l'adresse tapée dans le champ ; seul « Enregistrer » le fait. Une adresse qui ne peut pas être chargée, l'onglet étant en veille, est signalée.
- **Import** : la feuille ne se ferme plus pendant que l'import s'écrit, ni par son bouton, ni par Échap, ni par un clic au-dehors. La fermer n'arrêtait rien et faisait perdre le bouton « Annuler l'import ».
- **Infos et réglages du site, clavier** : le bouton qui efface les données du site porte ce nom pour un lecteur d'écran (il s'appelait « Plus »), la confirmation prend le focus, et « Annuler » sur la suppression d'une Retouche le rend à sa corbeille. « Image dans l'image automatique » dit qu'elle vaut pour tous les sites.
- **Échecs signalés** : quand le processus principal échoue, l'éditeur de thème (copier, coller, appliquer à tous les espaces, couleur du site), le panneau des espaces (mise de côté) et l'ajout d'une extension depuis le panneau du site le disent, au lieu d'un bouton sans effet.
- **Lecteur d'écran** : « Cette page ne déclare pas de couleur », dans l'éditeur de thème, est annoncée, et le temps de la vidéo flottante porte son nom.
- **Scripts utilisateur** : « Retirer » demande un second clic et dit que le code ne pourra pas être récupéré. Avant, un seul clic, juste à côté de « Voir le code », effaçait le script pour de bon, même un script collé à la main qui n'existait nulle part ailleurs.
- **Fond d'un espace, « Supprimer »** : le fichier n'est plus effacé tout de suite. Dans l'éditeur de thème, Échap ou « Réinitialiser » remettait l'espace sur un fichier disparu : fond vide et lecture impossible. Le fichier est supprimé à un lancement suivant, quand plus rien ne le nomme.
- **Dossier en direct** : « Source du dossier en direct » s'ouvre avec la source, ce qui est suivi et le nom du dossier. La feuille s'ouvrait vide et il fallait tout retaper pour changer un seul champ.
- **Proxy manuel** : l'adresse est enregistrée quand vous quittez le champ ou appuyez sur Entrée, plus à chaque frappe (le trafic partait un instant vers `hôte:8`, `hôte:80`, `hôte:808`). Tant que le proxy affiché n'est pas enregistré, les Réglages le disent. Un test de connexion qui n'a pas pu être lancé le dit aussi.
- **Demandes sans réponse** : le panneau Sessions dit quand la liste des copies automatiques n'a pas pu être lue, quand une restauration confirmée a échoué et quand une copie n'a pas pu être faite ; Réglages › Général dit quand Lucium n'a pas pu être défini comme navigateur par défaut. Avant, rien ne se passait et rien n'était dit.
- **Sessions, espace mis de côté** : pendant la confirmation de la suppression, le panneau écrit que l'espace, son thème et ses onglets partent avec la session. Ce n'était dit que dans une info-bulle, que ni le clavier ni un lecteur d'écran ne reçoivent.
- **Signets, grande bibliothèque** : la liste affiche les 200 premiers signets, puis les suivants à la demande ; la recherche porte toujours sur toute la bibliothèque. Après un gros import (jusqu'à 5 000 signets), le panneau tardait à s'ouvrir et la recherche saccadait.
- **Largeur de la barre latérale au clavier** : le bord de la barre latérale reçoit le focus et se règle avec ← et → (Maj pour un pas plus grand), Début et Fin ; un lecteur d'écran lit la largeur. Elle ne se réglait qu'à la souris.
- **Partage de fenêtre annoté, saisie en japonais, chinois ou coréen** : Entrée pendant la composition d'un texte choisit le caractère proposé au lieu de poser le texte à moitié saisi ; Échap abandonne la composition sans jeter le texte.
- **Annotation de la page, saisie en japonais, chinois ou coréen** : dans la zone de texte, Entrée pendant la composition choisit le caractère proposé et Échap abandonne la composition. La zone se fermait et posait le texte à moitié saisi.
- **En-tête de la mini-fenêtre** : le titre et l'adresse de la page s'affichent même quand la fenêtre s'ouvre sur un Mac très occupé. L'en-tête pouvait rester vide jusqu'au changement de page suivant. De même pour l'en-tête d'un site ouvert comme application et pour le plateau de téléchargements.
- **État de Lucium, erreurs de l'interface** : une erreur que le moteur ne détaille pas (boucle d'un `ResizeObserver`, script d'une autre origine) est écrite avec son message et sa place. Le journal n'écrivait que « null ».
- **Bord tiré puis changement d'application** : tirer le bord de la barre latérale, d'un panneau ou d'une vue scindée s'arrête quand la fenêtre n'est plus au premier plan ou que le système annule le pointeur.
- **Bulle d'aide orpheline** : la bulle d'un bouton disparaît quand le bouton disparaît sous le pointeur (un bouton du lecteur quand le son s'arrête, la tuile d'un onglet qui se ferme). Un tel bouton ne reçoit aucun signal de sortie du pointeur.
- **Fermer l'onglet** : « Fermer l'onglet » du menu d'un onglet, d'une sélection ou de la carte de survol archive maintenant l'onglet du jour, comme ⌘W. « Rouvrir le dernier onglet fermé » le retrouve.
- **Fermer les autres onglets du jour** : la page ouverte d'un favori et les autres volets de la vue scindée de l'onglet gardé restent ouverts, comme avec « Vider les onglets du jour ».
- **Fenêtres aux onglets indépendants** : mettre un espace de côté garde aussi les onglets que les autres fenêtres ont dans cet espace, et les rouvre avec lui. La question compte tous les onglets fermés, pour la mise de côté comme pour la suppression depuis le menu de l'espace.
- **Dossiers en direct** : la copie d'un dossier en direct faite au-delà de la limite de 20 est un dossier ordinaire, au lieu d'un dossier qui paraît en direct et n'est jamais relu.
- **Rétablir les réglages** : « Rétablir les valeurs par défaut » de la catégorie Outils garde l'adresse et le modèle Ollama que vous avez saisis. Il remet l'interrupteur et les curseurs à leur valeur d'origine.
- **Arbre d'onglets** : une très longue chaîne d'onglets ouverts l'un depuis l'autre, lue dans un fichier restauré, n'empêche plus la barre latérale de s'afficher.
- **Onglet en veille sous le pointeur** : son titre garde un contraste de 4,5:1 sur toutes les couleurs d'espace quand le pointeur passe sur sa ligne. Sur plusieurs couleurs sombres il descendait à 3,4:1 environ.
- **Restaurer les données, ce qui reste d'ici** : la question dit aussi que « Surveiller des pages », les commandes par adresse `lucium://` et la recherche automatique des mises à jour restent allumées ou éteintes comme sur cette installation.
- **Annotation de la page, gomme** : passée vite sur un trait, elle l'efface. Elle ne regardait que les points où le pointeur était signalé, et le moteur regroupe un mouvement rapide en un seul : la gomme sautait par-dessus le trait. Elle efface maintenant tout le long de son chemin.
- **Panneaux, premier affichage** : un panneau s'affiche dès sa première image avec l'état de sa fenêtre. Avec la barre latérale à droite, la fenêtre des téléchargements apparaissait un instant à gauche, sur la page, avant de rejoindre la barre latérale ; un Mac chargé faisait durer ce décalage.
- **Espace verrouillé, « Nouveau dossier »** : dans le menu Onglets, dans le menu de l'espace (clic droit ou en-tête) et dans le menu « + », l'entrée est grisée tant que l'espace est verrouillé, et son infobulle dit pourquoi. Elle restait active, et le clic était refusé par un avis.
- **Raccourcis clavier, « Réinitialiser » sur une ligne** : le raccourci par défaut revient, et un avis propose « Annuler la réinitialisation » pendant quelques secondes pour retrouver celui que vous aviez choisi, qui était perdu. ⌘Z fait de même, et reprend aussi « Tout réinitialiser » et le retrait des conflits tant que leur avis est affiché.
- **Onglet éveillé sous le pointeur** : son titre garde un contraste de 4,5:1 sur toutes les couleurs d'espace quand le pointeur passe sur sa ligne. « Sable » en sombre descendait à 4,46:1, et des couleurs claires choisies en sombre à 4,2:1. Le fond ne change pas : seul le texte devient un peu plus franc, là où il le faut.
- **Mise à jour retirée après son téléchargement** : quand le fichier de versions liste comme retirée la version déjà téléchargée (relu à la recherche suivante, par « Rechercher les mises à jour… » ou en quittant), elle n'est pas installée : Lucium efface ce qu'il avait préparé, le dit par un avis et propose la version à installer. Elle s'installait à la fermeture.

### Sécurité

- **Flux de mises à jour signé** : Lucium ne croit le fichier qui annonce une nouvelle version que s'il porte une signature faite avec une clé gravée dans l'application. Sans signature valide, sur le canal stable comme sur le canal de test, aucune mise à jour n'est proposée, aucune version n'est dite retirée, et « Rechercher les mises à jour… » le dit.
- **`chrome.debugger`** : une extension ne peut plus simuler le dépôt de fichiers sur une page (la page lisait alors n'importe quel fichier de votre disque), ni une touche qui colle votre presse-papiers dans la page.
- **Page locale** : une page ouverte depuis un fichier ne peut plus lire la réponse d'un site web en la demandant autrement (`fetch` en mode `same-origin` ou `no-cors`). Un worker partagé d'une page locale ne peut plus rien demander au web.
- **Certificat non valide** : un site qui a exigé une connexion sécurisée (HSTS) reste connu après un redémarrage de Lucium, pour la durée qu'il a demandée : « Continuer quand même » ne revient plus pour lui. Une fenêtre privée ne garde rien, et « Effacer les données » oublie ces sites.
- **Certificat non valide, à la fermeture** : la liste des sites qui exigent une connexion sécurisée (HSTS) est aussi écrite quand Lucium se ferme. Un site visité pour la première fois dans la dernière seconde n'est plus oublié au lancement suivant.

- **Moteur de Lucium** : la version distribuée quitte la préversion du moteur (45.0.0-alpha.14) pour sa version stable 45.2.1 (Chromium 156.0.8078.75), celle sur laquelle Lucium est testé, avec les correctifs de Chromium parus entre les deux. La construction refuse désormais un moteur de préversion.
- **Commutateurs de lancement** : l'application construite ne démarre plus avec le commutateur de test `--smoke`, ni avec ceux du débogage distant (`--remote-debugging-port`, `--remote-debugging-pipe`), ni avec ceux qui affaiblissent TLS, la résolution des noms, le trousseau ou le bac à sable ; elle ignore les variables de test.
- **Adresse affichée** : quand une page part vers une adresse de plus de 65 536 caractères (une redirection suffit), l'onglet affiche bien le nouveau site, avec l'adresse coupée. Il gardait le nom et la mention « Sécurisé » du site quitté au-dessus de la page d'un autre.
- **Onglets des extensions** : une extension qui demande un onglet à une adresse qui ne s'ouvre pas dans un onglet (`data:`, `blob:`) reçoit une erreur. Elle recevait à la place un onglet déjà ouvert, parfois celui d'un autre profil, qu'elle pouvait ensuite naviguer ou fermer.
- **Fichier local ouvert dans un onglet** : une page ouverte depuis un fichier (`file://`) ne lit plus, par `fetch` ou `XMLHttpRequest`, la réponse d'un site, d'un service de votre machine ou de votre réseau local, sauf si le serveur la partage avec tous. Elle affiche toujours ses images, styles et scripts, y compris ceux d'un site, comme une page enregistrée.
- **Mode développeur** : il n'accepte plus sans question un certificat non valide que pour un site de ce Mac ou du réseau local (`localhost`, `.local`, adresse privée). Un site d'internet mis en mode développeur garde sa page « Votre connexion n'est pas privée » et son « Continuer quand même ».
- **Certificat non valide** : un site qui exige une connexion sécurisée (HSTS) n'offre plus « Continuer quand même ». Lucium le sait pour les domaines entièrement préchargés (`.app`, `.dev`, `.page`, `.bank`…) et pour un site qui l'a demandé par son en-tête pendant la session.
- **Accès d'un site à vos fichiers** : la question nomme le fichier ou le dossier, et dit s'il sera lu ou modifié, au lieu de « utiliser « fileSystem » ». La case « Se souvenir » n'est plus offerte : un site redemande pour chaque fichier ou dossier.
- **Fichiers de l'application** : au lancement, Lucium compare les scripts qu'il charge dans les pages (lecture des formulaires de connexion, garde des pages, extensions) avec les empreintes scellées dans son archive. Si l'un d'eux a été modifié ou supprimé, il ne démarre pas et le dit.
- **Icône d'un onglet** : l'icône qu'une page déclare passe par le bloqueur avant d'être chargée par la barre latérale. Une page ne peut plus faire contacter un traqueur que le bloqueur refuse en le déclarant comme son icône ; l'onglet montre alors sa lettre.
- **Icônes des sites** : Lucium télécharge chaque icône une fois, dans le profil de l'onglet (ses cookies, son bloqueur), 256 Ko au plus et seulement une image. La barre latérale affiche cette copie et ne contacte plus aucun site ; elle chargeait chaque icône elle-même, hors du profil.
- **Verrouillage d'un espace** : quand l'espace affiché se verrouille seul (son verrou, ou la mise en veille du Mac), le Coup d'œil, le panneau latéral d'une extension, la recherche dans la page et le panneau ouvert se ferment. Ils restaient utilisables par-dessus l'écran de verrou.
- **Questions d'un onglet en arrière-plan** : une demande de permission, une connexion demandée par un serveur ou une boîte `prompt()` n'apparaît plus par-dessus un autre onglet, et l'onglet ne passe plus devant de lui-même. Une notice dit quel site attend ; la question s'ouvre quand vous y allez.
- **Coffre de mots de passe** : rien n'est rempli, ni proposé à l'enregistrement, sur une page dont le certificat non valide a été accepté (« Continuer quand même » ou mode développeur). Sur un réseau hostile, le mot de passe partait à celui qui interceptait la connexion.
- **Téléchargement en cours** : le fichier porte la marque « téléchargé depuis Internet » de macOS dès ses premiers octets, plus seulement une fois terminé. Un serveur qui laissait un téléchargement « en cours » sans fin livrait un fichier entier que Gatekeeper ne contrôlait pas.
- **Règles réseau des extensions** : une règle dont l'expression régulière peut prendre un temps sans fin sur une adresse choisie par une page (répétition dans une répétition, assertion avant ou arrière, référence arrière) est écartée à la lecture, avec une ligne dans le journal. Elle pouvait figer Lucium.
- **Panneau latéral d'une extension** : il ne s'ouvre plus à côté d'un onglet privé, ni dans une fenêtre privée, que la demande vienne de l'extension ou d'un clic sur son icône. L'extension recevait le numéro de l'onglet privé.
- **Scripts utilisateur et Retouches** : un code dont une ligne change le sens de lecture, ou qui contient une fin de ligne invisible (U+2028, U+2029), est refusé avec le numéro de la ligne : le code lu ne serait pas le code exécuté. Un autre caractère invisible (espace sans chasse, liaison d'un emoji composé) est accepté, avec un avertissement qui dit la ligne à relire.
- **Ouvrir sans l'enregistrer** : d'autres types de fichiers de macOS ne s'ouvrent plus depuis le dossier temporaire ni avec une application mémorisée : raccourcis vers un serveur (`.afploc`, `.smbloc`, `.vncloc`), panneaux de préférences, économiseurs d'écran, modules, pages enregistrées `.webarchive`, archives `.xip`.
- **Demande de permission** : un clic sur « Autoriser » qui arrive moins d'une demi-seconde après l'apparition de la bulle n'est pas pris pour une réponse ; la bulle reste. Une page ne peut plus vous faire cliquer vite à cet endroit, puis demander la caméra ou le micro juste avant le clic.
- **Enregistrement d'un mot de passe** : « Enregistrer » et « Ignorer » ne valent que pour l'identifiant affiché au moment du clic. Si un formulaire envoyé dans un autre onglet l'a remplacé entre-temps, rien n'est enregistré et le panneau montre le nouvel identifiant proposé.
- **Volet web** : le volet se ferme quand son espace change de profil, au lieu de rester ouvert avec les comptes de l'ancien profil. Et quand la page du volet quitte le site pour lequel il a été ouvert (un lien, une redirection), son nom est suivi du site affiché.
- **Identifiant supprimé du coffre** : la copie du coffre d'avant la suppression (`passwords.vault.bak`) est retirée aussitôt. Elle gardait l'identifiant supprimé, chiffré, jusqu'à la modification suivante du coffre.
- **Plein écran d'une page** : une page ne peut plus garder la touche Échap pour elle (`navigator.keyboard.lock()` est refusé). Une page en plein écran couvre toute la fenêtre, adresse comprise : Échap reste toujours la sortie.
- **Adresse affichée** : un nom de site trop long pour la barre d'outils, la pastille de la barre latérale ou l'en-tête de la mini-fenêtre est raccourci par ses sous-domaines ; le domaine lui-même reste entier. La mini-fenêtre affiche le site à toutes les largeurs.
- **Page sans nom de site** : pour une page vide (`about:blank`), un fichier local ou une adresse `data:`, l'emplacement de l'adresse affiche ce que dit l'adresse, plus le titre. Une page choisit son titre et pouvait y écrire le nom d'un autre site.
- **Page en http** : la barre d'outils dit « Non sécurisé » pour une page arrivée sans chiffrement, comme la barre latérale le signalait déjà. Une page servie par ce Mac lui-même (`localhost`) ne traverse aucun réseau : elle n'a pas cette mention.
- **Débogueur des extensions** : une extension ne peut plus choisir à la place de l'utilisateur un compte (connexion fédérée) ou un appareil, ni remplir un formulaire avec une carte enregistrée. Les domaines `FedCm`, `DeviceAccess`, `DigitalCredentials`, `Autofill` et trois autres sont refusés.
- **Débogueur des extensions, clés d'accès** : `chrome.debugger` refuse aussi le domaine `WebAuthn`. Une extension ne peut plus brancher un authentificateur virtuel, qui répondait à la place de votre clé à une demande de clé d'accès de la page et rendait les clés privées qu'il avait créées.
- **Verrou** : une mini-fenêtre, une fenêtre d'application, la vidéo flottante, la barre d'annotation ou une fenêtre de partage restée ouverte pendant que Lucium est verrouillé n'est plus écoutée. Ces fenêtres se ferment au verrouillage ; le refus tient maintenant même si l'une d'elles restait.
- **Annotation de la page** : le calque qui porte vos traits et vos textes vit désormais à part des scripts du site. La page ne peut plus lire ni modifier ce que vous y dessinez ou écrivez. Une page qui écoutait déjà toute sa fenêtre avant l'annotation reçoit encore le pointeur et les touches, comme pour tout ce qui se passe sur elle.
- **Annotation de la page, touche qui pose un texte** : Entrée ou Échap, qui ferme la zone de texte, n'arrive plus du tout à la page. Son relâchement venait après la fermeture et la page le recevait : un site qui réagit à Entrée pouvait agir quand vous posiez votre texte.
- **Règles réseau des extensions** : une règle à plusieurs `*`, ou une expression régulière à répétitions successives, ne peut plus figer Lucium sur une adresse longue choisie par une page. Un filtre est comparé en un nombre d'étapes borné ; une expression n'est essayée que sur une adresse assez courte pour elle, ou la règle est écartée.
- **Règles réseau des extensions, journal** : quand une règle n'est pas appliquée à une requête parce que l'adresse est trop longue pour elle, ou que la comparer demandait trop d'étapes, le journal de l'extension le dit, une fois par règle. La règle cessait de s'appliquer sans un mot.
- **Requêtes de Lucium et extensions** : les requêtes que Lucium fait lui-même (relecture d'une page, images d'une page enregistrée, reprise d'un téléchargement) ne passent plus par les règles ni par les écouteurs des extensions, qui pouvaient les bloquer, les détourner ou les lire.
- **Onglet prêté à une extension (activeTab)** : le prêt qu'un clic sur l'icône d'une extension lui fait de l'onglet s'arrête pour de bon quand l'onglet change de site. Il reprenait sans nouveau clic dès que l'onglet revenait sur le site, par un lien, une redirection ou le bouton Précédent.
- **Extension présente dans deux profils** : ce qu'une extension peut faire dans un profil se lit dans la version que ce profil a chargée. Quand deux profils en avaient deux versions, les permissions de celle chargée en dernier valaient pour les deux.
- **Script d'une extension dans un onglet prêté** : l'adresse de l'onglet est relue juste avant chaque script et chaque feuille de style, et plus seulement à la réception de la demande. Un onglet parti ailleurs pendant la lecture des fichiers de l'extension ne reçoit plus rien.
- **Monde des scripts d'une extension** : dans un onglet prêté, chaque extension a son propre monde isolé, attribué une fois pour toutes. Il était calculé à partir de son identifiant, et deux extensions pouvaient tomber sur le même et lire les variables l'une de l'autre.
- **Événements d'une extension** : le worker d'une extension ne peut plus s'abonner aux événements d'une autre extension du profil, ni lui retirer les siens. Seules les pages d'extension étaient vérifiées.
- **Bloqueur, listes de filtres** : une règle d'une liste publique à plusieurs `*`, ou une expression régulière coûteuse, ne peut plus figer Lucium sur une adresse longue choisie par une page. Ces règles (moins de 200 sur 130 000) sont écartées à la compilation, et le moteur ne lit que les 2 048 premiers caractères d'une adresse.
- **Listes de filtres personnelles** : une expression régulière suivie d'options (`/…/$3p`, `/…/$1p`) est refusée comme les autres ; elle passait le tri. Une règle que le moteur écarte pour son coût (deux `*` sans nom d'hôte) est comptée parmi les règles non reconnues au lieu d'être gardée sans effet.
- **Scriptlets du bloqueur** : une expression régulière à deux répétitions successives (`a*a*b`, `a{0,99}a{0,99}b`) est refusée ; elle pouvait figer une page plusieurs secondes. `remove-attr` ne retire plus `sandbox`, `integrity`, `nonce`, `csp` ni `referrerpolicy`.
- **Scripts utilisateur** : `/payment`, `/pay`, `/billing`, `/signup`, `/password`, `/login;…`, `/%6cogin` et `www.login.…` sont reconnus comme pages de connexion ou de paiement. Le texte dit que ces pages sont reconnues à leur adresse, et non plus qu'elles ne sont « jamais touchées ».
- **Import de Retouches** : la lecture du CSS d'un fichier de Retouches ne ralentit plus sur des parenthèses imbriquées ; un fichier forgé pouvait occuper Lucium près d'une minute.
- **Fiche d'une extension** : la fiche d'installation et les droits accordés lisent les mêmes entrées du manifeste, 512 au plus par liste. Au-delà, l'extension est refusée, et une mise à jour n'est pas appliquée. Une autorisation ou un site écrit après des centaines d'entrées de remplissage n'était pas montré, mais accordé.
- **Mise à jour d'une extension** : passer d'un site précis à tous ses sous-domaines (`https://exemple.com/*` vers `https://*.exemple.com/*`), de `https` à tous les schémas, d'un chemin à tout le site ou d'un port à tous demande de nouveau votre accord. Ces élargissements s'appliquaient sans fiche.
- **Fiche d'une extension, tous les sites** : un motif qui couvre tout un suffixe public (`*://*.com/*`, `*://*.co.uk/*`) ou les WebSockets de tous les sites (`wss://*/*`) est annoncé comme un accès à tous les sites, avec l'avertissement. Il était montré comme le domaine « com » ou comme « certaines adresses ».
- **Export des signets** : avec « Inclure aussi les onglets du jour », les onglets privés d'une fenêtre normale ne sont plus écrits dans le fichier. Depuis le menu, l'export est refusé tant qu'un espace est verrouillé, comme depuis les Réglages.
- **Journal des erreurs, blocage** : une page ne peut plus figer les fenêtres avec un message d'erreur très long. Seuls les 4 000 premiers caractères d'une erreur sont lus, et la réduction des chemins prend un temps proportionnel à la longueur du texte.
- **Journal des erreurs, vie privée** : une adresse dont le chemin contient une apostrophe ou une parenthèse perd tout son chemin et ses paramètres ; un chemin sur un disque externe (`/Volumes/…`) est réduit au nom du fichier, une adresse `mailto:` à son domaine. Ces lignes vont dans « Signaler un problème ».
- **Restaurer les données** : un fichier restauré ne choisit plus le dossier de téléchargement, le dossier des modèles de traduction, le proxy ni le DNS, qui restent ceux de cette installation. Il n'accorde plus d'autorisation à un site (caméra, micro, position) : seuls ses refus sont repris. Ses onglets `devtools:` ne reviennent pas.
- **Effacer l'historique** : la liste des sites auxquels Lucium a déjà proposé d'ajouter leur recherche (jusqu'à 200 noms de sites visités) est vidée avec l'historique. Rien ne permettait de la vider.
- **Dossier vivant GitHub** : une adresse reçue de GitHub est comparée au dépôt une fois normalisée. `https://github.com/a/b/../../autre/page` commençait comme le dépôt et menait ailleurs.
- **Test de proxy** : un nom d'hôte est résolu avant le test, et l'adresse obtenue passe le même filtre qu'une adresse écrite en chiffres. Un nom qui pointait vers `169.254.169.254` passait.
- **Import de mots de passe** : dans un export Bitwarden, plusieurs adresses séparées par des virgules sont lues une à une. Elles étaient lues comme un seul site, qui n'existe pas, et l'identifiant n'était jamais proposé.
- **Mode lecture** : le lecteur se ferme quand une autre page arrive dans l'onglet. Ouvert pendant une navigation lente, il gardait l'article de la page précédente à l'écran sous l'adresse de la nouvelle.
- **Proxy refusé** : quand le moteur refuse un proxy, la session n'a plus de réseau jusqu'au prochain changement du réglage, et un message le dit. Elle continuait de sortir par sa route précédente.
- **Export Markdown, images** : une réponse n'est gardée que si son type est l'un des types d'image prévus (`constructor` passait pour l'un d'eux), et la requête ne nomme que l'origine de la page à un autre site, et rien de https vers http. L'adresse entière de la page partait.
- **Lecteur multimédia** : les marques que le lecteur laisse sur les médias d'une page (pause, volume) ne portent plus le nom de Lucium. Leurs noms sont tirés à chaque lancement.
- **Extension désactivée ou retirée** : Lucium oublie son manifeste quand elle quitte un profil. Une page de l'extension restée ouverte recevait encore les réponses des API que Lucium fournit lui-même ; ses appels sont maintenant refusés, comme pour une extension qui n'a jamais eu la permission.
- **Espace verrouillé, actions des menus** : « Vider Aujourd'hui », la remise à zéro des onglets épinglés, le rangement et le changement de profil d'un espace verrouillé sont refusés, avec un message. « Vider l'archive » ne vide plus que l'archive visible : les onglets archivés d'un espace verrouillé restent.
- **Espace verrouillé, restauration** : tant qu'un espace est verrouillé, « Restaurer les données… », la remise en place d'une copie de session et l'annulation d'un import sont refusées, avec la raison, comme l'export. Elles remplaçaient ou retiraient ses onglets sans la phrase.
- **Espace verrouillé, nom et apparence** : le nom, l'icône, le thème, le fond, l'image et l'en-tête d'un espace verrouillé ne changent plus sans la phrase. Leurs entrées de menu sont grisées, et « Appliquer ce thème à tous les espaces » le laisse tel quel. Le déplacer dans la liste reste permis.
- **Espace verrouillé, nouveau dossier** : « Nouveau dossier » et « Nouveau dossier en direct » sont refusés dans un espace verrouillé, avec un message, comme les autres changements de cet espace. Les autres espaces en créent toujours.
- **Espace verrouillé et `chrome.bookmarks`** : une extension ne lit plus les onglets épinglés ni les dossiers d'un espace verrouillé, et plus rien (ni favoris, ni noms d'espaces) tant que l'application est verrouillée. Elle recevait jusque-là tout l'arbre.
- **Export Markdown** : une page faite d'une très longue suite d'espaces ou de retours à la ligne (dans un bloc de code, un texte en gras, un lien ou une cellule de tableau) ne fige plus Lucium pendant des minutes à l'export. Les blancs des extrémités sont retirés par un parcours, plus par une expression régulière.
- **Espace verrouillé et gestionnaire de tâches** : le gestionnaire de tâches ne liste plus les onglets d'un espace verrouillé. Il donnait leur titre, rangé par espace, à qui l'ouvrait sans la phrase. Un onglet privé y est nommé « Onglet privé », sans son titre.
- **Classement de la barre de commandes** : les adresses choisies dans la barre ne sont plus comptées quand l'historique n'est pas enregistré. « Effacer l'historique de navigation » vide ce classement, et effacer l'historique d'un site en retire les adresses de ce site.
- **Conteneurs** : « Séparer de l'onglet épinglé » garde la page dans le conteneur de l'onglet épinglé. Elle se rechargeait hors conteneur, avec les cookies du profil.
- **Onglets privés** : la page d'un onglet privé ne peut plus devenir un volet web, qui est enregistré avec l'espace. Le titre d'un onglet privé n'est plus donné au système comme titre de la fenêtre (Mission Control, menu du Dock).
- **Coup d'œil** : l'en-tête de l'aperçu affiche le site réel de la page, sans la partie « nom@ » d'une adresse, garde toujours visible le nom de domaine principal et indique « Non sécurisé » pour une page en http.
- **Restaurer les données** : un fichier restauré ne décide plus si Lucium surveille des pages, accepte les adresses `lucium://` d'autres applications ou cherche les mises à jour. Ces trois réglages restent ceux de cette installation.

## [0.2.15] - 2026-11-10

### Ajouts

- **Barre latérale fenêtre par fenêtre** : chaque fenêtre met sa barre à gauche ou à droite pour elle seule, ou la colle en une colonne d'icônes (onglets épinglés, non-lus) avec « Plier la barre », ⌃⌘S, le clic droit ou le menu Affichage. Le réglage reste le côté des nouvelles fenêtres.
- **Traduction en un clic** : pour une page dans une autre langue, un bouton de la barre d'outils, « Traduire en français » au clic droit et dans le menu Fichier la traduisent sans panneau ; « Afficher l'original » est à un clic. « Toujours traduire l'anglais » et « Ne jamais traduire ce site » se retirent dans Réglages › Outils et extensions › Traduction locale.
- **Image dans l'image de Lucium** : l'onglet lui-même flotte dans une petite fenêtre au premier plan, sans rechargement, avec une barre complète (lecture, son et volume, −10/+10 s ou « EN DIRECT », retour à l'onglet). Un onglet dont la vidéo flotte ne s'endort jamais.
- **Notes** : éditeur visuel avec barre d'outils (titres, gras, italique, barré, listes, cases, citations, code, liens), le Markdown restant dessous (« M↓ ») ; partage par la feuille du Mac, téléchargement en .md, copie, import d'un .md.
- **Taille des fenêtres et des panneaux** : réglable par écran dans Réglages › Apparence (Automatique selon l'écran, Compacte à Très grande, ou un curseur avec aperçu) ; une notice la propose la première fois qu'un écran très large ou très petit sert.
- **Barre d'annotation où l'on veut** : glissez la poignée, les bords de la fenêtre montrent où elle s'accroche (colonne ou rangée), ou laissez-la flottante ; ou cliquez sur le nouveau bouton « Position », ou faites un clic droit, pour choisir. Une astuce le dit la première fois. Lucium retient la place.
- **Nouveau logo** : « les espaces en éventail », en huit versions de couleurs (Réglages › Général › Icône), avec la version Clair par défaut.

### Changements

- **Effacer les données du site** : la feuille prend la disposition de l'extension Clear Domain Data : domaines en étiquettes, « Inclure HTTP » et « Sous-domaines », tuiles des types, Fermeture auto, résultat par domaine. Dans Réglages › Vie privée et sécurité : confirmation, notification au raccourci et animation sur la page (sept au choix).
- **Pictogrammes en couleur** : le crayon, la note, le centre de contrôle et la vue scindée prennent de la couleur à l'intérieur, comme le bouton Mode lisible ; le contour reste à l'encre de la barre.
- **Traduction de page plus rapide** : ce qui est à l'écran se traduit d'abord, même au milieu d'une longue page ; un texte répété n'est traduit qu'une fois, et « Afficher l'original » puis « Traduire » revient aussitôt (mémoire de la session, jamais sur disque ni en navigation privée).

### Corrections

- **Barre latérale et extensions** : le bord de la barre latérale se saisit de nouveau (glisser pour la redimensionner) ; « Nouveau profil… » place le curseur dans le champ du nom ; une extension qui ouvre son volet latéral au clic sur son icône l'ouvre aussi depuis le menu des extensions quand son icône est masquée.
- **Code QR** : le panneau dessine de nouveau un code lisible (ses modules étaient brouillés par le trait des icônes).
- **Petites corrections** : le nom automatique d'une session suit la langue de l'interface ; la recherche des Réglages pour « exporter » ou « sauvegarde » mène aux boutons d'export ; les textes qui nommaient Chromium disent « le moteur ».
- **Apparence** : l'apparence de Lucium et celle demandée aux sites sont deux réglages ; demander Sombre aux sites ne rend plus Lucium sombre quand le Mac est clair. Si vous aviez forcé Clair ou Sombre pour toute l'application, choisissez-le de nouveau dans « Apparence de Lucium ».
- **Traduire cette page** : le panneau ne s'ouvre plus sur la même langue des deux côtés ; il propose une autre langue et dit pourquoi. La phrase sur l'usage compté par Apple n'accompagne plus chaque traduction : elle reste dans le panneau et paraît une fois au premier usage de macOS.
- **Pastille de non-lus** : elle ne clignote plus avec un titre qui change sans cesse ; les marques « ! » et « * » de Slack la montrent aussi.
- **Image dans l'image et veille** : un onglet dont la vidéo flotte, même depuis un lecteur intégré, n'est plus mis en veille.
- **Interface qui plante** : la barre latérale, le calque ou les Réglages se rechargent au lieu de rester blancs (trois fois par minute au plus).
- **Barre d'annotation dans une fenêtre basse** : le haut de la colonne n'est plus perdu hors d'atteinte.
- **Blocage des traqueurs** : « Bloquer les publicités et les traqueurs » pouvait s'afficher activé sans que rien ne soit filtré ; les requêtes, le masquage, la protection des pages et les compteurs suivent maintenant l'interrupteur.

### Sécurité

- **Extensions séparées** : une page d'une extension ne reçoit plus les événements d'une autre extension (adresses et titres des onglets, cookies, clics sur ses menus) en la nommant.
- **Débogueur des extensions** : un domaine du protocole de débogage que Lucium ne connaît pas est refusé.

## [0.2.14] - 2026-11-09

### Changements

- **Bouton Mode lisible** : chaque clic passe au mode suivant, Original, Sombre, Clair, puis de nouveau Original ; l'original a son icône, une palette ; les trois icônes ont leur couleur (points de peinture, lune bleutée, soleil ambré), le contour restant à l'encre de la barre. Le clic droit liste toujours tous les modes.

## [0.2.13] - 2026-11-08

### Ajouts

- **Mode lisible, site par site** : Original, Sombre (une page claire devient sombre) ou Clair (une page sombre devient claire), avec un réglage pour les autres sites, dont Automatique. Dans le centre de contrôle du site, Affichage › Apparence, la barre de commandes et Réglages › Apparence. Remplace le mode sombre forcé, dont les réglages sont repris.
- **Recolorer plutôt qu'inverser** : en Sombre ou en Clair, chaque couleur garde sa teinte, le texte atteint un contraste d'au moins 4,5 : 1 (3 : 1 pour un grand texte), images et vidéos gardent leurs couleurs. Une page que la recoloration ne sait pas traiter est inversée comme avant.
- **Bouton Mode lisible** : dans la barre d'outils, avant le centre de contrôle du site, il montre le mode de la page (Original, Sombre, Clair) ; un clic la rend sombre ou claire puis la remet à l'original, un clic droit liste tous les modes. Réglages › Apparence › Affichage permet de le masquer.

## [0.2.12] - 2026-11-08

### Ajouts

- **Ambiances des vidéos de Lucium** : chaque vidéo arrive avec un voile côté texte, un texte blanc et son ombre, l'intensité réglée selon la clarté de l'image. Le panneau Fond met le voile (« Aucun » pour l'enlever) avant le texte, et « Forme du voile » est toujours proposée.
- **Deux canaux de mises à jour** : stable par défaut ; Réglages › Général › « Recevoir les versions de test » suit le canal de test. Passer à un canal plus ancien n'installe rien.
- **Guide après un import** : après l'import depuis votre ancien navigateur à barre latérale, une feuille dit une fois où retrouver ce que vous connaissiez, avec un bouton vers chaque endroit ; le menu Aide la rouvre.
- **Signaler un problème…** (Aide) : un rapport en texte brut (version, macOS, extensions, fonctions activées, journal) à relire, copier ou enregistrer ; rien n'est envoyé.
- **Page qui ne répond plus** : Lucium le dit, avec « Recharger » et « Attendre » ; le message part dès que la page répond.
- **Coup d'œil et mini-fenêtre dans l'historique** : leurs pages y entrent comme celles d'un onglet, jamais pour un onglet privé ou un conteneur.
- **Barre de commandes** : Début et Fin vont au premier et au dernier résultat depuis le bord du texte.

### Corrections

- **Économie de batterie** : elle met la vidéo de fond en pause, même avec « Toujours lire », et le bouton le dit.
- **Mode sombre forcé** : un PDF n'est plus inversé, quelle que soit son adresse.
- **Coup d'œil et mini-fenêtre** : « un autre site » veut dire le même domaine pour les deux.
- **Barre de commandes** : plus de rangée de recherche de site que Tab ne sait pas ouvrir.
- **Gomme** : seuls les sélecteurs qu'elle écrit elle-même sont gardés.
- **Accessibilité** : les éléments d'un dossier en direct s'atteignent au clavier, comme les onglets.
- **Coup d'œil › Vue scindée** : avec quatre volets déjà ouverts, une notice le dit. La notice du balayage dit « gelé » pour un onglet gelé.
- **Guillemets** : les textes construits par le code suivent la langue : « » en français, “ ” en anglais.
- **Textes** : listes de blocage personnelles (un fichier ou des règles collées, jamais une adresse), ce que garde l'export en clair, et ce que contient la trace du navigateur.

### Sécurité

- **Touch ID du coffre** : la clé passe par un service XPC de Lucium qui vérifie la signature de l'appelant à chaque message ; un programme local qui se fait passer pour Lucium ne peut plus la recevoir.
- **Phrase maître** : les phrases fausses sont comptées sur le disque et par tous les contrôles ; relancer ne rend plus trois essais. L'attente va de 1 à 30 s et n'enferme jamais le propriétaire.
- **Messages internes** : l'acheminement refuse lui-même tout expéditeur qui n'est pas une surface de Lucium, avant tout traitement.
- **Effacer l'historique ou un site** : les pages précédentes gardées avec les onglets archivés partent aussi, copies automatiques comprises.
- **Autorisations par pièce** : les moteurs de rendu et le GPU vérifient de nouveau les bibliothèques qu'ils chargent ; seuls le processus principal et les auxiliaires dont la lecture protégée a besoin gardent l'exception.
- **Onglets privés** : ni Retouches ni scripts utilisateur, comme une fenêtre privée (sauf les scripts que vous y avez autorisés).
- **Mode lecture** : le HTML de l'article est assaini avant d'être affiché ; le journal « État de Lucium » ne garde que les noms de fichiers et les sites.

## [0.2.11] - 2026-11-07

### Ajouts

- **Forme du voile** : dans le panneau Fond, « Côté texte » assombrit le fond sous les onglets et l'efface vers le bord droit, où la vidéo ou l'image reste presque nue. « Uniforme » garde le voile d'avant.

### Corrections

- **Ombre du texte** : plus large autour des mots, elle s'étend aux dossiers, à « Aujourd'hui » et à « Nouvel onglet ». Avec une couleur de texte choisie, les onglets endormis pâlissent moins (85 %) : la liste se lit sur une vidéo claire.

## [0.2.10] - 2026-11-06

### Corrections

- **Vidéos de Lucium** : les vignettes du panneau Fond s'affichent ; elles apparaissaient cassées.
- **Fond d'espace en image** : une image ou un GIF en fond d'espace s'affiche de nouveau, dans la barre latérale comme dans l'aperçu du panneau Fond.

## [0.2.9] - 2026-11-06

### Ajouts

- **Vidéos de Lucium** : neuf vidéos de fond livrées avec Lucium, à choisir d'un clic dans le panneau Fond d'un espace : aurores boréales, temple dans la brume, serre aux lucioles, village enneigé, forêt, montagnes, ville néon, méduses et hublot spatial. Faites pour Lucium, elles pèsent 12 Mo en tout.
- **Vidéo de fond** : deux petits boutons au-dessus du pied de la barre latérale, quand l'espace a une vidéo en fond : Pause / Lire, et « Toujours lire » (∞), qui lance la vidéo et la laisse tourner même quand Lucium n'est pas au premier plan. Une fenêtre réduite l'arrête toujours.
- **Icône d'onglet en image** : « Choisir une image… » dans Modifier l'onglet. L'image remplace l'emoji et l'icône du site ; une copie réduite est gardée dans le profil, comme l'image d'un espace. « Reprendre l'icône du site » la retire.
- **Barre de commandes** : un bouton « Notifications », à côté de Copier et Coller, ouvre les notifications récentes.

### Corrections

- **Vidéo de fond** : elle ne s'arrête plus à chaque clic dans une page. Seule une autre fenêtre ou application au premier plan l'arrête, sauf avec « Toujours lire ».
- **Modifier l'onglet** : le bouton « Enregistrer » n'est plus coupé à droite de la bulle.
- **Vidéo de fond** : les boutons Pause et ∞ ont un fond sombre, lisibles sur une vidéo claire.

## [0.2.8] - 2026-11-06

### Ajouts

- **Dossier endormi** : un dossier marqué « Ne jamais réveiller automatiquement » porte une petite lune au bout de sa ligne, pour le reconnaître d'un coup d'œil.

### Corrections

- **Chargement au lancement** : avec « Charger tous les onglets au lancement », les pages s'ouvrent par petits lots, quelques secondes d'écart, au lieu de toutes en même temps. Des dizaines de pages créées d'un coup s'affichaient en rectangles noirs jusqu'à un rechargement.
- **Actualiser tous les onglets** : les pages ouvertes dans les autres fenêtres sont rechargées aussi. Jusqu'ici seule la fenêtre où l'on cliquait l'était, et la notice annonçait par exemple « 4 onglets actualisés » alors que des dizaines de pages restaient telles quelles.

## [0.2.7] - 2026-11-06

### Ajouts

- **Notifications récentes** : Affichage › Notifications récentes (ou « Notifications récentes » dans la barre de commandes) liste les 30 dernières notices de la fenêtre, avec leur heure, pour relire celle qui a disparu trop vite. Rien n'est enregistré : elles s'effacent à la fermeture.
- **Dossiers « à ne pas réveiller »** : la case « Ne jamais réveiller automatiquement » du menu d'un dossier garde ses onglets endormis : ni « Actualiser tous les onglets » ni le lancement ne les réveillent.

### Changements

- **Sites qui ne répondent plus** : chaque ligne a son bouton « Fermer » (« Retirer » pour un onglet épinglé) pour supprimer un seul site sans cocher ; l'onglet part à l'archive comme les autres, et la notice « Annuler » le ramène.
- **Fin d'une actualisation** : la notice qui dit combien d'onglets ont été actualisés, lesquels sont restés tels quels et pourquoi, reste 15 secondes au lieu de 5.

### Corrections

- **Extensions** : uBlock Origin Lite démarre de nouveau. Une extension qui lit `browser.commands` (ou tout autre `browser.…`) trouvait un objet vide, plantait au démarrage, et son worker ne se lançait jamais.

## [0.2.6] - 2026-11-06

### Corrections

- **Visioconférence** : la vidéo d'un appel repasse en image dans l'image quand vous changez d'onglet. Lucium mesurait la vidéo après l'avoir masquée, et la trouvait trop petite.

## [0.2.5] - 2026-11-06

### Changements

- **Icône de gel** : le flocon d'un onglet gelé est plus grand et plus net ; il garde son sens et son emplacement.
- **Nouveautés** : la feuille est plus large et sa liste garde plus de lignes à l'écran, pour lire le texte sans défiler.

## [0.2.4] - 2026-11-05

### Changements

- **Anneau de chargement des onglets** : un trait net, un rail pâle et un arc qui tourne, au lieu de pointillés flous ; un onglet que « Actualiser tous les onglets » rechargera montre le même rail, sans arc.

## [0.2.3] - 2026-11-05

Cette version corrige ce qu'un audit complet de Lucium a relevé avant la bêta : les fenêtres, la veille, les pages privées, les certificats, les fichiers locaux et les profils.

### Corrections

- **Fermer la dernière fenêtre (macOS)** : Lucium reste ouvert comme toute app Mac, et un clic sur le Dock, ⌘N, un lien venu d'une autre app ou « Rechercher les mises à jour… » rouvre la fenêtre avec vos espaces et vos onglets, au lieu d'une erreur à chaque clic.
- **Visioconférence** : la vidéo d'un appel passe de nouveau d'elle-même en image dans l'image quand vous changez d'onglet, même si la page en coupe le son.
- **Mise en veille sans perte** : un onglet dont le site demande une confirmation avant de partir reste éveillé au lieu de perdre ce qu'il garde, et le texte tapé dans un éditeur en cadre ou les cases cochées d'un formulaire non envoyé le gardent éveillé aussi.
- **Actualiser tous les onglets** : les onglets d'un espace verrouillé restent en veille, et une page gelée où vous avez tapé un texte non envoyé n'est plus rechargée.
- **Interface qui ne s'affiche pas** : un écran propose « Recharger l'interface » au lieu d'une fenêtre vide ; vos onglets et vos pages restent intacts.
- **Erreurs internes** : une erreur imprévue n'ouvre plus de boîte d'alerte à répétition ; elle est notée dans Réglages › Général › État de Lucium, et une notice le dit une fois.
- **Adresse mal formée** : une adresse illisible tapée dans la barre dit « Cette adresse n'est pas valide » au lieu de ne rien faire.
- **Archivage et plusieurs fenêtres** : l'archivage automatique et « Vider Aujourd'hui » n'archivent plus l'onglet affiché dans une autre fenêtre ; avec des fenêtres aux onglets indépendants, les onglets des autres fenêtres sont archivés eux aussi passé le délai.
- **Profil d'un espace** : le changer recharge ses onglets avec les données du nouveau profil dans toutes les fenêtres, pas seulement dans celle où vous l'avez changé.
- **Mini-fenêtre** : ouverte depuis un onglet, elle prend le profil de l'espace de cet onglet (ses connexions), et s'archive dans cet espace.
- **Suppression d'un profil** : « Supprimer le profil et ses données » retire aussi les extensions installées dans ce profil et leurs données, et un profil recréé sous le même nom part de zéro.
- **Import d'un fichier de signets** : un fichier HTML de signets mal formé ou piégé ne fige plus Lucium ; un mégaoctet prenait environ trois secondes, il prend maintenant quelques millisecondes.
- **Nouveautés après une mise à jour** : l'en-tête de la feuille dit que la mise à jour est installée, au lieu d'affirmer que rien n'a été téléchargé.

### Sécurité

- **Certificats non valides** : `localhost`, un nom en `.local` ou une adresse privée ne sont plus acceptés en silence. Seuls les sites mis en mode développeur (⌃D) passent sans question, et une page ouverte malgré un certificat non valide dit « Non sécurisé » au lieu du cadenas.
- **HTTPS d'abord** : un certificat non valide ne fait plus ouvrir la page en HTTP d'office ; la page du certificat s'affiche et propose « Ouvrir en HTTP (non sécurisé) », à votre clic seulement.
- **Fichiers locaux** : un fichier HTML ouvert depuis votre Mac ne peut plus lire d'autres fichiers du disque ; il affiche toujours les images, styles et scripts de son propre dossier, et les PDF locaux s'ouvrent comme avant.
- **Résumé de page** : une fenêtre privée ou invité n'envoie plus jamais sa page à un fournisseur cloud ni à un Ollama sur un autre ordinateur, comme un onglet privé ; l'entrée du menu n'y est plus proposée. Ollama sur ce Mac la résume toujours.
- **Authentification HTTP** : un cadre d'un autre site inséré dans une page ne peut plus ouvrir le panneau de connexion dans l'onglet ; seuls la page elle-même et son propre site le peuvent.
- **Icônes des onglets privés** : un onglet privé n'est plus jamais cherché par le résolveur d'icônes, dont la réponse passait ensuite par le cache disque de l'interface.
- **Surveiller cette page** : refusé pour un onglet privé, dont l'adresse aurait été enregistrée et relue avec les cookies du profil.
- **Traduction coupée** : plus aucune page ne lit sa langue, et le menu de la page ne propose plus « Traduire cette page… ». Activée, la langue est lue dans un monde isolé, que la page ne voit pas.
- **`chrome.debugger`** : une extension ne peut plus lire ni réécrire les scripts d'une autre extension sur la page, ni le tas de la page, ni le stockage d'un site encadré (domaines `Debugger`, `DOMDebugger`, `HeapProfiler`, `Memory`, `DOMStorage`, `IndexedDB`, `CacheStorage`, `Database` refusés).
- **Icônes de la barre latérale** : elles ne portent plus de cookie et n'en reçoivent plus, la session de l'interface n'étant effacée par rien ; elles portent `Sec-GPC` quand Global Privacy Control est activé.
- **Ollama sur un autre ordinateur** : le test de connexion et la lecture des modèles attendent aussi que vous ayez confirmé son adresse.
- **Fichier des versions** : Lucium n'en lit pas plus de 64 Ko ; un flux plus gros est refusé sans être lu jusqu'au bout.
- **Effacer les données d'un site** : le panneau dit que l'effacement des cookies oublie aussi les identifiants d'authentification HTTP de tout le profil, et le README dit quel User-Agent portent les requêtes propres de Lucium.

## [0.2.2] - 2026-11-05

Lucium vous prévient de lui-même qu'une nouvelle version existe ; il ne la télécharge que si vous le lui demandez.

### Ajouts

- **Notice de mise à jour** : au lancement, puis une fois par jour, Lucium regarde sans cookie si une version plus récente existe ; une notice au pied de la barre latérale propose « Installer » ou « Plus tard ». Rien n'est téléchargé avant votre clic, et Réglages › Général › « Chercher les mises à jour automatiquement » coupe la vérification.
- **Bouton Nouvelle note** : dans la barre d'outils, à côté d'« Annoter la page », pour écrire une note d'un clic.
- **Notes en Markdown** : le texte se met en forme pendant la frappe (titres, listes, cases à cocher, citations, gras, italique, code, liens) et reste enregistré en Markdown.
- **Vue scindée en grille** : quatre volets en 2 × 2, ou trois dont un sur tout un côté ; glisser un onglet sur une vue scindée montre la case exacte où il se posera, un bord ou un coin, et le menu de la vue passe de Côte à côte à En colonne ou à Grille.

### Changements

- **Actualiser tous les onglets** : les boutons de la barre latérale actualisent tout, onglets en veille compris. Le bouton tourne pendant la passe, chaque rangée montre son tour, et la notice dit « 12 sur 135 » avec une barre et le temps restant. Huit onglets en veille se chargent à la fois, moins quand la mémoire manque.

### Corrections

- **Fenêtre À propos** : la note sous « Vérifier les mises à jour » dit que le bouton cherche tout de suite, que la recherche automatique soit cochée ou non.
- **Les sites qui ne répondent plus** : les onglets épinglés sont proposés aussi, dans un groupe à part, et partent dans l'archive, d'où ils reviennent épinglés. La liste vient pendant une longue actualisation, se complète quand elle est ouverte, et Échap ne cache plus ses onglets pendant 30 jours.

## [0.2.1] - 2026-11-05

Lucium se met maintenant à jour lui-même, sur votre demande, et cette version corrige ce que l'usage a montré.

### Ajouts

- **Mise à jour depuis l'application** : Lucium › Rechercher les mises à jour… télécharge la nouvelle version, l'installe et relance Lucium, seulement quand vous le demandez.
- **Dégeler un onglet** : un bouton sur la rangée d'un onglet gelé, et une entrée dans son menu ; la page repart sans être rechargée.
- **Les sites qui ne répondent plus** : après « Actualiser tous les onglets », une fenêtre liste les onglets dont le site est introuvable, pour fermer ceux que vous cochez.
- **Nouvelle note (⌥⌘E)** : une note liée à la page en une touche, aussi depuis la barre de commandes.

### Corrections

- **Actualiser tous les onglets** montre sa progression dès le clic, peut s'arrêter, et ne reste plus bloqué.
- **Vue scindée** : déposer un onglet sur une vue de deux ou trois volets en ajoute un, jusqu'à quatre.
- **Image dans l'image automatique** : seulement pour une vidéo que vous regardez, avec le son.
- **Extensions** : elles reçoivent de nouveau les événements des onglets.
- **Textes** : l'interface anglaise n'affiche plus de mots français, le résumé de page suit la langue de l'interface, et les Réglages disent ce que chaque option fait vraiment.

## [0.2.0] - 2026-11-04

La première version publique de Lucium : une alpha pour macOS sur puce Apple.

### Ajouts

- **Un navigateur à barre latérale** : une barre latérale verticale avec des espaces (chacun avec son profil, sa session et son thème), des favoris, des onglets épinglés, des dossiers imbriqués, des onglets « Aujourd'hui » archivés tout seuls, le glisser-déposer et la sélection multiple.
- **Barre de commandes (⌘T, ⌘L)** : adresses, recherche, onglets ouverts et archivés, actions, raccourcis de recherche par site, complétion dans le champ et calculatrice.
- **Vue scindée, Coup d'œil, mini-fenêtres et Retouches** : deux à quatre volets côte à côte, l'aperçu d'un lien, de petites fenêtres pour les liens ouverts depuis d'autres applications, et des Retouches (CSS, JavaScript, éléments masqués à la Gomme, couleurs) à partager par fichier ou par lien.
- **Extensions (Manifest V3)** : chargées depuis un dossier ou installées depuis le Chrome Web Store, avec le panneau latéral, la messagerie native et les raccourcis d'extension ; chaque API n'existe que pour une extension qui déclare sa permission.
- **Bloqueur de publicités et de traqueurs** : activé d'emblée, avec des exceptions par site, un mode Standard et un mode Strict, et vos propres listes.
- **Mise en veille et gel des onglets** : par onglet ou par site, avec les raisons qui gardent un onglet éveillé (son, image dans l'image, téléchargement, saisie non envoyée…), un plafond d'onglets éveillés en arrière-plan et une jauge des ressources dans la barre latérale.
- **Vie privée sans compte** : ni compte, ni synchronisation, ni télémétrie ; fenêtre privée, onglets privés et conteneurs d'onglets, effacement des données d'un site (⇧⌘X), HTTPS d'abord, DNS chiffré, proxy, et la liste de chaque connexion que Lucium établit de lui-même dans le README.
- **Gestionnaire de mots de passe et verrou (désactivés d'usine)** : un coffre chiffré sur ce Mac, rempli à la demande, avec Touch ID, et un verrou de l'interface ou d'un espace.
- **Import** : depuis votre ancien navigateur, ses espaces, onglets, dossiers, thèmes, favoris et Retouches, ou ses signets et son historique (navigateurs basés sur Chromium ou sur Gecko, navigateur fourni avec macOS), ou un fichier de signets.
- **Lecture et pages** : mode lecture, lecteur PDF, zoom par site, export Markdown, à lire plus tard, notes rapides, et traduction des pages sur ce Mac (modèles Bergamot ou traduction de macOS 26).
- **Thèmes d'espace** : un éditeur de thèmes, vingt thèmes prêts à l'emploi, et des thèmes partagés par un code.
- **Résumé de page (désactivé d'usine)** : par un Ollama local, ou chez un fournisseur que vous autorisez nommément (OpenAI, Mistral, OpenRouter, Anthropic), avec votre propre clé.
- **Régler en quelques questions** : chaque catégorie des Réglages se règle par quelques questions écrites à l'avance, avec un récapitulatif avant tout changement et un bouton Annuler ; la configuration rapide les enchaîne toutes.
- **Un réglage pour chaque fonction** : les fonctions facultatives se coupent une à une, et la fenêtre Réglages cherche dans tous les réglages.

### Limites connues

Seul macOS sur puce Apple est testé (les paquets Windows, Linux et Intel sont configurés mais n'ont pas été construits). La variante DRM, celle que proposent les versions publiées, est signée Developer ID et notarisée par Apple ; la build standard (`pnpm package`) ne l'est pas. Pas de mise à jour automatique : seulement une vérification de version auprès d'un flux que vous configurez. Les API des extensions sont partielles : Electron n'en fournit qu'une partie. Les vidéos protégées se lisent par Widevine (la version d'Electron de castLabs) ; Netflix a été vérifié, pas les autres services. Impossible dans Electron : Cast, un vrai flou derrière la barre de commandes, l'indicateur de caméra et de micro, le retour haptique.
