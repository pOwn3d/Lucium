# Mode « Privé » de la barre de commandes : contraintes de la maquette

Maquette : `index.html` (statique, à ouvrir dans un navigateur ; `?lang=fr|en|es`, `?only=repos,actif`). Elle charge `tokens.css`, `styles.css` et `command-bar.css` ; les seules règles nouvelles sont sous le commentaire « proposed ». Le balisage de la carte est recopié et simplifié : ce n'est pas l'application.

La carte est toujours sombre (`color-scheme: dark` dans `command-bar.css`). Les thèmes clair et sombre ne changent que la page derrière elle et le remplissage calculé par `cardSurface()`.

## Quand le bouton et le raccourci existent
`privateEntryButtons(settings, privateWindow).tab` : onglets privés autorisés et fenêtre non privée. Sinon : rien n'est dessiné et ⇧⌘↵ garde son comportement d'aujourd'hui.

Hypothèses : pas dans la Mini-fenêtre (sa barre n'a pas cette rangée), ni dans la barre ouverte pour une vue scindée (un volet privé n'a pas été vérifié).

## ⇧⌘↵ (Ctrl+Maj+Entrée ailleurs) : choix A, validé
Aucun réglage, menu ni aide ne le déclare. Mais `CommandBar.tsx` le prend aujourd'hui par la branche ⇧↵, qui ne regarde pas ⌘ (champ rempli), ou par la branche ⌘↵ (champ vide, filtre actif). La branche nouvelle doit donc être **avant** ces deux-là. ⇧↵ et ⌘↵ ne changent pas.

- Il ouvre en privé la page de la ligne sélectionnée, sans activer le mode.
- Ligne sans page (commande, espace, fenêtre) : **rien ne s'ouvre**, la barre le dit. Jamais de repli sur une ouverture ordinaire.

## Mode actif
- Visible sans la couleur seule : bandeau avec texte, bouton enfoncé, « Ouvrir en privé » sur la ligne et au pied, invite du champ.
- ↵, ⌘↵, ⇧↵ et le clic ouvrent dans un onglet privé de la fenêtre : adresse, recherche, historique, signet, liste de lecture, archive, recherche dans un site.
- Une ligne « onglet ouvert » mène toujours à cet onglet (rien n'est ouvert) ; son indication reste « Aller à l'onglet ».
- Les lignes qui ouvriraient une page sans pouvoir la rendre privée (session, conteneur, vue de travail, extension de la barre d'adresse) sont masquées.
- Les commandes restent et gardent leur indication ordinaire.
- Aucune suggestion demandée au moteur de recherche (règle de `typedStaysPrivate`). Ce qui a été tapé **avant** d'activer le mode a pu être envoyé.
- Aucun `commandbar/used`, rien dans l'historique.
- Le mode n'est pas mémorisé : chaque ouverture de la barre part inactive. Il se quitte par le bouton, la croix du bandeau, ou ⌫ sur un champ vide (après la pastille de site et le filtre).
- Échap ferme la barre, comme aujourd'hui.

## Clavier et VoiceOver
- Ordre de tabulation : champ, « Raccourcis », filtres, **Privé**, Notifications, Copier, Coller. Le bandeau, placé avant le champ, a sa croix en tête (comme la vue scindée).
- Bouton : `aria-pressed`, nom « Privé », aide en `title`. Après activation, le focus revient au champ (comme les filtres).
- Une région `role="status"` toujours présente dit l'activation, la désactivation et le refus d'une ligne.
- Le nom du champ devient `cmd.prive-champ` en mode actif.
- `aria-keyshortcuts="Meta+Shift+Enter"` (`Control+Shift+Enter` ailleurs) sur le bouton « Ouvrir en privé » s'il en est ajouté un ; ajouter la touche à l'aide de la barre et à la feuille des raccourcis.

## Largeur de la rangée (mesuré dans Chromium sans fenêtre)
Sans resserrement, le bouton faisait passer les filtres sur deux lignes à 720 px. La maquette resserre les espacements de la rangée (filtres, Notifications, Copier, Coller compris).

| Largeur de carte | Aujourd'hui | Avec le bouton, resserré |
|---|---|---|
| 720 px (avec résultats) | 1 ligne | 1 ligne (FR, EN, ES) |
| 640 px (champ seul) | 2 lignes (avant resserrement) | EN 1 ligne ; FR, ES 2 lignes |
| 560 px (taille S) | 2 lignes | 2 lignes ; le bouton ne montre que les lunettes sous 600 px |

## Contrastes (mesurés, pire teinte d'accent, identiques en clair et en sombre)
| Paire | Ratio | Seuil |
|---|---|---|
| Texte du bouton au repos | 7,20 | 4,5 |
| Texte du bouton enfoncé | 5,06 | 4,5 |
| Fond du bouton enfoncé sur la carte | 4,65 | 3 |
| Texte du bandeau | 7,33 | 4,5 |
| Contour de la carte active | 4,65 | 3 |
| Anneau de focus | 4,65 | 3 |
| Phrase de refus | 11,91 | 4,5 |
| Texte du pied | 6,11 | 4,5 |

## Textes
Bandeau : clé existante `toolbar.onglet-prive-rien-n-est-enregistre`. Clés nouvelles, dans les trois catalogues :

| Clé | FR | EN | ES |
|---|---|---|---|
| `cmd.prive` | Privé | Private | Privado |
| `cmd.prive-aide` | Ouvrir dans un onglet privé ce que vous tapez | Open what you type in a private tab | Abrir en una pestaña privada lo que escribas |
| `cmd.prive-active` | Mode privé activé : la page s’ouvrira dans un onglet privé. | Private mode on: the page will open in a private tab. | Modo privado activado: la página se abrirá en una pestaña privada. |
| `cmd.prive-desactive` | Mode privé désactivé. | Private mode off. | Modo privado desactivado. |
| `cmd.prive-champ` | Adresse ou recherche, mode privé | Address or search, private mode | Dirección o búsqueda, modo privado |
| `cmd.prive-invite` | Rechercher ou saisir une adresse en privé… | Search or Enter Address Privately… | Buscar o escribir una dirección en privado… |
| `cmd.prive-quitter` | Quitter le mode privé | Leave Private Mode | Salir del modo privado |
| `cmd.ouvrir-en-prive` | Ouvrir en privé | Open Privately | Abrir en privado |
| `cmd.pied-ouvrir-en-prive` | ouvrir en privé | open privately | abrir en privado |
| `cmd.pied-en-prive` | en privé | privately | en privado |
| `cmd.prive-ligne-impossible` | Cette ligne ne peut pas s’ouvrir en privé. | This line can’t open in a private tab. | Esta línea no se puede abrir en una pestaña privada. |

## Pour le code (étape suivante)
- `submitUrl` n'a pas de paramètre « privé » : l'ajouter, revalidé dans le processus principal (réglage et fenêtre), avec son test.
- Tests qui échouent sans la fonction : ordre des branches ⇧⌘↵, refus sans repli, aucun envoi au moteur ni `commandbar/used` en mode privé, bouton absent selon le réglage et la fenêtre.
- Glyphe : les lunettes de `sidebar-icons.tsx`.
- `CHANGELOG.md` et `CHANGELOG.fr.md`. Version visée 1.1.18 : pas de fusion du code avant l'étiquette `winlinux-1.1.17`.

## Pas vérifié
Application réelle, VoiceOver, Windows et Linux, `forced-colors`, mouvement réduit (la maquette n'ajoute aucune animation), forme « haute » ou « large » de la carte.
