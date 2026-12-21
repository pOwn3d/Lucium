### Security

- **Synchronised addresses carry no credential**: an address with a user name and a password is no longer sent or accepted by the synchronisation, and the parameters that hold a token (`token`, `access_token`, `code`, `key`, `sig`, `session`…) are taken off, in both directions.
