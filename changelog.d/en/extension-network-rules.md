### Added

- **Extension network APIs**: `chrome.webRequest` hands a submitted form to the extensions that ask for it as `formData` (urlencoded and multipart), the request rules of `declarativeNetRequest` can depend on the headers of the response (`responseHeaders`, `excludedResponseHeaders`), and `setExtensionActionOptions` shows the count of what the rules did on a tab as the badge of the extension button.
