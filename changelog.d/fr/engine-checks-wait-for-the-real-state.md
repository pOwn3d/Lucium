### Corrections

- **Contrôles du moteur qui échouaient par moments** : le contrôle des fenêtres verrouillées cherchait la fenêtre des Réglages et le gestionnaire de tâches par leur titre, qui change pendant leur chargement ; il les trouve maintenant par la page qu’elles montrent. Le contrôle de la bulle du lecteur média mesure son délai depuis l’instant où la page a vu le pointeur, et celui de l’export Markdown d’une fenêtre privée attend que la barre tienne le clavier avant d’appuyer sur une touche.
