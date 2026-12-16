### Fixed

- **Passkeys and Touch ID**: in a signed version, sites can again create and use a passkey with Touch ID, kept on this Mac only; a private window does not offer Touch ID to create one: on the page of a site, a security key or a phone; nothing is created on the Google sign-in pages or in a frame loaded from the network. A site that builds an empty frame of its own can still ask for it with Touch ID, and that passkey would be lost when Lucium quits.
