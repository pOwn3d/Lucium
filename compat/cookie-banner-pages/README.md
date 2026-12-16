# Pages d'essai des bandeaux de cookies

Deux pages locales qui imitent un bandeau connu (identifiants de OneTrust), sans aucune connexion au dehors.

- `refuse.html` : le bandeau a un bouton de refus. Avec « Refuser pour moi », la page doit afficher « Refusé ».
- `no-refuse.html` : le bandeau n'a que « Accepter ». Il doit être masqué et la page doit rester sur « Pas de réponse ».

Chaque chargement efface la réponse précédente : les deux pages s'ouvrent dans n'importe quel ordre, autant de fois qu'on veut.

Servir le dossier en HTTP (la garde de page ne traite que les adresses http et https), puis ouvrir les pages dans la build d'essai :

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory compat/cookie-banner-pages
```
