# Coming from a 0.2.x version

[Version française](../venir-d-une-0-2.md)

Since 1.0.0 (11 November 2026), Lucium **does not read the data of a 0.2.x**. At the first launch it opens a new, empty profile. This is not a failure, and no automatic migration is planned.

## What changes

- The spaces, tabs, bookmarks, history and settings of the 0.2.x do not appear.
- You are signed out of every site.
- macOS asks for its permissions again: camera, microphone, screen, default browser.
- The password vault is empty.
- Share links of Tweaks and theme codes made with a 0.2.x are no longer read.

## What becomes of the old data

The data folder of the 0.2.x stays on your Mac, under the former name of the project, with its vault. Lucium 1.x does not read it, change it or delete it.

## Starting again

- **Passwords**: if you made a CSV export before updating, import it into the vault. Then delete that file: it holds your passwords in plain text.
- **Bookmarks**: import them from another installed browser, or from an HTML bookmarks file.
- **Everything else** (spaces, settings, themes, extensions) has to be set up again.

The details are in the [changelog](../../CHANGELOG.md), under version 1.0.0. A question: [where to get help](../../SUPPORT.md).
