### Added

- **Generic time zone and language**: a new option of the strict fingerprint protection mode, off by default. Protected sites read UTC time and US English, asked of the engine for the page, its frames and its dedicated workers, without rewriting any function in the page.

### Known limitations

- **Generic time zone and language**: a service worker with no page of its site reads your real values; when the page that held them goes, its process reads them again for a short moment; an extension that debugs the page takes them from its frames. Measured on macOS only.
