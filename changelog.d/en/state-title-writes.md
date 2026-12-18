### Changed

- **Fewer disk writes**: a page that keeps changing its title or icon no longer makes Lucium rewrite its whole state every second; these changes alone are written within 15 seconds, and always on quit.
