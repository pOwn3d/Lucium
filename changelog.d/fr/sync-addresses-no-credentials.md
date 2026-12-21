### Sécurité

- **Les adresses synchronisées ne portent aucun identifiant** : une adresse avec un nom d’utilisateur et un mot de passe n’est plus envoyée ni acceptée par la synchronisation, et les paramètres qui contiennent un jeton (`token`, `access_token`, `code`, `key`, `sig`, `session`…) sont retirés, dans les deux sens.
