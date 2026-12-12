### Fixed

- **Extension rules on the content of a page**: a button that an extension shows only where a page holds some element (`declarativeContent` with `css`) is now active on those pages only, and follows the page as it changes. The extension is told nothing of the page. Elements inside frames are not looked at.
