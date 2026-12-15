# Mode strict : fuseau et langue au niveau du moteur (LUC-588)

Étude du 15 décembre 2026. Electron 45.5.0, Chromium 156.0.8078.109 (verrou du dépôt). macOS, Mac du mainteneur, écran principal Retina.

**État : la décision n'est pas prise.** La sonde a été jouée une fois, comme convenu, et n'a rien mesuré d'exploitable (voir « Ce qui est mesuré »). La seule conclusion qui tient est celle de la lecture de code faite avant : « possible avec contraintes », non vérifiée. Ce document dit ce qui s'est passé, ce qui a été corrigé dans la sonde, et les critères fixés d'avance pour trancher au prochain passage.

## La question

Le mode strict peut-il donner aux pages le fuseau UTC et la langue en-US **au niveau du moteur**, par les commandes de la session DevTools de la page, plutôt qu'en réécrivant les fonctions dans la page (méthode de LUC-582, contournée cinq fois) ?

Commandes essayées :

- `Emulation.setTimezoneOverride { timezoneId: 'UTC' }` ;
- `Emulation.setLocaleOverride { locale: 'en-US' }` ;
- `Emulation.setUserAgentOverride { userAgent: '', acceptLanguage: 'en-US,en' }` (le User-Agent vide ne doit rien remplacer ; c'est aussi une chose à vérifier).

L'hypothèse de la note de faisabilité (lecture de code, carte LUC-588) : le fuseau et la locale d'`Intl` valent pour tout un **processus** de rendu, pas par cible ; `navigator.language` est par cible ; l'en-tête `Accept-Language` des workers n'est pas atteint par le moteur seul ; les service workers ne sont pas garantis.

## Ce que la sonde mesure

Fichier : `src/main/smoke-tz-locale.ts` (la partie pure et les pages servies sont dans `smoke-tz-locale-kit.ts`, testée par `smoke-tz-locale-kit.test.ts`). Suite `tz-locale`, hors chaîne, lancée seule :

```
pnpm exec electron-vite build
LUCIUM_SMOKE_ONLY=tz-locale electron . --smoke --user-data-dir=$(mktemp -d)
```

Elle ouvre ses propres fenêtres cachées (session par défaut du profil temporaire), un serveur local sur `127.0.0.1` (le site protégé) et `localhost` (l'autre site). Elle n'ouvre aucun onglet de Lucium et ne touche à aucun réglage. Chaque surface exécute la même fonction de lecture : `Intl.DateTimeFormat().resolvedOptions()` (zone, locale, calendrier, numérotation), `Intl.NumberFormat`, `getTimezoneOffset()` (maintenant, janvier, juillet), une date fixe formatée, `navigator.language(s)`, `navigator.userAgent`. Le serveur garde l'en-tête `Accept-Language` de chaque requête, par phase.

| Scénario | Surfaces et mesures |
|---|---|
| Surfaces, commandes sur la session de la page seule | page, cadre du même site, cadre `srcdoc`, cadre d'un autre site, worker dédié neuf, worker dédié gardé d'avant les commandes ; lecture avant les commandes (référence), après (sans recharger), après rechargement ; première lecture du premier script de chaque document ; processus de chaque surface |
| Surfaces, commandes aussi données à chaque cadre et worker remis par `Target.setAutoAttach` | les mêmes, comme le fait `src/main/engine/inner-guard.ts` pour la garde |
| Fenêtre du même processus après le départ du détenteur (deux fois : session détachée, fenêtre fermée) | la fenêtre ouverte par `window.open` lit-elle encore UTC ? Que répond la 2e demande des commandes ? La valeur réelle revient-elle ? Redemander la rétablit-il ? |
| Navigation protégé → exclu → protégé | première lecture de chaque document, sans rien faire, puis avec les commandes envoyées (ou retirées) à `did-start-navigation` ; 4 allers-retours chacun |
| Service workers | démarré pendant que la page tient les commandes ; arrêté puis redémarré par la navigation (avant le document) ; démarré sans aucune page de son site (`startWorkerForScope`, la page qui tient les commandes est de l'autre site) ; commandes données au worker quand le protocole le remet |

## Ce qui est mesuré

Passage unique du 15 décembre 2026 (profil temporaire, Lucium installé non touché, charge de 5 sur 14 cœurs, écran principal Retina). Journal complet : voir la carte.

| Fait | Résultat |
|---|---|
| Le Mac n'est pas en UTC, donc les commandes se distinguent de la valeur réelle | oui (vérification verte) |
| Scénario « surfaces, page seule » | a tourné jusqu'au bout : la page, les cadres et le worker étaient là ; **les lectures n'ont pas été conservées** |
| Scénario « surfaces, avec les cadres et workers remis » | idem |
| Scénario « fenêtre du même processus » (détachement) | **aucune fin en 120 s** |
| Scénario « fenêtre du même processus » (fermeture) | **aucune fin en 120 s** |
| Navigation protégé → exclu | **non joué** : le harnais a arrêté le passage (« le Mac est passé en veille ») |
| Service workers | **non joué** (même arrêt) |
| `Accept-Language` vu par le serveur | **non conservé** |

Aucune valeur de fuseau, de locale ou de langue n'a donc été relevée dans un autre état que « réel » : **rien ne confirme ni ne réfute** la note de faisabilité.

### Pourquoi le passage n'a rien donné

Deux défauts de la sonde, tous deux de son fait, pas du moteur :

1. **Le rapport n'était écrit qu'à la fin du passage.** Le harnais a coupé le passage (veille de l'écran, `caffeinate -d` n'était pas actif) avant ce point : les lectures des deux premiers scénarios, qui avaient pourtant abouti, sont perdues.
2. **Les scénarios 3 et suivants envoyaient les commandes à une fenêtre sans page.** Une fenêtre qui n'a rien chargé n'a pas encore de processus de rendu ; la commande n'est jamais répondue. Cause probable du blocage de 120 s : non prouvée (le journal n'en dit pas plus), mais seul le premier scénario, qui charge la page avant de poser les commandes, a abouti.

### Corrections faites dans la sonde (non rejouées)

- Chaque fenêtre charge `about:blank` avant la pose des commandes.
- Chaque commande du protocole a une limite de 8 s : une commande sans réponse est notée (« no answer in 8000 ms ») et ne bloque plus.
- Le rapport (JSON et lignes `[tz-locale]`) est réécrit après **chaque** scénario, dans un dossier temporaire dont le chemin est affiché au début.
- Les limites de temps des scénarios sont ramenées à 80 s (150 s pour les service workers) pour tenir dans les 600 s du harnais.

Ces corrections passent le typage, le lint et les tests purs (`pnpm vitest run src/main/smoke-tz-locale-kit.test.ts src/main/smoke-suites.test.ts`, 19 tests). Le test de la partie pure a été vu échouer quand on supprime le contrôle du décalage horaire ou qu'on redonne à la fonction exportée le nom de la fonction de lecture. **La sonde corrigée n'a pas été lancée** : l'accord était pour un seul passage.

## Critères de décision, fixés avant la mesure

À appliquer à la lecture du prochain passage, pour ne pas les ajuster aux résultats.

**On code** si, après les commandes, le fuseau (`UTC`, décalage 0 en janvier et juillet), la locale d'`Intl` et `navigator.language` valent UTC / en-US dans : la page, un cadre du même site, un `srcdoc`, un cadre d'un autre site, un worker dédié neuf **et** un worker dédié gardé, après rechargement ; que le premier script de chaque document les lit déjà ; que, dans le scénario « fenêtre du même processus », la valeur réelle ne revient pas ou revient assez peu de temps pour qu'un coordinateur qui redemande la rétablisse ; que le User-Agent n'a pas changé.

**On code avec ces limites** si seules échouent des surfaces que le réglage peut déclarer : service workers (démarrés avant la page, ou sans page de leur site), `Accept-Language` des workers, fenêtre du même processus après le départ du détenteur, extension qui débogue la page (limite déjà documentée). Chaque limite se lit alors dans la table du passage et s'écrit dans le réglage et `docs/fonctions.md`.

**On ne code pas** si le premier script d'un document lit la valeur réelle après navigation (course perdue dans les 4 aller-retours sur 4, ou dans la moitié d'entre eux), si le cadre d'un autre site ou le worker dédié restent réels malgré les commandes données à leur session, ou si les commandes changent le User-Agent ou `Sec-CH-UA`.

## Décision

**Aucune des trois.** Le passage n'a pas produit de mesure. La lecture de code qui précède reste l'état des connaissances : possible avec contraintes (un détenteur par processus, service workers non garantis).

Prochaine étape proposée : rejouer la sonde corrigée **une fois**, avec `caffeinate -d` actif, l'écran déverrouillé, charge faible. Coût : 6 à 10 minutes de fenêtres cachées sur le Mac, profil temporaire. Puis appliquer les critères ci-dessus et écrire la décision dans ce document.

## Ce que cette étude ne change pas

Le mode standard et les sites exclus ne sont pas modifiés ; aucun code de production n'est touché (les seuls fichiers ajoutés ou changés sont la sonde, sa partie pure, leur test, l'inscription de la suite dans `smoke-suites.ts` et la liste d'exclusion de `smoke-suites.test.ts`).
