### Ajouts

- **Formulaires pour les extensions** : `chrome.webRequest` donne un formulaire envoyé (urlencoded et multipart) en `formData` aux extensions qui le demandent.
- **Règles sur les en-têtes d’une réponse** : les règles de `declarativeNetRequest` peuvent dépendre des en-têtes de la réponse (`responseHeaders`, `excludedResponseHeaders`).
- **Compteur sur le bouton de l’extension** : `setExtensionActionOptions` affiche le nombre d’actions des règles sur un onglet dans le badge du bouton de l’extension.
