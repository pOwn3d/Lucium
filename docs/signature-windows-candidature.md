# Candidature SignPath Foundation : textes prêts (carte 1141, variante A)

Écrit le 5 décembre 2026. **Rien n'est publié, rien n'est envoyé, aucun fichier n'est signé.** Cette page remplace, pour les textes à copier, les sections 3 et 5 de l'[étude du 23 novembre](signature-windows-signpath-2026-11.md), qui reste telle qu'elle a été écrite. La publication appartient au mainteneur (`AGENTS.md` §7).

## 1. Où en sont les prérequis

| Prérequis | État au 5 décembre 2026 |
|---|---|
| Licence libre du logo et des icônes | GPL-3.0-or-later, écrite dans `NOTICE`, `TRADEMARKS` et `docs/licences-tierces.md` ; irréversible dès sa publication |
| Vidéos de fond hors du paquet Windows | fait le 5 décembre (PR #316), **inversé le 21 décembre 2026 (carte 1947)** : le paquet Windows porte désormais les 22 vidéos et leurs affiches, comme macOS et Linux ; elles ne sont pas sous licence libre (`NOTICE-MEDIA.md`), à déclarer dans la candidature |
| Politique de signature publiée | à faire : le texte est au §2 ; la PR #41 (brouillon) porte encore l'ancien |
| Mention « Code signing policy » sur l'accueil, la page de téléchargement, les `README` | à faire : textes au §3 |
| Bêta Windows à la version courante | à faire : la dernière publiée est la 1.1.10 (26 novembre) ; les vidéos n'ont plus à en être absentes (inversé le 21 décembre, carte 1947) |
| Double authentification sur GitHub et SignPath | à vérifier par le mainteneur |
| Règles du projet (`AGENTS.md` §7, `GOVERNANCE.md`, `release-process.md`) | inchangées : à amender avant toute signature par un workflow |
| Réputation du projet | dépôt public créé le 11 novembre 2026, 0 étoile, 0 fork au 5 décembre : risque de refus |

Conditions relues le 5 décembre 2026 sur <https://signpath.org/terms> (page dite « draft ») : la phrase imposée et ses deux liens, la mention « Code signing policy » sur l'accueil et les pages de téléchargement, les trois rôles, l'interdiction de tout composant non libre, l'exigence de réputation, la suspension et la révocation. La page ne dit rien des marques ni des logos, et ne dit pas si la mention doit être en ligne avant la candidature.

**Un point à trancher avant d'envoyer** : les conditions demandent aussi qu'un logiciel qui envoie des données vers des systèmes que l'utilisateur n'a pas désignés le dise dans une politique de vie privée, **l'affiche à l'installation** et permette de désactiver ces fonctions. Lucium télécharge des listes de filtres, cherche des icônes de sites et envoie la frappe au moteur de recherche pour des suggestions, par défaut ; l'installeur Windows n'affiche pas de politique de vie privée. La Fondation peut le demander.

## 2. Politique de signature (anglais, pour `docs/community/code-signing-policy.md`)

`docs/community/code-signing-policy.md` **n'existe pas encore** : ce bloc est le texte à y mettre. Les liens relatifs du bloc sont écrits pour `docs/community/` ; collés ailleurs, depuis `docs/`, ils ne mènent nulle part (c'est voulu : ne pas les réécrire avant la copie). La ligne de statut change le jour où la politique s'applique, pas avant.

````markdown
# Code signing policy

How the Windows installer of Lucium would be signed, by whom, and what is checked before a file is signed.

> **Status: a proposal, not in force.** (14 December 2026) No Windows file of Lucium is signed today, and Windows SmartScreen warns about the unsigned beta. The project has not applied to the [SignPath Foundation](https://signpath.org/terms) and has not been accepted. This page is the policy the project would follow if it is. Today the maintainer builds, signs and publishes; for the Mac version their own assistant may do it, one version at a time, on their written go. The Windows files stay the maintainer's own ([release-process.md](release-process.md)). No workflow holds a signing secret ([GOVERNANCE.md](../../GOVERNANCE.md)): carrying out this policy amends those documents, in a pull request of its own.

## The statement

When the project is accepted, this sentence is published on the home page, on the download page and in the notes of each release that has a signed Windows file, under the title "Code signing policy" with a link to this page:

> Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org)

The certificate is issued to SignPath Foundation, not to the project or to its maintainer: Windows names **SignPath Foundation** as the publisher of a signed file.

## What is signed

| File | Signed with the SignPath Foundation certificate |
|---|---|
| `Lucium-Setup-X.Y.Z-x64.exe`, the Windows installer | yes |
| `Lucium.exe`, the application, signed before the installer is made | yes, if the Foundation agrees that it counts as built from the project's source (it is Electron with Lucium's name, icon, resources and version information) |
| The libraries of Electron and Chromium in the package | no: they are upstream binaries, which a signed package may include unsigned |
| `Uninstall Lucium.exe`, made by the installer toolchain | no |
| The macOS disk image and archive | no, and not through SignPath: they are signed with the maintainer's Apple Developer ID and notarized by Apple ([release-process.md](release-process.md#signing-and-notarization)) |

Only builds of this repository are signed. The signing configuration accepts only files whose product name is `Lucium`, with the version of the release.

## How a file is signed

1. The maintainer prepares a version as [release-process.md](release-process.md) describes, and tags the merged commit of `main` (`vX.Y.Z`). When Windows is built from a later commit, that commit gets the tag `winlinux-X.Y.Z`, and Windows is built from it.
2. A workflow of this repository, started by hand from that tag, builds the Windows package on GitHub-hosted runners only. The only secret it reads is the token that submits a signing request, kept in a protected GitHub environment that the maintainer must release.
3. The workflow uploads the unsigned files as an artifact of its own run and submits them to SignPath. SignPath checks that the build was made by a GitHub workflow and records the repository, the branch and the commit. The project configures the signing policy so that only this repository and its version tags (`vX.Y.Z` and `winlinux-X.Y.Z`) are accepted.
4. The maintainer approves each signing request by hand in SignPath, with two-factor authentication. A version needs two requests: `Lucium.exe`, then the installer made with it.
5. The signed installer comes back as an artifact of the run. The workflow publishes nothing. The maintainer checks the signature and publishes the file with its SHA-256 sum.

## Roles

| Role | Meaning | Who |
|---|---|---|
| Authors | Change the source code without additional review | [@pOwn3d](https://github.com/pOwn3d) |
| Reviewers | Review every change proposed by people who are not committers | [@pOwn3d](https://github.com/pOwn3d) |
| Approvers | Approve or refuse each signing request | [@pOwn3d](https://github.com/pOwn3d) |

There is one maintainer today, so one person holds the three roles: nobody inside the project reviews the maintainer's own changes a second time. Every person with a role uses two-factor authentication on GitHub and on SignPath.

## Privacy policy

Lucium has no account and no telemetry. What it connects to by itself, with each switch and default, is listed in the [privacy section of the README](../../README.md#privacy). On a new profile and without any action, the Windows version downloads the filter lists of its blocker and looks up icons of sites; what is typed in the command bar is sent to the search engine for suggestions. It does not look for updates by itself unless the user switches that on. Lucium relies on Chromium, through Electron: the services of that engine follow their own policies.

## What the installer changes on the computer

The installer installs for the current user, or for all users if the person chooses it (with elevation). It creates a desktop and a Start menu shortcut, adds its uninstall entry, and adds under `HKEY_CURRENT_USER` (`HKEY_LOCAL_MACHINE` for all users) the registry entries that let Windows list Lucium among the web browsers (*Default apps*), open `lucium://` addresses and offer it in *Open with* for HTML, PDF and picture files (.htm, .html, .xhtml, .xht, .pdf, .png, .jpg, .jpeg, .gif, .webp, .svg). It does not make Lucium the default browser and does not change which application opens a file. The uninstaller removes those entries, the shortcuts and the files of the application; the user's data is kept, and so is a copy of the installer under `%LOCALAPPDATA%`.

## What the project promises

- The software contains no malware and no potentially unwanted program, and no feature designed to find or exploit security flaws of other software.
- It is released under GPL-3.0-or-later ([LICENSE](../../LICENSE)), the logo and the icons included; the name and the logo are reserved as marks ([TRADEMARKS.md](../../TRADEMARKS.md)). The Windows package carries twenty-two background videos and their posters generated by artificial intelligence, which are not under a free license ([NOTICE-MEDIA.md](../../NOTICE-MEDIA.md)). The components of other authors keep their own licenses ([NOTICE](../../NOTICE)).
- Each signed file carries the product name `Lucium` and the version of the release.
- The project helps the Foundation to look into a report of a violation of its terms.
- The Foundation may pause or end the subscription without prior notice, and revoke the certificate immediately or retroactively. A published installer can then lose its signature: the project replaces it.

## Reporting a problem with a signed file

Write to contact@lucium.app ([SECURITY.md](../../SECURITY.md)), or to the Foundation at support@signpath.io, with a concise report and the proof. A signed file that breaks this policy is withdrawn and its version is replaced.
````

## 3. Mention « Code signing policy » (accueil, page de téléchargement, `README`)

`<URL>` est l'adresse de la politique sur la branche `main` ou sur lucium.app, une fois publiée. **Ne pas publier la phrase d'après acceptation avant d'être accepté** : elle serait fausse.

Avant l'acceptation :

> **Code signing policy.** The Windows installer is not signed yet. The project intends to apply to the SignPath Foundation: [read the policy](<URL>).

> **Politique de signature du code.** L'installeur Windows n'est pas encore signé. Le projet compte candidater auprès de la SignPath Foundation : [lire la politique (en anglais)](<URL>).

Après l'acceptation (la phrase anglaise est imposée, ne pas la traduire ni la modifier) :

> **Code signing policy.** Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org). [Read the policy](<URL>).

> **Code signing policy** (politique de signature du code). Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org). [Lire la politique (en anglais)](<URL>).

Une fusion sur `main` du dépôt du site déploie aussi le site de test.

## 4. Candidature (anglais, envoyée par le chef seul)

Les champs du formulaire n'ont pas pu être lus. Relire les chiffres le jour de l'envoi. Remplacer `<version>` et les `<URL>`.

```text
Project name: Lucium
Repository: https://github.com/pOwn3d/Lucium
Website: https://lucium.app
Download page: https://lucium.app/en/download/
License: GPL-3.0-or-later (no dual licensing, no paid edition)
Code signing policy: <URL>

What it is: Lucium is a free web browser with a vertical sidebar and spaces, built on Electron/Chromium. It has no account and no telemetry; the connections it makes by itself are listed in the privacy section of the README. It is developed in a public repository. The macOS application is the reference build. A Windows installer (NSIS, per user, x64) is published as an unsigned beta, version <version>, and Windows SmartScreen warns about it.

Licensing: the code, the logo and the icons are under GPL-3.0-or-later. The name and the logo are reserved as marks (TRADEMARKS.md). The Windows package carries 22 AI-generated background videos with their posters, not under a free license (NOTICE-MEDIA.md). Components of other authors keep their own licenses (NOTICE). Two additional permissions under section 7 of the GPL cover a variant with the Widevine module and the distribution of the iOS application; the Windows installer contains no Widevine module.

What we would sign: the Windows installer and the Lucium.exe it installs, built by a GitHub Actions workflow of this repository on GitHub-hosted runners, started by hand from a version tag. Electron and Chromium libraries stay unsigned upstream binaries. The maintainer approves every signing request by hand, with two-factor authentication.

People: one maintainer today (@pOwn3d), who is author, reviewer and approver.

Questions:
1. Is Lucium.exe (Electron with our name, icon, resources and version information) acceptable as a file we sign, or only the installer?
2. The project is young (public repository created on 11 November 2026). What would you expect as "verifiable reputation", and may we apply again later if you prefer to wait?
3. Is a team of one person acceptable for the three roles?

Contact: contact@lucium.app
```
