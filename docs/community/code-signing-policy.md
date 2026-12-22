# Code signing policy

This page covers the Windows builds of Lucium. The macOS builds are a separate matter: they are signed with the maintainer's Apple Developer ID and notarized by Apple ([README](../../README.md#check-the-download)).

## Current state

**Windows builds are not yet code-signed; an application to SignPath Foundation is planned.** Windows therefore shows a SmartScreen warning when you run the installer. Nothing says that the application will be accepted.

If it is accepted, the Windows builds will be signed under these terms: *Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).* The publisher shown by Windows would then be SignPath Foundation. A signature does not by itself remove the SmartScreen warning at once.

## Roles

Lucium has one maintainer today ([GOVERNANCE.md](../../GOVERNANCE.md)), who holds the three roles:

| Role | Who | What it covers |
|---|---|---|
| Authors | [@pOwn3d](https://github.com/pOwn3d) | Change the source code |
| Reviewers | [@pOwn3d](https://github.com/pOwn3d) | Review every contribution from someone else before it is merged |
| Approvers | [@pOwn3d](https://github.com/pOwn3d) | Would approve each signing request by hand |

Maintainers must enable two-factor authentication on their GitHub account.

## What would be signed

Only files built by GitHub Actions from the source code of this repository. Unsigned libraries of upstream open-source projects (Electron, Chromium) may be part of a signed package.

The Windows package also holds 22 AI-generated background videos and their posters, which are **not under a free license** ([NOTICE-MEDIA.md](../../NOTICE-MEDIA.md)). SignPath Foundation's [conditions](https://signpath.org/terms) exclude non-open-source components; whether it accepts these media is not known.

## Privacy

Lucium has no telemetry and no account. It does connect to the network by itself in some cases: each connection, and its switch when it has one, is listed in [README, Privacy](../../README.md#privacy). The [privacy page](https://lucium.app/en/privacy/) says the same for the site's readers.

## Reporting a problem

If a file signed in the name of this project looks wrong, write to contact@lucium.app (see [SECURITY.md](../../SECURITY.md)).
