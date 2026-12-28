# Name and logo of Lucium

[Version française](TRADEMARKS.fr.md)

The code of Lucium, the drawing of its logo and the icons made from it are free software under the GPL-3.0-or-later: you may copy them, change them and hand out your own version ([LICENSE](LICENSE)). The license is about copyright. It does not cover the name or the logo as marks, the signs that say who made a build, and it does not give the right to present another build as Lucium. This page says what is reserved, which files draw the logo, what a modified version has to change, and what stays allowed.

It is a policy of the project, written by its maintainer, not a legal opinion. It restricts nothing of what the GPL grants on the files under it.

## What is reserved

- **The name "Lucium"**, alone or in a product name ("Lucium DRM", "Lucium Browser").
- **The logo**, "the spaces in a fan": five rounded tabs opening from a point of light, in its eight color versions, and the icons, favicons and pictures made from it.

Both are used by [ConsilioWeb](https://consilioweb.fr), which maintains the project, to say one thing: *this build was made and published by the maintainer of Lucium.* Only the official builds carry them: the ones the maintainer builds and publishes, on [lucium.app](https://lucium.app).

You may not use the name or the logo, or something close enough to be confused with them, as the name or the icon of a build that is not an official one.

No trademark is registered for the name or the logo today. They are reserved by this policy and by the law that protects a sign people know a product by. The copyright of the drawing is not what reserves the logo: its files are under the GPL.

## The logo files are under the GPL, the mark is not

The drawing of the logo and the icons made from it are under the same license as the code. **Copyright © 2026 ConsilioWeb, GPL-3.0-or-later**, for these files of the repository:

| Files | What they are |
|---|---|
| `scripts/logo/fan-logo.ts` | The drawing itself: the shapes, their proportions and the eight sets of colors |
| `build/icon.icns` | The icon of the application, rendered from the drawing |
| `build/icon.ico` | The icon of the Windows application and installer, made from the same icon |
| `resources/app-icons/*.png` | The eight icons offered in the Settings, rendered from the drawing |
| `ios/Lucium/Assets.xcassets/AppIcon.appiconset/*.png` | The icon of the iPhone and iPad application, rendered from the drawing |

The rest of `scripts/logo/` (the script that renders the icons, the test that checks them) is under the same license, and so are the icons of the menus and of the interface.

The GPL lets you copy, change and hand out these files, on its terms. It gives no right to use the logo, changed or not, to say that a build, a product or a project is Lucium or comes from its maintainer. The favicons and the pictures of the site made from the drawing are not files of this repository; as signs of Lucium they are reserved in the same way.

Without asking, you may:

- keep these files in a copy of the repository, a fork included, and pass them on with the source code;
- copy and change the drawing under the GPL, as long as the result is not used as the sign of your build or your product and is not confused with the logo of Lucium;
- build Lucium with them for your own use;
- pass on an official build as it is;
- show the logo to talk about Lucium (see below).

Using the logo, or something close enough to be confused with it, as the sign of anything else needs the maintainer's agreement: a build of yours that you hand out, another product, another project.

Copies of the repository and builds published before this change said "all rights reserved" for these files; the GPL is stated for them from this change on.

## If you hand out a modified version

A build you keep for yourself needs none of this. As soon as you give your build to someone else, change these five things, so that nobody takes it for an official build and so that it does not use the project's services:

| What | Why | Where it is today |
|---|---|---|
| **The name** | People must be able to tell your build from Lucium. | `productName` in `package.json` and `electron-builder.yml`, the texts of `src/shared/i18n-fr.ts`, `src/shared/i18n-en.ts` and `src/shared/i18n-es.ts` |
| **The logo and the icons** | Same reason: the logo is reserved for the official builds. | Your own drawing in `scripts/logo/fan-logo.ts`, then `pnpm icons:logo`, which writes `build/icon.icns`, `resources/app-icons/` and the icon of the iOS application again. It does not write `build/icon.ico`, the Windows icon: replace that file by hand (it is made by hand, as the comment under `win` in `electron-builder.yml` says) |
| **The application identifier** | With the identifier of Lucium, your build would open the profile, the keychain entries and the system permissions of an installed Lucium. | `appId` in `electron-builder.yml` (`app.lucium.browser`), the identifiers of the helpers in `native/`, `src/main/vault-keychain.ts` and `src/main/translate/system.ts`, the `lucium` address scheme |
| **The update feed** | The feed on `lucium.app` serves official builds, signed by the maintainer. Your build must not ask it for updates. | The address given to `scripts/build-drm-release.sh --update-feed` and `--test-feed`, and the channels of `src/main/publish-update.ts`. A build made without these options follows no feed. |
| **The contact addresses** | Reports about your build must reach you, not the maintainer of Lucium. | The community pages in `src/shared/problem-report.ts`, the repository and the company in `src/shared/about.ts`, `contact@lucium.app` in the documents, the package metadata in `electron-builder.yml` |

Keep the copyright notices and the license texts as they are ([LICENSE](LICENSE), [NOTICE](NOTICE), `THIRD-PARTY-NOTICES.txt`): the GPL asks for it, and it is not a use of the name that this page restricts.

## What stays allowed

- **Saying where your version comes from**: "based on Lucium", "a fork of Lucium", "built from the source code of Lucium". Say it in a sentence, not in the name of your product.
- **Descriptive use**: writing about Lucium, comparing it, teaching with it, reviewing it, linking to it, naming it in a bug report.
- **Showing the logo to talk about Lucium**: an article, a talk, a comparison, a list of browsers, unmodified and without suggesting that the project endorses you.
- **Everything the GPL grants on the code and on the drawing**: copying, changing, handing out. It does not include the use of the name or the logo as marks.

## What is not allowed without asking

- Naming a modified build "Lucium", or a name that contains it or looks like it.
- Using the logo, or a variation of it, as the icon of another application, another project or a company.
- Suggesting that the project or its maintainer made, checked or endorses your build, your product or your service.
- Registering the name or the logo, alone or combined, as a trademark, a domain name or an account name meant to pass for the project.

## Names of others

macOS, Chromium, Electron, Widevine, Netflix and the other names that appear in the code and the documents belong to their owners. Lucium is not affiliated with them. Nothing here grants a right to them.

## Asking

For a use this page does not cover, or to report a build that passes for Lucium, write to the maintainer, [ConsilioWeb](https://consilioweb.fr). Today the project has one maintainer, who answers alone.
