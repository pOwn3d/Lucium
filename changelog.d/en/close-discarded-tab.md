### Fixed

- **Extensions closing a tab they put to sleep**: `chrome.tabs.remove` now closes a tab that the extension freed with `chrome.tabs.discard`; it used to do nothing and the tab stayed in the sidebar.
