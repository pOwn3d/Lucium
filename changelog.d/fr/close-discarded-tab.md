### Corrections

- **Extensions qui ferment un onglet qu’elles ont mis en veille** : `chrome.tabs.remove` ferme désormais un onglet que l’extension a libéré avec `chrome.tabs.discard` ; il ne faisait rien et l’onglet restait dans la barre latérale.
