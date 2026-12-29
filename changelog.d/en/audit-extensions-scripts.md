### Security

- **Scripts and sensitive pages**: user scripts, and the JavaScript of an imported Tweak, no longer start on banks, mail, health or administration sites, nor on a page with a password or card field. A Tweak imported with its script before this version cannot be told apart and goes on as before, sensitive pages included: remove it and import it again.
- **Extensions**: in the Chrome Web Store, `chrome.scripting` no longer injects a script or a style sheet, and the declared content scripts of extensions installed from the store are kept out of it (not those of a folder loaded by hand, nor those registered at run time). Loading a folder first says what it asks for, and a notice tells when one starts its debugger.

### Fixed

- **Extension updates**: an answer of the store that cannot be read is no longer announced as "everything is up to date", and extensions the store no longer offers are named.
- **Script exclusions**: an `@exclude` that cannot be applied now refuses the import; a script already imported with such a line stays in the list, switched off, with the reason.
