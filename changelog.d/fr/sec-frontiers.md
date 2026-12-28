### Sécurité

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
