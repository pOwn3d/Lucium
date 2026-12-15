### Changements

- **Demandes d'un site, nouveau dessin** : quand un site demande votre position, la caméra, le micro, les notifications, d'ouvrir une autre application ou un identifiant, la question est un popover sous l'adresse, intitulé « {site} veut… » avec l'icône de ce qu'il demande.
- **Répondre à un site** : « Refuser » vient en premier et a le focus, « Autoriser » attend toujours une demi-seconde avant de compter, et Échap ou un clic à côté refuse. La page reste utilisable à côté, y compris pendant une demande d'identifiant.
- **Boîtes d'une page** (`alert`, `confirm`, `prompt`) : le dialogue de l'interface, avec « {site} demande : » au-dessus du texte de la page. Il se lit pareil pour les trois boîtes (il disait « {site} indique : » pour `alert` et `confirm`).
- **Page qui ne répond plus** : son avis montre l'adresse comme les autres pages d'erreur, et les détails techniques sont repliés à la fin.
