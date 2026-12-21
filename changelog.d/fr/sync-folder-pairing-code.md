### Ajouts

- **Code d’appairage pour le dossier de synchronisation** : le premier appareil tire un code au hasard de 128 bits et l’affiche ; les autres le collent pour rejoindre le groupe, sans serveur ni compte. Le code est la clé du groupe : gardé en mémoire seulement, jamais écrit, journalisé ni envoyé, et cinq mauvais codes suspendent les essais pendant une minute. « Changer le code » en tire un nouveau ; les autres appareils le saisissent pour relire celui-ci. La phrase secrète marche toujours pour un groupe créé avec elle.
