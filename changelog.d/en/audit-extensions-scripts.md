### Security

- **Scripts and sensitive pages**: user scripts, and the JavaScript of an imported Tweak, no longer start on banks, mail, health or administration sites, nor on a page with a password or card field.
- **Extensions**: none can inject a script into the Chrome Web Store, loading a folder first says what it asks for, and a notice tells when one starts its debugger.

### Fixed

- **Extension updates**: an answer of the store that cannot be read is no longer announced as "everything is up to date", and extensions the store no longer offers are named.
- **Script exclusions**: an `@exclude` that cannot be applied now refuses the import.
