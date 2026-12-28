### Security

- **Other applications**: a redirect or a frame can no longer make Lucium offer to open a remote session or mount a disk (`ssh:`, `vnc:`, `smb:`…).
- **Imported space**: a space file opens web pages only, no local file or DevTools.
- **Launch guards**: a renamed copy of the application, `ELECTRON_DISABLE_SANDBOX`, or a switch of the same effect as a refused one no longer lifts the protections of the built application.
