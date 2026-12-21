### Fixed

- **Page reading a permission in a loop**: the browser is now asked at most once a second per permission, so a page that reads `Notification.permission` over and over no longer slows the interface down.
