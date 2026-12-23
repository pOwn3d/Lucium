### Changed

- **Extension proxy**: one mark at the foot of the sidebar replaces the banner; it opens a small bubble to stop the proxy or open the extension, the error page of the proxy can stop it too, and the notice of a proxy given back shows the whole name of the extension.

### Fixed

- **Extension proxy login**: when the proxy refuses the login, the extension is asked again, twice at most. A password refused that way is not tried again for the other requests for half a minute.
