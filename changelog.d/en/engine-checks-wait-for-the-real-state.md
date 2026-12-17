### Fixed

- **Engine checks that failed now and then**: the check of the locked windows looked for the Settings window and the task manager by their title, which changes while they load; it now finds them by the page they show. The bubble check of the media player times its delay from the moment the page saw the pointer, and the check of the private Markdown export waits for the bar to hold the keyboard before pressing a key.
