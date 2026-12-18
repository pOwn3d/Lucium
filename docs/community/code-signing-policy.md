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
- It is released under GPL-3.0-or-later ([LICENSE](../../LICENSE)), the logo and the icons included; the name and the logo are reserved as marks ([TRADEMARKS.md](../../TRADEMARKS.md)). The Windows package carries none of the videos generated by artificial intelligence ([NOTICE-MEDIA.md](../../NOTICE-MEDIA.md)). The components of other authors keep their own licenses ([NOTICE](../../NOTICE)).
- Each signed file carries the product name `Lucium` and the version of the release.
- The project helps the Foundation to look into a report of a violation of its terms.
- The Foundation may pause or end the subscription without prior notice, and revoke the certificate immediately or retroactively. A published installer can then lose its signature: the project replaces it.

## Reporting a problem with a signed file

Write to contact@lucium.app ([SECURITY.md](../../SECURITY.md)), or to the Foundation at support@signpath.io, with a concise report and the proof. A signed file that breaks this policy is withdrawn and its version is replaced.
