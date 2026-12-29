# Les réglages en détail

Dans les Réglages, une aide tient en quelques phrases courtes. Cette page garde ce qu'elles ne disent pas : les limites, les cas à part et ce qui part vers le réseau.

## Copie du profil avant une mise à jour

La copie ne reprend pas les caches ; elle n’est pas faite si elle dépasse 2 Go ou si le disque manque de place, et la mise à jour continue alors. Pour restaurer : quittez Lucium, renommez le dossier ~/Library/Application Support/Lucium (ne le supprimez pas), puis copiez à sa place un dossier daté de lucium-profile-backups et nommez-le Lucium. Pour revenir à la version d’avant, réinstallez son image disque depuis la page Télécharger. Rien n’est envoyé nulle part. La copie est prise application ouverte : les cookies et les stockages des sites peuvent y manquer ou être incomplets ; les réglages, les onglets et le coffre y sont normalement complets, avec les mêmes protections que le profil. Effacer l’historique, « Tout effacer », « Nouvelle identité » et la suppression d’un profil suppriment ces copies ; l’effacement d’une période (même « Tout l’historique ») ou d’un site les laisse. La copie est prise avant que Lucium se ferme : elle garde aussi les données des sites réglés pour être effacées à la fermeture de Lucium.

## Recherche des mises à jour sous Linux

Éteint par défaut : sans cette case, Lucium n’envoie aucune requête de lui-même. Allumé, 20 s après le lancement puis une fois par jour, Lucium envoie une requête à lucium.app pour lire le fichier signé des versions de Linux (celui de l’AppImage ou celui du paquet .deb ou .rpm, selon votre installation). Elle ne porte ni cookie ni identifiant ; le serveur voit votre adresse IP et la version de Lucium. Si une version plus récente existe, une notice le dit au pied de la barre latérale ; rien n’est téléchargé avant votre clic, sauf avec « Installer les mises à jour sans clic » (éteint par défaut). Un AppImage se remplace lui-même après un second clic (ou à la fermeture avec ce réglage) ; un paquet .deb ou .rpm est seulement signalé, avec la commande à lancer vous-même. « Rechercher les mises à jour… » cherche toujours à votre demande, case cochée ou non.

## Mot de passe envoyé sans chiffrement

Le navigateur ne lit que l’adresse où va le formulaire, jamais ce qui y est saisi. Ce Mac et le réseau local (un routeur, un serveur de développement) ne sont pas concernés. « Annuler » arrête la validation du formulaire : le script de la page n’en est pas averti et Lucium ne propose pas d’enregistrer le mot de passe. Limites : un mot de passe que la page envoie sans valider le formulaire (au clic, par exemple) ou avec form.submit(), un formulaire dans un cadre ou dans un composant isolé de la page (shadow DOM) ne sont pas vus ; il part alors sans question, et un « Annuler » ne reprend pas ce que la page a déjà envoyé autrement. De même, un formulaire sans adresse web (« javascript: ») dont le script de la page envoie lui-même les champs n’est pas signalé. Le contenu mixte n’est pas signalé, le moteur le bloque ou le met à niveau lui-même.

## Fuseau horaire et langue génériques

Demandés au moteur, pour la page, ses cadres et ses workers dédiés. Les heures affichées par ces sites sont en UTC, et certains répondent en anglais. Limites : un service worker démarré sans aucune page de son site ouverte lit votre fuseau et votre langue ; le script d’un service worker est demandé avec votre langue ; quand la page qui tient ces valeurs pour un processus s’en va, les autres pages de ce processus lisent vos vraies valeurs un court instant, le temps que Lucium les redemande ; une extension qui débogue la page prend la session de Lucium, et les cadres et les workers de la page gardent vos valeurs tant qu’elle y est ; une page d’un site exclu qui partage un processus avec une page protégée peut lire les valeurs génériques. Mesuré sur macOS seulement : Windows et Linux ne sont pas mesurés. S’applique à la page suivante.

## Le coffre de mots de passe

Un coffre chiffré sur ce Mac (mot de passe principal de 12 caractères au moins, AES-256 et scrypt), ni compte ni synchronisation. Un mot de passe n’est rempli que si vous le demandez (Page › Outils › Remplir l’identifiant et le mot de passe, la barre de commandes ou le panneau), sur une page de l’adresse exacte de l’identifiant, en https (ou http sur ce Mac), jamais dans un cadre et jamais dans une fenêtre ou un onglet privé. Lucium propose d’enregistrer un mot de passe saisi, sans jamais le faire seul. Le coffre se verrouille après {minutes} minutes sans usage, à la mise en veille, au verrouillage de l’écran et avec le verrou de Lucium ; il reste hors de l’export et des copies de la session. Les pages déjà ouvertes quand vous activez la fonction doivent être actualisées pour que la proposition d’enregistrement apparaisse.

## Revenir à un export

Vos espaces, onglets, dossiers, favoris, Retouches et réglages actuels sont remplacés. Les extensions chargées au démarrage, les hôtes de messagerie native d’un autre navigateur, l’adresse des mises à jour, le verrouillage, les dossiers de téléchargement, le proxy et le DNS restent ceux de cette installation : un fichier venu d’ailleurs ne les modifie pas. Il n’accorde pas non plus d’autorisation à un site (caméra, micro, position…) : seuls ses refus sont repris. L’historique, les cookies, les mots de passe et les scripts utilisateur ne sont pas dans un export : ils restent tels qu’ils sont ici. Les règles de vos listes de filtres, les images et les fonds des espaces n’y sont pas non plus : un fichier venu d’un autre Mac revient sans eux. Une copie de l’état actuel est gardée à côté du fichier d’état.

## Ce que contient l’export

L’export contient vos espaces, onglets, dossiers, favoris, sessions enregistrées, archive, signets, « Lire plus tard », notes (si la fonction est activée), Retouches, autorisations des sites et réglages. Il ne contient pas l’historique, les cookies, les mots de passe, le verrouillage, les scripts utilisateur, vos listes de filtres, ni les images et les fonds de vos espaces. Les réglages y mettent aussi des chemins de votre dossier personnel (extensions, modèles de traduction), les adresses que vous avez saisies (Ollama, proxy, DNS chiffré, flux de mises à jour) et les noms des sites que vous avez réglés (zoom, exceptions du bloqueur, traduction, recherche dans un site) : chiffrez le fichier avant de le partager.

## Recherche des mises à jour sous Windows

Éteint par défaut : sans cette case, Lucium n’envoie aucune requête de lui-même. Allumé, 20 s après le lancement puis une fois par jour, Lucium envoie une requête à lucium.app pour lire le fichier signé des versions de Windows. Elle ne porte ni cookie ni identifiant ; le serveur voit votre adresse IP et la version de Lucium. Si une version plus récente existe, une notice le dit au pied de la barre latérale ; rien n’est téléchargé avant votre clic sur « Installer », sauf avec « Installer les mises à jour sans clic » (éteint par défaut). « Rechercher les mises à jour… » cherche toujours à votre demande, case cochée ou non.

## Actualiser aussi les onglets en veille

S’applique aux deux actualisations du menu Affichage, à leur raccourci et à la barre de commandes : les onglets en veille sont aussi réveillés, actualisés puis remis en veille, sauf ceux que la veille épargne. Avec beaucoup d’onglets, cela prend plusieurs minutes, alors qu’un onglet en veille s’actualise de toute façon quand vous l’ouvrez ; c’est surtout utile pour repérer les sites qui ne répondent plus. Désactivé, seuls les onglets éveillés sont actualisés, en quelques secondes, et une notice propose les autres. Les boutons de la barre latérale actualisent toujours tous les onglets, en veille compris.

## Sites dangereux

La liste est livrée avec l’application et renouvelée à chaque version : elle peut être en retard sur les sites récents. La comparaison se fait sur ce Mac ; aucune adresse n’est envoyée et rien n’est téléchargé. Seule la page principale est vérifiée (pas les cadres intégrés), jamais une page interne de Lucium. Seule l’adresse exacte du site est comparée : un sous-domaine qui n’est pas sur la liste passe. « Continuer quand même » ouvre le site dans toutes les fenêtres, privées comprises, jusqu’à la fermeture de Lucium ; « Ne plus prévenir pour ce site » (ou la liste des sites) l’exempte durablement.

## Scripts utilisateur

Un script s’exécute dans les pages qu’il vise, avec les droits de la page et rien de plus : seul « @grant none » est accepté (pas de GM_*, aucune requête que la page ne pourrait faire elle-même, pas de @require). Il arrive désactivé, jamais sur une page reconnue comme sensible (à son adresse, ou à un champ de mot de passe ou de carte à son lancement ; présent sur un site, il peut lire les autres pages de ce site), et jamais dans une fenêtre ou un onglet privé sauf si vous l’y autorisez. Les scripts restent sur ce Mac, dans le dossier des données, hors de l’export.

## Reprendre un téléchargement après un redémarrage

L’adresse (souvent avec un jeton) et le fichier partiel d’un téléchargement en cours sont notés dans un fichier privé du dossier de données, à partir de 1 Mo et si le serveur permet la reprise ; jamais pour une fenêtre privée, ni avec « Demander où enregistrer chaque fichier ». « Reprendre » contrôle le fichier partiel, puis demande au serveur s’il a toujours la même version du fichier. Une note de plus de trois jours est supprimée avec son fichier partiel. Ce réglage demande de redémarrer Lucium. Désactivé, il supprime le fichier et les fichiers partiels notés.

## Piloter Lucium par des adresses

Accepte « lucium://open?url=… », « lucium://new-tab » et « lucium://search?q=… » envoyées par un script, l’application Raccourcis ou le Terminal, ainsi que les options « --new-window » et « --private-window » de la ligne de commande ; rien n’est lu ni effacé par ces adresses. L’application Raccourcis propose aussi les actions « Ouvrir une adresse », « Nouvel onglet » et « Lire les onglets ouverts » ; la dernière demande votre accord à chaque fois. Un filtre de concentration (Réglages de macOS, Concentration) peut afficher un espace quand un mode s’active.

## Raccourcis repris au système

Quelques raccourcis prennent une touche que macOS donne d’habitude à une autre commande : ⌘S masque la barre latérale (et n’enregistre pas la page), ⌘; arrête le chargement (au lieu de vérifier l’orthographe), ⌃D active le mode développeur du site (et n’efface plus le caractère suivant dans un champ de texte). ⌥⌘S et ⌥⇧⌘S font des captures de la page. Chacun se change dans Réglages › Clavier et souris › Raccourcis clavier. ⌥⌘M annote la page au lieu de réduire toutes les fenêtres, et ne se change pas. Une note sous un raccourci dit quand macOS ou des sites utilisent la même touche.

## Recherche des mises à jour sur Mac

20 s après le lancement, puis une fois par jour, Lucium lit le fichier des versions à l’adresse intégrée à l’application. La requête ne porte ni cookie ni identifiant ; le serveur voit votre adresse IP et la version de Lucium. Si une version plus récente existe, une notice le dit au pied de la barre latérale ; rien n’est téléchargé avant votre clic sur « Installer », sauf avec « Installer les mises à jour sans clic » (éteint par défaut). Décochée, cette case coupe ces requêtes ; « Rechercher les mises à jour… » cherche toujours à votre demande.

## Protection contre l’empreinte : limites

S’applique au chargement suivant, à la page, aux cadres qu’elle contient et aux scripts qu’elle lance en arrière-plan (workers). Les workers partagés ne sont pas couverts : ils restent disponibles et lisent les valeurs réelles du Mac, sauf en mode strict, qui les retire des pages protégées. Dans les service workers, le masquage de la carte graphique en mode strict n’est pas vérifié. Tant qu’une extension débogue une page, ses cadres et ses workers ne sont pas protégés. Les fenêtres privées et invité suivent ces réglages.

## Le verrouillage

C’est un verrou de l’interface : Lucium masque vos onglets et met leurs pages en veille tant que le code de verrouillage n’a pas été saisi. Il ne chiffre ni vos cookies, ni vos profils, ni les fichiers du dossier des données : quiconque peut lire le disque de ce Mac peut les lire. Le code n’est jamais enregistré, seulement une empreinte, dans le fichier lock.json du dossier des données (hors des exports) ; si vous l’oubliez, supprimez ce fichier (Aide › Dépannage › Afficher les données de Lucium).

## Adresse d’Ollama

Sur ce Mac : http://localhost:11434 (ou 127.0.0.1, ::1), avec le port de votre Ollama. Sur un autre ordinateur de votre réseau local : son adresse IP privée, par exemple http://192.168.1.20:11434, ou son nom en .local, par exemple http://mon-ordinateur.local:11434. Le texte de la page quitte alors ce Mac. Un nom est vérifié à chaque envoi : rien ne part s’il ne mène pas à une adresse privée. Une adresse de 100.64 à 100.127 est celle d’un réseau privé virtuel : elle peut alors mener n’importe où.

## Fenêtre invité

Une fenêtre invité garde une session en mémoire, effacée à sa fermeture : ni historique, ni cookies, ni extensions, ni rien de vos espaces, de vos favoris, de vos réglages ou de vos permissions. Elle suit seulement votre moteur de recherche, vos raccourcis, votre apparence (taille, clair ou sombre) et vos protections. Elle ne ressemble pas à une fenêtre privée : elle s’appelle « Invité ». Les fichiers téléchargés restent dans le dossier Téléchargements, et les Réglages ne s’y ouvrent pas.

## Effacer un site à la fermeture

Désactivé par défaut. Quand le dernier onglet d’un site de la liste se ferme ou est archivé, même automatiquement (pas quand il change de site), ses données sont effacées pour les types cochés dans « Effacer les données du site… » (⇧⌘X) : tous par défaut sauf l’historique, à cocher, sans toucher aux extensions. Les copies du profil faites avant les mises à jour les gardent. Chaque entrée couvre l’hôte indiqué, avec ses sous-domaines si cette option est cochée dans ce panneau.

## Masquer les emplacements publicitaires

Cache ce que les listes désignent (emplacements publicitaires, bannières), en plus d’annuler leurs requêtes. Les scripts que certaines listes demandent (scriptlets, toujours ceux de Lucium) ne s’appliquent que si l’option « Règles étendues du bloqueur » (plus bas) est activée. Seule exception : sur YouTube, Lucium retire les publicités que le lecteur reçoit avec la vidéo par ses propres scripts dans la page, dès que le blocage des publicités est actif.

## Enregistrer une trace

La trace couvre toutes les catégories d’événements du moteur, sans filtre. Elle peut contenir les adresses des pages ouvertes, des titres d’onglets, des noms de fichiers et des informations sur ce Mac. Elle est enregistrée dans le fichier que vous choisirez en arrêtant l’enregistrement, et Lucium ne l’envoie nulle part : relisez-la avant de la partager. L’enregistrement peut ralentir le navigateur ; arrêtez-le dès que vous avez fait ce que vous voulez examiner.

## Nombre d’onglets éveillés

Toutes fenêtres confondues. Au-delà, l’onglet quitté depuis le plus longtemps est mis en veille avant son délai. Ne comptent pas les onglets que la veille épargne déjà : téléchargement, caméra, micro ou écran, texte non envoyé, image dans l’image, actualisation automatique, onglets marqués « Ne jamais mettre cet onglet en veille », onglets que la liste des sites garde éveillés, et, si vous les épargnez, les onglets qui jouent du son et les onglets épinglés.

## Origine des listes de filtres

Les listes viennent du site de leurs auteurs (l’EasyList Cookie List, de la copie que publie uBlock Origin). Elles ne sont téléchargées que lorsqu’une option de blocage est activée, par une simple requête GET : aucune donnée n’est envoyée. Chaque liste garde sa licence (Aide › Documentation de Lucium, licences-tierces.md). Les listes personnalisées ne sont jamais téléchargées d’une adresse : un fichier ou du texte collé seulement, lu par Lucium.

## Partager une Retouche

Une Retouche se partage par un fichier (.lucium-boost) ou par un lien à coller : depuis le menu du nom de la Retouche, dans son éditeur ; un fichier peut aussi être créé depuis la liste ci-dessus et depuis le panneau du site, et toutes les Retouches tiennent dans un seul fichier. Sans compte ni serveur : rien n’est envoyé ni téléchargé. Le CSS d’une Retouche importée est vérifié (aucun @import, aucune adresse url(…)).

## Onglets jamais mis en veille

Jamais mis en veille automatiquement : les onglets affichés (volets d’une vue scindée compris), un onglet qui télécharge un fichier, utilise la caméra, le micro ou l’écran, s’actualise tout seul, montre une vidéo en image dans l’image ou garde du texte tapé non envoyé. Pour garder un onglet précis : son menu (clic droit) › Ne jamais mettre cet onglet en veille ; le même menu le met en veille ou le gèle tout de suite.

## Installer depuis le Chrome Web Store

Sur une page du Chrome Web Store ouverte dans un onglet, le bouton d’installation de la fiche fonctionne ; une feuille liste ce que l’extension demande avant toute installation. Lucium ne contacte pas le Chrome Web Store tant que vous n’agissez pas. Les conditions du Web Store sont une zone grise pour un navigateur comme Lucium : ce réglage permet de s’en retirer. Les extensions déjà installées restent en place.

## Sites gardés éveillés

Une messagerie n’envoie ses notifications que si l’une de ses pages tourne : par défaut, seul l’onglet de chaque site que vous avez affiché en dernier reste éveillé, les autres suivent le délai et le plafond. Pour garder un onglet précis, quel que soit son site : son menu (clic droit) › Ne jamais mettre cet onglet en veille. Un site couvre aussi ses sous-domaines (« example.org » couvre « mail.example.org »).

## Liens dépliés

Seules sont dépliées les adresses qui contiennent leur destination (liens de Facebook, Instagram, YouTube, Reddit, LinkedIn…, pages AMP), par calcul local : aucune requête n’est envoyée. Un raccourci dont la destination reste chez le service (t.co, bit.ly, lien d’un e-mail) n’est pas déplié. Le site qui pose problème se met dans la liste des exceptions. S’applique aussi en fenêtre privée et invité.
