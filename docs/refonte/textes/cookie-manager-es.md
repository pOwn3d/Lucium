# Clés `cookie-manager.*` en espagnol : relecture

Relecture du 15 décembre 2026 des 41 clés `cookie-manager.*` de `src/shared/i18n-es.ts` (fenêtre « Cookies » de Lucium, `CookieManager.tsx` et `src/shared/cookies.ts`), face au français (`i18n-fr.ts`). Relecture faite sans locuteur hispanophone : le verdict est celui d’une lecture attentive, pas d’un avis natif.

## Ce qui a été contrôlé

- **Naturel** : une phrase qu’une personne écrirait ainsi ; pas de calque du français.
- **Ton** : tutoiement, comme le reste du catalogue espagnol (« eres tú quien lo pide », « filtra », « escribe »). Aucun « usted ».
- **Accents et orthographe** : « eliminación », « sesión », « Acerca », « Solo » (sans accent, RAE 2010).
- **¿ ?** : les trois questions (`retirer-les-cookies-de-tous-les-sites-*`) ont le point d’interrogation ouvrant et fermant ; aucune autre phrase n’est une question.
- **Typographie** : guillemets « » (jamais " "), points de suspension « … » d’un seul signe.
- **Vocabulaire** : « cookie » féminin (« una cookie quitada », comme `cookies.cookies-retires`), « quitar » pour *retirer*, « eliminar » pour *supprimer*, « conservar » pour *garder*. Les variables `{host}`, `{count}`, `{error}`, `{profile}`, `{cookies}`, `{shown}`, `{total}` sont les mêmes qu’en français (`i18n.test.ts` le vérifie).
- Les pluriels sont des paires `.one` / `.other` ; les deux formes sont relues.

## Verdict

**Aucune faute sûre** : aucune clé n’a d’accent manquant, de ¿ ? manquant, de variable perdue, de tutoiement rompu ni de contresens. `i18n-es.ts` n’est donc pas modifié par cette relecture. Trois tournures sont proposées ci-dessous (marquées **Proposé**) ; ce sont des choix de style, laissés à la décision d’un relecteur hispanophone.

## Tableau

| Clé (`cookie-manager.`…) | Français | Espagnol | Verdict |
|---|---|---|---|
| `ajouter-un-site-a-garder` | Ajouter un site à garder | Añadir un sitio que conservar | naturel ✓ · ton ✓ · accents ✓ |
| `ajouter-un-site-a-garder-exemple-fr` | Ajouter un site à garder : exemple.fr | Añadir un sitio que conservar: example.com | naturel ✓ ; domaine d’exemple réservé (example.com) ✓. |
| `aucun-cookie-dans-ce-profil` | Aucun cookie dans ce profil. | No hay cookies en este perfil. | naturel ✓ · ton ✓ · accents ✓ |
| `aucun-site-ne-correspond` | Aucun site ne correspond. | Ningún sitio coincide. | naturel ✓ · ton ✓ · accents ✓ |
| `confirmer-le-nettoyage` | Confirmer le nettoyage | Confirmar la limpieza | naturel ✓ · ton ✓ · accents ✓ |
| `confirmer-la-suppression` | Confirmer la suppression | Confirmar la eliminación | naturel ✓ · ton ✓ · accents ✓ |
| `confirmer-la-suppression-host` | Confirmer la suppression des cookies du site {host} | Confirmar la eliminación de las cookies del sitio {host} | naturel ✓ · ton ✓ · accents ✓ |
| `de-session` | session | de sesión | naturel ✓ — suit « · » après le nom : « nom · de sesión · seguro ». |
| `cookies-de-host` | Cookies du site {host} | Cookies de {host} | naturel ✓ · ton ✓ · accents ✓ |
| `filtrer-les-sites` | Filtrer les sites | Filtrar sitios | naturel ✓ · ton ✓ · accents ✓ |
| `filtrer-les-sites-2` | Filtrer les sites… | Filtrar sitios… | naturel ✓ · ton ✓ · accents ✓ |
| `garder-toujours` | Garder toujours | Conservar siempre | naturel ✓ · ton ✓ · accents ✓ |
| `lecture` | Lecture… | Leyendo… | naturel ✓ · ton ✓ · accents ✓ |
| `lecture-des-cookies` | Lecture des cookies… | Leyendo las cookies… | naturel ✓ · ton ✓ · accents ✓ |
| `les-cookies-de-ce-site-et-de-ses-sous-domaines` | Les cookies de ce site (et de ses sous-domaines) ne sont jamais retirés par « Nettoyer » | Las cookies de este sitio (y las de sus subdominios) nunca las elimina «Limpiar» | correct, mais lourd (pronom repris, « nunca las elimina «Limpiar» »). **Proposé** : « «Limpiar» nunca elimina las cookies de este sitio ni las de sus subdominios ». Non appliqué : style, pas une faute. |
| `ne-plus-garder-host` | Ne plus garder {host} | Dejar de conservar {host} | naturel ✓ · ton ✓ · accents ✓ |
| `sites` | Sites | Sitios | naturel ✓ · ton ✓ · accents ✓ |
| `supprimer-les-cookies-de-host` | Supprimer les cookies du site {host} | Eliminar las cookies de {host} | naturel ✓ · ton ✓ · accents ✓ |
| `un-site-garde-couvre-ses-sous-domaines` | Un site gardé couvre ses sous-domaines. « Supprimer » retire tout ce que le site a déposé, même s’il est gardé : c’est vous qui le demandez. | Un sitio conservado abarca sus subdominios. «Eliminar» borra todo lo que el sitio haya almacenado, aunque esté conservado: eres tú quien lo pide. | naturel ✓, subjonctif juste (« haya almacenado »), tutoiement (« eres tú »). **Proposé** : « elimina todo » au lieu de « borra todo », pour reprendre le verbe du bouton « Eliminar ». Non appliqué : synonyme. |
| `voir-les-noms-des-cookies` | Voir les noms des cookies | Mostrar los nombres de las cookies | naturel ✓ · ton ✓ · accents ✓ |
| `pas-pu-l-etre.one` | {count} n’a pas pu l’être. | No se pudo quitar {count}. | correct. Phrase accolée à « {n} cookie quitada. » : « No se pudo quitar 1. » est compris mais nomme le nombre sans le nom. **Proposé** : « {count} no se pudo quitar. ». Non appliqué : tournure, pas une faute. |
| `pas-pu-l-etre.other` | {count} n’ont pas pu l’être. | No se pudieron quitar {count}. | idem. **Proposé** : « {count} no se pudieron quitar. ». |
| `retrait-impossible-error` | Retrait impossible : {error} | No se pudo quitar: {error} | naturel ✓ · ton ✓ · accents ✓ |
| `profil-profile-seuls-les-noms-et-la-taille` | Profil « {profile} ». Seuls les noms et la taille des cookies sont affichés, jamais leur contenu. | Perfil «{profile}». Solo se muestran los nombres y el tamaño de las cookies, nunca su contenido. | naturel ✓ ; « Solo » sans accent (RAE 2010) ✓. |
| `cookies-sur-sites.one` | {cookies} sur {count} site. | {cookies} en {count} sitio. | naturel ✓ — {cookies} est « 12 cookies » ou « 1 cookie » : « 12 cookies en 1 sitio. ». |
| `cookies-sur-sites.other` | {cookies} sur {count} sites. | {cookies} en {count} sitios. | naturel ✓. |
| `retirer-les-cookies-de-tous-les-sites-sauf-aucun` | Retirer les cookies de tous les sites ? La liste « Garder toujours » est vide : aucun site ne sera épargné. | ¿Quitar las cookies de todos los sitios? La lista «Conservar siempre» está vacía: no se salvará ningún sitio. | naturel ✓ ; ¿…? ✓ (ouvrant et fermant) ; « no se salvará ningún sitio » est compris, **à envisager** : « ningún sitio quedará a salvo ». |
| `retirer-les-cookies-de-tous-les-sites-sauf-gardes.one` | Retirer les cookies de tous les sites, sauf {count} site gardé ? | ¿Quitar las cookies de todos los sitios excepto {count} sitio conservado? | ¿…? ✓ ; accord « sitio conservado » ✓. |
| `retirer-les-cookies-de-tous-les-sites-sauf-gardes.other` | Retirer les cookies de tous les sites, sauf les {count} sites gardés ? | ¿Quitar las cookies de todos los sitios excepto los {count} sitios conservados? | ¿…? ✓ ; « los {count} sitios conservados » ✓. |
| `les-cookies-ne-peuvent-pas-etre-lus-error` | Les cookies ne peuvent pas être lus : {error} | No se pueden leer las cookies: {error} | naturel ✓ · ton ✓ · accents ✓ |
| `garder-toujours-host` | Garder toujours {host} | Conservar siempre {host} | naturel ✓ · ton ✓ · accents ✓ |
| `garder` | Garder | Conservar | naturel ✓ · ton ✓ · accents ✓ |
| `securise` | sécurisé | seguro | naturel ✓ — indicateur « Secure » d’un cookie ; « seguro » est le terme courant. |
| `shown-sites-sur-total-filtrez` | {shown} sites sur {total} : filtrez pour trouver les autres. | {shown} sitios de {total}: filtra para encontrar los demás. | naturel ✓ ; tutoiement (« filtra »). Variante possible : « Se muestran {shown} de {total} sitios : … », non nécessaire. |
| `adresse-non-valide-domaine-avec-ou-sans-https` | Adresse non valide : saisissez un domaine, avec ou sans « https:// ». | Dirección no válida: escribe un dominio, con o sin «https://». | naturel ✓ ; guillemets « » ✓ ; tutoiement (« escribe »). |
| `nettoyer` | Nettoyer | Limpiar | naturel ✓ ; l’anglais dit « Clean Up », « Limpiar » est le verbe courant. |
| `nettoyer-2` | Nettoyer… | Limpiar… | naturel ✓ · ton ✓ · accents ✓ |
| `titre` | Cookies | Cookies | naturel ✓ · ton ✓ · accents ✓ |
| `a-propos-de-cette-liste` | À propos de cette liste | Acerca de esta lista | naturel ✓ · ton ✓ · accents ✓ |
| `garde` | Gardé | Conservado | naturel ✓ · ton ✓ · accents ✓ |
| `gardes-toujours` | Gardés toujours | Siempre conservados | naturel ✓ · ton ✓ · accents ✓ |

## Propositions, si un relecteur hispanophone les valide

| Clé | Actuel | Proposé |
|---|---|---|
| `les-cookies-de-ce-site-et-de-ses-sous-domaines` | Las cookies de este sitio (y las de sus subdominios) nunca las elimina «Limpiar» | «Limpiar» nunca elimina las cookies de este sitio ni las de sus subdominios |
| `pas-pu-l-etre.one` | No se pudo quitar {count}. | {count} no se pudo quitar. |
| `pas-pu-l-etre.other` | No se pudieron quitar {count}. | {count} no se pudieron quitar. |
