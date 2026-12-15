### Changed

- **Requests from a site, new look**: when a site asks for your location, camera, microphone, notifications, to open another application or for a sign-in, the question is a popover under the address, titled « {site} wants… » with an icon for what it asks.
- **Answering a site**: « Deny » comes first and has the focus, « Allow » still waits half a second before it counts, and Escape or a click outside refuses. The page stays usable beside it, including while a sign-in is asked.
- **Boxes of a page** (`alert`, `confirm`, `prompt`): the dialog of the interface, with « {site} asks: » above the text of the page. It now reads the same for the three boxes (it used to say « {site} says: » for `alert` and `confirm`).
- **A page that does not respond**: its notice shows the address like the other error pages, and the technical details are folded at the end.
