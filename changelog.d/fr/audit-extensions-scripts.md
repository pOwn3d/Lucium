### Sécurité

- **Scripts et pages sensibles** : les scripts utilisateur, et le JavaScript d’une Retouche importée, ne démarrent plus sur les banques, messageries, sites de santé ou d’administration, ni sur une page à champ de mot de passe ou de carte.
- **Extensions** : aucune ne peut injecter de script dans le Chrome Web Store, le chargement d’un dossier dit d’abord ce qu’il demande, et un avis signale qu’une extension active son débogueur.

### Corrections

- **Mises à jour des extensions** : une réponse illisible du Store n’est plus annoncée « tout est à jour », et les extensions qu’il ne propose plus sont nommées.
- **Exclusions des scripts** : un `@exclude` qui ne peut pas être appliqué fait refuser l’import.
