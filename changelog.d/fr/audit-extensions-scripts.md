### Sécurité

- **Scripts et pages sensibles** : les scripts utilisateur, et le JavaScript d’une Retouche importée, ne démarrent plus sur les banques, messageries, sites de santé ou d’administration, ni sur une page à champ de mot de passe ou de carte.
- **Retouches déjà importées** : celle importée avec son script avant cette version ne se reconnaît pas et tourne encore sur les pages sensibles. Supprimez-la puis importez-la à nouveau.
- **Extensions** : dans le Chrome Web Store, `chrome.scripting` n’injecte plus de script ni de style, et les scripts de contenu déclarés des extensions installées depuis le Store en sont écartés (pas ceux d’un dossier chargé à la main ni ceux enregistrés à l’exécution).
- **Ce que font les extensions** : le chargement d’un dossier dit d’abord ce qu’il demande, et un avis signale qu’une extension active son débogueur.

### Corrections

- **Mises à jour des extensions** : une réponse illisible du Store n’est plus annoncée « tout est à jour », et les extensions qu’il ne propose plus sont nommées.
- **Exclusions des scripts** : un `@exclude` qui ne peut pas être appliqué fait refuser l’import ; un script déjà importé avec une telle ligne reste dans la liste, éteint, avec la raison.
