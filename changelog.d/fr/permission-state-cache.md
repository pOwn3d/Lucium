### Corrections

- **Page qui lit une permission en boucle** : le navigateur n’est plus interrogé qu’une fois par seconde et par permission, si bien qu’une page qui lit `Notification.permission` sans arrêt ne ralentit plus l’interface.
