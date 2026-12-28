### Security

- **Other applications**: a redirect or a frame can no longer make Lucium offer to open a remote session or mount a disk (`ssh:`, `vnc:`, `smb:`…).
- **Imported space**: a space file opens web pages only, no local file or DevTools.
- **Launch guards**: a renamed copy of the application, `ELECTRON_DISABLE_SANDBOX`, or a switch of the same effect as a refused one no longer lifts the protections of the built application.
- **Camera and microphone**: they are now asked and kept apart; a yes to the microphone no longer gives the camera.
- **Permissions**: an answer given "this time" goes when the tab moves to another site, a page refused three times is no longer asked, and a system question answered too fast does not count as a yes.
- **Dangerous sites**: "Continue anyway" is under "Advanced".
- **Lucium’s own pages**: they are given no camera, microphone or position, whatever asks, and have no developer tools in the built application.
