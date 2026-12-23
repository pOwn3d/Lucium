# Code signing policy

This page covers the Windows builds of Lucium. The macOS builds are a separate matter: they are signed with the maintainer's Apple Developer ID and notarized by Apple ([README](../../README.md#check-the-download)).

## Current state

**Windows builds are not code-signed, and no application to a signing service is under way.** Windows therefore shows a SmartScreen warning when you run the installer. Other free options are being looked at, with no promised result or date.

## Roles

Lucium has one maintainer today ([GOVERNANCE.md](../../GOVERNANCE.md)):

| Role | Who | What it covers |
|---|---|---|
| Authors | [@pOwn3d](https://github.com/pOwn3d) | Change the source code |
| Reviewers | [@pOwn3d](https://github.com/pOwn3d) | Review every contribution from someone else before it is merged |

Maintainers must enable two-factor authentication on their GitHub account.

## Privacy

Lucium has no telemetry and no account. It does connect to the network by itself in some cases: each connection, and its switch when it has one, is listed in [README, Privacy](../../README.md#privacy). The [privacy page](https://lucium.app/en/privacy/) says the same for the site's readers.

## Reporting a problem

No Windows file of Lucium is signed. If a Windows file presented as signed in the name of this project turns up, or a download looks wrong, write to contact@lucium.app (see [SECURITY.md](../../SECURITY.md)).
