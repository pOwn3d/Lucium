# Mode strict : fuseau et langue au niveau du moteur (LUC-588)

Étude du 15 décembre 2026. Electron 45.5.0, Chromium 156.0.8078.109 (verrou du dépôt). macOS, Mac du mainteneur, écran principal Retina.

**État : décision prise le 15 décembre 2026 au second passage : « on code avec ces limites ».** Construit par LUC-617 (option « Fuseau horaire et langue génériques » du mode strict, coupée par défaut) : voir [fonctions.md](fonctions.md), section de l'empreinte ; le contrôle moteur `generic-locale` (`src/main/smoke-generic-locale.ts`) est écrit et n'a pas encore été lancé. Le premier passage n'avait rien mesuré (voir « Premier passage »). Le second, joué une fois avec les corrections, a mesuré toutes les surfaces ; la table, les limites et la décision sont plus bas.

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

## Premier passage (sans mesure)

Le premier passage (profil temporaire, Lucium installé non touché) a été coupé par le harnais (« Mac en veille ») après 2 scénarios dont les lectures n'étaient pas conservées. Deux défauts de la sonde : le rapport n'était écrit qu'à la fin ; les scénarios « fenêtre du même processus » envoyaient les commandes à une fenêtre sans page (aucune réponse en 120 s). Corrections : `about:blank` chargé avant les commandes, limite de 8 s par commande, rapport réécrit après chaque scénario, limites de temps des scénarios ramenées à 80 s (150 s pour les service workers).

## Ce qui est mesuré (second passage)

Passage unique du 15 décembre 2026, sous `caffeinate -d`, profil temporaire, fenêtres cachées, Lucium installé non touché, charge de 6,8 sur 14 cœurs au départ. Tous les scénarios sont allés au bout (12 vérifications vertes, 8 s de vérifications, rapport complet). Mac en `Europe/Paris`, `fr`. Lecture « réel » = `Europe/Paris -60 fr fr` ; « UTC » = `UTC 0 en-US en-US` (zone, décalage, locale d'`Intl`, `navigator.language`).

### Surfaces (lecture après les commandes)

| Surface | Commandes sur la page seule, sans recharger | Idem, après rechargement (premier script) | Commandes aussi données à chaque cadre et worker remis, après rechargement |
|---|---|---|---|
| Page | UTC | UTC (premier script : UTC) | UTC (premier script : réel, voir ci-dessous) |
| Cadre du même site | UTC | UTC (premier script : UTC) | UTC (premier script : réel) |
| `srcdoc` | UTC | UTC | UTC |
| Cadre d'un autre site (autre processus) | **réel** | **réel** | UTC (premier script : UTC) |
| Worker dédié neuf | fuseau et locale UTC, `navigator.language` **fr** | idem | UTC |
| Worker dédié gardé d'avant | idem | idem | UTC |

Faits :

- Fuseau et locale d'`Intl` valent pour le **processus** : la page et le cadre du même site (processus 66987) changent ensemble, le cadre d'un autre site (66993) reste réel tant qu'il n'a pas reçu ses propres commandes. Les workers dédiés prennent le fuseau et la locale du processus ; `navigator.language` n'est changé que par la commande de leur propre session. La note de faisabilité est confirmée sur ces points.
- Une seconde demande dans le même processus : `setTimezoneOverride` répond « ok » sans effet propre ; `setLocaleOverride` répond « Another locale override is already in effect » (page et workers en « avec les cadres remis » : 3 refus, car le cadre du même site avait pris la locale avant la page).
- Premier script après rechargement, scénario « avec les cadres remis » : la page et le cadre du même site lisent **le fuseau et la locale réels** (`Europe/Paris -60 fr`, `navigator.language` déjà en-US). Cause probable, non prouvée : le détenteur du processus était la session du cadre ; il part à la navigation, la valeur réelle revient, puis les sessions redemandent. Avec la page seule comme détentrice, le premier script lit UTC dans la page et le cadre du même site.
- User-Agent : identique avant et après les commandes (page, cadre du même site, cadre d'un autre site), dans les 4 phases. `Sec-CH-UA` n'est pas mesuré par la sonde.

### Accept-Language reçu par le serveur local

| Requête | Page seule | Avec les cadres et workers remis |
|---|---|---|
| Document, cadre, `fetch` de la page (après les commandes) | `en-US,en;q=0.9` | idem |
| `fetch` du cadre d'un autre site | `fr` (avant les commandes du cadre) | `en-US,en;q=0.9` |
| Script du worker dédié | `en-US,en;q=0.9` | idem |
| `fetch` depuis un worker dédié | **`fr`** | `en-US,en;q=0.9` |
| Script du service worker | **`fr`** (toutes les phases) | `fr` |
| `fetch` depuis un service worker | `fr` | `en-US,en;q=0.9` (commandes données à sa session) |

Le crochet `onBeforeSendHeaders` n'a pas été exercé par la sonde : ces lignes mesurent la seule commande du protocole. Elle atteint les workers dédiés à condition de leur donner leur session ; le script d'un service worker garde `fr` (requête de démarrage, hors de toute session).

### Navigation protégé → exclu → protégé (4 allers-retours chacun, lecture du premier script)

| Variante | Site protégé | Site exclu |
|---|---|---|
| Rien à `did-start-navigation` | UTC 4 sur 4 | **UTC 4 sur 4** (fuite : la valeur reste dans le processus) |
| Commandes envoyées ou retirées à `did-start-navigation` | UTC 4 sur 4 | **réel 4 sur 4** |

Aucune course perdue dans les 8 navigations de la variante qui agit à `did-start-navigation`. Sans cette action le site exclu lit UTC : l'action est donc nécessaire, pas facultative.

### Fenêtre du même processus (`window.open`, un seul détenteur)

| Moment | Détachement du détenteur | Fermeture du détenteur |
|---|---|---|
| Pendant que le détenteur tient | fuseau UTC, locale UTC, `navigator.language` **fr** (la demande de locale de la fenêtre est refusée) | idem |
| Après ses propres commandes | UTC | UTC |
| Après le départ du détenteur | **réel** (`Europe/Paris -60 fr`, `navigator.language` en-US resté) | non mesuré : la fenêtre ouverte est détruite avec le détenteur (« Object has been destroyed ») |
| Après avoir redemandé | **UTC** | non mesuré |

La valeur réelle revient pour tout le processus au départ du détenteur et un coordinateur qui redemande la rétablit (cas du détachement). Le cas de la fermeture ne s'est pas mesuré : défaut de la sonde (la fenêtre ouverte suit la fermeture du détenteur).

### Service workers

| Cas | Fuseau et locale | `navigator.language` du worker | Accept-Language de son script |
|---|---|---|---|
| A : démarré pendant que la page tient les commandes | UTC | **fr** | `fr` |
| B : arrêté, redémarré par la navigation | UTC | **fr** | `fr` |
| C : démarré sans page de son site | **réel** | fr | `fr` |
| D : commandes données au worker remis (`Target.setAutoAttach`) | UTC | en-US | `fr` (script), `en-US,en;q=0.9` (ses requêtes) |

Le premier script de la page de A, B et D lit UTC. Le service worker vit dans le processus de sa page : il suit s'il y a une page de son site qui tient le processus ; sinon il lit le réel (C). `navigator.language` demande sa propre session, que le protocole remet (D).

### Pas mesuré dans ce passage

- `Sec-CH-UA` et connexion Google (les mesures de User-Agent sont les seules lues).
- Workers partagés, `chrome.debugger` attaché, DevTools ouverts, textes des verdicts LUC-582 rejoués, champs de date.
- La mutation (retirer chaque commande, la sonde doit échouer) : le test pur a été vu échouer au premier passage ; la sonde elle-même n'a pas été mutée.
- Windows, Linux : code Blink commun, aucun essai hors macOS.

## Critères de décision, fixés avant la mesure

À appliquer à la lecture du prochain passage, pour ne pas les ajuster aux résultats.

**On code** si, après les commandes, le fuseau (`UTC`, décalage 0 en janvier et juillet), la locale d'`Intl` et `navigator.language` valent UTC / en-US dans : la page, un cadre du même site, un `srcdoc`, un cadre d'un autre site, un worker dédié neuf **et** un worker dédié gardé, après rechargement ; que le premier script de chaque document les lit déjà ; que, dans le scénario « fenêtre du même processus », la valeur réelle ne revient pas ou revient assez peu de temps pour qu'un coordinateur qui redemande la rétablisse ; que le User-Agent n'a pas changé.

**On code avec ces limites** si seules échouent des surfaces que le réglage peut déclarer : service workers (démarrés avant la page, ou sans page de leur site), `Accept-Language` des workers, fenêtre du même processus après le départ du détenteur, extension qui débogue la page (limite déjà documentée). Chaque limite se lit alors dans la table du passage et s'écrit dans le réglage et `docs/fonctions.md`.

**On ne code pas** si le premier script d'un document lit la valeur réelle après navigation (course perdue dans les 4 aller-retours sur 4, ou dans la moitié d'entre eux), si le cadre d'un autre site ou le worker dédié restent réels malgré les commandes données à leur session, ou si les commandes changent le User-Agent ou `Sec-CH-UA`.

## Décision

**« On code avec ces limites. »** Lecture des critères fixés d'avance :

- « On ne code pas » ne s'applique pas : le premier script lit le réel dans 0 des 8 navigations de la variante qui agit à `did-start-navigation` ; le cadre d'un autre site et le worker dédié passent à UTC une fois leurs sessions commandées ; le User-Agent n'a pas changé.
- « On code » seul ne tient pas : service workers (cas A et B : `navigator.language` reste `fr`, cas C : réel, script en `fr`), `Accept-Language` des workers sans commande à leur session, fenêtre du même processus après le départ du détenteur (le réel revient jusqu'à ce qu'on redemande).
- Tout ce qui échoue tient dans la liste des limites que le réglage peut déclarer. Un point reste hors de cette liste et devient une **exigence de l'implémentation**, avec un test : le premier script après rechargement a lu le réel dans le scénario où la session d'un cadre, et non celle de la page, tenait le processus. La page doit prendre le fuseau et la locale en premier, et un coordinateur par processus doit les redemander quand un détenteur part.

Limites à écrire dans le réglage et `docs/fonctions.md` :

1. Service worker démarré sans page de son site : fuseau et langue réels.
2. Script d'un service worker : `Accept-Language` réel (`fr`) ; `navigator.language` du worker demande une session donnée au worker.
3. Fenêtre du même processus : courte fenêtre de fuite quand le détenteur part, avant que le coordinateur redemande.
4. Extension qui débogue la page (`chrome.debugger`) : limite déjà documentée, non remesurée.
5. Un processus partagé entre un document protégé et un exclu : non mesuré par ce passage ; à tester avant de coder.

### Coût et suite

Inchangés par rapport à la note de faisabilité de la carte : `inner-guard.ts` et son test, un coordinateur par processus (module neuf + test), `electron-engine-network.ts`, les tables `src/shared/`, la sonde, les textes `fr`/`en`/`es`, `docs/fonctions.md`, `changelog.d/{fr,en}` ; 15 à 25 tests, 1 à 2 h d'agent. Avant ou pendant le codage, à ajouter à la sonde (nouvel accord pour toute passe) : cas de la fermeture du détenteur, processus partagé protégé et exclu, `Sec-CH-UA`, mutation de chaque commande. À faire par une nouvelle carte, pas dans celle-ci.

## Ce que cette étude ne change pas

Le mode standard et les sites exclus ne sont pas modifiés ; aucun code de production n'est touché (les seuls fichiers ajoutés ou changés sont la sonde, sa partie pure, leur test, l'inscription de la suite dans `smoke-suites.ts` et la liste d'exclusion de `smoke-suites.test.ts`).
