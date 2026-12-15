### Added

- **Forms for extensions**: `chrome.webRequest` hands a submitted form (urlencoded and multipart) to the extensions that ask for it, as `formData`.
- **Rules on the headers of a response**: the request rules of `declarativeNetRequest` can depend on the headers of the response (`responseHeaders`, `excludedResponseHeaders`).
- **Count on the extension button**: `setExtensionActionOptions` shows the count of what the rules did on a tab as the badge of the extension button.
