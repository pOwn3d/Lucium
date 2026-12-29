# Release process

How a version of Lucium is published: what people download, where it is made, and what GitHub holds.

**Who.** The maintainer builds, signs, notarizes and publishes a version, on their own Mac ([GOVERNANCE.md](../../GOVERNANCE.md)). No workflow does any of it and none holds a signing, notarization or server secret. Nobody else publishes. One narrow exception: the maintainer's own assistant, on that Mac, for one version at a time and only after the maintainer's go for it ([below](#the-maintainers-assistant-and-the-go-for-a-version)).

**State today.** The 0.2.x versions were published on lucium.app only, from the private repository that came before the public one: they have no tag and no GitHub Release. Tags and Releases start with the public repository. Public versions have tags and Releases (the Release of 1.1.10 is named further down), and the Release workflow runs on each `v*` tag. Its script that reads the sums is also run by the unit tests, on annotations made for them (`src/main/workflow-hygiene.test.ts`); what can be tried on GitHub without releasing is [below](#try-the-release-workflow-without-releasing-once-before-the-first-tag).

## Engine checks on Linux and Windows

**Engine (Linux, Windows)** (`engine-linux-windows.yml`) runs the engine suites on the two other systems: by hand, and every Saturday at 02:47 UTC. It blocks nothing and the publication does not read it: read it before a version that ships Linux or Windows packages.

```sh
gh workflow run engine-linux-windows.yml --ref <branch or tag>
```

Each system leaves an artifact, `engine-run-linux` or `engine-run-windows` (log and report, kept 7 days). Standard runners are free on a public repository; on a private copy, turn the schedule off.

**Suites that cannot pass on a system** are named with their reason in `compat/runner-limits-linux.json` or `compat/runner-limits-windows.json`; the workflow does not run them. A name is added after a run has shown the failure and its cause was read, never to turn a run green. Both lists are empty.

**First run** (12 December 2026, commit `8b091d88`, red on both). The web store suite and the extensions in several windows passed on both. Causes found in its log and fixed in the harness, to be confirmed by the next run:

- **Linux** ran two suites of the chain only: `windows` clicked « Close Window » before the focus had moved (X11), closed the main window and so quit the application.
- **Windows** found none of the probe extensions of `LUCIUM_EXTENSIONS` (joined with `:`), had its animations off (`prefersReducedMotion: true`), has no `unzip` on its PATH and no file mode (the three checks that read one are counted as skipped), and refuses to read the empty lock files of the profile.
- **Both**: clicks and keys were sent with ⌘ where the system takes Control (suites `popups`, `navigation`, `usage`, `littlearc`), and `a11y` asked macOS for a setting.

**What was written for macOS** now has the expectation of its system, or is written as skipped with its reason (the helpers at the end of `src/main/smoke-kit.ts`): the entries of the menus, the shortcuts, the « Share » entries, the room of the traffic lights and of the buttons of Windows, the icon of the Dock, the glass effect, the automatic update, the applications of « Open with ». The Mac expects what it did. None of this has run on Linux or Windows yet. **Both systems still stay red**: the tooltips of the toolbar show no key there (a defect of the application: « Ctrl » is one letter too long for a key of `acceleratorKeys`), and other checks have no cause read yet (the space picker of the mini window, the portrait capture, the autoscroll and the popups of Windows among them). On Linux, the suites after `windows` have never run. Still expected on Windows: `surface` and, inside `main`, `sec2` need a stand-in native host that is a shell script (`/bin/sh`), which Lucium starts with no shell. The comparison with the reference of the engine lists differences on both, since it was recorded on a Retina Mac; it is printed and does not decide.

## What a release is

- **The download of reference is the disk image published on lucium.app**: `Lucium-X.Y.Z-arm64.dmg`, signed with the project's Developer ID, notarized by Apple, the ticket stapled ([The disk image](#the-disk-image)). It is what the download page of the site offers, and the only download the project points to.
- **The update archive**, `Lucium-X.Y.Z-arm64.zip`, holds the same application. The update feed of lucium.app names it, and installed copies fetch it from there ([Updates of the DRM variant](#updates-of-the-drm-variant)). It is made by `scripts/build-drm-release.sh --notarize`: the DRM variant (the Electron of castLabs), signed by EVS, then with the Developer ID, notarized, stapled ([docs/drm.md](../drm.md), sections 4, 8 and 12).
- **A signed, annotated Git tag `vX.Y.Z`** on `main` (or `vX.Y.Z-beta.1` for a pre-release), following [Semantic Versioning](https://semver.org). Its annotation carries the SHA-256 sums of the disk image and of the update archive: a sum written there is bound to the tag and signed with it, and does not come from the server that serves the file. Below 1.0.0 any version may change behavior or the state file format.
- **A GitHub Release** on that tag. It holds the notes (the matching section of [CHANGELOG.md](../../CHANGELOG.md)), the SHA-256 sums of the disk image and of the update archive, written in the notes and read from the annotation of the tag, and a link to the download page of lucium.app. **It holds no file and no application, with one exception** ([the unsigned beta of Windows and Linux](#the-one-exception-the-unsigned-beta-of-windows-and-linux)): neither a build made by CI, nor a copy of the files of the site, nor a `.sha256` file. One place serves the application; the sums of the Release let anyone check what they downloaded there.
- Versions below 1.0.0, and versions with a suffix, are flagged *pre-release* on GitHub.

Nothing of the build is in CI: the EVS account, the Developer ID and the notary profile stay in the keychain of the maintainer's Mac.

[`.github/workflows/release.yml`](../../.github/workflows/release.yml) runs when a tag `v*` is pushed. It builds nothing and installs nothing. It checks that the tag is the version of `package.json`, that the tag is annotated, that its annotation holds the sum of a file of the version (and never two different sums for one file), and that the changelog has a section for the version. Then it creates the Release as a **draft, with the notes and no file**: the notes are the section of the changelog, the link to lucium.app, the sums, and whether GitHub could verify the signature of the tag. Nothing is public until the maintainer publishes the draft.

**Never attach an application to a Release, least of all one a workflow built.** What a workflow builds is unsigned: nothing seals `app.asar` (the integrity fuse compares it with a hash kept in `Info.plist`, which can be rewritten with it), the keychain helper refuses the app (no Touch ID for the password vault), the helper of the system's translation is accepted on its identifier alone, and Gatekeeper's warning teaches people to bypass it. It is also not the variant that plays protected videos. Such a build is a check that the commit builds, kept as an artifact of the run and named as unsigned; the workflow attaches no file, and a test keeps it so (`src/main/release-chain-files.test.ts`).

### The one exception: the unsigned beta of Windows and Linux

The rule above has **one exception, and only this one**: the Windows installer and the Linux packages (`.deb`, `.rpm` and AppImage) of a version published as an **unsigned beta** may be attached to the Release of that version. Nothing else may: the Mac application, the disk image and the update archive stay off the Release, and no other build of any system is ever attached.

**Why.** On 18 November 2026 the maintainer decided to publish Windows and Linux as a beta (version 1.1.4, `docs/plateformes.md` section 8.3). There is no signing certificate for Windows, nothing of these builds is signed, and the sole place that serves the Mac download, lucium.app, does not serve them: the Release is where they can be hosted, checked against published SHA-256 sums and linked from the download page today. The rule's reasons are kept by the conditions below, not by leaving the files out: the people who download them are told they are unsigned (SmartScreen warns on Windows; the notes and the download page say so), they get no promise of automatic updates, and the files are not presented as the reference build.

**Conditions.** All of them, each time:

- The files are built by the CI workflows `windows.yml` and `linux.yml`, started by hand on the **tag** of the version (never on `main`; or on [its second tag](#a-second-tag-for-windows-and-linux)), with no secret and no code-signing step (the only signature is the [provenance attestation](#provenance-attestation)), and each file is **copied, not rebuilt**. `release.yml` still attaches nothing, and `build.yml` still keeps its check builds as artifacts of the run: a test keeps it so (`src/main/release-chain-files.test.ts`). A person (or the maintainer's assistant, [after a go for that version](#the-maintainers-assistant-and-the-go-for-a-version)) attaches the files, with `gh release upload`, after the Release is published.
- Each file is named `…-beta-unsigned.<ext>`, and a sums file lists them (`SHA256SUMS` for 1.1.4, `SHA256SUMS.txt` since 1.1.10). Each sum is checked against the log of the CI run that built the file and against the digest GitHub computes for the upload.
- The Release notes say, in a section of their own and without removing anything the workflow wrote, that Windows and Linux are a beta and unsigned.
- The download page of the site shows the same sums, the warning of SmartScreen and the fact that updates are done by hand ([docs/plateformes.md](../plateformes.md), section 8.3, « Pour refaire une bêta »).
- The notes and the download page also say what the beta does not have, because the code reserves it to the Mac: Touch ID and the macOS keychain for the password vault (on Windows and Linux it opens with the main password only), the system translation, the Shortcuts app and AppleScript (the `lucium://` URL commands and the command-line options stay available, not tried on Windows or Linux), the import from Safari and Arc, the Dock icon and the glass effect. The list is checked against the code in [docs/plateformes.md](../plateformes.md), section 2.5 (in French). No equivalent is promised.
- This ends when Windows is signed and Windows and Linux have been tried on real machines: they are then released like the Mac, and this section is removed.

## Try the release workflow without releasing (once, before the first tag)

The workflow runs on a tag and nowhere else: started by hand on a branch, it stops at its first step. So nothing of it can be tried on GitHub before a tag exists, and the first tag pushed creates a draft. A draft is public to nobody: if it is wrong, delete it and the tag, fix the cause and tag again.

1. Once a tag exists: Actions tab > **Release** > *Run workflow*, and choose that **tag** in *Use workflow from*. It runs the same checks and writes the notes on the page of the run. It creates no Release and no tag.
2. Read the notes on the page of the run: the section of the changelog, the link to lucium.app, the two sums.

## One command up to the test channel

Once the release commit is merged (step 5), `node scripts/release-test-channel.mjs` does steps 7 to 9, 11, 12 (the Release workflow only) to 14 in one go, on the maintainer's Mac and by the maintainer alone (it refuses a run without a terminal, in a workflow or from a coding assistant). Step 10, what no script can try, is yours: it waits for you there. It never publishes on the stable channel and never publishes the draft Release. It does the Mac only: what Windows and Linux add is still by hand, starting their two workflows on the tag the same day included ([One version on the three systems](#one-version-on-the-three-systems)).

- **Instead of step 6**, it rests on a green **Smoke (macOS)** run of the very commit (the last finished one, or `--run <id>`), reads `summary.json` of its artifact `engine-run` (kept 7 days), and publishes with `--no-engine-run` and a reason that names the run, the suites that passed only when run again alone and the suites no runner shows. Those last ones (`compat/runner-limits.json`) are then judged by no run: it says so; `LUCIUM_SMOKE_ONLY=<suite>` on the Mac judges one.
- **What is left needs the engine record, which this command does not write**: it replaces step 6, so there is no `out-engine/release-run.json` for this commit. The publication reads it on every channel: step 16 as written stops, and so do the [update feeds](#update-feeds) of Windows and Linux. Before them, run `pnpm test:engine:release` on that commit, or add `--no-engine-run "<reason>"` (the reason names the Smoke (macOS) run).
- It asks twice: before the tag (type `vX.Y.Z`) and before the publication (type `publish`). The publication is tried with `--dry-run` before the tag is made.
- Before the tag and before the publication it checks again that HEAD, the build record (commit, clean) and the files are those of the green run. A build is kept, or published, only if the `app.asar` of its archive holds both feed addresses. The tag names the commit, not HEAD.
- Before anything is built, the SSH key of the publication must exist (the one of the settings, else `~/.ssh/id_ed25519`; it is never opened): `publish-update.mjs` looks for it only after the tag is pushed. The server is not reached before the publication itself.
- It stops at the first thing that fails. Started again, it keeps the build, the disk image and the tag of this commit; it never moves or deletes a tag, and never builds again once the tag exists. Do not merge into `main` in the middle of a release.
- `--dry-run` runs the checks that only read and prints the rest.
- It reads `~/.config/lucium/release.json` (names and paths, never a secret; the environment variables `LUCIUM_SIGN_IDENTITY`, `LUCIUM_NOTARY_PROFILE`, `LUCIUM_KEYCHAIN_PROFILE`, `LUCIUM_APP_PROFILE` (optional: passkeys with Touch ID, [cles-d-acces.md](../cles-d-acces.md), in French), `LUCIUM_PUBLISH_SSH_KEY`, `LUCIUM_EVS_BIN` come first):

  ```json
  { "signIdentity": "Developer ID Application: …", "notaryProfile": "…", "keychainProfile": "~/…/….provisionprofile", "publishSshKey": "~/…" }
  ```

## Steps for a release

These are the steps of the Mac. What Windows and Linux add, and when, is in [One version on the three systems](#one-version-on-the-three-systems).

1. **Check the state.** The required checks of `main` are green. Run the **Smoke (macOS)** workflow manually on the commit the version starts from, and read the result: it is the one macOS workflow of the engine checks ([smoke-macos.yml](../../.github/workflows/smoke-macos.yml): unit tests on macOS, `pnpm test:engine`, `pnpm compat:compare` against `compat/baseline-*.json`, `pnpm test:engine:webstore`, `pnpm test:engine:extwindows`, `pnpm package`, on macOS runners on Apple silicon, with the standard Electron; the chain is cut over several of them, and the job *Verdict of every machine* fails when a suite did not run). The runner has a screen of 1024 × 768 at scale 1, so the suites that still cannot pass there, named in `compat/runner-limits.json`, are not run by that workflow (the step *Verdict of the chain* lists them with their reason): they are judged at step 6, on the Mac. It starts by hand (Actions tab > *Smoke (macOS)* > *Run workflow*), every night and on every pushed tag `v*`, so the tag of the version gets a second run of it. Read the last night of the end-to-end tests too (workflow **E2E**), or start it by hand if the commit is newer than the night. Both open windows and never have to run on the maintainer's Mac.
2. **Decide the version.** Breaking change of the state file, settings or shortcuts: raise the minor (below 1.0.0). Otherwise the patch.
3. **Prepare the changelog.** Renew the lists of safe browsing first: `node scripts/build-safe-browsing.mjs` downloads the two public lists and rewrites `resources/safe-browsing/`; commit it. A build with `--notarize` refuses a snapshot more than seven days old. The settings of the application say each version renews the lists: the publication also refuses a commit whose lists were made more than 3 days before the date of the version in the changelog, so renew them in the release pull request. A list that grew or shrank by more than 20 % stops the script: read the source before `--force`. Then assemble the release notes of [changelog.d/](../../changelog.d/README.md): `node scripts/changelog-assemble.mjs` (`--dry-run` to read the result first) adds them to the topmost section when it says `Unreleased`, else to a new `## [Unreleased]`, and removes the files; it writes nothing if one is wrong. Read both changelogs: `changelog.d/en/` and `changelog.d/fr/` must be empty in the release commit. Then, in [CHANGELOG.md](../../CHANGELOG.md) and [CHANGELOG.fr.md](../../CHANGELOG.fr.md), the topmost section becomes `## [X.Y.Z] - YYYY-MM-DD`: replace `Unreleased` by the date in the heading of the version being prepared (`## [1.0.0] - Unreleased`), or rename `## [Unreleased]` when the changes were gathered there. Update the links at the bottom. [SECURITY.md](../../SECURITY.md) names no version number (the supported ones are what the two channels offer): nothing to update there. The release workflow **fails if the section for the version is missing or empty**; the notes of the update feed are the first paragraph of the French section.
   **Update the block list of extensions** ([extension-blocklist-data.ts](../../src/shared/extension-blocklist-data.ts)) before the notes are assembled. Look for a report published since the last version by a researcher or vendor who names the extensions as malicious (not merely risky) and prints their identifiers. Open the report itself, not an article about it, and copy the identifiers by program or by paste, never by hand or from memory. Add them as a new group with the author, the date, the address and the day of the copy, give the reason that fits, adjust the count in `extension-blocklist.test.ts`, and cite the source in the release notes. Remove an identifier whose report is withdrawn or whose extension was proven clean. No new entry is a normal result; Lucium never downloads the list.
4. **Bump the version** in `package.json` (`"version": "X.Y.Z"`). The workflow fails if the tag and this version differ.
5. **Open the pull request** `chore(release): vX.Y.Z` with those files, and merge it once its required checks pass: a release commit reaches `main` like any other change ([GOVERNANCE.md](../../GOVERNANCE.md#the-rules-of-main)).
6. **Run the engine suites on the merged commit**, on a Mac that is not in use (they open windows for a long while): `pnpm test:engine:release`. It runs the chain, its comparison with the reference of the engine, and the two suites that run apart, then writes `out-engine/release-run.json` with the commit and the result of each. The publication reads that record and refuses a version whose suites did not pass on the commit it was built from ([The conditions of a publication](#the-conditions-of-a-publication)). It starts nothing while a tracked file is modified, or while a file Git does not track lies in `src/`, `resources/`, `native/` or `build/`.

   **A second attempt, said as such.** When the comparison lost something, each suite that failed in the chain is run once more, alone (its report: `out-engine/again-<suite>.json`), then the comparison is made again on `out-engine/report-merged.json`, the chain's report with those suites replaced by their run alone. The run passes only if **every** one of them passes alone and nothing else is lost. The output ends with the suites that succeeded **at the second attempt only**, and `release-run.json` keeps the first failure (`steps.compare` stays 1) beside them (`rerun`): read them, and report a suite that keeps needing it. A suite that fails twice fails the run. An interrupted chain (the Mac slept, the screen was locked, the application was asked to quit, the process ended) runs nothing again and fails: start it over. The web store and several-windows suites, which already run apart, get no second attempt.
7. **Build on the Mac**, from that same commit, the working tree clean, `node_modules` installed by `pnpm install --frozen-lockfile` alone (the script refuses one npm has touched). The installed Lucium may stay open: with `--no-install` the script stops before it touches `/Applications` (the [one command](#one-command-up-to-the-test-channel) above still asks you to quit it). The command: `LUCIUM_SIGN_IDENTITY="Developer ID Application: …" LUCIUM_KEYCHAIN_PROFILE=… LUCIUM_NOTARY_PROFILE=… scripts/build-drm-release.sh --notarize --no-install --update-feed https://lucium.app/updates/darwin-arm64/feed.json --test-feed https://test.lucium.app/updates/darwin-arm64/feed.json` ([docs/drm.md](../drm.md), sections 4 and 12; the three variables are names, never secrets, and must be the same for every build a feed serves). `--update-feed` is the stable channel, `--test-feed` the test channel: **both** addresses are sealed into every build, whichever channel the version is published to first. The script refuses to go on at the first failure: castLabs' fuse set checked before EVS, `evs-vmp verify-pkg` before and after the Developer ID signature, `codesign --verify --deep --strict`, Apple's answer `Accepted`, `stapler validate`, `spctl --assess`. It writes the update archive, `dist-drm/Lucium-X.Y.Z-arm64.zip`, and beside it the **build record**, `dist-drm/Lucium-X.Y.Z-arm64.build.json`: the commit the archive was built from and its SHA-256. It also writes `dist-drm/Lucium-X.Y.Z-arm64.zip.sha256`, the line `shasum -a 256` prints for the archive named without its folder: no sum is made by hand.
8. **Check the built app**: `pnpm verify:app dist-drm/mac-arm64/Lucium.app` ([Checking the built app](#checking-the-built-app)). It reads the bundle (signature, identifier, version, engine, entitlements, provisioning profile of the keychain service, notarization, license texts, no file of the tests), then starts it three times, for a moment and without a window, to see it refuse `--smoke`, `--remote-debugging-port` and `--demo-state` (a build made for the captures, with `LUCIUM_DEMO_BUILD=1`, accepts the last one and fails this line). Every line must say `ok`.
9. **Make the disk image**, the download of reference, from that very app: `node scripts/make-dmg.mjs` writes `dist-drm/Lucium-X.Y.Z-arm64.dmg` and its `.sha256` ([The disk image](#the-disk-image)).
10. **Start the signed package once** before anything goes to the test channel. This opens a window, on the maintainer's Mac only: `open -n dist-drm/mac-arm64/Lucium.app --args --user-data-dir="$(mktemp -d)"` (a data folder of its own: without it the launch is handed to the installed Lucium, which proves nothing). Expected: a Lucium window appears and a page loads, and no « Lucium cannot start » box. Then quit that copy. No window, or the box, stops the release. `pnpm verify:app` (step 8) does not replace this: it only sees the application refuse.

    Then **test it on a clean Mac** before anything is published, installed from the disk image: first launch without any warning; open a page, the Settings; **Netflix plays 30 s** (no version is published if it does not); Touch ID unlocks the vault; a local HTML file and a local PDF open; quit; check the default-browser registration from `/Applications`. A different Mac or user account than the one that built it is best. If you cannot, say so in the notes. Try the extensions of the checklist below on the same build.
11. **Tag** the merged commit on `main` with a signed, annotated tag whose annotation carries the two sums, check it, then push it:

   ```sh
   git tag -s vX.Y.Z -m "vX.Y.Z" -m "$(cat dist-drm/Lucium-X.Y.Z-arm64.dmg.sha256 dist-drm/Lucium-X.Y.Z-arm64.zip.sha256)"
   git tag -v vX.Y.Z          # the signature, and the annotation with its two lines of sums
   git push origin vX.Y.Z
   ```

   `-s` makes the annotated tag that `-a` makes, and signs it. The workflow keeps the lines of the annotation that are exactly `<64 hexadecimal digits>  Lucium-X.Y.Z-arm64.dmg` or `…-arm64.zip`, as `shasum -a 256` prints them for a file named without its folder: this is why the build script and `make-dmg.mjs` run `shasum` inside `dist-drm/`. A line that names `dist-drm/Lucium-…` is not read. A tag without annotation, or whose annotation names no file of the version, fails the run.
12. **Wait for the workflows.** The tag starts four of them. **Release** creates the **draft** Release with the notes and no file. **Build (draft)** type-checks, runs the unit tests and packages the tagged commit, unsigned, with nothing kept. **Smoke (macOS)** runs the engine checks again. **SBOM** lists the dependencies. If Release fails, fix the cause, delete the tag (`git push --delete origin vX.Y.Z` and locally) and the draft if one exists, and tag again.
13. **Read the draft.** Its notes end with the two sums, read from the annotation of the tag, and say whether GitHub verified the signature of the tag. Compare them with the two `.sha256` files of `dist-drm/`. Attach nothing to the draft: neither a `.sha256` file, nor the disk image, the archive or any other build (the beta files of Windows and Linux, when the version has them, are the [one exception](#the-one-exception-the-unsigned-beta-of-windows-and-linux): attached by hand to the published Release, never to the draft).
14. **Publish the update on the test channel** with one command, `node scripts/publish-update.mjs` (try it first with `--dry-run`): the archive on the update server, checked online, the disk image and its sum beside it, then the feed that names the archive ([Publishing the update](#publishing-the-update)). It first reads [the conditions of a publication](#the-conditions-of-a-publication), and ends by adding a line to the journal.
15. **Let the version stay on the test channel, one day at least, and try it there.** On a copy that follows the test channel ("Receive test versions"), in real use: **Netflix plays**, **Touch ID unlocks the vault**, and **the update from the previous version installs** (start from the previous version, let it offer this one, click "Install", check the version in the About window). Then fill in the attestation beside the archive, `dist-drm/Lucium-X.Y.Z-arm64.attestation.json` ([The lock between the channels](#the-lock-between-the-channels)).
16. **Publish the same archive on the stable channel**: `node scripts/publish-update.mjs --channel stable` (first with `--dry-run`). It refuses a version that was not published on the test channel, this very archive, a day ago or more, and a version whose attestation is missing or incomplete.
17. **Check what the site serves.** Download the disk image from lucium.app, in a browser, so that macOS adds the quarantine mark. Then `shasum -a 256 Lucium-X.Y.Z-arm64.dmg`, compared with the sum in the notes of the draft, `spctl -a -t open --context context:primary-signature -v` on the image (`accepted`, `source=Notarized Developer ID`), and on the app it holds, `LUCIUM_TEAM_ID=<team> pnpm verify:app "/Volumes/Lucium X.Y.Z/Lucium.app" --no-launch` (the same checks as at step 8, on what people download; `--no-launch` because a mounted image is only read).
18. **Update the Homebrew cask** ([homebrew.md](homebrew.md)), only now that the disk image is on lucium.app and checked: `node scripts/make-cask.mjs --tap <checkout of pOwn3d/homebrew-lucium>` writes `Casks/lucium.rb` from the image, its sum and the two records of the release (it refuses an image whose sum is not its own, and a build or an image the records do not show notarized). In the tap: `brew style Casks/lucium.rb`, commit, push. Then try it on a Mac: `brew update`, `brew upgrade --cask --greedy pOwn3d/lucium/lucium` (or `brew install --cask pOwn3d/lucium/lucium`), and launch Lucium once.
19. **Publish the draft Release.** Read its notes first: they link to the download page of lucium.app, and they describe no file that the Release does not hold.
20. **After:** announce in the Discussions. No section has to be opened for the next changes: they wait in `changelog.d/`.

Hot fix: same steps with a patch version, from `main`. There is no maintenance branch: only what the two channels offer is supported ([SECURITY.md](../../SECURITY.md)). A security fix that cannot wait a day on the test channel goes to stable with `--security-fix "<reason>"`: it is still published on the test channel first and attested, and the reason is kept in the journal ([The lock between the channels](#the-lock-between-the-channels)).

### When the DRM engine is late after a critical fix

**Decision of the maintainer (card LUC-1095, 28 December 2026, option A).** If the DRM engine (the castLabs build with Widevine) is still not available **more than 14 days** after a critical security fix has been published by the official Electron project, the Mac is published anyway, on the **current official Electron** with that fix, **without protected video** (Netflix and other Widevine services do not play in that build). The publication is said plainly in the notes and on the download page.

- **Clock**: the 14 days run from the day the fix is available in an official Electron release. This reading is the assistant's; the maintainer confirms it at the first use.
- **Not a shortcut**: every other rule of this document still holds (signed and notarized build, verified app, test channel first, the same sums, the journal). The build is named as the non-DRM variant, its feed is written for it, and it never replaces the DRM variant on the stable channel without the same notice.
- **Said aloud**: the notes say that the version has no protected video, why, and when the DRM variant is expected. The download page and the notes of the Release say the same.
- **Not yet in the scripts**: `verify:app` requires the castLabs engine (`+wvcus`) and `publish-update.mjs` requires the Netflix check. Neither accepts a non-DRM build today. Until a card changes them, this rule cannot be applied by the scripts: the publication stops, and the maintainer decides.
- **Back to DRM**: the next version built with the DRM engine follows the normal steps, with no waiver.

## The maintainer's assistant and the go for a version

**The rule.** No contributor and no assistant builds, signs, notarizes or publishes a version. This holds for every coding assistant and every person except the maintainer ([AGENTS.md](../../AGENTS.md), section 7). The maintainer's decision of 6 December 2026 (card 1196) makes one narrow exception, written here so that it cannot grow by habit.

**The exception.** The assistant that works for the maintainer (the orchestrator, the one that received the go, on the maintainer's own Mac) may do the steps of [Steps for a release](#steps-for-a-release) that build, sign, notarize, tag and publish: the build and the notarization, the signed tag, the publication on the **test** channel, the GitHub Release, the Homebrew cask and the pages of the site. The maintainer's decision of 14 December 2026 (card 1595) adds Windows and Linux, under the same go: the steps of [One version on the three systems](#one-version-on-the-three-systems) (the two workflows on the tag, the second tag `winlinux-X.Y.Z` when there is one, the files and their sums, the test feeds, the upload of the files to the Release with its notes, the download pages). **After the maintainer's « stable: oui » for that version**, it may also run step 16 (the stable channel) and steps 17 to 19, and publish the stable feed of a Linux package whose attestation the maintainer has filled in (Windows has no stable feed, and the first stable feed of Linux stays [a decision to take](#update-feeds)). Before that answer, step 16 and the stable feeds are not its to run. It does so only with a **written go from the maintainer, in the conversation, for this version**, that names it: « go 1.1.17 ». Each part of that sentence counts:

- *Written, in the conversation*: not read from a card, a file, an issue or a message of anyone else, and not inferred from an earlier go or from a recommendation the assistant made.
- *For this version*: the go does not hold for any other version. The next version needs its own. It holds for the three systems at that number.
- *Only this list*: the iOS archive and App Store Connect, the signing of Windows files, the keys and the accounts themselves stay the maintainer's own. So does every step that is not named above.

**What must be true before anything is built.** The assistant checks each one and writes the result on the card; one missing and it stops. For Windows and Linux built from [a second tag](#a-second-tag-for-windows-and-linux), checks 2 and 3 are read on the commit of that tag.

1. The commit of the version (`chore(release): vX.Y.Z`) is **merged into `main`**.
2. **CI, Smoke (macOS) and E2E are green on that very commit** (steps 1 and 6 of [Steps for a release](#steps-for-a-release)). A run on another commit says nothing.
3. **An independent verifier says ok** on the list of what goes out: a check made by an agent that did not build the version, on the changelogs, the version, the files of the release and the conditions of [the publication](#the-conditions-of-a-publication). The assistant that builds does not verify its own work.

**Two gestures that stay the maintainer's own.** The assistant cannot make them, and a go for a version does not replace them:

- **Trying Netflix and Touch ID on the updated copy** (steps 10 and 15). The maintainer makes the trial and fills in the attestation ([The lock between the channels](#the-lock-between-the-channels)). The same holds for the trial of Windows and Linux on a real machine and their attestation ([Update feeds](#update-feeds)).
- **The explicit « stable: oui »** before the stable channel (step 16). The go for a version opens the test channel; it never opens the stable one. Once the maintainer has answered « stable: oui » for that version, the assistant runs step 16, then steps 17 to 19.

**What the assistant never does.**

- **Read or show the value of a secret.** The scripts read the keychain, the notary profile, the signing identity and the keys themselves. The assistant names them and passes them on to the scripts, and never reads a key file, the keychain, `~/.ssh` or the file of the servers, never copies one into the conversation, a log or a card.
- **Keep a token of the npm registry in `~/.npmrc`.** It checks as in [The build Mac and the dependencies](#the-build-mac-and-the-dependencies) (`grep -c '_authToken' ~/.npmrc` must print `0`) before a build, and stops if it does not.
- **Rewrite history.** No force-push, no tag moved or deleted once it is pushed, no published commit rewritten. A published tag that is wrong is left where it is and a higher patch version is released.
- **Take a version back any other way than `--withdraw`.** A version that must stop being offered is withdrawn with `node scripts/publish-update.mjs --withdraw <version>` ([Withdrawing a version](#withdrawing-a-version)). No file is removed from the server by hand.

**What is written down.** Every step is recorded **on the card of the version** (what was run, on which commit, the result, the sums) and in [the journal of the publications](#the-journal-of-the-publications), which `scripts/publish-update.mjs` writes. A step that has no line in either did not happen. The card also holds the text of the go and the day it was given.

## One version on the three systems

From 1.1.16 on, macOS, Windows and Linux go out **at the same version** (the maintainer's decision of 5 December 2026). One version is one number and, as a rule, one tag: the three builds come from `vX.Y.Z` (the one exception is [a second tag for Windows and Linux](#a-second-tag-for-windows-and-linux)), and none of the three is offered to people before the two others are ready. Windows and Linux stay the [unsigned beta](#the-one-exception-the-unsigned-beta-of-windows-and-linux), with all its conditions. Everything below that publishes, uploads or deploys is done by hand, by the maintainer or by their assistant [after a go for that version](#the-maintainers-assistant-and-the-go-for-a-version); the steps with a number are those of [Steps for a release](#steps-for-a-release).

### Order

| When | macOS | Windows and Linux |
|---|---|---|
| Release pull request (steps 3 to 5) | changelogs, version | `windows.yml` and `linux.yml` run on the pull request: **their installer and package jobs are green before the merge**. A red E2E job is read and decided, not ignored |
| Before the tag (steps 6 to 10) | engine suites, build, checks, trial | nothing |
| Tag (steps 11 to 13) | signed tag, draft Release | **start both workflows on the tag, the same day** (below), then copy the files and check their sums |
| Test channel (steps 14 and 15) | `publish-update.mjs` | `publish-update.mjs --platform …`, once per system; try each on a machine |
| Release day (steps 16 to 19) | only when every system is ready: stable channel, site, cask | the same sitting: stable feeds, publish the draft Release, attach the files, then **one** deployment of the download pages for the three systems |

A defect found on one system after the tag holds all three: fix it and release a higher patch version (a published tag is never moved). A [security fix that cannot wait](#the-lock-between-the-channels) may go out for one system first; say so in the notes and bring the others to the same number.

### A second tag for Windows and Linux

When a fix or a function that Windows and Linux lack is merged after `vX.Y.Z` is pushed, `vX.Y.Z` does not move and the number does not change: the commit those two systems are built from gets its own **signed, annotated tag `winlinux-X.Y.Z`**. First used for 1.1.17 (the maintainer's decisions of 7 December 2026: one number for every system, and each system may go out when it is ready, so the sentence above about the three going out together does not hold in that case).

- **Conditions**: the commit descends from `vX.Y.Z`, `package.json` still says `X.Y.Z`, the required checks are green on that very commit, and what it adds is read and limited to what the version of Windows and Linux needs. The section `[X.Y.Z]` of both changelogs says what the Mac's build does not hold: after `vX.Y.Z`, `changelog-assemble.mjs` puts the notes under a new `## [Unreleased]`, so move by hand the lines meant for `winlinux-X.Y.Z` into `[X.Y.Z]`, in both files. The commit of the tag holds no file in `changelog.d/en/` or `changelog.d/fr/`: the publication refuses it.
- The name does not start with `v`: it starts no Release, Build, Smoke (macOS) or SBOM workflow. **It is never moved or deleted once pushed.** A wrong one is left where it is and a higher patch version is released.
- Everything below that says `vX.Y.Z` for a build of Windows or Linux means `winlinux-X.Y.Z` then: the two workflows, the checkout the feeds are published from, and the record of the engine run (or `--no-engine-run`).
- `publish-update.mjs --platform` reads `winlinux-X.Y.Z` when it exists, refuses it unless it descends from `vX.Y.Z`, and journals that tag and its commit. A checkout that has not fetched the tag does not see it: fetch the tags first, and read the line *Check where the installer comes from*.
- **Say where the files come from**, in the notes of the Release and on the download pages: the tag, its commit, and a link to that code. The "Source code" archives of the Release are those of `vX.Y.Z`, not the sources of these files (GPL).
- **Never build or offer Windows or Linux from `vX.Y.Z`** once the second tag exists: there would be two different files under one version.

### Build Windows and Linux on the tag

```sh
gh workflow run windows.yml --ref vX.Y.Z
gh workflow run linux.yml --ref vX.Y.Z
gh run list --branch vX.Y.Z                       # the two run ids; check that their commit is the tag's
mkdir beta-X.Y.Z && cd beta-X.Y.Z                 # a new folder, outside the repository
gh run download <linux run> -n lucium-linux-x64-UNSIGNED-check-build -n lucium-linux-arm64-UNSIGNED-check-build
```

With two artifacts named, `gh run download` puts each in a folder of its own, named after the artifact: take the five files out of them before anything else, so that they sit beside the Windows installers:

```sh
mv lucium-linux-*-UNSIGNED-check-build/* .
```

The artifacts are **kept 7 days**: copy them at once. `build.yml`, which the tag starts by itself, is not their source.

- **Linux sums**: the step *What the packages carry* of each package job prints them (`sha256sum`). Compare each of the four files with its line.
- **Windows sum**: the step *Name the installer as a check build* of each installer job prints it (`sha256sum`). Compare each of the two files with its line.

Then, in `beta-X.Y.Z`, rename the files (renamed, never rebuilt) and write the sums file. Two things change in the names: the suffix `UNSIGNED-check-build` becomes `beta-unsigned`, and the x64 words of Linux, `x86_64` (the AppImage and the `.rpm`) and `amd64` (the `.deb`), become `x64`, as in the Release of 1.1.10. `publish-update.mjs` refuses a name with `x86_64`.

```sh
node scripts/gather-release-files.mjs beta-X.Y.Z --tag vX.Y.Z    # renames, checks the seven names, verifies each attestation, writes SHA256SUMS.txt
```

It refuses a folder that misses one of the seven files or holds another. `--no-attestation` is for the files that have none (below), and the output says they were not verified.

There are seven files: the two Windows installers (x64 and arm64), a `.deb` and an AppImage for x64 and for arm64, and an `.rpm` for x64.

### Provenance attestation

Decided by the maintainer on 25 December 2026. On a **tag**, `windows.yml` and `linux.yml` each end their build with the job `attest` (`Attestation (Windows)`, `Attestation (Linux)`): GitHub records, for the SHA-256 of each of the seven files, the workflow, the commit and the tag that built it. It is **not code signing**: SmartScreen warns as before, and no secret and no certificate is involved. On a pull request, a nightly run or a branch the job is skipped. Two sorts of files have **no attestation**, and none is asked of them (their sums are checked as above):

- the files of a tag made before the job was added, which holds the older workflows: `git show <tag>:.github/workflows/linux.yml | grep -c actions/attest` prints `0` (it does for `v1.1.28`);
- the packages taken from the runs of the version pull request ([plateformes.md](../plateformes.md), section 8.3, « Pour refaire une bêta », in French), where the job is skipped.

Every other file is checked, once renamed (the attestation is bound to the content, not to the name):

```sh
gh attestation verify <file> --repo pOwn3d/Lucium --source-ref refs/tags/vX.Y.Z \
  --signer-workflow pOwn3d/Lucium/.github/workflows/linux.yml      # windows.yml for the .exe
```

Such a file that does not pass is not attached to the Release. `publish-update.mjs --platform …` asks the same question itself (with `gh`) and refuses to publish a file that does not pass; a dry run does not ask it. If only the attestation job failed, run it again (`gh run rerun <run> --failed`) while the artifacts are still there (7 days). Each attestation is also written in the public log of Sigstore and cannot be erased from it, including that of a build that is never published.

### Checks before anything is offered

- Both runs are on the commit of the tag. In `windows.yml` the installer job (silent install, registry, uninstall) is green; in `linux.yml` both package jobs are (the `.deb` installed and started, the AppImage started) and so is `Fedora (x64)` (the `.rpm` installed and started). The E2E jobs are read.
- Seven files, each with the version in its name, each with a checked sum and, unless it is one that [has none](#provenance-attestation), a verified attestation.
- On a machine or a virtual machine, for each file: install over the previous version, check the About window, tabs and settings kept ([docs/plateformes.md](../plateformes.md), section 8.5, in French). Write what was **not** tried.

### Update feeds

From a checkout of the tag, with the engine record of that commit, one command per file ([Publishing the installers of Windows and Linux](#publishing-the-installers-of-windows-and-linux)): the seven systems are `win32-x64`, `win32-arm64`, `linux-x64-rpm`, `linux-x64-deb`, `linux-x64-appimage`, `linux-arm64-deb`, `linux-arm64-appimage`.

```sh
node scripts/publish-update.mjs <folder>/<file> --platform <system> --sha256 <checked sum> --dry-run
node scripts/publish-update.mjs <folder>/<file> --platform <system> --sha256 <checked sum>
# a day later at least, with the attestation of that system filled in:
node scripts/publish-update.mjs <folder>/<file> --platform <system> --sha256 <checked sum> --channel stable
```

**Windows has no stable feed**: there is no real x64 PC to try it on (the maintainer's decision of 7 December 2026, and a virtual machine does not replace it), so Windows is updated by hand from the download page. The same holds for Windows on ARM (`win32-arm64`), whose installer has not been tried on any machine.

The attestation of a publication (not the [provenance attestation](#provenance-attestation)) says that the file installs on a real machine and that the update from the previous version works. **Never attest what was not tried**: a system without its trial gets no stable feed, its people update by hand from the download page, and the notes say so. No Windows or Linux feed has been published on the stable channel yet: the first one is a decision to take, not a step to slip in.

### GitHub Release and download pages

1. Publish the draft (step 19), after the stable feeds and after the site serves the disk image.
2. Right after: `gh release upload vX.Y.Z <the seven files> SHA256SUMS.txt`.
3. Edit the notes: add the section "Windows and Linux: beta, unsigned" required by [the conditions](#the-one-exception-the-unsigned-beta-of-windows-and-linux), without removing anything the workflow wrote. Its sentence "This Release holds no application" stays: the new section says that the attached files are an exception to it, and that it is about the Mac download. Compare the digest GitHub shows for each upload with `SHA256SUMS.txt`.
4. In the repository of the site, in one change: `/telecharger/` and `/en/download/`, the disk image with its size and sum, and the seven beta files (`data/site.json`, key `betaPlatforms`) with theirs, the SmartScreen warning and how each system is updated. Try it on the test site, then deploy.
5. Check every link of both pages, and the feeds: `curl -s https://lucium.app/updates/<folder>/feed.json` names `X.Y.Z` (folders: `darwin-arm64`, `win32-x64`, `win32-arm64`, `linux-x64/appimage`, `linux-x64/deb`, `linux-x64/rpm`, `linux-arm64/appimage`, `linux-arm64/deb`; only those published).

### What stays manual, and what is missing

**Manual on purpose** (no workflow signs code, publishes or holds a secret): the Mac build, signature and notarization; starting the two workflows on the tag; copying and checking the files; every feed publication and attestation; the Release upload and notes; the site; the cask.

**Missing**, as read on 28 December 2026. None of it is done by this document:

- The two workflows do not start on a tag by themselves.
- Nothing checks that the three systems, the feeds, the Release and the download pages name the same version.
- The sums of Windows and Linux are not in the signed annotation of the tag: the files are built after it. `release.yml` reads the Mac's sums only, and its notes say the Release holds no application.
- Each system takes its own command, trial and attestation. No real x64 Linux machine and no real Windows PC has been used for a trial.
- Stable feeds of Windows and Linux: none (404). Test feeds: Windows and the AppImage answer, the `.deb` ones do not. The web server of lucium.app has not been shown to serve `.exe`, `.AppImage` and `.deb`.
- No Windows signing certificate (SmartScreen warns at each install and update); nothing of the Linux files is signed.
- The conditions of the beta were written for updates by hand: reread them before the first stable feed of Windows or Linux.

## Extensions to try by hand before each release

The engine tests load probe extensions written for them, never the real ones, and the real ones change without notice. At step 10, install each of these from the Chrome Web Store in the built app and check its line. One line each: what to do, and what must happen. Use test accounts for the password managers, and launch the build with `--user-data-dir="$(mktemp -d)"` if you do not want it to touch your own profile. What is expected without the desktop application (biometric unlock, `nativeMessaging`) is in [extensions-compatibilite.md](../extensions-compatibilite.md): it is not a failure here.

| Extension | Do | Must happen |
|---|---|---|
| Dashlane | On a page with a login form, open the popup, unlock it with the master password, click the login field and choose the suggestion | The popup opens and unlocks; the identifier and the password are filled in the form |
| Bitwarden | On a page with a login form, open the popup, unlock it with the master password, then use the autofill of the popup (or the inline menu of the field) | The popup opens and unlocks; the identifier and the password are filled in the form |
| 1Password | Signed in with the account password (no desktop application), open the popup, then fill a login form from the suggestion of the field | The popup opens and unlocks; the login is filled in the form |
| uBlock Origin Lite | Open a page known for its ads, open the popup, switch the filtering of the site off, reload, switch it on again, reload | With the filtering on the ads are gone and the popup shows the filtering level of the site; with it off they come back |
| Dark Reader | Open a light page, switch Dark Reader on from the popup, then off | The page turns dark at once, and light again when switched off; the choice is kept after a reload |
| Grammarly | Signed in, type a sentence with a spelling mistake in a text field of a page (a comment box, a mail form) | The mistake is underlined in the field and Grammarly's card offers the correction |

If a line fails, note the extension, its version and what happened, check whether the previous release did the same (the engine, an update of Electron, or the extension itself), and decide before publishing anything. A regression of the engine blocks the release; an extension that changed on its own side does not, but is reported in [extensions-compatibilite.md](../extensions-compatibilite.md).

## Publishing the repository

Once, before the repository is made public. The public repository is not the private one opened: it starts from **one commit**, an export of the tree with no earlier history.

The export is made by `node scripts/export-public.mjs`, and [public-repository.md](public-repository.md) says what it does and why:

- It is `git archive HEAD`, which leaves out every path that `.gitattributes` marks `export-ignore` (the maintainer's notes and working plans). `src/main/public-tree.test.ts` lists what it holds and refuses anything internal in it: an internal note, a home folder, a key, a host or a tool of the maintainer.
- The private repository is never added as a remote of the public one, and none of its branches or tags is pushed there. The script adds no remote and pushes nothing.
- The author and the committer of the first commit are GitHub noreply addresses, and the commit is signed.

What the script checks before it makes the commit (`--check` makes the same controls and creates nothing):

- The working tree is clean and `HEAD` is the commit that was read.
- A secret scan of the **whole tree**, unverified findings included (not only the commits of a push, and not only the secrets a service confirms).
- No internal path, no key file, no home folder, host or tool of the maintainer, no finding of an unpublished report, no former name of the project.
- The identity and the signature above, and a ceiling on the weight of the tree.

What stays to check by hand on the exported tree:

- A search for personal data that no rule names: e-mail addresses other than the project's (`contact@lucium.app`), host names, private notes.
- No file comes from another browser or another proprietary product, and every third-party component is in [docs/licences-tierces.md](../licences-tierces.md); `THIRD-PARTY-NOTICES.txt` is regenerated (`pnpm notices`).
- [LICENSE](../../LICENSE), [NOTICE](../../NOTICE) and [TRADEMARKS.md](../../TRADEMARKS.md) are there, and the copyright line is the same in NOTICE, in the About window and in the package metadata. What NOTICE says is not settled yet (the license of the background videos) is settled, or the files are left out.
- The governance documents say what is in place: [GOVERNANCE.md](../../GOVERNANCE.md), [CONTRIBUTING.md](../../CONTRIBUTING.md), [SECURITY.md](../../SECURITY.md), [SUPPORT.md](../../SUPPORT.md), [CODE_OF_CONDUCT.md](../../CODE_OF_CONDUCT.md), [AGENTS.md](../../AGENTS.md), each read against the settings below.
- The README says how to build without a DRM account: the standard build, what it lacks, and that the published builds are the maintainer's.
- `pnpm typecheck`, `pnpm lint` and `pnpm test` pass on the export itself, unpacked in an empty folder.

On GitHub, when the repository exists:

- Apply the settings of [maintainers.md](maintainers.md#repository-settings-to-apply-once-github): the ruleset of `main` (pull request required for everyone, required checks, linear history, signed commits), squash merging only, Discussions, private vulnerability reporting, two-factor authentication. Create the labels.
- Check that each required check has the name of a job that exists (the five jobs of CI, `DCO` and `PR title`: [maintainers.md](maintainers.md#repository-settings-to-apply-once-github)), and that every workflow of `.github/workflows/` has run once: the checks of a pull request, the DCO and title checks, the security workflows (CodeQL and the dependency review are skipped while a repository is private).
- Open a trial pull request from a fork: the required checks start after approval, a commit without sign-off and a badly formed title are both refused, the squash merge is accepted, and the squash commit on `main` carries the `Signed-off-by` line.
- Write to `contact@lucium.app` and check that both arrive.
- Read what the Release workflow can and cannot try before the first tag ([above](#try-the-release-workflow-without-releasing-once-before-the-first-tag)).
- Set the address of the repository wherever it is written ([maintainers.md](maintainers.md#repository-address)). The site links to the repository only from that day.

## Signing and notarization

Every change comes through a pull request; **the production build and the publication of an update are the maintainer's**, made on their Mac after reviewing and checking everything that goes in (by the maintainer, or by their assistant under [the go for a version](#the-maintainers-assistant-and-the-go-for-a-version): nobody else). The DRM variant, the build people download, is signed and notarized there: EVS, then the Developer ID identity of that Mac's keychain, then Apple's notary service with a keychain profile (`scripts/build-drm-release.sh --notarize`, [docs/drm.md](../drm.md), sections 8 and « Notarisation »), then published with `scripts/publish-update.mjs` (below). This is a decision, not a step left to take: no workflow signs, notarizes or publishes an update, and no workflow holds a signing, notarization or server secret. Do not add one.

- The Developer ID certificate and the App Store Connect key stay in that Mac's keychain and in a password manager, never in the repository (`.gitignore` blocks `*.p12` and `*.p8` as a safety net). Renew the certificate before it expires. What to do if one of them leaks: [If a signing key or a session is compromised](#if-a-signing-key-or-a-session-is-compromised).
- The Electron upgrade notarizes on that Mac too: `node scripts/electron-upgrade.mjs <version> --sign --notarize` (or `pnpm electron:upgrade …`) uses the keychain profile named in `LUCIUM_NOTARY_PROFILE`, made once with `xcrun notarytool store-credentials <name>`. The step runs only with `--notarize` (`NOTARIZATION_ENABLED` in the script turns it off altogether).
- Before handing a build out: `pnpm verify:app <Lucium.app>` ([Checking the built app](#checking-the-built-app); it runs `codesign --verify --deep --strict`, `spctl --assess --type execute` and `xcrun stapler validate`, among others), then a first launch from a downloaded copy without any warning.

Whatever a workflow builds is **not signed** and is attached to no Release by a workflow (above, save [the beta of Windows and Linux](#the-one-exception-the-unsigned-beta-of-windows-and-linux), whose files are attached by hand): it only proves that the commit builds.

## Updates of the DRM variant

A DRM build made with `scripts/build-drm-release.sh --notarize --update-feed <https address>` carries the address of a release file (Squirrel.Mac's `json` format) and installs a newer version from it, through Electron's `autoUpdater`, **only after the user's click**: "Install" in the notice of the background check (which reads that address 20 s after launch then once a day while "Check for updates automatically" is on, the default), or Lucium › Check for Updates…. The built application never installs from any other address (not `LUCIUM_UPDATE_FEED`, not the `updateFeedUrl` setting). `--update-feed` is the stable channel; adding `--test-feed <https address>` seals a second address, the test channel, which the "Receive test versions" setting (off by default) picks instead. The full procedure, in French, is [docs/drm.md](../drm.md), section 12. What a release needs:

- **The same signing variables for every build a feed serves.** `LUCIUM_SIGN_IDENTITY` names the Developer ID identity: Squirrel checks the downloaded app against the designated requirement of the running one (same identifier, same team), so set it rather than let the script take the first identity of the keychain. `LUCIUM_KEYCHAIN_PROFILE` is the provisioning profile of the keychain helper: an update built without it would install a helper without its entitlements, and Touch ID would stop working. `LUCIUM_NOTARY_PROFILE` names the `notarytool` keychain profile. All three are names or paths, never secrets.
- **The same fuses.** `--update-feed` is refused with `--original-fuses`: every build a feed reaches keeps castLabs' set, the one that encrypts the cookies.
- **A higher version.** The version is `package.json`'s; `ElectronSquirrelPreventDowngrades` (electron-builder.yml) makes Squirrel refuse an older one.
- **The archive, then the file.** `node scripts/make-update-feed.mjs dist-drm/Lucium-<version>-arm64.zip <https folder of the channel>/ > dist-drm/feed.json` writes the release file from the notarized archive (version, address, size, SHA-256, date, and short notes in French and in English: the section of the version in `CHANGELOG.fr.md` and in `CHANGELOG.md`, cut after a whole title when they are long). An interface in English shows the English notes and opens the English download page; a Lucium older than 1.0 does not know that part of the file and keeps the French one. Publish the archive first, check it (`curl -sI`, its SHA-256), then the file. `node scripts/publish-update.mjs` does all of it (next section).
- **A signed feed.** From 1.0 on, a copy believes a release file only when a key built into it signed that file: without a valid signature it offers no update and says of no version that it was withdrawn, on the stable channel, on the test channel and for an address given by hand alike. `scripts/publish-update.mjs` signs the file; a file written by hand is not signed. The key, its backup and its change are in [The key of the update feed](#the-key-of-the-update-feed).
- **A stable address.** It is built into every installed copy: moving it means publishing, at the old address, a build that carries the new one.

## The disk image

`node scripts/make-dmg.mjs` makes the download of reference, the one the site offers to people who do not come through the update feed: `dist-drm/Lucium-<version>-arm64.dmg`, a disk image that holds `Lucium.app` and a link to `Applications`, signed with the Developer ID, notarized by Apple and stapled, and `dist-drm/Lucium-<version>-arm64.dmg.sha256` beside it (the line `shasum -a 256 -c` reads), with `dist-drm/Lucium-<version>-arm64.dmg.json`, a record that stays on the Mac: the sum of the image and the sum of the executable of the app it holds, which the publication compares with the archive. It is made of the app that the build already notarized, `dist-drm/mac-arm64/Lucium.app` (the one the update archive holds), never of a rebuilt one.

```sh
node scripts/make-dmg.mjs --dry-run   # every command printed, none that copies, signs or sends run
node scripts/make-dmg.mjs             # a few minutes: Apple's notary service answers in the middle
```

It needs the identity and the profile of the build, both names and never secrets: `LUCIUM_SIGN_IDENTITY` (a `Developer ID Application: …` identity of the keychain; without it, the first one, as `scripts/build-drm-release.sh` chooses) and `LUCIUM_NOTARY_PROFILE` (the `notarytool` keychain profile; `lucium` by default). In order, and stopping at the first thing that is wrong:

1. **Checks the app**: its `Info.plist` has the version of `package.json` and the notarization ticket is stapled.
2. **Copies it** (`ditto`) with a link to `/Applications` into a staging folder of the temporary folder, and checks the copy: same signature (`CDHash`), `codesign --verify --deep --strict`, ticket.
3. **Makes the image** (`hdiutil create -volname "Lucium <version>" -fs HFS+ -format UDZO`), **signs it** (`codesign --sign … --timestamp`) and **has Apple notarize it** (`xcrun notarytool submit … --wait`: the answer must be `Accepted`), then **staples the ticket** (`xcrun stapler staple`, `validate`).
4. **Asks Gatekeeper** (`spctl -a -t open --context context:primary-signature -v`): it must say `source=Notarized Developer ID`.
5. Only then **moves the image to `dist-drm/`** and writes its sum there. The work folder, with its copy of the app, is removed whatever happens, so a run that fails before this step leaves nothing in `dist-drm/`.

`scripts/publish-update.mjs` publishes the image and its sum beside the archive when both files are there ([Publishing the update](#publishing-the-update)).

## Checking the built app

`pnpm verify:app <path of Lucium.app>` checks the application that is handed out, as it is on disk. The suites of the project run from the sources, on the standard Electron: what exists only in the package is checked here, on the bundle itself, whatever the build said of it. It opens no window. Among other things, `app.asar` must hold the built application, its modules and `package.json`, and nothing else of the repository.

```sh
pnpm verify:app dist-drm/mac-arm64/Lucium.app                            # the app the build made
pnpm verify:app "/Volumes/Lucium X.Y.Z/Lucium.app" --no-launch           # the app of the downloaded disk image, only read
pnpm verify:app <Lucium.app> --team <id>                                 # the build of another team (a modified version)
pnpm verify:app /Applications/Lucium.app --no-launch --any-team          # an installed copy, only read, whoever signed it
```

The team expected is the one that signs the official builds, `9A9AUX9UHT`, which the README publishes (`OFFICIAL_TEAM_ID` in `src/main/verify-app.ts`); `--team <id>` or the environment variable `LUCIUM_TEAM_ID` names another, for a modified version. The team is never read from the signature being checked: it would be the team of whoever signed it. `--any-team` takes its place to look at a copy whose signer is not known: the team is then only compared between the pieces, the output says that the signer was not compared, and it is not the check of a build to hand out. `--any-team` is refused beside a team.

One line per check, `ok` or `FAIL` with what was found; every check is made, whatever the one before found. Exit code 0 when all passed, 1 when one failed, 2 when the arguments are wrong.

| Check | What must be true |
|---|---|
| signature | `codesign --verify --deep --strict` accepts the bundle, every nested piece and every sealed resource. An installed copy that carries the icon chosen in Settings › My Lucium › App icon fails it on the Finder attribute of its root, and the line says so: the build handed out carries none ([docs/drm.md](../drm.md), section 8) |
| signer | a Developer ID Application certificate, the hardened runtime, the team of the official builds, or the one named by `--team` or `LUCIUM_TEAM_ID` (with `--any-team`, the team is read from the signature and only compared between the pieces) |
| designated requirement | it names the identifier `app.lucium.browser` and the team: what an update is checked against, and what macOS ties the granted permissions to |
| identifier, version, address schemes, downgrades | `Info.plist` has the identifier of `electron-builder.yml`, the version of `package.json` (or `--version`), the schemes `http`, `https` and `lucium` and no other, and `ElectronSquirrelPreventDowngrades` |
| engine | the framework in the bundle is the stable castLabs build (`+wvcus`) of the Electron pinned in `package.json`, never a prerelease (the rule of the build, `src/main/drm-engine-guard.ts`) |
| fuses | castLabs' set, read in the binary: `RunAsNode`, `NODE_OPTIONS` and the inspector off, the app loaded from `app.asar` only and its integrity checked, the cookies encrypted |
| app.asar integrity, unpacked files, test files | the hash of the header of `app.asar` is the one `Info.plist` seals; every file it leaves outside (the preloads of the pages) is in `app.asar.unpacked`; no engine suite, test helper, test file or test runner is in the package |
| license texts | `LICENSE`, `NOTICE`, `ADDITIONAL-PERMISSION.txt`, `THIRD-PARTY-NOTICES.txt`, `LICENSE.electron.txt` and `LICENSES.chromium.html` are in `Contents/Resources` |
| entitlements | the app and its four helpers are each signed with the exact set of their plist (`src/main/mac-sign-order.ts`): the renderer and GPU helpers keep library validation |
| translation helper | `Contents/Helpers/LuciumTranslate.app` is signed by the team, with no entitlement |
| text recognition helper | `Contents/Helpers/LuciumOcr.app` is signed by the team, with no entitlement |
| keychain service, keychain profile | `Contents/XPCServices/LuciumKeychain.xpc` has its own entitlements (`native/vault-keychain/entitlements.plist.in`), and the provisioning profile embedded in it authorizes them: its application, its access group, every Mac, not expired. Without them Touch ID is unavailable |
| Gatekeeper, notarization ticket | `spctl --assess` answers `accepted`, `source=Notarized Developer ID`; `xcrun stapler validate` finds the ticket |
| refuses `--smoke`, refuses `--remote-debugging-port`, refuses `--demo-state` | started with each switch on a throw-away data folder, the app leaves with code 1 and a line `[launch] refused` (`[demo] refused` for `--demo-state`) that names the switch, and writes no `DevToolsActivePort` |

The last three lines are the only ones that start the app. They are made only when every line above passed (an app that is not the expected build is not run), never with `--no-launch`, and the output then says that the switches were not checked. The data folder of each launch is made for it and removed. The command reads the bundle, runs `codesign`, `spctl`, `stapler` and `plutil` on it, and writes nothing in it; it reads no keychain.

## The conditions of a publication

`scripts/publish-update.mjs` sends nothing until each condition below is met. They are read from files that the steps of a release leave: all local, so `--dry-run` reads them too, and a dry run that passes is a real run that would. The rules are in `src/main/release-gate.ts`, with their tests.

| Condition | The file it reads | What makes it |
|---|---|---|
| The archive holds the app that was checked | `Lucium-X.Y.Z-arm64.zip` and `mac-arm64/Lucium.app` beside it | The same build: the executable in the archive is the built one, byte for byte, so its signature is. An app built again after the archive was made is refused |
| The archive carries no custom icon | `Lucium-X.Y.Z-arm64.zip` (`zipinfo -1`) | No `Lucium.app/Icon\r` in it: the icon chosen in Settings › My Lucium › App icon is put on a running copy, and an archive made by hand from such a copy would hand it to every copy it updates. The build archives the app before anything runs it |
| The build has a commit | `dist-drm/Lucium-X.Y.Z-arm64.build.json` (`--build-record`) | `scripts/build-drm-release.sh --notarize` writes it: the commit, the SHA-256 and the size of the archive. Refused: no record, the record of another archive, or a build made while a tracked file was modified or while a file Git does not track lay in a folder the build reads (`src/`, `resources/`, `native/`, `build/`: such a file can be in the archive, and the commit does not hold it) |
| The tag names that commit | `git` | When a tag `vX.Y.Z` exists it must name the commit of the build. No tag is said and kept in the journal, not refused: the versions made before the public repository have none |
| The changelogs carry the date | `CHANGELOG.md`, `CHANGELOG.fr.md` | The heading of the version is `## [X.Y.Z] - YYYY-MM-DD` in both (step 3). `Unreleased` is refused |
| No release note was forgotten | `changelog.d/` of that commit (`git ls-tree`) | `node scripts/changelog-assemble.mjs` (step 3). Refused: any file there but its README and hidden files. The working tree is not read: notes of the next version may already wait there |
| The engine suites passed on that commit | `out-engine/release-run.json` (`--engine-run`) | `pnpm test:engine:release` (step 6). Refused: no record, another commit, a suite that failed, a run that lost a check against the reference (unless every failed suite passed when run again alone, step 6), an interrupted chain |
| For `stable`: the version waited on the test channel | the journal | [The lock between the channels](#the-lock-between-the-channels) |
| For `stable`: the maintainer tried it | `dist-drm/Lucium-X.Y.Z-arm64.attestation.json` (`--attestation`) | [The lock between the channels](#the-lock-between-the-channels) |

No option lifts a condition by habit. Two ways out exist, each with a reason of 20 characters or more, said aloud by the run and written in the journal:

- `--no-engine-run "<reason>"` publishes without the record of the engine suites: for instance when they ran in the **Smoke (macOS)** workflow of the tag (name the run in the reason).
- `--security-fix "<reason>"`, below.

### The lock between the channels

A version reaches the stable channel only after the test channel:

1. **The same archive was published there.** The journal must hold a complete publication of the version on the channel `test`, with the SHA-256 of the archive being published. An archive built again is another archive.
2. **It waited.** That publication is 24 hours old or more. `--min-test-hours <n>` sets another wait, never less than one hour.
3. **It was not withdrawn from there since.** A version [withdrawn](#withdrawing-a-version) from the test channel lost its passage: only the publications of the archive made after the last withdrawal count, and the wait starts again at the first of them. A withdrawal that stopped half way (`partial`) counts as one. `--security-fix` does not lift this. A version withdrawn by mistake is published on the test channel again.
4. **The maintainer attests what was tried on it**, in a file beside the archive, `Lucium-X.Y.Z-arm64.attestation.json`. When the file is missing, the refusal prints it, ready to fill in:

   ```json
   {
     "version": "X.Y.Z",
     "archiveSha256": "<the SHA-256 of the archive>",
     "attestedBy": "<who made the checks>",
     "attestedAt": "2026-11-12T09:30:00Z",
     "checks": {
       "netflixPlays": true,
       "touchIdUnlocksTheVault": true,
       "updateFromPreviousVersion": true
     },
     "updatedFrom": "<the version the update was installed from>"
   }
   ```

   Each check must be `true`: anything else is refused, and the check is named. The attestation is the one of this version and of this very archive, it names who made the checks, and its date is after the version reached the test channel (what is tried is what the channel serves) and not in the future. `updatedFrom` is an earlier version. For a version that no earlier one can update to (a new bundle identifier), `updateFromPreviousVersion` may be `{ "notApplicable": "<why, in 20 characters or more>" }` instead of `true`; the two other checks have no such form.

**Security fixes** need no option: the publication writes in the signed feed, under `securityNotes`, the last version up to this one whose section of `CHANGELOG.md` has a « Security » heading. A copy below it is offered the version again after the third notice, in the ordinary words.

**A flaw that is being exploited**: add `--security-version <X.Y.Z>`, the first version that carries the fix (the one being published, or a lower one). The signed feed then says so, and a copy below that version is told the update is urgent, whatever the cap of the notice. It is another thing than `--security-fix`, which only waives the wait. Give it on every channel and system it concerns (`test`, then `stable`; Windows, Linux): each has its own feed. The next publications of a channel keep it, and never lower it; `--withdraw` carries it into the feed it puts back; **after `--withdraw … --to none`** no feed is left, so give the option again at the next publication. **When the version it names was withdrawn from the channel, or the channel went back below it**, the next version may be the older code under a new number: the publication stops before anything is sent until the option says what the version holds, `--security-version <X.Y.Z>` (the value given is the one written, even lower) or `--security-version none`. It asks again at each publication for as long as the feed names a withdrawn version. `--security-version none` takes the mention off, and is the way to take back a wrong value (publishing again the version the channel offers, with the same archive, is enough; give the right value in a second publication).

**A security fix that cannot wait**: `node scripts/publish-update.mjs --channel stable --security-fix "<what the fix closes>"`. It waives the wait and nothing else: the version must still have been published on the test channel, and the attestation must still be complete. The run says what was waived, and the reason is kept in the journal with the publication.

### The journal of the publications

Every publication adds one line to a journal, a file that stays **outside the repository**: `~/Library/Application Support/lucium-secrets/publish-journal.jsonl` by default, the environment variable `LUCIUM_PUBLISH_JOURNAL` or `--journal <path>` for another. Its folder is made when it does not exist. One JSON object per line:

```json
{"at":"2026-11-12T12:00:00.000Z","version":"X.Y.Z","channel":"stable","outcome":"published","holds":"everything","commit":"<40 hexadecimal digits>","archive":{"name":"Lucium-X.Y.Z-arm64.zip","sha256":"…","size":140000000},"dmg":{"name":"Lucium-X.Y.Z-arm64.dmg","sha256":"…","size":150000000},"tag":{"name":"vX.Y.Z","signatureVerified":true},"engineRun":{"endedAt":"…","reportSha256":"…"},"stable":{"testPublishedAt":"…","minTestHours":24,"attestedBy":"…","attestedAt":"…","securityFix":null}}
```

- `at`, `version`, `channel`, `commit`, and the name, SHA-256 and size of the archive and of the disk image (`dmg` is `null` when none was published).
- `tag`: the tag of the version (for Windows and Linux, [`winlinux-<version>`](#a-second-tag-for-windows-and-linux) when it exists) and whether Git verified its signature, or `null`.
- `engineRun`: the run the publication rests on, or `{"waived":"<reason>"}` with `--no-engine-run`.
- `stable`, for the stable channel: since when the archive was on the test channel, the wait that was asked, who attested and when, and the reason of `--security-fix` when it waived the wait.
- `outcome` is `published` when everything is online and checked. A publication that stopped half way adds a line `partial`, whose `holds` says what the server holds; it never counts as a passage through the test channel.

The line is written last, after the feed was read back online. If it cannot be written, the run fails and prints the line to add by hand: the lock of the stable channel reads this file. A dry run writes nothing and shows the line. A line that cannot be read stops a publication on the stable channel until the file is repaired. Keep the file: it is the only trace of what was published, when, and from which commit.

[A withdrawal](#withdrawing-a-version) adds a line of its own to the same file, with a `type` that no line of a publication has:

```json
{"at":"2026-11-21T08:00:00.000Z","type":"withdrawal","version":"X.Y.Z","channel":"stable","outcome":"withdrawn","offers":"earlier version","to":"X.Y.W"}
```

- `offers` is what the channel offers afterwards: `earlier version` (the feed went back to `to`), `unchanged` (the feed offered another version and was left as it was) or `nothing` (`--to none`). `to` is `null` in the last two cases.
- `outcome` is `withdrawn` when the files of the version answer 404 and the feed was checked; `partial` when the withdrawal stopped after it changed the server.
- It is not a publication: it names no archive and no commit, and it never counts as a passage through a channel. It does not stop a later publication on its own channel. A withdrawal from the test channel closes [the lock between the channels](#the-lock-between-the-channels) for that version until its archive is published there again.

## Publishing the update

`node scripts/publish-update.mjs` publishes an update that is already built, in one command. It does by itself what was done by hand (docs/drm.md, section 12), in the same order, and **stops at the first thing that is wrong**, saying what it is and what the server holds at that point. It never publishes the feed unless the archive was published and answers with the right bytes.

```sh
# Before: build with the three variables of the previous section, then check the notes of the version in CHANGELOG.fr.md
LUCIUM_SIGN_IDENTITY=… LUCIUM_KEYCHAIN_PROFILE=… LUCIUM_NOTARY_PROFILE=… \
  scripts/build-drm-release.sh --notarize --no-install \
    --update-feed https://lucium.app/updates/darwin-arm64/feed.json \
    --test-feed https://test.lucium.app/updates/darwin-arm64/feed.json

node scripts/publish-update.mjs --dry-run                    # every command printed, none that touches the network or the server run
node scripts/publish-update.mjs                              # dist-drm/Lucium-<version of package.json>-arm64.zip, on the channel "test"
node scripts/publish-update.mjs --channel stable --dry-run   # the same archive, for the stable channel
```

### The file of the servers

The repository knows, for each channel, its name and its https folder (they are public: every installed copy reads them): `test` is `https://test.lucium.app/updates/darwin-arm64/`, `stable` is `https://lucium.app/updates/darwin-arm64/`. **The server and the folder of each channel are not in the repository.** They are in a JSON file that stays on the maintainer's Mac:

```json
{
  "test": { "host": "user@host", "folder": "/absolute/folder/of/the/test/channel" },
  "stable": { "host": "user@host", "folder": "/absolute/folder/of/the/stable/channel" }
}
```

- `host` is the `user@host` that `ssh` and `scp` connect to; `folder` is the absolute folder of that server that the web server publishes at the https folder of the channel (the archive and `feed.json` are written there). Both are checked before they go into a command: a host that is not `user@host`, a folder that is not an absolute path of plain characters (letters, digits, `. _ - /`, no `..`), a value that is not a string, or any other key (the address is the repository's: a `baseUrl` in the file would only look as if it were used) is refused.
- **The folder may be readable by root only** (its own mode, or a folder above it, keeps the account out). The account of `host` writes it through `sudo -n`, and **reads it through `sudo -n` too**: the names it holds, the feed in place, a kept feed, the weight of an archive, the files to set aside. A read the account made itself would not fail, it would find nothing (a file test is false in a folder nobody may enter), and a channel that offers a version would read as a channel without a feed. When `sudo -n` is refused, the command stops with a status and a message (`cannot read the folder of the channel: sudo -n is refused on the server`), and the channel is not touched. A channel that has no feed yet, or no folder yet, is still read as a channel without a feed.
- **Where it is**: `~/Library/Application Support/lucium-secrets/publish-channels.json` by default; the environment variable `LUCIUM_PUBLISH_CONFIG` names another file, and `--config <path>` comes before both. The script reads that one file and nothing else in its folder, and **never writes it**: create and edit it by hand, and keep it out of every repository.
- **Nothing is guessed.** A missing file, a file that is not one JSON object, or a channel that is not in it is refused, before anything is checked or sent; the message names the file and the shape above. Only the channel being published to is looked at: `stable` may be missing while `test` is published.

What it does, in order:

1. **Checks the build** (local, also in a dry run): the archive is `Lucium-<version>-arm64.zip` for the version of `package.json`; the built app (`dist-drm/mac-arm64/Lucium.app`) has that version in its `Info.plist` and a notarization ticket stapled (`xcrun stapler validate`); the Electron fuses of the built app, read in `Electron Framework`, are those of the installed app (`/Applications/Lucium.app`, only read), cookie encryption included. Optionally `--build-log <file>`, a saved output of the build, must say `Notarized, stapled`.
2. **Reads [the conditions of a publication](#the-conditions-of-a-publication)** (local, also in a dry run): the archive holds the built app, the build record names its commit, the changelogs carry the date, the engine suites passed on that commit, and, for `stable`, the version waited on the test channel and is attested.
3. **Writes `dist-drm/feed.json`** with `scripts/make-update-feed.mjs`, given the https folder of the channel being published (not the other channel's: a build seals both addresses, the release file names only the archive of the channel it is published to), and checks that it names the archive, at that address, with its SHA-256 and its size.
   Then it **reads the feed in place** on the server (through `sudo -n`: a refusal stops the publication here, it is not a channel without a feed), before anything is sent, writes in `dist-drm/feed.json` [the versions withdrawn from the channel](#what-a-copy-on-the-withdrawn-version-is-told) (those the feed in place lists and those the journal shows as withdrawn and not published again; the journal is read here on every channel), and stops when the channel already offers this version with another archive (the archive of a version has one name: installing this one would replace the file the feed in place names, and every copy that installs the update would refuse it until the new feed is there; build under a new number, or `--withdraw` the version first), or when it offers a higher version (a publication never goes back: that is what `--withdraw` does), or when the fix its feed names needs [`--security-version`](#the-lock-between-the-channels) to be said again. A version before 1.0.0, the first these channels serve, is refused at step 1.
   Last, it **signs the feed** ([The key of the update feed](#the-key-of-the-update-feed)): the private key is read at this step and at no other, and `dist-drm/feed.json` is written again with its signature. A key that is missing, that was left in a plain file, or whose public half is not in `src/main/update-feed-keys.ts` stops the publication here, before anything is sent. A dry run signs too (it shows that the key is there and is the right one) and writes nothing.
4. **Sends** the archive and the feed to a private folder of the server (`scp`), and compares the SHA-256 computed there (`sha256sum`) with the local one. The folder is made first, by `mktemp -d /tmp/lucium-publish.XXXXXXXXXX`, mode `0700`: no other account of the server can read a copy, or put its own file under the name the next steps install, between the check and the installation. The path the server prints is used only when it is such a folder (`/tmp/lucium-publish.` and ten letters or digits, nothing else); anything else stops the publication before anything is sent. The disk image and its sum go to the same folder.
5. **Publishes the archive**: first the folder of the channel is made if it does not exist (`sudo -n install -d -o root -g root -m 755`, which is idempotent: a new channel needs no manual step), then the archive is written under a temporary name and renamed, `root:root` `0644`. It is downloaded back from its address and its SHA-256 and size are compared.
6. **Publishes the disk image and its sum**, when [`scripts/make-dmg.mjs`](#the-disk-image) left `Lucium-<version>-arm64.dmg` and its `.sha256` beside the archive: after the archive, in the same folder, written under a temporary name and renamed the same way. Before anything is sent it checks that the image has its ticket stapled, that the sum is the image's (one line, its name, its SHA-256), and that the image holds the app of the archive: `Lucium-<version>-arm64.dmg.json`, the record `make-dmg.mjs` writes with the image, must name this image and the executable the archive holds (an image left from an earlier build of the same version is refused; so is an image without its record); the copy on the server is hashed, the image is downloaded back from its address and its SHA-256 and size are compared, and the sum read back must be the local one. An image without its sum, or a sum without its image, stops everything before anything is sent. No file, or `--no-dmg`: this step is skipped.
7. **Keeps the feed in place**: the feed the folder holds is read and, when it offers another version than the one being published, copied beside itself as `feed-<its version>.json`. That kept feed is what [a withdrawal](#withdrawing-a-version) goes back to. A feed that cannot be read on the server, or that cannot be copied, stops the publication: the feed is not replaced. A channel with no feed yet has nothing to keep; running the command again for the same version keeps nothing more; a feed in place that is not a release file is kept as `feed.json.replaced`, with a warning.
8. **Publishes the feed** the same way, reads it back from its address and checks `currentRelease`, the address, the SHA-256, the size and the list of the withdrawn versions, and that what the web answers is, byte for byte, the file that was signed (a copy checks the signature on the bytes it receives). The feed does not name the image: no installed copy ever installs it.
9. Removes the private folder of the server (`rm -rf --` on its path; a failure there is only a warning, with the command to run by hand: everything is published and checked). A publication that stops after the folder was made, at any step, removes it too before it says why it stopped.
10. **Adds one line to [the journal](#the-journal-of-the-publications)**.

Options: `--withdraw <version>` and `--to <version>|none`, which publish nothing ([Withdrawing a version](#withdrawing-a-version)); `--dry-run`; `--channel test|stable` (`test` by default: a version goes to the test channel first, then, after [the lock between the channels](#the-lock-between-the-channels), the same archive to `stable`; the server and the folder of the channel come from [the file of the servers](#the-file-of-the-servers)); `--config <path>` (that file, see above); `--no-dmg` (does not publish the disk image even when it is there); `--ssh-key <path>` (default: the environment variable `LUCIUM_PUBLISH_SSH_KEY`, else `~/.ssh/id_ed25519`; passed to `ssh` and `scp` by its path, never opened by the script); `--installed-app <app>`; `--app <app>`; `--build-log <file>`; for the conditions, `--build-record <file>`, `--engine-run <file>`, `--no-engine-run "<reason>"`, `--attestation <file>`, `--min-test-hours <n>`, `--security-fix "<reason>"`, `--security-version <X.Y.Z>` and `--journal <path>`. `ssh` and `scp` run with `BatchMode=yes`: they never ask for a password, a passphrase that is not in the agent, or a host key, they fail and say so.

When it stops, the last lines say what the server holds:

- *Nothing is published*: the build, a condition, the copy or the installation of the archive failed. Fix the cause and run it again; the private folder the copies were sent to was removed when the run stopped (when it could not be, a warning above gives the command that removes it).
- *The archive is published and the feed is not*: the archive answered wrongly, or the feed was not installed. No installed copy is offered the update. Run it again.
- *The archive and the disk image are published and the feed is not*: the image or its sum did not answer right, or the feed was not installed. Run it again.
- *The feed is already published, and it does not check out*: look at the feed at its address at once. Put the right file back by running the command again; the feed it replaced is in the folder of the channel, as `feed-<its version>.json`.
- *Everything is published and checked online. Only the journal lacks its line*: add the line the run printed to the journal by hand.

The script does not refuse to replace an archive of the same name that is already published (running it again after a failure is the normal case); do not build a different archive under a version that was published. A version that must no longer be offered is withdrawn: [Withdrawing a version](#withdrawing-a-version).

## Publishing the installers of Windows and Linux

Lot 1 of the automatic updates of Windows and Linux (card 851, after the study of card 819). **Nothing is published by it yet**; the copies of Windows (lot 2) and of Linux (lot 3) read these feeds once published: it is the chain that will write them, on the maintainer's Mac, with the same script, the same key and the same journal as the Mac's.

```
node scripts/publish-update.mjs <installer> --platform win32-x64|win32-arm64|linux-x64-appimage|linux-x64-deb|linux-x64-rpm|linux-arm64-appimage|linux-arm64-deb --sha256 <sum of the CI run> [--channel test|stable] [--dry-run]
node scripts/publish-update.mjs --withdraw <version> --platform <system> [--to <version>|none] [--dry-run]
```

- **The file** is the installer that CI built on the tag (`windows.yml`, `linux.yml`; [`winlinux-<version>`](#a-second-tag-for-windows-and-linux) when it exists) and that was **copied, not rebuilt**, as for [the beta](#the-one-exception-the-unsigned-beta-of-windows-and-linux); there is no default place for it, it is named. Its **extension says what it is** (`.exe` is the NSIS installer of Windows, `.AppImage`, `.deb` and `.rpm` are Linux's) and must be one its system takes: an `.exe` for Linux, an AppImage for Windows, is refused before anything is read. Its name carries the version of `package.json` and the architecture of the system (`Lucium-Setup-<version>-x64.exe`, `Lucium-<version>-linux-x64.AppImage`, `Lucium-<version>-linux-amd64.deb`, as `electron-builder.yml` names them).
- **The sum.** `--sha256` is the SHA-256 the CI run logged. The file at hand must have exactly that sum; without the option, or with a sum that is not 64 lowercase hexadecimal digits, nothing is published.
- **The sources.** There is no build record for a CI build: **a tag is what ties the installer to the sources**: `winlinux-<version>` when it exists ([a second tag](#a-second-tag-for-windows-and-linux)), else `v<version>`. `v<version>` must exist in both cases, and the second tag must descend from it. The tag read names the commit that goes into the journal (a missing tag is refused, not noted as it is for the Mac). The changelogs and the record of the engine run of that commit are read as for the Mac (`--no-engine-run "<reason>"`). What is the Mac's alone is not asked: the notarization ticket, the fuses of the installed app, the disk image.
- **The feed** is written by `scripts/make-update-feed.mjs --target <system> --kind <kind>`, with `"platform"`, `"arch"` and `"kind"` at its head ([Which system a feed is for](#the-key-of-the-update-feed)), signed with the same key, and checked online for those three words as well as for the installer, its sum and its size. The Mac's feed is written without them, byte for byte as before (`src/main/publish-update-mac-reference.test.ts` keeps what the Mac's publication says, runs, writes and journals).
- **The folders.** Each system has its own https folder (`updates/win32-x64/`, `updates/win32-arm64/`, on `test.lucium.app` and `lucium.app`), and **Linux has one per kind of installer** (`updates/linux-x64/appimage/`, `updates/linux-x64/deb/`, `updates/linux-x64/rpm/`, `updates/linux-arm64/appimage/`, `updates/linux-arm64/deb/`: the decision of 23 November 2026, one kind per feed, so that an AppImage and a .deb never replace each other's feed). The id given to `--platform` is the system and, on Linux, the kind (`linux-x64-appimage`); its folder on the server is in the file of the servers, under `"folders"`: `{ "test": { "host": "…", "folder": "…", "folders": { "win32-x64": "/absolute/folder", "linux-x64-appimage": "/absolute/folder/appimage", "linux-x64-deb": "/absolute/folder/deb" } } }`. `"folder"` stays the Mac's. A system without its entry is refused: its folder is not guessed from the Mac's. The web server of the site must serve `.exe`, `.AppImage` and `.deb` there (the site is another repository, not read here).
- **The journal** is the Mac's, with `"platform"` and `"kind"` on the lines of these systems (a line without them is the Mac's). The lock of the stable channel, the versions listed as withdrawn and the withdrawals are read **per system**: what the test channel shows, or what was withdrawn, for one system says nothing of another.
- **The attestation** of the stable channel is its own, `Lucium-<version>-<system>.attestation.json` beside the installer (the refusal shows the file to fill in): `"platform"`, then `installsOnARealMachine` and `updateFromPreviousVersion`. Netflix and Touch ID are the Mac's.
- **The withdrawal** with `--platform` takes the installer of that version out of that system's folder (the folder is listed, and only the files named for that version and system are renamed `*.withdrawn`), goes back to the kept feed only if it names the installer of the earlier version for that system, and adds a line with `"platform"`.
- **Not done here (lots 2 to 6):** the client that installs, the fuses or the signature of the installer, the trial on a real machine; the attestation stands for it.

## Withdrawing a version

A version that breaks something serious (the profile, protected video, a security flaw of its own) is withdrawn: it stops being offered and downloaded. **Nothing makes an installed copy go back by itself**, and nothing should: the installer refuses a bundle older than the running one (`ElectronSquirrelPreventDowngrades`, electron-builder.yml), because a feed that could push an older build could push a vulnerable one. So a withdrawal has three parts, and only the first is one command.

| Who | What a withdrawal changes for them |
|---|---|
| A copy that runs a version **below** the one the feed goes back to | It is offered that earlier version, as before the bad one was published |
| A copy that runs the earlier version | "Lucium is up to date" |
| A copy that already runs the **withdrawn** version | It is told: "This version has been withdrawn", with the version to install ([below](#what-a-copy-on-the-withdrawn-version-is-told)). It still stays on the withdrawn version until its user installs another one: nothing goes back by itself |
| A copy that downloaded the withdrawn version and has not restarted | It drops it once it reads the feed again: at the next background check, at Lucium › Check for Updates…, or when it quits (5 s at most, with "Check for updates automatically" on). It removes the launchd job Squirrel set to install it at the quit and the files Squirrel prepared, says "Version X was withdrawn: it is not installed", and offers the version the feed offers (`docs/drm.md`, section 12). This path is tested on stand-ins only, not yet on a real update. A copy that quits offline, before the feed answers, or with the automatic check off still installs it |
| Someone who downloads from the site | The disk image of the withdrawn version answers 404; the download pages must be pointed to another version (below) |

### 1. Stop offering it: `--withdraw`

```sh
node scripts/publish-update.mjs --withdraw 1.0.2 --channel stable --dry-run   # reads the server, changes nothing, prints what it would run
node scripts/publish-update.mjs --withdraw 1.0.2 --channel stable
node scripts/publish-update.mjs --withdraw 1.0.2                              # the test channel too, if the version is still there
```

It publishes nothing, and uses the same [file of the servers](#the-file-of-the-servers) and the same key as a publication. **It is not a publication**: none of [the conditions of a publication](#the-conditions-of-a-publication) is read, on any channel (no build record, no engine run, no wait on the test channel, no attestation), and the options that name them are refused beside `--withdraw`. A version that must go is not held back. In order, stopping at the first thing that is wrong and saying what the channel offers then:

1. **Reads the channel**: the names of its folder and the feed in place (through `sudo -n`, like every read of that folder). (A dry run does this too: unlike a dry run of a publication, it connects to the server, because there is nothing to check locally. It changes nothing there.)
2. **Puts the feed of an earlier version back**, when the feed offers the withdrawn version. The earlier version is `--to <version>`, else the highest one whose feed the folder keeps (`feed-<version>.json`, kept by each publication: step 7 of [Publishing the update](#publishing-the-update)) below the withdrawn one. Before anything is written it checks that this kept feed is a release file of that version, names the archive of that version in this channel, and that the archive is still on the server with the SHA-256 and the size the feed says. The feed in place is copied aside (`feed-<withdrawn>.json.withdrawn`), the kept feed is written the way a publication writes a feed (a temporary name, then renamed), and it is read back from the web, with a request to its archive, which must answer.
   The feed that is written is the kept one with the withdrawn version added to its list of withdrawn versions (`withdrawn`, see [below](#what-a-copy-on-the-withdrawn-version-is-told)), with the versions the feed in place and the kept feed listed already; when the feed in place names the fix of an exploited flaw (`security`, [above](#the-lock-between-the-channels)), it is carried too, the higher of the two. The list is read back from the web with the rest of the feed, and must be the one that was written.
   Either way the feed that is written is **signed again** here, and its source (the kept feed, or the one in place) must be a feed that was signed here: a kept feed without a valid signature (kept before the feeds were signed, or changed on the server) is not gone back to, and the withdrawal stops and says so. Name another version with `--to`, publish a higher version, or take the feed away with `--to none`, which signs nothing.
   A feed that offers **another** version keeps offering it: only the withdrawn version is added to its list, the same way (written under a temporary name, renamed, read back), and nothing else of it changes. A feed that lists the version already is left as it is. That is the case after a fix was published over the bad version, and it is why the command can be run again after a failure.
3. **Sets the files of the withdrawn version aside**: the archive, the disk image, its sum and the kept feed of that version are renamed `*.withdrawn`, in the same folder. The site serves from that folder only names that end with `.zip`, `.dmg`, `.sha256` or `.json`, so they answer 404, which the command checks. Nothing is deleted: remove the `*.withdrawn` files by hand once they are of no use. This step never runs while the feed still names the withdrawn archive.
4. **Adds one line to [the journal](#the-journal-of-the-publications)**, of the type `withdrawal` (`--journal <path>` or `LUCIUM_PUBLISH_JOURNAL` for another file, as for a publication). A dry run writes nothing; a withdrawal that stopped before it changed the server writes nothing; one that stopped after adds a line `partial`. If the line cannot be written once everything is withdrawn, the run fails, says that only the journal lacks its line, and prints it.

What it refuses, leaving everything as it was: a version that is not three numbers; `--to` a version that is not **below** the withdrawn one, or that is before 1.0.0 (the earlier versions are another application, with another identifier: no feed of these channels may name one); a kept feed that is missing, is not the feed of its version, or names an archive that is gone or changed; a feed in place that is not a release file.

**When there is no earlier version** (the first one of a channel is the bad one), there is nothing to go back to and the command says so. `--to none` then takes the feed away: nothing is offered, the background check stays silent, and Check for Updates… says that the check failed (the feed answers 404) until a version is published. It is never the default. A channel without a feed has no list either: the copies on the withdrawn version are told nothing until the next publication, which takes the list from the journal.

A withdrawn version is never gone back to: its kept feed is renamed with its other files, so the next withdrawal skips it. Run `--withdraw` for a bad version **even when a fix was already published over it**, for that reason and for its disk image.

### What a copy on the withdrawn version is told

The feed lists the versions withdrawn from its channel, in a key of Lucium's own that Squirrel.Mac ignores:

```json
{ "currentRelease": "1.0.1", "page": "…", "en": { … }, "releases": [ … ], "withdrawn": ["1.0.2"] }
```

It travels in the feed a copy reads anyway (the daily look, when "Check for updates automatically" is on, and Check for Updates…): **no other request is made**, and a copy with the automatic look off learns it only when its user checks. It is under the same checks as the rest of the feed, no more: read over https from the address built into the application, bounded in size, written by the same command with the same key, and read back from the web after each change. The feed is signed from 1.0 on (a copy believes it only when a key built into it signed it, [above](#steps-for-a-release)), and the archive it names is protected by its hash and the code signature. A list could at worst make a copy say "withdrawn" and open the download page the same feed names.

| Who writes the list | When |
|---|---|
| `--withdraw` | Adds the withdrawn version to the feed that stays (the one it goes back to, or the one in place when it offers another version) |
| A publication | Carries the list of the feed in place into the new feed, with the versions [the journal](#the-journal-of-the-publications) shows as withdrawn from this channel and not published there again since (what a channel left without a feed could not carry). Never the version being published: publishing a version again is what takes it out of the list |

A copy reads the list only when it is an array of versions of digits and dots; a list that holds anything else is not believed at all. When the running version is in it and the feed offers another version:

- the notice of the daily look says "This version has been withdrawn. Install Lucium X.Y.Z.", under the rules of every notice of an update (at most once a day, three times, never in a private window or during a share);
- Check for Updates… says "This version has been withdrawn" and names the version to install;
- when that version is **above** the running one, "Install" downloads it as any update. When it is **below** (the feed went back), the button opens the download page: Squirrel.Mac installs no older bundle, so the way back is the disk image, by hand ([below](#what-a-user-can-do-meanwhile-and-what-happens-to-their-data)).

Only the versions that read the list say so: a copy of a version published before the list existed still reads "up to date". Never edit the list by hand on the server: a publication or a withdrawal writes it, and the journal is what the next publication adds to it.

### 2. The download pages of the site

The feed does not name the disk image, and the pages of the site that offer it (`/telecharger/`, `/en/download/`) name its file, size and sum by hand. After step 1 their link answers 404. In the repository of the site: point both pages (and the constant of their test) to the version the feed went back to, whose image and sum are still in the folder, and deploy. Do it at once: until then a visitor cannot download anything.

The Homebrew cask names the image too, and answers 404 the same way: in the tap, `git revert` the commit of the withdrawn version and push, so that the cask names the version the feed went back to ([homebrew.md](homebrew.md#at-each-stable-release)).

### 3. The copies that already run it: a higher version

The copies that run the withdrawn version say so and name the version to install, but they change nothing by themselves. Publish a higher version as soon as it can be built: the fix, or, when the fix is not ready, **the code of the previous version under a new number** (check out the tag of the previous version on a branch, raise the version in `package.json`, add its section to the changelogs, build, publish on the test channel, try it, then on stable). It goes through the whole of [Steps for a release](#steps-for-a-release): a build made in a hurry is how a second bad version is published. Until it is out, the copies that run the withdrawn version stay on it.

If the channel's feed names the fix of an exploited flaw ([`--security-version`](#the-lock-between-the-channels)) and the version that carried it is the withdrawn one, this publication stops until the option is given: `--security-version none` for the code of the previous version, the new number when it holds the fix.

If the withdrawn version writes something the previous code does not read, that build is "an older version started over the state of a newer one": see below. The number is higher, but the code is older.

### What a user can do meanwhile, and what happens to their data

Someone who cannot wait installs the previous version by hand: its disk image is still at `https://lucium.app/updates/darwin-arm64/Lucium-<version>-arm64.dmg`; quit Lucium, drag the application to Applications, replace. The data folder (`~/Library/Application Support/Lucium`) is not touched by that.

What the application does when a version is started over data another version wrote (`src/main/store.ts`, `keepStateOfOtherVersion`; the state file says which version wrote it):

- **Before it writes anything**, it copies `state.json` (spaces, tabs, folders, settings) to `state.json.version-change-<date>-from-<the version that wrote it>`, beside it. The three most recent such copies are kept. This holds for an update as for a way back.
- **On the way back** (the running version is the older one), it tells the user so at launch, with the place of the copy. An older version reads the file, keeps the settings it does not know, but does not keep what it does not know inside a tab, a space or a folder: the copy is where that survives. If the copy cannot be made (a full disk), the older version writes nothing over the file for that run and says so. While such a copy is kept, the older version deletes nothing that the state no longer names (backgrounds, the storage of containers and of removed profiles).
- **Back on the newer version**, it offers that copy once: Help › Restore Data… with the file named in the message puts it back (after a copy of the current state).
- A state file of a newer **format** (not only a newer version) is not read at all: it is set aside whole (`state.json.future-<time>`), the older version starts with new data and says where the file is; the newer version restores it with Help › Restore Data….

The other files of the profile (history, quick notes, the password vault, the copies of the session) keep their own rules and were not changed for this.

### Rehearse it

This procedure is only worth what its last rehearsal was. Rehearse it on the **test** channel, with two versions that are really published there:

1. `node scripts/publish-update.mjs --withdraw <the higher one> --dry-run`: the kept feed of the lower version is found and checked, the three commands that change the server are printed and not run.
2. The same without `--dry-run`, then on a Mac that runs the lower version with "Receive test versions" on: Check for Updates… says "up to date". On a copy of the higher version: "up to date" too, and nothing is downloaded.
3. Publish the higher version again (`node scripts/publish-update.mjs`): the archive, the image and the feed come back under their names, and the copy of the lower version is offered it. Remove the `*.withdrawn` files of the folder by hand. Its wait before the stable channel starts again from this publication.
4. Once, with a throwaway profile: start the higher version, then the lower one over the same data folder, and read the message and the copy; then the higher one again, and restore the copy it offers.

## The Intel Mac (x64): what is prepared, what is not

Prepared in the repository (card 1210, public proposal #345), with **no x64 version built or published**: the feed id `darwin-x64` (folder `updates/darwin-x64/`, `"folders"."darwin-x64"` in the file of the servers, never guessed from the Mac's); the feed of an Intel Mac carries `"platform": "darwin"`, `"arch": "x64"`, `"kind": "zip"` and is written by `node scripts/make-update-feed.mjs <archive> <folder> --target darwin-x64`; an Intel copy refuses a feed without keys or one made for arm64, and only an Apple silicon copy still reads a feed without keys; the cask takes `intelSha256` and writes `arch arm: "arm64", intel: "x64"`. Card 1211 finished the scripts, still with nothing built or published: `scripts/build-drm-release.sh --arch x64 --notarize` (never installed; Intel feed addresses required), `scripts/package-drm.mjs --arch x64` (the castLabs build of the Intel Electron in `ecs-<version>-x64`, `node scripts/electron-upgrade.mjs <version> --arch=x64 --steps=ecs` fetches it with its recorded sum), `scripts/make-dmg.mjs --arch x64`, `scripts/build-record.mjs write … --arch x64`, and `node scripts/publish-update.mjs --platform darwin-x64 [--withdraw]`, which is the flow of the Mac with the processor in every name, its own folder (`"folders"."darwin-x64"`), its own lane in the journal and its own attestation (the checks of the Mac: Netflix, Touch ID); an archive named for the other processor is refused. `pnpm verify:app <app> --arch x64` reads the processor of every binary with `lipo` (it refuses a universal binary); its launch check would run the app under Rosetta, so ask first. The x64 build, its notarization and its publication stay on a « go X.Y.Z » of the maintainer; the Intel build stays a beta, not tried on a real Intel Mac.

## The key of the update feed

The server that holds `feed.json` is not the party an installed copy believes. A copy believes a feed when one of the public keys compiled into it signed that feed. Without that, whoever can write on the server, or answer in its place, could offer a "version", name a download page of their own, or tell every copy that its version was withdrawn.

**What the signature covers, and what it does not.** It covers everything Lucium itself reads and shows: the version offered, its notes, its size, the download page, and the list of withdrawn versions. A feed without a valid signature is refused whole: nothing is offered, no version is said withdrawn, Check for Updates… says "The update feed has no valid signature: no update is offered.", the background check shows nothing, and one line goes to the error log (Settings › About and updates › More settings › Lucium status) with the address and the reason. It does **not** cover the second reading of the feed that Squirrel.Mac makes by itself when the user clicks "Install": that reading is protected as before, by the Developer ID signature of the archive (same identifier, same team), by the size and the SHA-256, and by the refusal of an older version. Nor does it, alone, stop someone from serving again an older feed that was signed in its day: such a feed offers a version that is not above the running one, so nothing is installed from it, but it does not carry the versions withdrawn since. That is what [the date of a feed](#the-date-of-a-feed-and-the-replay-of-an-older-one) is for.

**Where the signature is.** In the file itself, as its last key, so that the feed and its signature are replaced in one rename and Squirrel.Mac still reads one JSON object:

```
{
  "currentRelease": "1.0.1",
  …
  "signatures": ["<88 characters of base64>"]
}
```

It is defined on bytes, not on what a JSON reader makes of them (`src/main/update-feed-signature.ts`): a signed feed ends with `,\n  "signatures": ["…"(, "…")*]\n}\n`, one to four signatures; what was signed is everything before that, followed by `\n}\n`, which is the feed as it was before it was signed. Each signature is the Ed25519 signature (`node:crypto`, no dependency) of exactly those bytes. A copy checks the signatures, then reads **only** the signed bytes.

**Which system a feed is for.** One key signs the feeds of every system, so a signed feed of one system served at the address of another is a valid feed. What keeps a copy from taking it is written in the signed bytes: `"platform"` (`darwin`, `win32`, `linux`), `"arch"` (`arm64`, `x64`) and `"kind"` (the installer the feed names: `zip` for macOS, `nsis` for Windows, `appimage`, `deb` or `rpm` for Linux), as in `{ "currentRelease": "1.2.0", "platform": "win32", "arch": "x64", "kind": "nsis", … }`. A copy refuses a feed that is for another system, that gives part of the three, that names an installer its system does not take, or that gives none of them while the copy is not a Mac; the feeds of macOS written before these keys existed carry none of them and are read as before, by a Mac only. A feed for Windows or Linux must also give the `sha256` (64 lowercase hexadecimal digits) and the `size` of its installer, read by the copy; on every system a `sha256` of another shape makes the feed unreadable. The folders are `updates/darwin-arm64/`, `updates/win32-x64/`, `updates/win32-arm64/`, `updates/linux-x64/` and `updates/linux-arm64/`, on `lucium.app` (stable) and `test.lucium.app` (test). The Windows and Linux builds of CI carry the addresses of their own folder (`MAIN_VITE_UPDATE_FEED`, `MAIN_VITE_UPDATE_FEED_TEST`, given by the Build step of `windows.yml` and `linux.yml`, never by a `.env` file), and the client of Windows (lot 2) and of Linux (lot 3) reads them: a Linux copy adds the folder of its own packaging to the address of its system (`…/linux-x64/feed.json` becomes `…/linux-x64/appimage/feed.json` or `…/deb/feed.json`; `src/shared/linux-install.ts`), and takes only a feed of that kind. The publication that writes these feeds exists on the maintainer's Mac only ([Publishing the installers of Windows and Linux](#publishing-the-installers-of-windows-and-linux); `src/shared/update-target.ts` holds the format; cards 850 and 851, lots 0 and 1 of the automatic updates of Windows and Linux). Nothing of it has been published yet.

### The date of a feed, and the replay of an older one

A signed feed stays valid for ever, so someone who controls the network or the server can serve an old one again. A copy keeps, for each address of feed (the stable and the test channel have their own), the latest `pub_date` it accepted (the `pub_date` of the release `currentRelease` names, inside the signed bytes), and **refuses a feed whose date is before it**: the check says "The update feed is older than the last one read: it is refused, so no update is offered.", the background look shows nothing, the look before a quit believes none of its `withdrawn` list, and one line goes to the error log with the address and the two dates. The same date, or a later one, is accepted. What it holds and what it does not:

- **The clock of the machine refuses nothing.** Only the dates of the signed feeds are compared, so a clock that is fast or slow neither refuses a good feed nor lets an old one in. The first feed a copy reads is accepted whatever it says.
- **The memory is a small file of the data folder** (`update-feed-seen.json`: the address without its query, and a date), written by the main process alone, outside the profile's state, never given to a page and never sent anywhere; reading and writing it asks nothing of the network. A copy whose file is lost or damaged (said in the log) reads the next feed as its first: that is the limit of the rule, shared with a reinstallation.
- **A withdrawal is dated when it is run.** `--withdraw` writes a feed (the one of the earlier version put back, or the feed in place with one more withdrawn version) and sets the `pub_date` of the release that feed names to the time of the run: otherwise it would carry the date of its own first publication, before the feed the copies read last, and every copy would refuse the very feed that tells it a version was withdrawn. A lower version under a later date is accepted (the version is not compared); `withdrawn` tells the copies that run the withdrawn one.
- **A date in the future would hold back every later feed** on the copies that read it (a copy compares dates of feeds only: its clock refuses nothing). So the publication stops before anything is sent when the feed it wrote is dated **after the clock of the machine** by more than a minute (a wrong `--date`, a clock that is ahead): "the feed to write is dated …, after the clock of this machine". The publication and `--withdraw` also stop, before anything is changed, when the feed they would write is dated **before the feed in place** (a clock that is behind, an old `--date`): "the feed to write is dated …, before the feed in place (…)". A feed already published with a date in the future is replaced once the machine's time has passed it, or with a `--date` later than it.
- **A feed says until when it is recent.** For the copy that has no memory yet (new, or reinstalled), the publication writes `expires` in the signed bytes, 90 days after `pub_date` (`FEED_VALIDITY_DAYS`; a withdrawal counts them again from its run). Past it, the feed is still read and offered as before, and the person is warned. With nothing to offer, the box of Check for Updates… says it cannot confirm that Lucium is up to date, and the background look says so once a run, both with a button to the Releases page of GitHub, which the update server does not write. With an offer or a withdrawal, the offer comes first and the sentence goes with it, with no button of its own. It is the one place a copy reads its clock, and it only warns. A feed published before the key carries none and never warns. So a channel that publishes nothing for 90 days shows the warning to its copies: publishing a version, or a `--withdraw` that changes the feed, dates it again (a `--withdraw` of a version already listed as withdrawn, and not offered, leaves the feed and its date as they are).
- A macOS file written before the keys of the system existed and without a usable `pub_date` is read as it always was (nothing remembered, nothing refused); a feed that names its system (Windows, Linux) must give one, or it is not readable. A feed in the shape of a GitHub answer carries no date and is not judged.

**Where the keys are.**

| | Where | Who reads it |
|---|---|---|
| The public key(s) | `src/main/update-feed-keys.ts`, in the repository; compiled into `app.asar`, which the integrity fuse and the Developer ID signature seal on macOS; no signature seals the Windows and Linux builds | Every copy. Not a secret |
| The private key | The login keychain of the Mac that publishes (service `lucium-update-feed-key`, account `feed-key`), never a plain file | `scripts/publish-update.mjs` only, at the moment it signs. Never printed, never read by a coding assistant |

The keychain encrypts the key at rest, so a copy of the files or a backup of the disk does not give it away. A program that runs as the maintainer while the keychain is unlocked can still ask `security` for it: that is the price of a publication with no passphrase to type. The publication **refuses to sign while a private key is left in a plain file** of `~/Library/Application Support/lucium-secrets/` (or of the folder `LUCIUM_FEED_KEY_DIR` names).

**A key made as a file** (every key made before 24 December 2026): `node scripts/feed-key.mjs --import` keeps it in the keychain and prints its public key. Check that this is the public key of the list, check your offline backup, then delete the file.

While `src/main/update-feed-keys.ts` holds no key, `scripts/build-drm-release.sh` stops before the build when it is given `--update-feed` or `--notarize`, `pnpm verify:app` fails its check "update feed keys", and `scripts/publish-update.mjs` refuses to sign. After the build, the script and `pnpm verify:app` both look for each key in `app.asar`.

### Making the key (once)

1. On the Mac that publishes: `node scripts/feed-key.mjs`. It makes the pair, keeps the private key in the login keychain, writes no file, and prints the public key only. It never replaces a key that is there.
2. Put the public key it prints in the list `UPDATE_FEED_PUBLIC_KEYS` of `src/main/update-feed-keys.ts`, and commit. `node scripts/feed-key.mjs --check` checks the list (it reads no private key); `node scripts/feed-key.mjs --show` prints again the public key of each private key of the keychain.
3. Back the private key up (below) **before** the first publication.

### Backing it up

A lost private key cannot be made again, and every installed copy then refuses every feed: people would have to download a build with a new key by hand. So keep one copy away from this Mac: on an encrypted disk kept offline, or printed and locked away. Not in the repository, not in a cloud folder, not in a message, not in a password manager that syncs through a server you do not control. With the encrypted disk mounted:

```sh
(
  set -eu
  set -o pipefail
  umask 077
  out="/Volumes/<encrypted disk>/feed-key.pem"
  security find-generic-password -s lucium-update-feed-key -a feed-key -w | base64 -D > "$out.new"
  test -s "$out.new"
  mv "$out.new" "$out"
)
```

To bring it back, copy the file into the folder of the keys, run `node scripts/feed-key.mjs --import`, then delete the copy. After a change of key, back up the new one and destroy the copies of the one that is gone.

### Changing the key

Planned, with no hurry (a new Mac is not a reason: bring the key back from its backup). A copy carries one key, or two during the change; a feed carries one signature for each private key of the keychain (`feed-key`, `feed-key-next`, `feed-key-previous`), and a copy takes it when one of them is by a key it carries.

1. `node scripts/feed-key.mjs --next` makes `feed-key-next` and prints its public key. Back it up.
2. Add that public key **after** the current one in `UPDATE_FEED_PUBLIC_KEYS` (two keys), commit, build and publish a version, say N. Its feed is signed with both keys. Every copy from N on carries both.
3. At a later version, once N has had the time to reach the copies, the next key becomes the current one. The keys pass through files that are deleted at once. The block stops at the first command that fails: it deletes nothing from the keychain while an earlier `feed-key-previous` is still there (do step 4 of the last change first), and no file before the import went through.

   ```sh
   (
     set -eu
     set -o pipefail
     dir="${LUCIUM_FEED_KEY_DIR:-$HOME/Library/Application Support/lucium-secrets}"
     umask 077
     mkdir -p "$dir"
     for name in feed-key feed-key-next feed-key-previous; do
       if [ -e "$dir/$name.pem" ] || [ -L "$dir/$name.pem" ]; then echo "Stopped: $dir/$name.pem is there already"; exit 1; fi
     done
     if security find-generic-password -s lucium-update-feed-key -a feed-key-previous > /dev/null 2>&1; then echo "Stopped: the keychain still holds feed-key-previous"; exit 1; fi
     security find-generic-password -s lucium-update-feed-key -a feed-key -w | base64 -D > "$dir/feed-key-previous.pem"
     security find-generic-password -s lucium-update-feed-key -a feed-key-next -w | base64 -D > "$dir/feed-key.pem"
     test -s "$dir/feed-key-previous.pem"
     test -s "$dir/feed-key.pem"
     security delete-generic-password -s lucium-update-feed-key -a feed-key > /dev/null
     security delete-generic-password -s lucium-update-feed-key -a feed-key-next > /dev/null
     node scripts/feed-key.mjs --import
     rm "$dir/feed-key.pem" "$dir/feed-key-previous.pem"
   )
   ```

   If it stops after writing the files, **do not delete them**: they may be the only copy. When the keychain no longer holds `feed-key`, run `node scripts/feed-key.mjs --import` again, then delete them; when it still holds `feed-key` and `feed-key-next`, delete the files and run the block again. Then remove the old public key from the list (one key again), commit, build and publish. The feeds are now signed with the new key and with the previous one, so the copies older than N, which only carry the old key, still take them and update.
4. When the copies older than N are no longer to be served (a few months), `security delete-generic-password -s lucium-update-feed-key -a feed-key-previous` and destroy its backups. From then on a copy older than N believes no feed: it must be updated by hand.

Never remove a public key from the list while the feeds are signed by its private key alone: every copy built after that would refuse them. The publication checks this before it sends anything.

### If the private key is lost

Nothing can be signed, and no installed copy believes a feed any more. Make a new key (`node scripts/feed-key.mjs`, after `security delete-generic-password -s lucium-update-feed-key -a feed-key` if an unusable one is there), put its public key in the list in place of the old one, build, publish, and say on the download page that the copies installed before must be replaced by hand. This is the one case where an update cannot reach the installed copies: it is why the backup exists.

### If the private key may have leaked

Alone, the key gives nothing: a signed feed must still reach a copy, from the address sealed into it, over https. With the server as well (or its place on the network), its holder can make the copies believe a feed: offer a version, name a download page of their own, say that a version was withdrawn. They still cannot make "Install" install anything that the team did not sign.

1. **Stop publishing**, and check the server as in [If a signing key or a session is compromised](#if-a-signing-key-or-a-session-is-compromised) (step 2): the feed of each channel must be the one that was published.
2. Move the leaked key to the name `feed-key-previous`, then make a new `feed-key`. An earlier `feed-key-previous` must be gone first (step 4 of [Changing the key](#changing-the-key)): the block stops otherwise. Back the new key up.

   ```sh
   (
     set -eu
     set -o pipefail
     dir="${LUCIUM_FEED_KEY_DIR:-$HOME/Library/Application Support/lucium-secrets}"
     umask 077
     mkdir -p "$dir"
     for name in feed-key feed-key-previous; do
       if [ -e "$dir/$name.pem" ] || [ -L "$dir/$name.pem" ]; then echo "Stopped: $dir/$name.pem is there already"; exit 1; fi
     done
     if security find-generic-password -s lucium-update-feed-key -a feed-key-previous > /dev/null 2>&1; then echo "Stopped: the keychain still holds feed-key-previous"; exit 1; fi
     security find-generic-password -s lucium-update-feed-key -a feed-key -w | base64 -D > "$dir/feed-key-previous.pem"
     test -s "$dir/feed-key-previous.pem"
     security delete-generic-password -s lucium-update-feed-key -a feed-key > /dev/null
     node scripts/feed-key.mjs --import
     rm "$dir/feed-key-previous.pem"
     node scripts/feed-key.mjs
   )
   ```
3. Put the new public key in `UPDATE_FEED_PUBLIC_KEYS` **in place of** the leaked one, commit, build and publish a version higher than every published one. Its feed is signed with the new key and with the leaked one: the copies already installed only carry the leaked one, and this is the only way an update reaches them. The new build no longer believes the leaked key.
4. Keep `feed-key-previous` only for as long as the installed copies need to move to that version; it gives its thief nothing they do not have. Then delete it and its backups.
5. **Tell people**: a copy that stays on a version built before the change still believes the leaked key. The advisory names the first version that does not.

## The build Mac and the dependencies

**No token of the npm registry on the build Mac.** Lucium publishes nothing to npm (`"private": true` in `package.json`). A token in `~/.npmrc` (a line `//registry.npmjs.org/:_authToken=…`) can be read by the install script of every package `pnpm-workspace.yaml` allows to run one (`electron`), by every development tool run from the repository, and by a compromised release of any of them, which could then publish to npm under the maintainer's name. Check without printing the value: `grep -c '_authToken' ~/.npmrc` must print `0` (or say there is no such file). If a token is there and nothing uses it any more, revoke it on npmjs.com (Access Tokens) and remove the line. If another project publishes with it, replace it with a granular token limited to that package, with two-factor authentication for publishing, kept in a password manager and given only to the command that publishes, never left in `~/.npmrc`.

**The advisories and deprecations the build tools carry.** On 8 December 2026, `pnpm audit --prod` (what the application ships) reports no known vulnerability. `pnpm audit` reports 23 advisories (21 high, 2 moderate), all in tools brought by `electron-builder` 26.18.0, which are development dependencies:

- `tar` 7.5.24: 22 of them (21 high, 1 moderate), through `app-builder-lib` and `node-gyp`. Kept on purpose: the reason, and the releases to wait for, are written in `pnpm-workspace.yaml`.
- `glob` 7.2.3: 1 moderate (GHSA-c6wh-w8c3-cv3g), through `@electron/asar` and `electron-winstaller`.

The low advisory of `minimatch` (GHSA-3924-r96c-gp9w) no longer shows: the lockfile has 11.0.10.

The lockfile marks four packages as deprecated: `glob` 7.2.3, `inflight` 1.0.6, `rimraf` 2.6.3 and `boolean` 3.2.0.

On 16 December 2026 (before 1.1.22), `pnpm audit --prod` still reports no known vulnerability. `pnpm audit` reports 3 moderate advisories, all GHSA-rfgr-cjwv-66j6 on `semver` (a slow regular expression when it parses a range), and counts 23 more as ignored (21 high, 2 moderate). The three come from development dependencies only (`electron-builder` and `electron-vite`), so nothing of them is in the application.

On 25 December 2026 (in 1.1.29), `pnpm audit` and `pnpm audit --prod` report no known vulnerability. `tar` and `semver` are raised by `overrides` in `pnpm-workspace.yaml` (with `node-gyp`, which `tar` 8 needs), and the only advisory still ignored is the one on `glob` 7.2.3. No full packaging by `electron-builder` had been run with these versions when this was written.

Run `pnpm audit` and `pnpm audit --prod` again before a release, and write here what changed.

## If a signing key or a session is compromised

Everything that makes a build Lucium's is on one Mac: the Developer ID certificate and its private key, the keychain profile of Apple's notary service, the session of the EVS account, the SSH key that publishes to the server, the key that signs the update feed, and the key that signs the tags. This is what to do when one of them may have leaked (a stolen or lost Mac, a backup that got out, malware on that Mac). **It is written down and has never been rehearsed**: read it once before the day it is needed, and correct it after the first time it is used.

Squirrel.Mac installs any build signed by the same team (`src/main/shell/update-source.ts`). Someone who holds the Developer ID key cannot push an update by that alone, because a build only reads the feeds sealed into it; someone who holds the key **and** can write to the server can. So the first two things to protect are the certificate and the server.

1. **Stop publishing.** No build, no `scripts/publish-update.mjs`, until the steps below are done.
2. **The server.** Remove the publishing key from the server's `authorized_keys` and make a new one. Then compare what the server serves with what was published: `feed.json` of each channel, and the SHA-256 of every archive and disk image against the journal of the publications ([The journal of the publications](#the-journal-of-the-publications)) and the sums in the annotations of the tags. A file that differs is a file someone else put there: [withdraw the version](#withdrawing-a-version) and keep a copy of the file for the report.
3. **The Developer ID certificate.** Ask Apple to revoke it: from the developer account (Certificates, Identifiers & Profiles) when the account allows it for this kind of certificate, else by writing to Apple (product-security@apple.com). Check Apple's current page before acting, the rule has changed over the years. Know what revoking does: macOS may then refuse to open the builds signed with that certificate, the genuine ones included. Publish the next build first whenever the leak leaves the time for it.
4. **A new certificate, same team.** Make a new Developer ID Application certificate in the same developer account and set `LUCIUM_SIGN_IDENTITY` to it. The team identifier does not change, so the copies already installed accept the next update. If the developer account itself is lost and a new team must sign, they do not: the update fails for everyone, and people must download the new build by hand from lucium.app. Say so on the download page and in the notes.
5. **The notary credentials.** Revoke the app-specific password (account.apple.com) or the App Store Connect key that the keychain profile holds, make a new one, and store it again with `xcrun notarytool store-credentials <name>` ([docs/drm.md](../drm.md), section 8). Read the history of the notary service (`xcrun notarytool history`) for submissions that are not yours.
6. **The EVS session.** Change the password of the EVS account and sign in again (`evs-account`, [docs/drm.md](../drm.md), section 3). A leaked session lets someone get a build of their own signed for Widevine; it does not let them sign as Lucium.
7. **The key of the update feed.** A stolen Mac or a backup that got out takes the key of the feed with it: follow [If the private key may have leaked](#if-the-private-key-may-have-leaked).
8. **The key of the tags.** Revoke the key that signs the tags and publish the new one where the old one was published. The sums of a release are trusted because the tag that carries them is signed.
9. **Publish a version signed with the new certificate**, higher than every version published so far, by the usual steps, and withdraw every version built or published while the key was exposed.
10. **Tell people.** A security advisory on the repository and a line on the site: what leaked, since when, which versions are safe, what to do (update, or download again). Without an account of what happened, a revoked certificate looks like a broken application.

## The commands by hand

A feed written and sent by hand carries no signature, and no copy from 1.0 on believes it: the signature is made by `scripts/publish-update.mjs` alone. The commands below are what the script runs; they are kept for reading what it does, and for the archive and the disk image.

The commands by hand, if the script cannot be used, are those of docs/drm.md, section 12: `scripts/make-update-feed.mjs`, `mktemp -d /tmp/lucium-publish.XXXXXXXXXX` on the server, `scp` into that folder, `sha256sum` there, `install` under a temporary name then `mv` for the archive and then for the feed (`sudo -n`, `root:root` `0644`), a check of both from the web, and the folder removed (`rm -rf --` on its path).
