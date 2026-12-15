### Ajouts

- **Fuseau horaire et langue génériques** : nouvelle option du mode strict de la protection contre l’empreinte, coupée par défaut. Les sites protégés lisent l’heure UTC et l’anglais américain, demandés au moteur pour la page, ses cadres et ses workers dédiés, sans réécrire de fonction dans la page.

### Limites connues

- **Fuseau et langue génériques** : un service worker sans page de son site lit vos vraies valeurs ; quand la page qui les tenait part, son processus les relit un court instant ; une extension qui débogue la page les retire à ses cadres. Mesuré sur macOS seulement.
