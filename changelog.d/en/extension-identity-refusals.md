### Fixed

- **Extension sign-in and password manager**: `chrome.identity.getAuthToken` and the other account calls now answer with a clear error (Lucium has no browser account) instead of a crash, and an extension that tries to turn off the password manager is told plainly that it cannot.
