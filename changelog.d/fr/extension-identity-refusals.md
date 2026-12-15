### Corrections

- **Connexion et gestionnaire de mots de passe des extensions** : `chrome.identity.getAuthToken` et les autres appels de compte répondent par une erreur claire (Lucium n’a pas de compte de navigateur) au lieu de planter, et une extension qui tente d’éteindre le gestionnaire de mots de passe apprend clairement qu’elle ne le peut pas.
