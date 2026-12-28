### Sécurité

- **Autres applications** : une redirection ou un cadre ne peut plus faire proposer par Lucium l’ouverture d’une session à distance ou le montage d’un disque (`ssh:`, `vnc:`, `smb:`…).
- **Espace importé** : un fichier d’espace n’ouvre que des pages web, ni fichier local ni DevTools.
- **Gardes au lancement** : une copie renommée de l’application, `ELECTRON_DISABLE_SANDBOX` ou un commutateur de même effet qu’un commutateur refusé ne lèvent plus les protections de l’application construite.
