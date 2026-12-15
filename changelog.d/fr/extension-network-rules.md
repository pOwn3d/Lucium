### Ajouts

- **API réseau des extensions** : `chrome.webRequest` donne un formulaire envoyé (urlencoded et multipart) en `formData` aux extensions qui le demandent, les règles de `declarativeNetRequest` peuvent dépendre des en-têtes de la réponse (`responseHeaders`, `excludedResponseHeaders`), et `setExtensionActionOptions` affiche le nombre d’actions des règles sur un onglet dans le badge du bouton de l’extension.
