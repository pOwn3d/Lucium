### Security

- **Scripts beside the archive checked at launch**: the built application now compares the scripts that `app.asar` leaves outside itself (the page preloads) with the SHA-256 the archive keeps of them, and does not start if one was changed. On macOS only for now: the check is proved on the macOS package, and stays off on Linux and Windows until it is shown on a real package of each.
