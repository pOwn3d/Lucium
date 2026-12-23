# Signature gratuite de l'installeur Windows : SignPath Foundation (carte 822)

> **Caduc (22 décembre 2026)** : aucune candidature à SignPath Foundation n’est en cours ni à envoyer ; les builds Windows ne sont pas signées. D’autres voies gratuites sont à l’étude. Ce document reste comme trace.

Étude du 23 novembre 2026. **Mise à jour du 21 décembre 2026 (carte 1947) : le paquet Windows porte désormais les 22 vidéos IA et leurs affiches (non libres, `NOTICE-MEDIA.md`) ; les passages ci-dessous qui parlent de neuf vidéos ou de leur retrait du paquet décrivent l'état du 23 novembre, et la variante B (déclarer les vidéos à la Fondation) est la seule qui reste ouverte sans retirer les vidéos.** **Étude seule** : aucun code appliqué, aucun compte, aucune candidature, aucune donnée du projet envoyée à un service extérieur. Décision du chef (23 nov.) : « On ne paye rien, le projet est open source » : donc ni certificat acheté ni Azure payant ; la voie instruite est le programme gratuit de la **SignPath Foundation**.

Ce document est un état des lieux et un dossier prêt à l'emploi. Il ne dit pas que la signature est en place, ni qu'elle sera acceptée.

Conventions : **[vérifié]** = lu sur la page citée le 23 nov. 2026 ou dans le dépôt ; **[supposé]** = déduit, non écrit tel quel ; **[non confirmé]** = je n'ai pas pu lire ou trancher. Les pages lisibles par moteur de rendu seulement (formulaire de candidature) n'ont pas pu être lues.

## 0. En bref

1. **Le dépôt ne remplit pas aujourd'hui les conditions écrites du programme.** Deux obstacles de fond : (a) l'installeur embarque des éléments que `NOTICE` déclare **non libres** (le logo et les icônes, neuf vidéos de fond générées par IA) alors que le programme exige « no proprietary, non open-source component » ; (b) la réputation : dépôt créé le 11 nov. 2026, 0 étoile, 0 fork, une seule personne, 4 téléchargements de l'installeur Windows, alors que le programme exige « a certain verifiable reputation » pour un programme exécutable. Un autre projet dit s'être vu refuser pour « not popular enough yet » (témoignage tiers, non officiel).
2. **Techniquement, c'est faisable** avec GitHub Actions et sans toucher à `electron-builder.yml` ni à `windows.yml` : un nouveau workflow manuel, lancé sur un tag, qui signe `Lucium.exe` puis l'installeur par deux demandes SignPath, chacune approuvée à la main. Un seul secret : `SIGNPATH_API_TOKEN`.
3. **Cela change les règles du projet** (`AGENTS.md` §7, `GOVERNANCE.md`, `release-process.md`, tests de garde) : aucun workflow ne signe et ne détient de secret aujourd'hui.
4. **SmartScreen** : une signature ne supprime pas l'avertissement à coup sûr dès le premier jour. Microsoft écrit qu'un binaire signé peut encore avertir tant que son empreinte ou le certificat n'a pas accumulé de réputation (« several weeks and hundreds of clean installs »). Rien ne permet de promettre le contraire pour le certificat de la Fondation.
5. **La PR #41 est une bonne base**, mais huit points sont faux ou incomplets (section 3), dont le plus important : elle laisse en question ce que les conditions tranchent déjà (le composant non libre).
6. Une décision reste au chef : la section 7 (`[question]`).

## 1. Éligibilité de pOwn3d/Lucium

Sources : https://signpath.org/terms (« SignPath Foundation conditions for Open Source projects », se dit en version « draft ») et https://signpath.org/ , lues le 23 nov. 2026. La page https://signpath.org/apply s'ouvre mais son contenu est généré par JavaScript : **les champs du formulaire et les délais annoncés sont [non confirmés]**.

| Condition (texte de la page) | État de Lucium | Verdict |
|---|---|---|
| « OSI-approved Open Source license without commercial dual-licensing for all components » | Code : GPL-3.0-or-later (`LICENSE`, vérifié), sans double licence commerciale (`GOVERNANCE.md` : « no paid edition »). Mais `NOTICE` : logo et icônes « all rights reserved » ; neuf vidéos et leurs affiches « not under the GPL, nor under a Creative Commons licence, nor under any other free licence ». Deux permissions additionnelles GPL (§7) existent (Widevine, App Store) | **Code oui. Composants non.** Voir ci-dessous |
| « may not contain any proprietary, non open-source component » (System Libraries tolérées) | L'installeur Windows contient `build/icon.ico` (logo) et `resources/backgrounds/` (12 Mo, 9 vidéos et affiches : `extraResources` de `electron-builder.yml`). Chromium/Electron : voir la note | **Bloquant tel que rédigé** |
| « no malware or potentially unwanted programs » | Rien à signaler dans le dépôt ; installeur lu en CI (registre avant/après, désinstallation) | Oui [supposé : pas d'analyse antivirus faite ici] |
| « Binary artifacts must be built from source code in a verifiable way » ; build automatisé | `windows.yml` construit l'installeur sur `windows-latest`, `--publish never` | Oui |
| « must already be released in the form that should be signed » | Une bêta non signée existe : `Lucium-Setup-1.1.4-x64-beta-unsigned.exe` (Release v1.1.4, 18 nov. 2026). Les Releases 1.1.5 à 1.1.7 **n'ont aucun fichier Windows** | Partiel : publier une bêta Windows récente avant de candidater |
| « must be actively maintained » | Poussé le 23 nov. 2026 ; 7 releases en 6 jours | Oui |
| « functionality described on its download page » | Page Télécharger de lucium.app : à vérifier à la candidature | [non confirmé] |
| « a certain verifiable reputation » (FAQ des conditions, pour les programmes exécutables) ; « Some of these rules are soft and fuzzy » ; « we cannot sign binaries based on source code that nobody knows » | Créé le 2026-11-11, 0 étoile, 0 fork, 1 contributeur (+ dependabot), 4 téléchargements de l'installeur 1.1.4 (API GitHub, 23 nov.) | **Risque élevé de refus** ; aucun seuil chiffré n'est publié |
| « A code signing policy must be specified on the project's home page » | PR #41 en brouillon, non fusionnée ; non reliée à lucium.app | À faire |
| MFA pour tous les membres, sur SignPath **et** sur le dépôt | `GOVERNANCE.md` l'exige des mainteneurs ; compte SignPath : à vérifier à la création | Dépôt oui ; SignPath [non confirmé] |
| Métadonnées produit imposées (nom de produit = nom du projet, version identique à chaque build) | `productName: Lucium` ; version de `package.json` | Probable [à contrôler sur le `.exe` construit] |
| Pas de collecte non déclarée ; changements système annoncés ; désinstallation fournie | README § Privacy ; installeur (registre `HKCU`) et `Uninstall Lucium.exe` | Oui, mais voir la remarque vie privée en section 3 |
| Pas d'outil conçu pour trouver ou exploiter des failles | Navigateur : non concerné | Oui |

**Note Chromium/Electron** [non confirmé] : l'exécutable `Lucium.exe` est Electron renommé, et le paquet embarque Chromium et ses bibliothèques (`ffmpeg.dll`…). Les conditions disent que les binaires amont ne doivent pas être signés avec l'abonnement mais **peuvent être inclus** dans un paquet signé. Je n'ai pas pu confirmer si la Fondation tient `Lucium.exe` (Electron avec nom, icône, ressources et version de Lucium) pour « construit de notre source » : c'est la question 2 de la candidature (section 5). Le codec propriétaire éventuel d'ffmpeg n'a pas été examiné.

**Castlabs / Widevine** [vérifié] : la bêta Windows est construite sur l'Electron standard, pas sur celui de castLabs, et le module Widevine n'est ni dans le dépôt ni dans l'application (`NOTICE`, « The standard build neither contains nor downloads the module »). Ce n'est donc **pas** un obstacle pour l'installeur Windows. Il le deviendrait si la variante DRM était un jour construite pour Windows (module propriétaire de Google téléchargé par le moteur ; la signature castLabs « VMP » est incompatible avec une signature SignPath du même fichier).

**Qui est le « mainteneur »** [vérifié] : `@pOwn3d` (seul mainteneur et mainteneur principal, `GOVERNANCE.md`, `.github/CODEOWNERS`) ; ConsilioWeb détient le droit d'auteur du code qu'elle a écrit. Les trois rôles du programme (voir section 3) sont tenus par une seule personne : `GOVERNANCE.md` le dit déjà (« nobody inside the project reviews the maintainer's own changes a second time »). Que la Fondation accepte une équipe d'une personne n'est **[pas écrit ni infirmé]** sur les pages lues.

## 2. Conditions techniques et changements proposés

Sources : https://docs.signpath.io/trusted-build-systems/github , https://github.com/SignPath/github-action-submit-signing-request (README), https://docs.signpath.io/artifact-configuration/syntax , /reference , /signing-code , lues le 23 nov. 2026.

### Ce que SignPath exige [vérifié]

- Le build tourne dans un workflow GitHub ; l'artefact est d'abord stocké comme **artefact du workflow** (`actions/upload-artifact` v4 ou plus), puis soumis par l'action `signpath/github-action-submit-signing-request` (doc : `@v3`).
- SignPath vérifie que « a build was actually performed by a GitHub workflow, not by some other entity in possession of the API token » ; les métadonnées d'origine (dépôt, branche, commit) viennent de GitHub. Pour les projets open source, **tous les jobs avant la demande doivent tourner sur des runners hébergés par GitHub** (`windows-latest` : conforme). Restreindre la branche ou le tag acceptés se fait dans la politique de signature côté SignPath (« pipeline policies »), pas automatiquement.
- Jeton : « The API Token for a user with submitter permissions in the specified project/signing policy » ; la doc propose un utilisateur CI dédié. Connecteur : le Trusted Build System « GitHub.com », à ajouter à l'organisation SignPath et à lier au projet ; l'application GitHub de SignPath n'est présentée comme nécessaire que pour l'évaluation du journal d'audit (et pour un dépôt privé aux permissions par défaut).
- Entrées de l'action : `api-token`, `organization-id`, `project-slug`, `signing-policy-slug` (obligatoires), `github-artifact-id`, `artifact-configuration-slug`, `wait-for-completion` (défaut `true`), `output-artifact-directory`. L'action a besoin de `actions: read` et `contents: read` sur le jeton GitHub.
- Une configuration d'artefact (XML) décrit quoi signer ; avec `upload-artifact` par défaut l'artefact est un ZIP, donc la racine est `<zip-file>` ; `<pe-file>` avec `<authenticode-sign/>` signe un exécutable.
- Chaque demande attend l'**approbation manuelle** de la personne désignée (statut `WaitingForApproval`) ; les conditions disent « Every release needs manual approval for signing ».
- **Aucun type NSIS** n'apparaît dans la référence lue. Un installeur NSIS est un `.exe` : il se signe comme un `<pe-file>` **[supposé]**. SignPath ne signe pas les exécutables **à l'intérieur** d'un installeur NSIS **[supposé]** : il faut signer `Lucium.exe` **avant** de fabriquer l'installeur, donc **deux demandes** de signature par version.

### Ce que cela change dans `windows.yml` : rien

`windows.yml` reste tel quel : il tourne à chaque PR, la nuit et à la main, sans secret ni signature, et `src/main/platform/build-files.test.ts` en garde le texte (« reads no secret, signs nothing »). La signature se met dans un **nouveau fichier**, lancé à la main sur un tag, avec un environnement GitHub protégé. `electron-builder.yml` ne change pas non plus : aucune clé de signature n'y est nécessaire (le test refuse `signtoolOptions`, `azureSignOptions`, `publisherName`, et on n'en a pas besoin).

### Diff proposé (texte, **non appliqué**)

Nouveau fichier `.github/workflows/windows-signed.yml`. Le SHA de l'action SignPath est celui de `v3.2` lu par `gh api` le 23 nov. 2026 (`v3` pointe sur le même commit) ; celui d'`upload-artifact` et de `checkout` est celui déjà épinglé dans `windows.yml`. Le test `workflow-hygiene.test.ts` exige `uses: x/y@<40 hex> # vN.N`.

```diff
--- /dev/null
+++ b/.github/workflows/windows-signed.yml
@@
+name: Windows (signed)
+
+# PROPOSAL, not in force (docs/signature-windows-signpath-2026-11.md). Signs the Windows installer through the SignPath Foundation, only after the
+# project is accepted and the maintainer has amended AGENTS.md section 7, GOVERNANCE.md and release-process.md. Started by hand on a version tag.
+# Nothing is published: the signed installer stays an artifact of the run; the maintainer approves each request in SignPath and attaches the file.
+
+on:
+  workflow_dispatch:
+
+permissions: {}
+
+concurrency:
+  group: windows-signed-${{ github.ref }}
+  cancel-in-progress: false
+
+jobs:
+  sign:
+    name: Installer (Windows, signed with SignPath)
+    if: ${{ github.ref_type == 'tag' }}
+    runs-on: windows-latest
+    timeout-minutes: 90
+    # Protected environment: the maintainer is its required reviewer; it holds the only secret, SIGNPATH_API_TOKEN.
+    environment: signpath
+    permissions:
+      contents: read
+      actions: read
+    defaults:
+      run:
+        shell: bash
+    steps:
+      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
+        with:
+          persist-credentials: false
+      - uses: ./.github/actions/setup
+      - run: node node_modules/electron/install.js
+      - run: pnpm build
+      # 1. The application folder, unsigned. Fuses are flipped here (afterPack): the signature must come AFTER them.
+      - name: Package the application folder
+        env:
+          CSC_IDENTITY_AUTO_DISCOVERY: 'false'
+        run: |
+          pnpm exec electron-builder --win dir --x64 --publish never
+          test -f dist/win-unpacked/Lucium.exe
+          mkdir -p signing/exe
+          cp dist/win-unpacked/Lucium.exe signing/exe/Lucium.exe
+      - id: upload-exe
+        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
+        with:
+          name: unsigned-lucium-exe
+          path: signing/exe/Lucium.exe
+          if-no-files-found: error
+          retention-days: 1
+      - name: Sign Lucium.exe (request 1, approved by hand in SignPath)
+        uses: signpath/github-action-submit-signing-request@a2c5b60d9c75f073142b653c354b632eedce097b # v3.2
+        with:
+          api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
+          organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
+          project-slug: lucium
+          signing-policy-slug: release-signing
+          artifact-configuration-slug: windows-exe
+          github-artifact-id: ${{ steps.upload-exe.outputs.artifact-id }}
+          wait-for-completion: true
+          output-artifact-directory: signing/exe-signed
+      # 2. The installer, made from the folder that now holds the signed Lucium.exe (the fuses and afterPack already ran).
+      - name: Package the installer
+        env:
+          CSC_IDENTITY_AUTO_DISCOVERY: 'false'
+        run: |
+          test -f signing/exe-signed/Lucium.exe
+          cp signing/exe-signed/Lucium.exe dist/win-unpacked/Lucium.exe
+          pnpm exec electron-builder --win nsis --x64 --prepackaged dist/win-unpacked --publish never
+          mkdir -p signing/setup
+          cp dist/Lucium-Setup-*-x64.exe signing/setup/Lucium-Setup.exe
+      - id: upload-setup
+        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
+        with:
+          name: unsigned-lucium-setup
+          path: signing/setup/Lucium-Setup.exe
+          if-no-files-found: error
+          retention-days: 1
+      - name: Sign the installer (request 2, approved by hand in SignPath)
+        uses: signpath/github-action-submit-signing-request@a2c5b60d9c75f073142b653c354b632eedce097b # v3.2
+        with:
+          api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
+          organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
+          project-slug: lucium
+          signing-policy-slug: release-signing
+          artifact-configuration-slug: windows-installer
+          github-artifact-id: ${{ steps.upload-setup.outputs.artifact-id }}
+          wait-for-completion: true
+          output-artifact-directory: signing/setup-signed
+      - name: Check the signature, then name the file
+        shell: pwsh
+        run: |
+          $ErrorActionPreference = 'Stop'
+          $file = 'signing/setup-signed/Lucium-Setup.exe'
+          $sig = Get-AuthenticodeSignature $file
+          if ($sig.Status -ne 'Valid') { throw "Signature status: $($sig.Status)" }
+          if ($sig.SignerCertificate.Subject -notlike '*SignPath Foundation*') { throw "Unexpected signer: $($sig.SignerCertificate.Subject)" }
+          $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
+          Move-Item $file "signing/setup-signed/Lucium-Setup-$version-x64.exe"
+      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
+        with:
+          name: lucium-win-signed
+          path: signing/setup-signed/Lucium-Setup-*-x64.exe
+          if-no-files-found: error
+          retention-days: 14
```

**Secret nécessaire (nom seulement)** : `SIGNPATH_API_TOKEN`, dans l'environnement GitHub `signpath` (relecteur obligatoire : le mainteneur). Non secret : la variable `SIGNPATH_ORGANIZATION_ID` (identifiant d'organisation SignPath) et les « slugs » (`lucium`, `release-signing`, `windows-exe`, `windows-installer`). Aucune valeur n'est connue ni demandée ici.

**Configurations d'artefact à créer côté SignPath** (XML, à vérifier contre https://docs.signpath.io/artifact-configuration/reference avant usage ; la restriction des métadonnées `Lucium` / version n'y est pas écrite ici) **[supposé]** :

```xml
<!-- windows-exe -->
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file><pe-file path="Lucium.exe"><authenticode-sign/></pe-file></zip-file>
</artifact-configuration>
<!-- windows-installer -->
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file><pe-file path="Lucium-Setup.exe"><authenticode-sign/></pe-file></zip-file>
</artifact-configuration>
```

**Ce qui n'est pas vérifié dans ce montage** (à essayer d'abord en `test-signing`, certificat de test non approuvé par Windows) :
- `electron-builder --win nsis --prepackaged dist/win-unpacked` : l'option existe (electron-builder 26.18.0 installé, `--help` lu) ; son comportement sur ce projet (icône, `installer.nsh`, `afterPack` non rejoué) n'a **pas** été essayé.
- Le désinstalleur `Uninstall Lucium.exe` fabriqué par NSIS ne serait **pas** signé (electron-builder le signe lui-même quand il a un certificat ; ici aucun). Effet sur SmartScreen/antivirus : [non confirmé].
- L'intégrité de l'asar (fusible `enableEmbeddedAsarIntegrityValidation`) sur Windows avec une signature ajoutée après coup : [non confirmé] ; l'ordre « fusibles puis signature » est le bon.
- Les métadonnées (`ProductName`, `ProductVersion`) du `.exe` produit : à lire sur un vrai `.exe` avant la candidature (propriétés du fichier).

### Ce qu'il faut amender avant d'appliquer (une PR à part, décision du chef)

| Fichier | Pourquoi |
|---|---|
| `AGENTS.md` §7 | « do not add a secret or a signing step to a workflow » |
| `GOVERNANCE.md` + `GOVERNANCE.fr.md`, rôle « Releases » | « no workflow does it and none holds the secrets it needs » |
| `docs/community/release-process.md` (+ section de l'exception bêta) et `docs/community/maintainers.md` | idem ; l'exception « Windows et Linux non signés » prend fin pour Windows |
| `src/main/platform/build-files.test.ts` | les gardes lisent `windows.yml` et `build.yml` (restent vrais) ; ajouter une garde propre au nouveau fichier (environnement, `workflow_dispatch`, tag seulement, aucune publication) |
| `src/main/workflow-hygiene.test.ts` | la liste des workflows attendus (`FILES`) et les contrôles par fichier (permissions par job, SHA épinglés) ; ajouter le fichier à la liste |
| `docs/plateformes.md` (ligne « Signature »), `README` (EN/FR), site lucium.app (accueil et page Télécharger) | la phrase imposée et la mention de l'éditeur « SignPath Foundation » |
| `docs/licences-tierces.md` | citer SignPath comme service tiers de signature (aucune donnée d'utilisateur n'y passe) |

Nouvelle connexion réseau (AGENTS.md §5) : **aucune côté application** ; seul le workflow parle à SignPath.

## 3. PR #41 : relecture et texte final

PR #41 (brouillon, « docs(community): propose a code signing policy for the Windows installer », ajoute `docs/community/code-signing-policy.md`), lue avec `gh pr view 41` et `gh pr diff 41` le 23 nov. 2026. Le texte est bien structuré et honnête sur son statut. **Écarts avec les exigences réelles** :

| # | Passage de la PR | Problème | Correction |
|---|---|---|---|
| 1 | Phrase imposée : lien `signpath.io` | La page des conditions demande des liens vers `about.signpath.io` et `signpath.org` | Liens corrigés ; à comparer mot pour mot avec la page le jour de la candidature |
| 2 | La phrase est « à publier sur la page d'accueil et de téléchargement » mais la page n'existe que dans `docs/community/` | Les conditions : la politique doit figurer **sur la page d'accueil du projet**, avec le terme « Code signing policy » (titre de section ou lien) sur l'accueil et les pages de téléchargement/release | Ajouter : accueil lucium.app, page Télécharger, README EN/FR, notes de Release, avec lien vers cette page |
| 3 | Tableau « Roles » : deux lignes | Les conditions définissent trois rôles : **Authors** (modifient le code sans relecture supplémentaire), **Reviewers** (toute PR d'un non-committer est relue), **Approvers** (chaque demande de signature est approuvée) | Trois lignes ; le texte dit déjà « three roles » |
| 4 | « SignPath checks that the request comes from this repository, from that workflow run and from that commit, and refuses it otherwise » | Surdit. SignPath vérifie que le build vient d'un workflow GitHub (pas de quelqu'un qui détiendrait le jeton) et enregistre dépôt/branche/commit ; **refuser** un autre tag ou une autre branche exige une règle de la politique de signature que le projet configure | Reformulé : « verifies…, records…, and the project configures the policy so that only this repository and its version tags are accepted » |
| 5 | « What the project promises » : puce licence, qui laisse en question si logo et vidéos comptent comme « component » | Les conditions disent « may not contain any proprietary, non open-source component » : la question n'est pas ouverte, c'est une condition | Ne pas candidater avant d'avoir tranché (section 7) ; le texte final ci-dessous **ne promet rien** tant que la décision n'est pas prise (variantes A/B) |
| 6 | « Privacy policy » : lien vers le README | Correct dans l'esprit, mais la phrase type des conditions (« will not transfer any information to other networked systems unless specifically requested… », fin du texte non lue) serait **fausse** pour Lucium : listes de filtres au premier lancement, icônes de sites, suggestions de recherche sont **actives par défaut** (README, tableau des connexions) | Garder le lien vers la politique du README, ne pas reprendre la phrase type ; ajouter : composants tiers = Chromium/Electron (politiques de ses services) |
| 7 | « The Foundation can revoke the certificate it lent the project » | Plus faible que les conditions : suspension ou fin de l'abonnement « without prior notice », révocation « effective immediately or retroactively » ; aucune responsabilité de la Fondation | Dit tel quel, avec la conséquence : un installeur déjà publié peut cesser d'être valide |
| 8 | Statut : « has not applied » ; « Do not merge before that decision is made » | Exact aujourd'hui. À mettre à jour : la décision « pas de budget » est prise (23 nov.), mais pas encore celle d'amender `AGENTS.md`/`GOVERNANCE.md`, ni celle du composant non libre | Texte de statut conservé, avec la date de relecture |

Points de la PR que j'ai vérifiés et **qui sont justes** : la Fondation émet le certificat à son nom (l'éditeur affiché sera « SignPath Foundation », page des conditions) ; binaires amont non signés mais incluables ; approbation manuelle à chaque demande ; MFA ; métadonnées produit imposées ; installeur qui annonce ses changements système et se désinstalle ; aide à l'enquête en cas de plainte ; contact `support@signpath.io`.

### Texte final proposé (anglais, comme `docs/community/`) : à mettre dans `docs/community/code-signing-policy.md`

`docs/community/code-signing-policy.md` **n'existe pas encore** : ce bloc est le texte à y mettre (la version à jour est dans [signature-windows-candidature.md](signature-windows-candidature.md)). Les liens relatifs du bloc sont écrits pour `docs/community/` ; lus depuis `docs/`, ils ne mènent nulle part (c'est voulu : ne pas les réécrire avant la copie).

Deux variantes pour la puce « licence », selon la décision de la section 7. Le reste est commun.

````markdown
# Code signing policy

How the Windows installer of Lucium would be signed, by whom, and what is checked before a file is signed.

> **Status: a proposal, not in force.** (read again 23 November 2026) No Windows file of Lucium is signed today. The Windows installer that a workflow builds ([windows.yml](../../.github/workflows/windows.yml)) is an unsigned check build, and the unsigned beta attached to the release `v1.1.4` makes SmartScreen warn ([plateformes.md](../plateformes.md), in French). The project has not applied to the [SignPath Foundation](https://signpath.org/terms) yet, and has not been accepted. This page is the policy the project would follow if it is. Nothing below is in place until this line says so. Today the maintainer alone builds, signs and publishes ([release-process.md](release-process.md)) and no workflow holds a signing secret ([GOVERNANCE.md](../../GOVERNANCE.md)): carrying out this policy amends those documents, in a pull request of its own.

## The statement

When the project is accepted, this sentence is published on the home page, on the download page and in the notes of each release that has a signed Windows file, under the title "Code signing policy" with a link to this page:

> Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

The certificate is issued to SignPath Foundation, not to the project or to its maintainer: Windows names **SignPath Foundation** as the publisher of a signed file.

## What is signed

| File | Signed with the SignPath Foundation certificate |
|---|---|
| `Lucium-Setup-X.Y.Z-x64.exe`, the Windows installer | yes |
| `Lucium.exe`, the application, signed before the installer is made | yes, if the Foundation agrees that it counts as built from the project's source (it is Electron with Lucium's name, icon, resources and version information) |
| The libraries of Electron and Chromium in the package (`ffmpeg.dll`, `libEGL.dll`…) | no: they are upstream binaries, which a signed package may include unsigned |
| `Uninstall Lucium.exe`, made by the installer toolchain | no |
| The macOS disk image and archive | no, and not through SignPath: the maintainer signs them with their Apple Developer ID and has Apple notarize them ([release-process.md](release-process.md#signing-and-notarization)) |

Only builds of this repository are signed. The signing configuration accepts only files whose product name is `Lucium`, with the version of the release.

## How a file is signed

1. The maintainer prepares a version as [release-process.md](release-process.md) describes, and tags the merged commit of `main`.
2. A workflow of this repository, started by hand from that tag, builds the Windows package **on GitHub-hosted runners only**. The only secret it reads is the token that submits a signing request, kept in a protected GitHub environment that the maintainer must release.
3. The workflow uploads the unsigned files as an artifact of its own run and submits them to SignPath. SignPath checks that the build was made by a GitHub workflow and not by someone who holds the token, and records the repository, the branch and the commit. The project configures the signing policy so that only this repository and its version tags are accepted. The token alone cannot sign anything.
4. **The maintainer approves each signing request by hand** in SignPath, with two-factor authentication. Nothing is signed before. A version needs two requests: `Lucium.exe`, then the installer made with it.
5. The signed installer comes back as an artifact of the run. The workflow publishes nothing and attaches nothing to a GitHub Release. The maintainer downloads the file, checks its signature, and publishes it with its SHA-256 sum in the notes of the release.

A change to the workflow, to the build scripts or to the signing configuration is reviewed like any code, with extra care: what is signed is what these files produce.

## Roles

| Role | Meaning | Who |
|---|---|---|
| Authors | Change the code without further review | [@pOwn3d](https://github.com/pOwn3d) |
| Reviewers | Review every pull request of a contributor before it is merged (`.github/CODEOWNERS`) | [@pOwn3d](https://github.com/pOwn3d) |
| Approvers | Approve or refuse each signing request | [@pOwn3d](https://github.com/pOwn3d) |

There is one maintainer today, so one person holds the three roles: nobody inside the project reviews the maintainer's own changes a second time, and this page does not promise otherwise. When a second maintainer joins, they are added to the roles. Every person with a role uses two-factor authentication on GitHub and on SignPath.

## Privacy policy

Lucium has no account and no telemetry. What it connects to by itself, with each switch and default, is listed in the [privacy section of the README](../../README.md#privacy); the connections that are on by default (filter lists of the blocker, icons of sites, search suggestions) are named there. The Windows build has no built-in update address and no update installer, so an installed copy makes no update request by itself. Lucium relies on Chromium, through Electron: the services of that engine follow their own policies.

## What the installer changes on the computer

The installer of the current user adds, under `HKEY_CURRENT_USER`, the registry entries that let Windows list Lucium among the web browsers (*Default apps*) and open `lucium://` addresses. It does **not** make Lucium the default browser: the user chooses that in Windows settings. It needs no administrator rights. The uninstaller (Windows' list of installed apps, or `Uninstall Lucium.exe` in the folder of the application) removes the entries and the files of the application; the user's data is kept. A run of the installer and of the uninstaller, with the registry read before and after, is part of every pull request that touches the code ([windows.yml](../../.github/workflows/windows.yml), job *Installer (Windows, unsigned)*).

## What the project promises

- The software contains no malware and no potentially unwanted program, and no feature designed to find or exploit security flaws of other software.
- It is released under GPL-3.0-or-later ([LICENSE](../../LICENSE)). [NOTICE](../../NOTICE) names what the package carries that is not under the GPL.
  - **Variant A (the logo and the videos are relicensed or removed before applying):** every file of the Windows package is under a free license or comes from a project that has one. The artwork (the logo, the icons made from it, the background videos) is under *<license decided by the maintainer>*.
  - **Variant B (the Foundation is asked first):** the Windows package contains the logo, the icons made from it and twenty-two background videos (nine when this study was written; twenty-two since the decision of 21 December 2026, card 1947), which the project hands out but does not license for reuse ([NOTICE](../../NOTICE)). The project asks the Foundation whether that is acceptable, and applies only if it is.
- Each signed file carries the product name `Lucium` and the version of the release, set in the build and enforced by SignPath.
- The project helps the Foundation to look into a report of a violation of its terms.
- The Foundation may pause or end the subscription without prior notice, and revoke the certificate immediately or retroactively. A file signed with a revoked certificate stops being trusted by Windows, so a published installer can lose its signature: the project then replaces it.

## Reporting a problem with a signed file

Write to contact@lucium.app ([SECURITY.md](../../SECURITY.md)), or to the Foundation at support@signpath.io, with a concise report and the proof. A signed file that breaks this policy is withdrawn and its version is replaced.
````

## 4. SmartScreen : la signature supprime-t-elle l'avertissement ?

**Réponse prudente : pas à coup sûr dès le premier jour ; pas de promesse possible.**

Faits **[vérifiés]** :
- Microsoft Learn, « SmartScreen reputation for Windows app developers » (https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation , mise à jour le 2026-08-17, lue le 2026-11-23) : SmartScreen évalue deux signaux, la réputation de l'éditeur et celle de l'empreinte du fichier ; « Even when signed, a newly created binary could still show a SmartScreen warning until its hash or publisher certificate accumulates sufficient evidence of positive reputation » ; « There is no exact threshold, but it can take several weeks and hundreds of clean installs from a wide audience » ; pas de soumission manuelle possible ; un certificat valide (OV/EV) au premier téléchargement : « Warning — app flagged as unrecognized until reputation accumulates » ; « EV certificates no longer bypass SmartScreen » ; la réputation ne se transfère d'une version à l'autre que si les deux sont signées avec la **même identité d'éditeur**.
- Pour un fichier signé, « the publisher name is displayed » dans la boîte : l'éditeur apparaîtrait comme **SignPath Foundation**, pas Lucium (page des conditions de la Fondation).
- Windows 11, Smart App Control : « will block execution of unsigned files unless the file has a positive reputation » : la signature est donc utile là, sans que la page dise qu'elle suffise.
- Le Microsoft Store : « users never see a SmartScreen warning » (https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options , lue le 2026-11-23).

**[Non confirmé]** : aucune page de SignPath ni de Microsoft lue ne dit ce que vaut spécifiquement le certificat de la Fondation pour SmartScreen. Une réputation d'éditeur déjà acquise par « SignPath Foundation » grâce aux autres projets pourrait aider ; c'est une déduction, pas un fait. Inversement, un logiciel malveillant signé avec ce certificat par un autre projet pourrait lui nuire (crainte exprimée par un mainteneur dans la discussion LegacyUpdate #442, opinion tierce).

Conséquence pour la communication du projet : annoncer « installeur signé, éditeur : SignPath Foundation » ; **ne pas** écrire « sans avertissement ».

## 5. Calendrier et ce que le chef fait lui-même

### Calendrier (hypothèses, rien n'est annoncé par la Fondation)

| Étape | Qui | Durée estimée |
|---|---|---|
| 0. Trancher le composant non libre (section 7), puis amender les documents du projet (PR distincte) | chef + travailleur | quelques jours |
| 1. Fusionner la PR #41 corrigée ; publier la phrase sur lucium.app, la page Télécharger et le README ; publier une bêta Windows non signée **à jour** (1.1.8 ou suivante) | travailleur + maintainer | 1 à 3 jours |
| 2. Candidature | chef | 20 minutes |
| 3. Réponse de la Fondation | la Fondation | **[non confirmé]** : aucun délai publié ; aucun retour de délai trouvé |
| 4. Si accepté : organisation SignPath, projet, politique, deux configurations d'artefact, connecteur GitHub, utilisateur CI, jeton, environnement `signpath` | chef (comptes) + travailleur (fichiers) | 1 jour |
| 5. Essai en `test-signing` (certificat non approuvé par Windows) puis première version signée | travailleur + chef (approbation) | 1 à 2 jours |
| 6. Réputation SmartScreen | Microsoft | plusieurs semaines après la première version signée (Microsoft : pas de seuil exact) |

### Liste précise de ce que fait le chef (rien de ceci n'a été fait ici)

1. Décider du composant non libre (section 7).
2. Valider la PR #41 corrigée et son passage hors brouillon ; valider l'amendement de `AGENTS.md` §7 / `GOVERNANCE.md` (la signature par CI contredit la règle actuelle).
3. Vérifier que l'authentification à deux facteurs est active sur le compte GitHub `pOwn3d`.
4. Ouvrir https://signpath.org/apply et relever les champs réels du formulaire (le contenu n'a pas pu être lu ici) ; **le remplir à son nom** et l'envoyer ; indiquer une adresse de contact (le projet publie `contact@lucium.app`, `SECURITY.md`).
5. Si accepté : créer le compte SignPath avec la double authentification, créer l'organisation et le projet `lucium`, un utilisateur CI, **un jeton API que le chef place lui-même dans l'environnement GitHub `signpath` sous le nom `SIGNPATH_API_TOKEN`** (jamais dans la conversation ni dans un fichier), la variable `SIGNPATH_ORGANIZATION_ID`, le connecteur GitHub.com.
6. Approuver chaque demande de signature dans SignPath.

### Texte de candidature prêt à copier (anglais ; à ne **pas** envoyer avant les prérequis de la section 2 et la décision de la section 7)

Les champs exacts du formulaire sont inconnus : ce texte sert de corps ou de réponse libre ; les parties entre crochets sont à compléter.

```text
Project name: Lucium
Repository: https://github.com/pOwn3d/Lucium
Website / download page: https://lucium.app  [download page URL]
License: GPL-3.0-or-later (no dual licensing, no paid edition)
Code signing policy: [URL of docs/community/code-signing-policy.md on the default branch]

What it is: Lucium is a free web browser with a vertical sidebar and spaces, built on Electron/Chromium. It has no account and no telemetry; every connection it makes by itself is listed in the privacy section of the README. It is developed in the open (public repository, pull requests only, signed commits, required CI checks, sign-off of each commit). The macOS application is the reference build; a Windows installer (NSIS, per-user, x64) has been published as an unsigned beta since 18 November 2026 (release v1.1.4), and Windows SmartScreen warns about it.

What we would sign: the Windows installer and the Lucium.exe it installs, built by a GitHub Actions workflow of this repository on GitHub-hosted runners, started by hand from a version tag. We would sign nothing built elsewhere; Electron/Chromium libraries stay unsigned upstream binaries.

How: our workflow uploads the unsigned files as an artifact and submits them with the SignPath GitHub Action; the maintainer approves every signing request manually, with two-factor authentication on GitHub and SignPath.

People: one maintainer today (@pOwn3d), who is author, reviewer and approver. We say so in the policy; we will add a second person as soon as one joins.

Questions we would like to ask before you decide:
1. [Variant B only] The package contains the project's logo and icons, and twenty-two AI-generated background videos, which are not under a free license (see NOTICE and NOTICE-MEDIA). Do they count as "proprietary, non open-source components" under your conditions? If yes, would relicensing the logo, or removing the videos, be enough?
2. Is Lucium.exe (Electron with our name, icon, resources and version information) acceptable as a file we sign, or only the installer?
3. The project is young (public repository created on 11 November 2026). What would you expect as "verifiable reputation" before accepting, and may we apply again later if you prefer to wait?
4. Is a team of one person acceptable for the author, reviewer and approver roles?

Contact: contact@lucium.app
```

## 6. Risques et alternatives

### Risques

| Risque | Détail |
|---|---|
| **La clé n'est pas la nôtre** [vérifié] | Le certificat est émis au nom de SignPath Foundation, « publisher of the OSS project » ; la clé est sur un HSM de SignPath. L'éditeur affiché est « SignPath Foundation », pas Lucium ni ConsilioWeb. La Fondation dit n'être pas une autorité de certification |
| **Dépendance à un tiers** [vérifié] | La Fondation est exploitée par SignPath GmbH, société commerciale ; « no obligation to accept your project, and there is no independent arbitration mechanism » ; elle peut suspendre ou arrêter l'abonnement « without prior notice » ; aucune responsabilité pour les dommages. Conditions encore « draft » |
| **Révocation** [vérifié] | « revoke the certificate effective immediately or retroactively » : un installeur déjà publié pourrait cesser d'être valide ; le projet devrait le remplacer. Une faute d'un **autre** projet signé avec le même certificat pourrait aussi nuire à la réputation commune (opinion d'un tiers, [non confirmé]) |
| Réputation exigée [vérifié] | « certain verifiable reputation » non chiffrée ; un projet tiers rapporte un refus « not popular enough yet » (document de projet sans date : https://raw.githubusercontent.com/tieo/ruscal/master/docs/SIGNING.md , lu le 23 nov. 2026 ; témoignage, pas un avis officiel) |
| Un seul approbateur | Si le chef est absent ou perd l'accès à SignPath, aucune version signée ; si son compte est compromis, un pirate approuve des demandes |
| Règles du projet | La signature par CI contredit `AGENTS.md` §7 et `GOVERNANCE.md` : amendement à décider |
| Deux signatures par version | Chaque version demande deux approbations manuelles ; le montage n'a pas été essayé |
| Vie privée | Aucune donnée d'utilisateur ne va à SignPath : seuls les fichiers de la build du projet partent, depuis la CI |

### Alternatives si refus ou attente

1. **Statu quo : bêta non signée**, telle que décrite dans `release-process.md` (somme SHA-256 sur la page Télécharger, avertissement SmartScreen annoncé). Aucun coût, aucune dépendance. Les conditions de la bêta restent valables.
2. **Microsoft Store (MSIX)** : Microsoft signe le paquet et « users never see a SmartScreen warning » ; compte développeur « free » selon la page lue (https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options , 2026-11-23) ; montant d'éventuels frais d'inscription **[non confirmé]**. Réserves : paquet MSIX à écrire (le projet n'en a pas), compte Microsoft pour l'éditeur, règles de la boutique pour un navigateur, mises à jour par la boutique : **piste non instruite**, à étudier dans une carte à part.
3. **Autres programmes gratuits** : je n'en ai pas trouvé de vérifié. Un document de projet cite OSSign (« applications suspended due to backlog ») ; l'ancien certificat gratuit de Certum est abandonné depuis 2016 (même document, témoignage). **[non confirmé]**
4. **Payants, écartés par la décision du chef** : Azure Artifact Signing, environ 9,99 $ par mois, sans confiance SmartScreen immédiate, avec éligibilité limitée (organisations aux États-Unis, Canada, UE, Royaume-Uni ; particuliers aux États-Unis et au Canada) selon Microsoft ; certificat OV, 150 à 300 $ par an selon Microsoft ; certificat « Open Source Code Signing » de Certum, environ 29 à 69 € selon un tiers et 49 € HT selon la boutique (https://shop.certum.eu/open-source-code-signing-code.html , page non lue en détail). Cités pour mémoire seulement.
5. **Ne pas utiliser** : certificat auto-signé (aucun effet sur SmartScreen, avertissement d'installation en plus).

## 7. Décision à prendre

Voir la `[question]` en fin de compte rendu (même texte). Résumé : le logo, les icônes et les neuf vidéos sont déclarés non libres dans `NOTICE`, et l'installeur Windows les embarque ; les conditions de la Fondation interdisent « any proprietary, non open-source component ». Choix : **A)** libérer (licence libre choisie par le chef) ou retirer ces éléments du paquet Windows avant de candidater ; **B)** candidater telle quelle et poser la question à la Fondation ; **C)** renoncer à SignPath et rester non signé.

### Décision du chef (23 nov. 2026) : variante A

« Rendre libre ou retirer : le chef choisit une licence libre pour le logo et les icônes (le nom reste protégé par TRADEMARKS) et on retire les vidéos du paquet Windows (ou on les libère) ; puis candidature. »

Suite, **rien n'était appliqué au 23 novembre** (état et textes à jour : [signature-windows-candidature.md](signature-windows-candidature.md)) :

| Étape | Contenu | Bloqué par |
|---|---|---|
| 1. Licence du logo et des icônes | Choisir la licence (question posée au chef : GPL-3.0-or-later recommandée, car « OSI-approved » est écrit dans les conditions ; les licences Creative Commons ne sont pas approuvées par l'OSI, [à vérifier sur opensource.org/licenses]). Concerne `scripts/logo/fan-logo.ts`, `build/icon.icns`, `build/icon.ico`, `resources/app-icons/`, l'icône iOS. Le nom et le logo comme **marque** restent réservés par `TRADEMARKS.md` (droit des marques, distinct du droit d'auteur) ; l'effet sur « the logo is reserved for official builds » est à reformuler. Irrévocable pour les versions déjà publiées | choix du chef |
| 2. Vidéos | Les neuf vidéos et affiches (générées par IA, droits incertains, conditions du service Higgsfield : `NOTICE-MEDIA.md`) ne peuvent pas être libérées par le projet : **retrait du paquet Windows** (le reste des plateformes inchangé). Demande une carte de code : exclusion dans `electron-builder.yml` pour Windows seulement (`extraResources` est global : mécanisme par plateforme à vérifier), et l'application doit se passer des fonds absents (`src/shared/builtin-backgrounds.ts`, `src/main/media-storage.ts`), avec test et mutation (`AGENTS.md` §2) et textes FR/EN | carte à ouvrir |
| 3. Documents | `NOTICE`, `NOTICE-MEDIA` (EN/FR), `TRADEMARKS` (EN/FR), `docs/licences-tierces.md` ; variante A de la politique (§3) | étapes 1 et 2 |
| 4. Prérequis du §2 et de la section « Liste précise » | PR #41 corrigée, phrase sur lucium.app, bêta Windows à jour (les vidéos y sont depuis le 21/12, carte 1947), 2FA | étapes 1 à 3 |
| 5. Candidature | texte du §5, en retirant la question 1 (variante B) | étape 4 |

## 8. Sources et ce qui n'a pas été lu

Pages lues le 23 novembre 2026 : https://signpath.org/ , /terms , /about , /apply (corps vide) ; https://docs.signpath.io/ (sommaire), /trusted-build-systems/github , /artifact-configuration/syntax , /artifact-configuration/reference (lue en partie), /signing-code , /managing-certificates ; https://github.com/SignPath/github-action-submit-signing-request ; https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation , /code-signing-options , https://learn.microsoft.com/en-us/windows/security/operating-system-security/virus-and-threat-protection/microsoft-defender-smartscreen/ , https://learn.microsoft.com/en-us/azure/artifact-signing/overview ; discussions GitHub LykosAI/StabilityMatrix #1580 et LegacyUpdate #442 ; document tieo/ruscal. Dépôt : `gh pr view 41`, `gh api repos/pOwn3d/Lucium` (créé le 2026-11-11, public, 0 étoile, 0 fork), Releases et téléchargements de la v1.1.4, étiquettes de l'action SignPath (`v3.2` = `a2c5b60d9c75f073142b653c354b632eedce097b`).

**Non lu, non confirmé** : les champs du formulaire et les délais de réponse ; la page des conditions en entier (la phrase type de vie privée est tronquée dans ma lecture) ; les pages SignPath « Projects », « Users », « Pipeline Policies », « Origin Verification » ; toute page SignPath sur SmartScreen (`/faq` : 404) ; la syntaxe exacte de la restriction des métadonnées dans la configuration d'artefact ; le comportement réel de `--prepackaged` et d'une signature après fusibles sur ce projet (rien n'a été construit ni lancé) ; l'effet SmartScreen propre au certificat de la Fondation.

Hors périmètre signalé, non corrigé : les Releases 1.1.5 à 1.1.7 n'ont pas de fichier Windows alors que la page Télécharger annonce une bêta Windows en 1.1.4 (écart de version à vérifier sur lucium.app).
