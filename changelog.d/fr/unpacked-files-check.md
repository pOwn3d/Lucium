### Sécurité

- **Scripts à côté de l’archive vérifiés au lancement** : l’application construite compare désormais les scripts que `app.asar` laisse en dehors (les preloads des pages) avec l’empreinte SHA-256 que l’archive en garde, et ne démarre pas si l’un d’eux a été modifié. Sur macOS seulement pour l’instant : le contrôle est prouvé sur le paquet macOS, et reste éteint sur Linux et Windows tant qu’il n’est pas montré sur un vrai paquet de chacun.
