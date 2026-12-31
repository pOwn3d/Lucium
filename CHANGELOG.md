# Changelog

All notable changes to Lucium are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) (while it is below 1.0.0, any version may change behavior or the state file format).

How to keep it: every pull request that a user would notice adds its lines in [changelog.d/](changelog.d/README.md), one file per change, and does not edit this file. At release time those files are assembled into the topmost section (`node scripts/changelog-assemble.mjs`), “Unreleased” in the heading of the version becomes its date, and the release workflow publishes that section as the release notes ([docs/community/release-process.md](docs/community/release-process.md)); the publication refuses a version whose heading still says “Unreleased”. The 0.2.x versions were published on lucium.app only: they have no tag and no GitHub Release, so no link.

The “Nouveautés” sheet of the application shows the section of its version, from [CHANGELOG.fr.md](CHANGELOG.fr.md) when the interface is in French: every line has its French counterpart, with a bold title then a colon.

## [1.1.32] - 2026-12-31

The interface review of 1.1.31, applied: exceptions by site in one place, clearer sheets, settings and window sharing. A download that was cut can be started again, full screen no longer gets stuck under a question, and YouTube should no longer stop a video because of Lucium's own rules. The browser engine is still Electron 45.5.0: Chromium security fixes released since 24 November 2026 are not included.

### Added

- **Try a download again**: a download that was cut and cannot go on now has a “Try Again” button, which starts it again from its link; when only the site’s page can start it again, the row says so.

### Changed

- **Exceptions by site**: one field adds a site, with the choice of the exception, and only the kinds that hold a site are shown, each with its note (seven groups and seven fields before). Pop-up windows can be added by hand there too.
- **Annotating a page, in French**: the letters of the shapes are those of their French names: R (Rectangle), L (Losange), O (Ovale), F (Flèche) and T (Trait). D and A do nothing any more; in English and in Spanish nothing changes.
- **Leave this page**: the sheet has the icon and the foot of the other sheets.
- **Discover**: the header is on a neutral ground; the accent colour stays on the icon, the active field and the chosen filter.
- **List of the spaces**: the colour dot stays only for a space with no icon.
- **Video window**: “Looking for the video…” is drawn as the other notices.
- **Settings**: “Remove”, in the lists, is grey. In “Tools and extensions”, the group “Web tools” is called “Performance”. The “New” mark goes after the first visit of the page, and lasts for one version only.
- **Cookie banners on iPhone and iPad**: the French texts now use the same word as the settings on the Mac.
- **Cookie banners on the Mac**: every French text now uses the same word as on iPhone and iPad.

### Fixed

- **Settings › About in a narrow column**: the address of a link is shortened instead of squeezing its label.
- **“Private” button of the command bar**: it is back at the end of the row of filters in a normal window where private tabs are allowed. Version 1.1.30 had left only its command and its shortcut.
- **Sites that prepare the file in the browser**: when an update of such a site was left unfinished, its downloads could stay blocked until the site’s cache was cleared; Lucium now finishes that update at the next visit.
- **Full screen notice**: when the computer is busy, the notice naming the site and Escape now still appears and stays its full five seconds, and it no longer remains on screen after its time.
- **Full screen under a question**: a site that asks for full screen while a question or a save box is open on the window (macOS) now goes full screen once that box is closed. Before, the page thought it was in full screen, the window was not, and neither Escape nor a second try got it out.
- **Sharing an annotated window**: the main button has its label as soon as the palette opens (it was empty until the first share), and stays off while there is no window to choose.
- **Sharing an annotated window**: the window is chosen in a sheet 560 px wide, with “Cancel” and “Share the window”; the drawing palette takes its place while you share.
- **Permission asked by a site**: the outline of “Block” and “Allow” is easier to see.
- **What to share with a site**: the sentence under the three choices no longer runs under the search field.
- **Essential shortcuts**: ⌘T is named “New tab”, as in the menus; the command bar is ⌘L.
- **Task manager**: memory and processor show “—” until they are measured, instead of 0.
- **Certificate asked by a site**: a certificate whose issuer has no name says “unknown issuer”.
- **Sharing an annotated window**: while a window is shared, a banner at the top of the palette says which window to pick in the video call.
- **Certificate asked by a site**: its expiry date is the real one (it was written as a day of 1970).
- **Sheets and panels**: opened with the mouse, they no longer show a focus ring on a button; it comes back with the first key pressed.
- **Sheets**: the main button that waits for a choice keeps the accent color, softened; the icon of a warning is amber, and “Delete it everywhere” is red.
- **History, Archive, Files**: the filters have the same drawing.
- **Translation, Synchronization, Report a problem**: a failure says what to do (“Try again”, Settings, the details).
- **Translate a text**: the lists and the box have the drawing of Lucium, and the text its size.
- **What’s new**: the sheet no longer opens when a version has no notes.
- **Settings**: “Restore” always stands beside “Changed”; the choices have one drawing; the sections of “More settings” fold; “New” lasts for one version; the synchronization rows say their state; the notes of the shortcuts are behind an ⓘ; the cost filters stand apart.
- **Settings › Keyboard and mouse**: ⌥⌘P (drawing or passing clicks, during an annotated share) has its switch, kept from one launch to the next (macOS).
- **Annotation and sharing**: the current choice has a check mark; “Clear all” answers ⇧⌥⌘⌫ in both; the shared window is no longer named twice.
- **Texts**: one name for the tab used just before (⌃⇥), the reload buttons, the visible part of a capture and the Chrome Web Store; a single tab that does not answer is said in the singular.
- **Site info**: the page contrast is picked from a list, and the button has one name, “Site Info and Settings”.
- **Clear some sites on leaving**: with the switch off, the list and the options that depend on it are greyed and indented.
- **Security check**: the engine line offers to check for updates.
- **Texts**: one name for the privacy signal (GPC).
- **Large text on iPhone and iPad**: the space pictures grow with the text, and the hint of the address field is no longer cut.
- **Sidebar on iPhone**: a swipe from the left edge now opens it every time, and the button of the bottom bar it covers is no longer read by VoiceOver.
- **Interface review**: the empty Archive, the reading list and the contrast list say clearer things, "Archive" is capitalized, the profile chip shows only for another profile and the state of an extension stands at the right of its card.
- **Settings**: a section no longer repeats the name of its first row, the languages always translated and the sites never translated each have their own list, and a missing shortcut no longer looks like a key.
- **Window sharing and Settings**: the same six colors as annotation, a filled stop button, the filter syntax behind "i".
- **History and bookmarks in a narrow sheet**: the header goes on a second line instead of running past the sheet. In the history, the choice between titles and page text now sits under the header, with the other filters, and stays in reach.
- **Edit › Undo**: on macOS it could still act on a hidden tab in a space without a tab, with the developer tools, or with a video call floating window.
- **YouTube playback**: YouTube stopped the video with its message about ad blockers, because Lucium's own YouTube rules gave the blocker away. They no longer answer the checks that stop the playback. YouTube changes these checks often, so the message may come back.
- **Ads on YouTube**: in the first video of a page, Lucium emptied only one of the three lists of ads that YouTube writes there. It now empties all three. More generally, when several extended rules wait for the same object of a page, all of them apply, not only the last one.

## [1.1.31] - 2026-12-29

The fixes of a full audit: the address bar, site permissions, scripts, imported spaces and extensions are better protected. A new profile now starts with the dangerous-site warning and third-party cookie blocking. Tabs with unsent text are no longer closed without asking, and menus, Settings and the address field are simpler. The browser engine is still Electron 45.5.0: Chromium security fixes released since 24 November 2026 are not included.

### Added

- **Open File**: File › Open File… (⌘O, Ctrl+O) opens a page or a document of the disk in a tab.
- **Favorite from the menu**: Page › Add to Favorites does what the right click of a tab did.
- **Daily copy**: Lucium keeps the last five whole copies of your data (favourites, bookmarks, Tweaks and settings included).
- **An error log kept on your machine**: after a crash, "Report a Problem…" can say where in the code the errors of earlier launches happened. No message, no address, nothing while a private window is open; nothing is sent, and "Erase everything" deletes it.
- **Lucium for iPhone and iPad**: sign-in to password-protected pages, a menu on links, printing, pull to reload, clearing the browsing data, and new switches: the warning about fraudulent sites (on by default), location and links in apps (off).
- **Help when Lucium cannot start**: after two starts in a row that did not reach a window, Lucium asks before loading anything and offers to start without extensions.
- **Opened from the disk image**: Lucium says so and offers to move itself to the Applications folder, instead of failing at its first update.
- **Remember cleared sites** (Settings › Privacy and Security): the list “Recent” of the “Clear Site Data” sheet has its switch, in “Clearing site data”. It is off in a new profile and stays on in an existing one; turning it off empties the list, so “Reset” leaves this switch alone.
- **Protected videos can be switched off** (Privacy and security, DRM version): from the next launch on, the engine’s component service, named in the settings, is no longer contacted; Netflix and the like then no longer play. Off on a new profile, which is asked at first launch; an existing profile does not change.
- **Synchronization through a folder**: a switch, off by default, keeps the passphrase and the code sealed by the keychain, so they are not typed again after a launch or a lock.
- **Back and Forward after a relaunch**: each tab gets back the pages behind and ahead of it. They are written on your computer only, never from a private window or tab, and clearing the history takes them too.
- **Updates with no click**: a new switch, off by default, under the automatic check (macOS, Windows, AppImage): the version found is downloaded, checked and installed when Lucium quits.
- **Downloads**: The list stays from one launch to the next. Nothing from private windows is kept.
- **Favorites**: A star in the address field keeps the page in one click. It is in the command bar too.
- **Shortcuts**: Settings › Keyboard and mouse offers those of other browsers: ⌘S saves the page, ⌘D adds it to your favorites.
- **Lucium icon**: Its right click offers a new window, private or not, on Windows and Linux.
- **Recent tabs**: ⌃Tab and ⌃⇧Tab are listed in the Tabs menu.
- **Task manager**: You can reload an extension that uses too much, or turn it off.
- **First launch**: “The window in 4 landmarks” presents the sidebar and the command bar. It is in Help too.
- **Import**: The welcome offers the browser of the Mac, with the access it asks for. A CSV file of passwords can be imported too.
- **Permissions**: A page lists them by site: search, change an answer, or forget a whole site.

### Changed

- **Updates on Windows and Linux**: On Windows and Linux, About Lucium now asks you to check by hand whether a newer version exists, and gives the day your copy was built.
- **Keys of Windows and Linux**: Alt+Left and Alt+Right, F5, Ctrl+H, Ctrl+J, Ctrl+Shift+Delete, Alt+D, Ctrl+Page Up and Down and the side buttons of the mouse now answer, Ctrl+Shift+I opens the developer tools, and “Quit and Keep Windows” is Ctrl+Alt+Shift+Q on Windows.
- **Menus and boxes**: the spelling and substitution entries that could never be chosen are gone, and the boxes of the system put “Cancel” on the same side.
- **No warranty**: the About window says that Lucium comes with no warranty, as the GPL does.
- **Settings and welcome**: « Clear a period of history » asks first; the first automatic archive says where the tabs went and the welcome shows its delay.
- **Passwords, sites and lock**: a button opens the password vault; a site permission is changed on its own row; the lock screen says what to do when the phrase is forgotten; the access question tells the camera from the microphone.
- **CSV import**: Lucium offers to move the imported file to the trash.
- **Clear all**: the archive of closed tabs is now erased too, and the backup copies lose their tabs and archive: they can no longer restore them. Saved sessions and spaces put aside stay.
- **Dangerous sites**: the warning is now on for a new profile; it compares addresses on your computer, with no connection. An existing profile keeps its setting.
- **First launch**: a new profile is asked, with both switches off, whether to play protected videos (which asks its publisher for a module) and whether to update extensions by itself; nothing of either is sent before the answer.
- **Address field**: it now takes the whole width of the toolbar at all times, even for an address with no path.
- **Help › Getting Started**: it now opens a readable help page in a tab, with its sections listed at the left, instead of the raw README file in another application.
- **Downloads on iPhone and iPad**: Lucium asks before downloading a file, and keeps its list from one launch to the next.
- **Page summary on this computer only**: the text of a page no longer goes to an Ollama of another computer of your network. If you had set one, Ollama is switched off and the address goes back to this computer: turn it on again in Settings.
- **Site icons are no longer asked again at each launch.** Lucium keeps them in the profile: a site whose tab sleeps no longer learns that Lucium started. The copy goes with the site’s data, and with history if nothing shows it. With no copy, the tab shows a letter.
- **Clearing a site can also forget what you chose for it**: the “Clear Site Data” sheet has a new box, “Site settings” (zoom, permissions, containers’ included, language, blocking…), ticked in a new profile only. “Clear Everything” has it too, when every profile is cleared. Without the sheet (shortcut, tab closing, quitting), these settings stay.
- **Third-party cookies**: the “Enhanced” protection level now blocks them, so they are blocked for a new profile. Add an exception for a site whose sign-in or player needs them. An existing profile keeps its setting; if it was at “Enhanced” or “Strict”, its level reads “Custom” until you choose one again.
- **Protected video and music on Windows and Linux**: On Windows and Linux, when a page asks for protected playback (Netflix, Spotify, Prime Video…), Lucium now says once that this version cannot play it, and offers to open the page in another browser.
- **Shield**: it now sits at the far right of the address field, after the other icons; on a page that is not secure, the warning stays before the address.
- **Address field**: the shield stays whole at every width of the field, with a private page, a zoomed page or pinned extensions too; the other icons give way to it. In the compact and airy densities, “Not secure” no longer runs over the address.
- **Synchronization**: at first launch, in the settings and in the README, Lucium says what it does not carry (history, passwords, cookies and sessions, library bookmarks, Read later).
- **Passwords**: The notice saves in one click, or “Never for this site”. A key stays 3 minutes in the address.
- **Sidebar**: The first ⌘S says how to bring it back. With no favorite yet, a strip shows where they will go.
- **Reading list**: The list has one name; “Read Later” puts a page in it.
- **Import**: At the end, Lucium says where your bookmarks are and names the four ways to keep a page.
- **Buttons**: They look the same in the panels, in Settings and in About.
- **Mini window**: It follows the light or dark theme, with its space picker and its downloads.
- **Closing a tab**: One gesture, one word: "Close" puts the tab in the archive, from which it reopens. The "Archive" and "Close" pair is gone.
- **Notice of a closed tab**: It now appears once per session instead of at each ⌘W.
- **Names**: The lock code, the primary password of the vault and the password of an encrypted file each have their own name, everywhere.
- **Menus**: Ten menus instead of twelve, with no action listed twice. Spaces are in Tabs, the tools in Page.
- **Import and Export**: Everything that brings data in or out is gathered in File.
- **Shortcuts on Windows**: “Annotate” is now Ctrl+Alt+Shift+M, since AltGr+M types a character on some keyboards.
- **Foot of the sidebar**: One “Library” button holds the archive, the history, the reading list and the files.
- **Tooltips**: The same everywhere, and immediate from the keyboard. They also show titles that are cut.
- **Deleting a Space**: Wherever you do it from, you have ten seconds to undo.
- **Downloads**: One click on the name of a finished file opens it.
- **Small windows**: The window goes down to 480 pixels wide. “Expand the sidebar” then slides the sidebar over the page.
- **Privacy**: The page opens on a summary and “Clear data…”. Passwords have a page of their own.
- **Help in Settings**: A few short sentences, without jargon. The detail is in the documentation.
- **Menu bar on Windows**: the menus are now in a bar centred at the top of the window, beside the system buttons; a switch in the settings brings back the Menu button.

### Fixed

- **Edit › Undo**: on macOS, it could act on a hidden tab instead of the page on screen.
- **Automatic archive**: a tab that holds something (text typed and not sent, sound, a call, a download, a page that asks to confirm leaving, a tab kept awake) is no longer closed, and the delay runs from the moment you left the tab, not from the moment you selected it.
- **Waiting name**: a download is written under a waiting name (`.lcpart`) and takes its own once whole.
- **Unasked downloads**: a second download that a site starts without a click asks first.
- **Windows and Linux**: more file types that run or install are asked about before saving, and are never opened by themselves; Linux also asks before opening one from the list.
- **Private downloads**: they leave the list with the last private tab; a long name keeps its extension in the warning box.
- **Extension updates**: an answer of the store that cannot be read is no longer announced as "everything is up to date", and extensions the store no longer offers are named.
- **Script exclusions**: an `@exclude` that cannot be applied now refuses the import; a script already imported with such a line stays in the list, switched off, with the reason.
- **Extension shortcuts on Windows and Linux**: an extension now gets the keys it declares for your system, shown as Ctrl and Shift.
- **Floating video window on Windows and Linux**: Ctrl+W closes it instead of the tab behind.
- **Folder synchronization on Windows and Linux**: its row is in Settings (never tried on a real PC).
- **AppImage and the default browser**: Lucium now says that an AppImage cannot be chosen, and its window carries the icon.
- **Linux without a keyring**: the security check now says that cookies are encrypted with a known key.
- **Data**: a file the system refuses to read stays where it is, and an old incident no longer blocks the clean-ups for ever.
- **Start-up and updates**: a failure at start-up is said, and a skipped copy of the profile is told at the next launch.
- **Slow or lost network**: the blocking lists are asked for again soon, and a page that has not arrived is no longer announced as loaded.
- **Synchronization**: a pinned tab showing a local page is no longer deleted on the other Macs, and the session is copied before a mass removal.
- **GitLab token**: it goes with its last folder, or “Clear all” on its profile.
- **Memory and speed**: a failed reading of the memory pressure no longer puts every tab to sleep, and downloads weigh less on the application.
- **Panels**: A removed favorite and a deleted « Read later » folder can be taken back from the notice.
- **Panels**: The history panel says when it cannot read or forget, instead of loading without end. The archive says it keeps the last 500 pages, the task manager says it is reading the processes, and the empty Extensions page leads to the Web Store.
- **Panels**: A double click on the cross of a pinned tab no longer unpins it.
- **Same words everywhere**: the notices announce the ten seconds they really stay, and the same thing is named the same way (« Archive », « barre de commandes », actualiser).
- **Privacy policy of the application**: it now names synchronization between your devices and every connection of the README, and no longer lists search suggestions among what leaves without your action.
- **Screen lock**: the texts say that Linux does not signal it.
- **`chrome://settings/syncSetup`**: it leads to the synchronization settings.
- **Updates**: the guided setup now switches on the automatic look on Windows and Linux too; a feed unreadable for two weeks is told; a test feed served at the stable address is refused.
- **Windows and Linux**: an installation asks first when the feed cannot be read, the installer never asks for administrator rights, and Linux downloads updates into the data folder.
- **Updates**: a version downloaded with no click is not installed at quit while the feed cannot be read.
- **Updates**: a dot on the sidebar's button says that a version waits, and still says it after a restart.
- **Updates**: a version that brings security fixes keeps being offered after the third notice.
- **Updates**: the guided setup also offers installing without a click.
- **Popups**: a popup can share the screen, and asks before opening another application.
- **Camera and calls**: a camera or microphone refused by macOS is now said, with where to change it; a call asking for its floating window tells where the switch is.
- **Links and printing**: a link opened in a new tab keeps where it comes from; printing offers A3, Legal, 50 % and 150 %.
- **Forms and sign-ins in a new tab or a mini window**: a form sent to either keeps what was typed, and a page a site opens can answer it (signing in through another service). Links clicked inside a mini window, the Glance and containers of another session are not covered.
- **Date of the computer set ahead**: Lucium asks whether the date is right before it archives tabs, clears old history or takes back unused permissions.
- **Text being typed**: closing a tab with ⌘W, the menu or a gesture asks first when its page asks to confirm leaving, as forms that protect a draft do. Closing a window asks as soon as one of its pages has text you have not sent, even in a frozen tab.
- A page erased from the history no longer returns in Back and Forward.
- Folder sync says how many changes an early clock keeps from being taken.
- **Contrast and light windows**: grey text stays readable on a row under the pointer, field outlines and the info colour meet the contrast thresholds, and browsing windows no longer open dark in the light appearance.
- **Reload after a form**: Lucium says that it does not send the form a second time and offers to go back to it. Nothing happened before, without a word.
- **Proxy login and HTTPS first**: a site upgraded to https no longer goes back to http while the sign-in of a proxy is being asked.
- **Bookmarks imported again**: a bookmark you moved in the other browser no longer comes in twice.
- **Import from another browser**: the interface stays responsive while a large history is read.
- **iPhone and iPad address, not published yet**: a long host is now cut by its start, so the name of the site stays visible; a page that did not come over an encrypted connection says "Not secure"; the command bar opens with the current address selected, and a long press on the address pill copies it.
- **iPhone and iPad links to other apps**: mail, telephone, message, FaceTime, App Store and other app links now ask before opening the other app; a few sensitive schemes (app installation, remote access, system settings) are never opened.
- **Address of a page that fails on iPhone and iPad**: the address bar now names the address that could not be loaded, not the site you were on before.
- **Failure screen on iPhone and iPad**: “Reload” tries the address that failed instead of reloading the page before, which stays hidden underneath and can no longer ask for the camera or microphone, open a window or a dialog, or be shared, printed or saved.
- **Backup copies** now hold the favourites: restoring one adds back those missing.
- A space put aside keeps the GitLab token of its live folders.
- **Clear all** on one profile keeps the GitLab tokens of the other profiles.
- **Delete the profile and its data** also takes its favourites and pinned tabs out of the session copies: restoring one does not bring them back.
- **Problem report and error log on Windows and Linux**: the name of your account no longer stays in the paths they keep.
- **Removing everything with Homebrew**: `brew uninstall --zap` now also removes the dated copies of your profile.
- **After an unexpected exit**: the page on screen waits for your click before it loads, so that a page that brings Lucium down no longer does it at every launch. `--tabs-asleep` asks for the same at any launch.
- **Deleting a profile**: when its spaces are handed over to another profile, the addresses the command bar had learnt in it are forgotten at once, not at the next launch.
- **Scroll positions and private windows**: opening or using a private window no longer erases the scroll positions kept for the tabs of your normal windows.
- **Dates of the Safe browsing lists**: a version can no longer be published with lists of dangerous sites older than three days, so each version really renews them.
- **Dangerous sites**: the two lists are renewed (snapshot of 29 December 2026, they dated from 22 November), and a release can no longer be built with lists more than seven days old.
- **Closing a split view of pinned tabs**: the cross at the end of its row now closes its tabs. When you had just used both, they reloaded and stayed on screen instead. ⌘W on one of these tabs no longer loads it again either: the split view leaves the screen, and its row stays among the pinned tabs.
- **Very large sessions**: a session too large to be saved no longer freezes Lucium every few seconds.
- **Synchronization through a folder**: when the same item changed on two computers, you can compare both versions and restore the one set aside, until Lucium closes.
- **Synchronization**: a pinned tab removed from another device goes to the archive, where it can be reopened; Lucium copies the session before it removes a Space deleted elsewhere.
- **Restore Data**: while synchronization is on, the question says that what the copy lacks will also be removed from your other devices.
- **Synchronization after an unreadable state**: a device whose spaces could not be read no longer makes your other devices delete theirs; it now only takes back what they have, and tells you.
- **A waiting update stays visible**: once a look has found a newer version, the About window names it, even after the notice has faded or stopped showing.
- **About**: The labels of the links no longer wrap.
- **Buttons that are off**: They stay readable on the lock screen and in the bookmarks.
- **Window menu**: It keeps the macOS commands when windows have a name.
- **Alt on Linux**: The key no longer brings up a second menu.
- **Loading**: The line under the toolbar always shows, even with the sidebar hidden.
- **Error messages**: They say where to find the details.
- **Settings**: In a small window, a wide control goes under its label.
- **Mini window**: “Reload” stays visible.
- **Vault that does not open**: you can try its previous copy, or set the vault aside and start an empty one. The old file is kept.
- **Independent windows**: each window finds its own tabs again after a relaunch.

### Security

- **Address bar**: a page could send a window it had opened to a blank page it wrote itself, under the address of the site it showed before.
- **Site permissions**: a blank window could be given what you had allowed to the site its opener had moved to, such as your location.
- **Age of the engine**: the security check says when the browser engine was published. This version is built on Electron 45.5.0 (24 November 2026): Chromium security fixes released since are not included.
- **Scripts and sensitive pages**: user scripts, and the JavaScript of an imported Tweak, no longer start on banks, mail, health or administration sites, nor on a page with a password or card field.
- **Tweaks imported earlier**: one imported with its script before this version cannot be told apart and still runs on sensitive pages. Remove it and import it again.
- **Extensions**: in the Chrome Web Store, `chrome.scripting` no longer injects a script or a style sheet, and the declared content scripts of extensions installed from the store are kept out of it (not those of a folder loaded by hand, nor those registered at run time).
- **What extensions do**: loading a folder first says what it asks for, and a notice tells when one starts its debugger.
- **Erasing a site or everything**: protected video licences now go for every erased site, the resolved names and the record of sites that require a secure connection are forgotten too.
- **Exports**: history, bookmarks and Markdown files are written readable by you alone.
- **Notices**: the system notice after erasing site data no longer names the sites.
- **Global Privacy Control**: pages now also read the signal as `navigator.globalPrivacyControl`, beside the `Sec-GPC` header.
- Search suggestions are now asked under the same name as web pages, without naming Lucium. The help of the Standard blocking mode says what it lets through.
- iPhone and iPad: held links show no page preview; copied and shared addresses lose their tracking parameters; private addresses stay on the device and out of the log and the app switcher; a `.local` name must lead into the local network, and a synchronization ends when you leave the screen.
- **Strict protection level** now also blocks tracking pings and no longer sends a page’s path to other sites.
- **Privacy settings**: third-party cookie blocking does not reach service workers.
- **Private browsing**: a private page can no longer send web notifications, a capture of it is copied and not saved, quitting warns about the private tabs of normal windows too, and the error report never names a private site.
- **Imported spaces**: a space file written by somebody else could run code in Lucium's interface when you renamed one of its folders.
- **Windows and Linux installers**: one is published only if GitHub attests that the CI run of its tag built it. The list of components names the engine of the Mac download.
- **Passwords**: tab reminders follow the lock, copied passwords and codes are marked to stay out of clipboard histories on each system, and a new passphrase needs 12 characters and must not be a common one.
- **Blank windows and protections**: the empty window a page opens to write into gets the protections of the site that opened it, even if that page then goes to another site.
- **Invalid certificate**: "Continue Anyway" is no longer offered for the names of Chromium's preload list (some mail services and banks among them), even before a first visit, as in other browsers. Lucium carries a dated copy of the list and downloads nothing.
- **HTTPS first and password requests**: a site that asks for a login over HTTPS is no longer reloaded over `http://` when the person takes more than 5 seconds to type.
- **Tweaks and user scripts**: they now run only in a web page of the site they were chosen for, never in the page of an extension or an error page a tab moved to.
- **Other applications**: a redirect or a frame can no longer make Lucium offer to open a remote session or mount a disk (`ssh:`, `vnc:`, `smb:`…).
- **Imported space**: a space file opens web pages only, no local file or DevTools.
- **Launch guards**: a renamed copy of the application, `ELECTRON_DISABLE_SANDBOX`, or a switch of the same effect as a refused one no longer lifts the protections of the built application.
- **Camera and microphone**: they are now asked and kept apart; a yes to the microphone no longer gives the camera.
- **Permissions**: an answer given "this time" goes when the tab moves to another site, a page refused three times is no longer asked, and a system question answered too fast does not count as a yes.
- **Dangerous sites**: "Continue anyway" is under "Advanced".
- **Lucium’s own pages**: they are given no camera, microphone or position, whatever asks, and have no developer tools in the built application.
- **Address bar and link bubble**: a local file is labelled "File:", a link bubble no longer shows a name or password written before the host, and the owner’s domain stays visible under every public suffix.
- **Page answers**: a page can no longer claim to be in a call without the camera or microphone, and a hidden field is filled less easily by the password manager.
- **Documents made by a page**: when a page tries to show a `blob:` document, Lucium now says so instead of doing nothing.

## [1.1.30] - 2026-12-27

Print preview, a floating-window button on videos, a redrawn command bar, sheets, menus and settings pages, and the language or a rounded window size asked of a site. Deleting a profile no longer hangs when the system never answers, and update files now expire.

### Added

- **Focus filter**: a macOS Focus can show a space of Lucium, once added in System Settings, with “Commands by lucium:// address” switched on.
- **Graphics card**: a setting (Extensions and tools) for Windows and Intel Macs with two graphics cards: Automatic (by default), Power saving (integrated) or Powerful (dedicated). It is a request made to the engine at the next launch, not tried on a machine with two cards.
- **Print preview**: ⌘P (Ctrl+P on Windows and Linux) now shows the pages before printing, with destination, copies, pages, orientation, paper, margins and scale; the print dialog of the system stays one click away.
- **Blocked trackers by site**: the site panel also lists the hosts blocked on this site since Lucium opened, kept in memory only.
- **Language asked of a site**: a language can be picked site by site from the site panel (`Accept-Language` header); nothing changes until you pick one.
- **Draw without the graphics card**: a setting (Extensions and tools), off by default and taken at the next launch, for when the display is broken; pages and videos are slower then.
- **Raw JSON and Markdown files**: a bar offers to lay them out; the raw text stays one click away.
- **Extensions menu**: each extension says whether its manifest makes it active on the site on screen, and a “⋯” button opens its settings.
- **Rounded window size**: a setting (Privacy and security, off by default) shows the page at a rounded size, so that sites read the size of the window less precisely.
- **Guest window**: a short note in the sidebar says what it does not show and what it erases.
- **Menu of a video**: a right click on a video or an audio player offers its own commands first: play or pause, sound, loop, save, copy the address, and for a video the floating window and full screen.
- **Floating window button**: a small button shows at the top of a video you point at. A right click hides it on the site or for good, and Settings › Tabs and windows brings it back. It does not show in private tabs, on short or silent videos, or on videos embedded from another site.

### Changed

- **Page annotation bar**: a row at the top for new profiles (the others keep their position); a click on the grip opens its options; laser looks in a named menu, thickness shown with the colour.
- **Clear all annotations**: cleared at once, with an Undo that gives every page its marks back.
- **Addresses on the command line**: on a Mac, the web addresses given to the first launch of the program now open, as those of a second launch already did.
- **Adding an extension**: “Cancel” has the focus, the sheet says Lucium cannot limit the extension to certain sites, and where to turn it off later.
- **Sharing a tab**: the tabs are a list with icon, title, site and space, with no preview.
- **Annotation**: the menu of the clearings says how to take one back.
- **Linux and the iPhone**: a Linux computer now says it is one during the synchronization; an iPhone application that is not up to date refuses it.
- **Big downloads**: they can now be fetched in several requests at once when the server allows it, unless resuming after a restart is on.
- **Security check**: it now names each extension with its state, lists the sites that were allowed something, and says the level of protection.
- **Command bar**: before typing, five tabs, three actions and “See all”; the line of an address shows its two actions; ⌘C copies the address; “Open in a private window” (⌥↵) takes the place of the “Private” button, and the private mode of the bar is started by its command.
- **Results**: the bar says when nothing matches in your tabs, bookmarks and history, and “↵ copy” shows the result of a calculation.
- **Mini window**: a “History” group, the space in a pill, a reminder of the keys, and ⌘↵ opens in the main window.
- **Tab overview**: the domain under each title, “Archive” and “Close” on hover, ⌘W closes without archiving.
- **Find and replace**: options as icons, a replace line that folds away, a reminder only on a page with no field to edit.
- **Mobile preview and restricted port**: the preview’s help moves into an “ⓘ” tooltip, and the port error says what to try.
- **Dead tabs**: the sheet says how many tabs did not load, shows each reason as a tag, has a “Later” button, and a click on a row shows the tab.
- **Hidden sidebar**: the window buttons stay at the top left, before the toolbar.
- **Narrow window**: under 900 pixels the sidebar takes its narrowest width, under 760 it becomes icons, without changing your setting.
- **The ☰ button menu**: everyday commands at the first level, then “All menus”. On Windows and Linux, Alt+F or F10 opens it.
- **Menu bar on Linux**: hidden by default; the menus are under ☰ and a setting keeps the bar shown.
- **Questions from a page**: the bubble hangs from the shield of the address bar.
- **Drag to split**: the tab on its way is outlined, and no dark slab when the page has no picture.
- **Pane proportions**: one set (33/67, 50/50, 60/40, 70/30), drawn in the menu, which is no longer cut off on Linux.
- **Downloads**: “File library” and “Clear the list” are at the foot of the panel, and a finished file shows a folder.
- **Proxy sign-in**: the window is veiled, an eye shows the password, and it can be remembered in memory until Lucium quits.
- **Site requests**: the button says “Always allow” when the box is ticked, and the box says what happens without it.
- **Link preview**: the shortcut is beside the “Open in a tab” button.
- **Keyword searches**: a search field and a list sorted by name.
- **Command bar**: a single “Size” with four steps; the width in percent and the “Largest” size are gone.
- **Find in page**: case and whole words are always in the bar, the keys of next and previous are written under the field, and ⌘G keeps these options.
- **Settings in the command bar**: the places the words name are listed under “Settings” with their path, ahead of the commands, and the web search comes last.
- **Reader mode**: the bar holds “Text”, “Theme” and “Line focus”; each setting is in a panel, under its name and with its value.
- **History**: the visits of one site on one day are gathered on one line.
- **Automatic reload**: ready-made durations, and a new reload only runs on the tab on screen unless you say otherwise.
- **Import**: the browser used last is chosen already, the result is a few figures, and undoing is a link at the left.
- **Security check**: the card says how many points to review, and each one has an “Adjust…” button that leads to its setting.
- **Theme editor**: three tabs (Theme, Color, Background), eight themes shown first, “Import a style…” in the ⋯ menu, and applying to every Space happens on “Done”.
- **About window**: a card says whether Lucium is up to date and when it last looked, links read as a list, and the version details include your macOS version.
- **Settings**: size, appearance and sidebar side are chosen in one click, the profile is named once in the title bar, and accent colors show their names.
- **Keyboard and gestures**: two tabs, shortcuts grouped by kind, and an arrow in words for each gesture.
- **Empty pages**: remembered permissions and watched pages say clearly that there is nothing yet; a watched page is stopped with “Stop”. With no watched page, a “Watch the current page” button adds it.
- **Menu icons**: on a Mac, every command of the Lucium and Edit menus has its system symbol, and the texts line up.
- **Fake data**: “Fill with fake data” now shows only on a site in Developer Mode (View › Developer).
- **Appearance**: the “Appearance websites see” title of the View menu has no colon any more.
- **Privacy settings**: the three protection levels are cards you can compare (“Enhanced” is advised); the separate blocker switch leaves this page; the card at the top names the protections that are on, with no figures.
- **Sheets and panels**: clearer work views, cookies, file library, welcome guide and site panel; the cache question says how much the cache holds; margins, sizes and buttons were tidied.
- **Task manager**: it opens by tab, folds Lucium’s own tasks into one line, shows a state column and the selected row; ending a process is offered in the “Processes” view only.
- **Passwords**: a banner counts the passwords to change and filters them; import, export and vault settings are under « ⋯ ».
- **Screenshot annotation**: tools are grouped, and sharing moved under « ⋯ ».
- **Work view sheet**: the arrangements are cards, a preview lets you drag the separator, sites are reordered by dragging and can be picked among the open tabs, and “Where to open it” is folded.
- **Print preview**: black and white is a box to tick, the pages field says how to write them, and the system dialog has a real button.
- **Site panel**: shorter tile names, blocked sites on their own row, the language asked of a site named beside it, and a single line when there is no cookie banner.
- **Graphics settings**: a bar offers to restart Lucium once a change waits for it, and “Graphics card” is greyed while drawing without it, or hidden on a machine with one card.
- **Rounded window size**: its own group, a description that announces the bands, and the full screen switch indented under it.

### Fixed

- **System high contrast**: About, the Extensions page, the floating video, the call window and the drawing bars now follow the system colours, and the chosen stroke colours stay visible.
- **Naming a folder or a profile on iPhone and iPad**: the button that confirms now stands out from “Cancel”.
- **Whole words at the largest text sizes on iPhone and iPad**: settings, synchronization, search engine, licenses and the list of tabs no longer cut their words.
- **Large text on iPhone and iPad**: site names in tabs, history, messages, lists and error pages are no longer hyphenated, nor is “Done” in the tabs.
- **Clearing a site's data on iPhone and iPad**: Lucium now keeps checking for two seconds and also erases a cache entry that shows up just after the erasure.
- **Private windows and the media controls**: what a private or guest window plays is no longer named in the media controls of the system (title, artist, picture, site); they show “Lucium” instead.
- **Deleting a profile**: when the system never answers the erasure (a keychain request waiting on screen), Lucium stops waiting after one minute, deletes the profile and says that what is left of its data will be erased at the next start.
- **Picture in Picture from a site’s button**: the floating window now shows the video the site chose, not a larger one playing on the same page.
- **Spotlight and favourites**: a tab opened from a favourite of the sidebar is no longer written to the Spotlight index, as the setting already says.
- **Messages in a split view**: they no longer cover the layout bar.
- **Shortcut for this site**: a local http:// address is accepted.
- **Menu of a page**: the right-click menu stays over the page, without covering the toolbar or the sidebar.
- **Searching “font” in the Settings**: the answer no longer says there is no choice of font above the “Page font” setting.
- **Site panel**: it now opens under the shield of the address, with its pointer on it, not at the right end of the window.
- **Task manager and private windows**: a page of a private or guest window can now be ended, after a warning if a form is being filled.
- **Graphics card in background scripts**: with strict fingerprint protection, the dedicated workers of a page no longer read the name of your graphics card through WebGPU.

### Security

- **Urgent updates**: publishing can now mark an update as fixing a flaw already exploited, so its notice says it.
- **Old update information**: update files published from this version on are valid for 90 days after their date; past it, Lucium warns you that a newer version may exist. Older files carry no expiry date and never trigger the warning.

## [1.1.29] - 2026-12-25

Client certificates, reading themes, text from scanned PDFs, translation of a typed text or of an image, Spotlight and Shortcuts actions, and redrawn settings pages. Lucium now blocks 114 known malicious extensions, and what you erase no longer stays in kept copies.

### Added

- **Share an annotated page**: the annotation bar has a “Share…” button; a sheet shows the picture of the page with your drawings, to copy, save or share.
- **Client certificates**: when a site asks for a certificate, a sheet lets you choose one or send none; « without asking again » is kept per site and can be forgotten in Settings › Privacy and security › Certificates.
- **Unit conversions in the command bar**: “5 km in m” gives the answer for length, mass, volume and temperature, computed on your machine; Enter copies it.
- **Differentiate without colour**: when this macOS setting is on, states that were told by a colour alone also get a shape or a sign.
- **Extension buttons in mini windows and web applications**: tick them for each extension in Settings; nothing is shown until you do, and unticking does not limit what an extension can already read.
- **Essential shortcuts**: “Help › Essential Keyboard Shortcuts” opens six cards, which light up when their keys are pressed.
- **Quitting with unsent input**: when several pages hold input that was not sent, one sheet lists them before Lucium quits.
- **“Share the page” menu**: copy the address, copy it as Markdown and the QR code (when that tool is on) come first, before the services of macOS.
- **QR code picture**: it can be copied or saved.
- **Page font**: choose a font of your system to replace the fonts of websites, with exceptions per site.
- **Share one tab in a meeting**: the sheet offers a tab (by default), a window or the entire screen. Sound is no longer ticked in advance, and a shared tab is marked in the sidebar.
- **Add an extension**: the sheet says which sites it will act on, in plain sentences, and that Lucium cannot limit them; technical names are folded.
- **Text of a scanned PDF** (macOS, Windows, and Linux with Tesseract and Poppler installed): a banner above a PDF without selectable text, on this computer or sent by a site, offers to recognize it on this computer; copy the text. In a split view, all of it stays in the pane of the PDF. A copy whose text can be selected is saved on macOS only.
- **Reading themes**: in reader mode, “Theme” offers Light, Sepia, Gray, Dark, Night and up to twelve of your own (background, text, links, font, size, line spacing, width), kept and chosen per profile; a theme that cannot be read (under 4.5:1) is not saved, and a nearby colour is proposed.
- **Reading themes on your devices**: with the settings ticked in Synchronization, the themes you created, and their names, can be synchronized with your iPhone.
- **Reopen a closed window**: File now lists the recently closed windows, so you can bring back the one you want.
- **Shortcuts actions (macOS 13+)**: open an address, new tab, read the open tabs. They follow the “Commands by lucium:// address” setting, off by default.
- **Reading tabs from a shortcut** asks in Lucium every time, without private tabs or locked spaces.
- **Spotlight (macOS)**: an option, off by default, finds your tabs and bookmarks from Spotlight, and on a second switch your recent history. Only titles and site names are written, never a private tab or a locked space; turning it off empties the index.
- **Translate a text**: a small window translates on your computer what you type, paste or drop; from a text field, it can put the translation back in place of your selection.
- **Translate an image or a region** (macOS and Windows): right-click an image, or drag over part of a page; the text is read and translated on your computer, and the translation is shown over the original.
- **Translation out of the box**: French to English and English to French work right after installation, with no download. The files add about 79 MB on disk.
- **Text of an image on Linux**: it can be copied and translated, with the Tesseract installed on the computer.
- **Updates of Lucium for Windows on ARM**: an ARM64 copy now has its own update address and its own installer. No update is published for it yet.

### Changed

- **First launch**: a single welcome; “See what Lucium can do” is at its last step.
- **⌃Tab**: each tab shows its title, icon and domain.
- **Command bar**: typing “close” or “quit” offers “Archive Tab”.
- **Clear everything**: the confirmation names the profile and the period.
- **Contrast**: buttons that are off, the red of the light theme, the hint of the cookie field and, on Windows at 100 %, the secondary text in the light theme are easier to read.
- **Font on Linux**: the interface font ships with Lucium.
- **Readability**: translation, translation of a selection (with “Try Again”), work views, the page of a crashed tab, buttons, field hints, and About on Windows.
- **Contour of fields**: the outline of fields and the track of a switch that is off are a little stronger, so that they stay visible on every ground.
- **Invalid certificate**: a plain page leads with **Back to safety**, then **Try again**; continuing, the certificate and the technical details are under **Advanced**, and the address says *Not secure*.
- **Crashed tab**: the page says the likely cause, warns that unsent form input is lost, and offers **Open the task manager**.
- **⌃Tab**: the panel is compact, and each card shows the title, the space and the site.
- **Clear browsing data**: “Clear everything” opens a sheet with a period and three boxes (history, cookies and site data, cache), each with its quantity. Over a period, only history is cleared: the engine cannot date cookies or the cache.
- **Translation**: “From” and “To” on one line, the engine and “nothing is sent” in one sentence, “Always translate” and “Never translate this site” in the panel. The bubble says “Translated into …” and a selection that fails offers a way out.
- One welcome at first launch: import, then the look, then what is set.
- **iPhone and iPad, legibility**: screens follow the largest text sizes better, confirmations become scrolling sheets there, and the state of the synchronisation reads under the name of the Mac.
- **iPhone held sideways**: a single row; the spaces and Settings are in the “···” menu.
- **iPad**: held upright, the tools are at the top with the current space; Settings open in two columns with their headings.
- **Contrast on iPhone and iPad**: texts, icons, rings, tile letters and swipe actions read better, in light, dark and with “Increase Contrast”.
- **iPhone and iPad**: the iPad sidebar works in portrait too, with popovers and two-column Settings.
- **iPhone and iPad**: a history screen by day, with swipe to delete and clearing by period.
- **iPhone and iPad**: error screens with an icon and words of their own for each kind of failure.
- **Web application window**: the bar keeps back, reload and a ⋯ menu (copy address, open in Lucium, reload, text size, permissions); off the site, the host is shown with “Open in Lucium”; ⌘L shows the address, read only.
- **Report a Problem**: a “What happened” field, the size of the report, “Copy Report” and “Save…” buttons; “Open the Community Page” copies the report first and says so.
- **Set up in a few questions**: eight questions instead of the whole series, then a summary of the eight answers before “Apply”.
- **Space theme**: the background of the sidebar (none, colour, picture or video) is chosen in the panel, with the videos by name, their framing and their playback.
- **Discover Lucium**: the path says where to find each feature and shows how far you are; the tip moves to the next one without disappearing.
- **Shortcut help**: the search says it also finds keys, and the Settings open the shortcuts on their search field; an empty shortcut reads “None”.
- **“Leave this page?”**: the question and its buttons say what will happen, with the host of the site in bold.
- **Recent files**: each row gives the folder and the age, the type of file, and a file that is gone stays listed, greyed.
- **Toolbar**: the sheet shows each button once; ⌥↑ and ⌥↓ move it, Backspace removes it.
- Search engine suggestions while typing are off for a new profile.
- The command bar has one named size, and ⌘-click is a choice.
- **Settings pages redrawn**: Navigation, Downloads, Extensions and tools, Keyboard and mouse, Profiles and Optional features follow the new layouts, with shortcuts drawn as keys, a list of profiles with named buttons and feature counts in the filter.
- **Deleting a profile in use**: Lucium now asks where its spaces go, then deletes it.
- A shorter toolbar; capture, split view and developer tools are in “⋯”.
- Downloads show in the bar while one runs.
- The strip under local sites is off unless you keep it in Settings.
- “Clear Cache and Reload” is no longer in the bar by default; it is in “⋯”.
- **Protected videos (DRM variant)**: the request that updates the Widevine module no longer carries the name or the version of Lucium.

### Fixed

- **Menu bar on Linux**: after a change of language, a single bar stays on screen.
- **Secondary windows on Windows and Linux**: Settings, About, the mini window and the task manager no longer show a menu bar.
- **Sharing a window on Windows and Linux**: the pass-through mode, which only works on a Mac, is no longer offered there.
- **macOS permission requests**: camera, microphone and location are now asked with a sentence of Lucium, in the language of the Mac.
- **Readability of hovered rows**: the small text of a row under the pointer keeps enough contrast in the sharing window, the media player and the Features page.
- **“theme” in the command bar**: it now offers the appearance page of the Settings.
- **Bookmark import**: the report and its undo now count bookmarks, not pinned tabs.
- **New space on iPhone and iPad**: Save stays off while the name is empty.
- **Lock on iPhone and iPad without a passcode**: the switches are off and the screen says why.
- **Menus of the foot of the sidebar**: each one now stands above its button, also when it is opened from the keyboard.
- **Permission question of a container tab**: it now names the container the answer is for.
- **Permission question**: a very long address is no longer covered by the text below it.
- **Clear this site’s data on iPhone and iPad**: a cache entry that was still being written when the data were erased is now erased too.
- **iPhone and iPad**: links that open a new window and the dialogs of pages now respond.
- **iPhone and iPad**: pictures and history of tabs stay out of the device backup, and the web inspector is off in released versions.
- **Downloads with a very long name**: on Linux and macOS, a file whose name is too long for the disk is now saved under a shorter name, with its extension, instead of failing.
- **Show in Folder**: the menu of a download follows the language of the interface.
- **Default browser on Linux**: the button now also tells the desktop, which Xfce needs to take Lucium as its browser.
- **Menu bar on Linux after a change of language**: the bar is now drawn again from empty, so that the words of the two languages are no longer painted one over the other.
- **Linux and Windows**: the annotation sheet no longer offers to open the capture in Preview, a macOS app, and the four pane proportions all fit in their menu.
- Mini window and web apps: the buttons of the header answer to clicks again (“Open in Window”, copy address, reload, pin).
- Mini window: “Open in Window” no longer closes a page that cannot become a tab. The window stays open and says so.
- **Text from an image on Windows**: a first reading that is slow to start now gets 150 seconds instead of 90 before it is given up.
- **Recent files offer**: its setting now says that pages already open must be reloaded.
- **Filter lists**: a failed update is said once, with “Try again”.
- **Empty Settings pages**: a subpage whose function is off says so and offers to turn it on.
- **Sites without gestures or Vim keys**: an empty list says how to fill it.
- **Tweaks**: the names of the fonts are no longer cut.
- **Customize Toolbar**: the sheet no longer says that every removed command stays in the ⋯ menu.
- **Translation models**: installing a language no longer fails with "http 406".

### Security

- **Icons of sleeping tabs**: the icon of a tab not loaded since the launch is now asked without cookies; a site behind a sign-in shows a letter until its tab is opened.
- **What you erase no longer stays in kept copies**: clearing a profile's history, "Clear everything", "New identity" and deleting a profile now remove the copies of the profile made before updates and clean the copies of the session and of the state. When a copy cannot be cleaned, Lucium says so.
- **Proxy**: a proxy set in Settings now holds WebRTC too.
- **Local files**: an extension you click can no longer capture them, and a web page can no longer send its tab to one.
- **Updates**: on macOS, a staged update that is not the version offered is dropped.
- **Launch**: the application refuses more command-line switches.
- **Malicious extensions are now blocked**: Lucium refuses, and turns off, 114 extensions that steal identities or sessions or add a backdoor, as listed by [Socket on 13 April 2026](https://socket.dev/blog/108-chrome-ext-linked-to-data-exfil-session-theft-shared-c2) and [on 23 December 2026](https://socket.dev/blog/rust-steam-chrome-extensions). The list ships with the application; nothing is downloaded or sent.
- **Extensions on the Chrome Web Store**: the content scripts of an extension installed from the store no longer run on the store’s own pages. An extension for which this cannot be ensured is not loaded, and an update of it is not applied.
- **Graphics card hidden from WebGPU too**: with strict fingerprint protection, WebGPU no longer names your graphics card, as was already the case for WebGL.
- **Provenance of the Windows and Linux files**: those built from now on can be checked with `gh attestation verify`, which names the sources and the run that built them. They remain unsigned.

## [1.1.28] - 2026-12-24

Capture, downloads and split view join the toolbar, the Extensions page gets a Store tab and better tools to debug an extension, and iPhone and iPad offer clearer error screens and history. Many fixes to passwords, extension proxies and large text.

### Added

- **Debugging an extension**: copy the details of a line (level, source, place, time and message), see what came just before an error, filter by level with counts, mark an error as known noise (kept on this computer), and start a stopped service worker.
- **Store tab on the Extensions page**: next to Installed, it shows the Chrome Web Store inside the page, to browse and add extensions. Nothing is contacted until you open the tab; links that leave the store open in a tab.
- **Toolbar buttons**: capture, downloads and split view now stand in the toolbar, before “More actions”; each can be moved or taken off in “Customize Toolbar…”.
- **More buttons to add**: reader mode, floating window, translate, annotate and share wait in the palette of “Customize Toolbar…”.
- **More actions**: the menu also offers clearing the site cache, downloads, reader mode and the floating window.

### Changed

- **Northern lights background**: its sky is darker, so the text of the sidebar reads better over it.
- **Clearing a site’s cache**: the confirmation button now reads “Clear and reload”.
- **Clear site data**: the button of the site panel now shows a bin, like the sheet it opens.
- **Errors on the Extensions page**: they stay folded behind “Show errors”, their count is no longer a red badge, and only a line proven to come from Lucium is labelled “from Lucium”.
- **Extension proxy**: one mark at the foot of the sidebar replaces the banner; it opens a small bubble to stop the proxy or open the extension, the error page of the proxy can stop it too, and the notice of a proxy given back shows the whole name of the extension.
- **Error screens on iPhone and iPad**: each one now offers the action that helps (change the address or search for it, go back, delete the cookies of the site, or try again).
- **History on iPhone and iPad**: pages are grouped by day, addresses are easier to read and no longer cut inside a name, and a swipe removes a page after asking.
- **Annotate icon**: it is now a pencil.

### Fixed

- **Extensions and the blocker**: the requests an extension makes itself are no longer cancelled by the Lucium blocker, which showed as network errors in the extension.
- **Refused launch on a Mac**: a box now says why Lucium does not open, instead of closing without a word.
- **Extension proxy login**: when the proxy refuses the login, the extension is asked again, twice at most. A password refused that way is not tried again for the other requests for half a minute.
- **Readable texts on iPhone and iPad**: secondary texts, field hints and button labels keep the contrast of the Mac version in the light and dark appearances, and one accent colour is used everywhere.
- **Pairing screen on iPhone**: “Pair” is now the main button, and the code to compare is shown in two groups of three, on the Mac too.
- **Tabs on an iPhone held sideways**: the list of tabs has room again, with one bar at the top and two columns.
- **Bottom bar on an iPhone held sideways**: it now takes a single row, with the spaces in a menu, and slides away as the page is scrolled down.
- **Very large text on iPhone and iPad**: words are no longer cut in the middle, the chips and the search field of the command bar grow with the text, and row icons sit on the first line.
- **Codes are not usernames**: on a sign-in form, a field asking for a code, a PIN or a token is no longer filled with your username, nor saved as it.
- **Filling the identifier alone**: a field named for a code, a PIN, a password or a token is now left empty.
- **Ready styles**: they now keep your density and shape, and only set the scheme, the accent colour and the side of the sidebar.
- **Video background notice**: it no longer appears when no space has a video background.

## [1.1.27] - 2026-12-23

You can customize the toolbar by drag and drop, clear the cache of the site on screen with one button, copy the text of an image, save appearance styles, and pair an iPhone with clearer steps. Density and shape of the interface, a still image under video backgrounds when the Mac saves energy, a task manager that lists every window, and many display and quit fixes come with it.

### Added

- **Pairing an iPhone**: the address and the code are copied in one click, and “New code” replaces a code.
- **Copy and paste in the command bar**: two buttons at the right of the field, “Copy Address” (over a page) and “Paste and go”, which opens the address on the clipboard or searches for its text. Both are also under the “Actions” filter.
- **Drag and drop in the toolbar**: drag Reload, Site info and Extensions along the bar, or out of it to remove them; the “Customize Toolbar…” sheet has a bar and a palette, used with the pointer or with Space and the arrows, and announced by VoiceOver. Escape cancels.
- **Customizable toolbar**: "Customize Toolbar…", in "More actions", hides the buttons you choose and puts Reload, Site info and Extensions on either side of the address, from the keyboard with Move up and Move down.
- **Density and shape of the interface**: in My Lucium › Interface, “Density” (Compact, Standard, Airy) and “Shape” (Rounded, Sharp). Standard and Rounded, the defaults, change nothing. Web pages are not affected, and the appearance file carries both settings.
- **Still image for video backgrounds**: with Reduce motion (macOS or Lucium) with the battery saver, in the Mac’s Low Power Mode or on a low battery, the video becomes a still image, with a “Still image” label in place of the buttons. A setting lets the video keep playing in these energy saving cases.
- **Pairing errors on the iPhone**: a button under each error to try again, read a new code or open the iOS settings.
- **Pairing on the iPhone**: a screen says the Mac is paired, with its name, instead of the sheet closing by itself.
- **iPhone in Spanish**: the whole iPhone application, pairing with a Mac included, is now in Spanish.
- **Sign-in in two steps**: on a page that asks for the identifier first, filling now writes the identifier alone; the password is filled on the next screen, on request.
- **Full screen in a Space of its own**: on macOS, a setting (off by default) sends a page in full screen to its own Space; the window stays where it is and Escape brings the page back to its tab.
- **Your latest files when a site asks for one**: an option, off by default, in Settings › Downloads and files. A sheet of Lucium offers the latest downloads and captures the field accepts; nothing is sent unless you attach it, and never in private browsing.
- **Several keywords at once**: “Shortcut for this site” takes several keywords, separated by spaces or commas, and names those already in use without blocking the others.
- **My styles**: in the theme panel, save up to 20 appearance styles, rename them, export them as theme files and import them.
- **Copy the text of an image** (macOS and Windows): right-click an image and choose “Copy Text from Image”. The system reads it, on your computer: nothing is sent. Not available on Linux.
- **Clear this site’s cache and reload**: a button beside Reload (also ⌥⌘R) clears the cache of the site on screen and reloads it, leaving cookies and passwords alone. It asks before clearing; Cancel is the default.

### Changed

- **Picture in Picture**: the floating window comes back with its last size and place after a restart of Lucium.
- **Save a report** (resource panel and task manager): one click writes the file in Downloads, with a way to show it in the Finder. It now lists the domains of the open tabs, never their titles or full addresses.
- **Synchronization folder refused**: the Settings explain it and offer “Try again now”. After three failures in a row, Lucium stops retrying and says what to do.

### Fixed

- **Pairing an iPhone**: an error message stays readable, an expired code and a failed attempt are said, with “New code”.
- **Appearance per space**: a space set to Light or Dark is now drawn that way in the mini window opened on its command bar, in the call mini window, on tooltips, on the address bubble of a link and on the full screen notice, whatever the theme of the computer.
- **Downloads with the sidebar on the right**: the panel opens towards the page, stays inside the window and no longer cuts off its header.
- **Disk access announced**: at first launch, the import step says which browser needs Full Disk Access before you choose.
- **Focus schedule days**: the chosen days now stand out from the others, and stay readable while the schedule is off.
- **What’s new**: the link of the About page opens the latest published version, not the list of releases.
- **Quitting with a menu open**: the open menu now closes when the quit question appears.
- **Quitting Lucium from the background**: on a Mac, Lucium now comes to the front to ask its question, instead of asking where you could not see it.
- **Texts and preview**: the title of the resources panel is whole, the foot of the command bar is shorter, the quit question reads better, and the live preview is dark when the space is.
- **Disabled buttons in Settings**: their label stays readable in the light and dark schemes.
- **Pressed primary button in Settings**: the label stays readable while the button is pressed with the keyboard.
- **Segmented choices in the dark scheme**: in Settings, the chosen segment is now lighter than the others instead of darker.
- **Settings subpages**: the page title no longer shows a focus ring when the page opens.
- **Sharp text over a video background**: the shadow that blurred the titles is gone; an even veil now sits behind the sidebar.
- **Background video**: the tooltips of its controls now show, including why the pill says “Still image”.
- **Shared folder synchronization**: a file that Windows or the network holds open no longer stops the whole reading, and a failed synchronization is now said in the Settings with its error code.
- **Tab overview**: a site whose icon does not load shows its letter instead of a broken image.
- **Task Manager**: the columns and the buttons at the bottom no longer run out of the window.
- **Task manager**: "Put to sleep" no longer says a tab is asleep when it stayed awake, "Undo" after "Close tab" brings the tab back to the window and place it was closed from, and sleeping tabs show no negative process id.
- **Task manager**: with windows that have their own tabs, the tabs of every window are now listed by name, counted like the report does, and can be put to sleep or closed.
- **« Apply to all spaces » in the theme panel**: the link stays readable when there is only one space and it cannot be used.
- **Theme panel**: it closes when you click beside it, on the page or the sidebar, and keeps your choice.
- **Full-page capture of a zoomed page**: the picture is no longer cut on the right and at the bottom when the page is zoomed, and the window of the capture widens to take in a scrolling block whose content is wider than it.
- **Proxy of a removed VPN extension**: uninstalling or switching off the extension that drives the proxy now gives the connection back, instead of leaving every page of the profile blocked, and a message says so. A route an earlier version had left blocked is given back at the first launch.
- **Stopping the proxy of a VPN extension**: the shield icon now stays at the bottom of the sidebar as long as the proxy is in use, and a click brings back the banner with “Stop”. Private windows do not show it.
- **Settings opened on the application icon**: the icon grid now shows right under the live preview, instead of further down the window.
- **Erase button in Settings**: it now stays red when hovered or pressed.
- **Theme panel links in the dark scheme**: they stay readable on hover.

### Known limitations

- **Full-page capture of a capped block**: it can still cut on the right a scrolling block that the page caps and centers with `max-width`.
- **Proxy shield in private windows**: private windows do not show it.

## [1.1.26] - 2026-12-21

You can look inside a closed folder without opening it, follow GitLab merge requests in live folders, open email links in your web mail service and save the state of the resources to a local file. Synchronization by folder now asks for both the pairing code and the passphrase, and many protections are tighter: imports, downloads, extensions, site icons, local pages and data clearing.

### Added

- **Look inside a closed folder**: rest the pointer on a closed folder in the sidebar, or reach it with the keyboard, and a card lists its tabs (titles and sites). Type to search by title or address, click a tab to show it without opening the folder; Esc closes the card.
- **GitLab merge requests in live folders**: a live folder can now follow the open merge requests of a project on gitlab.com or on a GitLab host you name, or, with a personal access token kept sealed by this Mac’s keychain, your own. The token is optional and goes to that host only; live folders stay off by default.
- **Save the resource state**: a button in the resource panel writes a local file with the memory of each process, the number of tabs and the version, without any title or address.
- **Email links in your web mail service**: in Settings › Navigation, give the address of your web mail service and a click on an email link opens it there. Off by default.

### Changed

- **Folder synchronization in two steps**: the first device chooses the folder and types a passphrase once, then Lucium shows a pairing code to copy. The next device pastes the code and types the same passphrase: both are needed to open the folder.
- **Older folder groups can still be joined**: a group made before 1.1.26 has only a passphrase or only a pairing code. The link « My group has no code », under the code field, joins it with just that one.

### Fixed

- **Lucium did not open on macOS (1.1.25)**: the check of its own files at launch could not read the application archive and ended the launch in silence. A 1.1.25 already installed cannot update itself: install this version by hand.
- **Passwords panel after an automatic lock**: when the vault locks itself while the panel stays open, the panel now empties within fifteen seconds instead of waiting for the window to take the focus back.
- **Page reading a permission in a loop**: the browser is now asked at most once a second per permission, so a page that reads `Notification.permission` over and over no longer slows the interface down.
- **Screen sharing picker**: the sheet now waits half a second before it takes an answer, and a held-down Enter key never shares, so a stray key or click as it opens can no longer share your whole screen.
- **Escape in the Tweak editor**: the key closes the editor again after its focus was lost, for example after renaming a Tweak.

### Security

- **Private keys in pull requests**: the secret scan now also fails on a private key (an Apple `.p8`, a `.p12`, an SSH key) that no service can verify.
- **Clearing the data forgets the certificate exceptions**: erasing everything, or deleting a profile, now also forgets the sites you let through with « Continue anyway » (in the profile and in its containers) and closes the open connections, so they are asked about again.
- **Extension version checked before install**: a package whose manifest version is not one to four numbers separated by dots is refused before it is unpacked.
- **Download names**: the characters that reorder a name on screen are no longer shown or kept in the proposed name, so a file can no longer pass its extension off as another.
- **Imported bookmarks**: a bookmark or history address that carries a password (`https://name:password@host/`) is left out instead of being copied.
- **Imports from other browsers**: a bookmarks file nested absurdly deep, or larger than 16 MB (8 MB for a session), is refused before it is read.
- **History import**: a history database whose table is a virtual table is refused.
- **Local pages and your machine**: a script of a page opened from a file can no longer send a write (any method but GET and HEAD) to your computer or your local network; the request is refused before it leaves. A form the page submits still leaves, as from any site.
- **Site icons**: downloading an icon never sends the profile's cookies to another host than the page's, and a redirection is followed only to a public host or the page's own, three hops at most.

## [1.1.25] - 2026-12-21

A call in progress can go to the floating window when you leave its tab, each space can have its own search engine, and site shortcuts take a keyword that starts with a comma and a list of up to 200. Synchronization between devices gets a pairing code and is ready for Windows and the iPhone (not tried there yet). Exports are kept private, synchronized addresses carry no credential, and the built application checks the scripts it keeps beside its archive at launch.

### Added

- **Call in the floating window**: leaving the tab of a call in progress moves its page to the floating window, never in private browsing or on a locked space; a setting turns it off.
- **Site shortcuts**: a keyword may start with a comma, so one site can answer to both “net” and “,net” (one line per keyword).
- **Site shortcuts**: the list now holds up to 200 (50 before), and an addition refused because it is full is now said.
- **A search engine for each space**: the customisation panel of a space lets you pick its own search engine for the command bar and the address bar; "The profile's engine" goes back to the profile's one. Private windows and automations are unchanged, and the choice stays on this Mac.
- **Pairing code for the synchronization folder**: the first device draws a random 128-bit code and shows it; the others paste it to join the group, with no server and no account. The code is the key of the group: kept in memory only, never written or sent. “Change the code” draws a new one. A passphrase still works for an older group.
- **Sync by folder, ready for Windows**: Help › « Sync Between Devices… » opens the synchronisation page on every system, and a folder on a drive (`C:\…`) or a network share is accepted. Not tried on a PC yet: the test between a Mac and Windows is still to be done.
- **Windows PC to iPhone on the local network, ready**: the synchronisation contract accepts a Windows PC next to the Mac, and the settings page tells the person to answer Windows’ firewall question (Lucium adds no firewall rule itself). Not tried on a PC or an iPhone yet: the test is still to be done.
- **Background videos on Windows**: the twenty-two videos of Lucium for the background of a space, and their posters, are now in the Windows package, as on macOS and Linux.

### Changed

- **Synchronization rule widened**: the folder synchronization, without server or account, is now allowed between all the devices of one person. The folder on Windows and three devices or more are planned, not built.

### Fixed

- **Language of the error page**: the page shown when a site does not load now declares the language of the interface, so a screen reader reads it with the right voice in English and Spanish.
- **Sharing sheet in the wrong language**: « Share with … » is now drawn in the language of the interface from its first opening, instead of showing English for a moment.
- **Synchronisation between three devices no longer shuffles your tabs**: when a Mac, a Windows PC and an iPhone meet two by two, the order of the tabs is the same everywhere and stops moving once nothing changes. A field named like a cookie, a session, a password or a token is never sent nor accepted by the synchronisation.
- **Extension user scripts survive a power cut**: what an extension registers with user scripts is now written to the disk before it replaces the saved file.

### Security

- **Exports kept private**: an exported data file or space is now always readable by you alone, even when it replaces an older file, and a failed export no longer destroys the previous one.
- **Synchronised addresses carry no credential**: an address with a user name and a password is no longer sent or accepted by the synchronisation, and the parameters that hold a token (`token`, `access_token`, `code`, `key`, `sig`, `session`…) are taken off, in both directions.
- **Scripts beside the archive checked at launch**: the built application now compares the scripts that `app.asar` leaves outside itself (the page preloads) with the SHA-256 the archive keeps of them, and does not start if one was changed. On macOS only for now.

## [1.1.24] - 2026-12-18

A link can open in a split view, any web page can go to the floating window, the card of a hovered tab moves beside the sidebar with quick actions you choose, and each space can set the speed of its video background. The floating video has all its controls in one bar again, the processor figures now show the share of the whole processor, and Lucium writes less often to the disk and downloads lighter.

This version is published for macOS on Apple silicon only: Windows and Linux (unsigned beta) stay at 1.1.23, and there is no Intel (x64) build of it.

### Added

- **Cancel a full-page capture**: a capture of a very tall page now shows its progress after a second, with a Cancel button; Escape works too, and nothing is saved.
- **Open a link in a split view**: the menu of a link opens it beside the page on screen.
- **Change password**: each https login in the passwords panel has a button that opens the site’s page to change it; nothing is requested before the click.
- **Show in floating window**: a web tab’s menu puts its page in a window that stays on top, even without camera or microphone.
- **Sites in a floating window**: Settings › Tabs and windows › Floating window; leaving a listed site’s tab opens it by itself.
- **Actions of the tab card**: choose up to fourteen actions of the right-click menu and their order (Settings › Tabs and windows); beyond five, the others are under “⋯”. “Close tab” is always there.
- **Settings of the tab card**: the card of a hovered tab can be turned off, and its picture of the page too.
- **Tweak gallery**: the settings of Tweak sharing lead to the gallery of lucium.app, opened in a tab on a click.
- **Video background speed**: in “Customize space”, a slider sets it from 0.25× to 2× for each space.

### Changed

- **History written less often**: visits are written to disk 30 seconds later instead of 2, and always on quit; a crash can lose the last 30 seconds of visits, while what you erase is still written within 2 seconds.
- **Lighter windows**: each window of the interface now loads the texts of the language it shows, not all three.
- **Smaller download**: the application no longer carries the source files and source maps of the libraries it uses.
- **Processor figures**: the resources panel, the task manager and the card of a tab now show the share of the whole processor (100% means every core is busy), no longer of one core.
- **Fewer disk writes**: a page that keeps changing its title or icon no longer makes Lucium rewrite its whole state every second; these changes alone are written within 15 seconds, and always on quit.
- **Tab card**: the card of a hovered tab now opens beside the sidebar, over the page, with the picture of the page, one line for the site and its memory, and icon buttons.
- **Imported Tweaks start off**: from a file or a pasted link, a Tweak arrives switched off, its CSS included; you turn it on once you have seen it. This holds for a file of several Tweaks too: importing your own “Export All” backup again brings them all in switched off.

### Fixed

- **Media player on a long live stream**: −10 s and +10 s are no longer offered when the stream reports a made-up length (Twitch), where the jump could freeze the video.
- **Automatic Picture in Picture keeps working after “Back to tab”**: taking a video back to its tab was counted as closing the floating window, and after two of them that site (Twitch, for example) no longer floated by itself until Lucium was quit.
- **Picture in Picture on a live stream**: “Go to live” no longer freezes the video. It is no longer offered on Twitch’s long streams, and elsewhere only when the video is behind and everything up to the live edge is already downloaded.
- **Picture in Picture, one bar at the foot again**: in the floating video window, every command (play or pause, sound, −10 s and +10 s, live edge, speed, keep on top, full screen, back to tab, close) is back in a single bar at the bottom, as in 1.1.20, on recorded videos and live streams; the progress bar stays.
- **Picture in Picture**: “Looking for the video…” no longer stays over a video that is playing; the floating window gets its state without the pointer having to pass over it.
- **Resource panel**: “Other processes” now says how many awake tabs it holds and how much memory they use.
- **Scrolling the resources panel**: the panel now scrolls with the wheel and the trackpad wherever the pointer is on it, and with the keyboard down to its last button.
- **Resources panel**: on a hovered or focused tab row, the memory and processor figures no longer show through around the sleep and close buttons.
- **Sheets of the Settings**: a sheet such as the lock phrase is centred under the title bar and its veil covers the whole window.
- **Sheets at another panel size**: with panels drawn larger or smaller, the sheets of the main window are centred on the page again.
- **Tab card closing too early**: moving the pointer to the card of a hovered tab no longer closes it or swaps it for the next tab's.
- **Task Manager at its smallest size**: processes stay listed and the memory column is no longer cut off; the minimum height of the window is a little taller.
- **This Mac**: on macOS, every sentence about the machine you are using now says “this Mac”; Windows and Linux keep “this computer”.

## [1.1.23] - 2026-12-17

The floating video window gets a full-screen button, a real progress bar and a speed button, and a long Twitch live stream is a live stream again. Eight new videos of Lucium can sit behind a space. The tab menu's « More » opens sleep, auto reload and reminder as submenus, and the two buttons of a site permission prompt have the same weight. Many small readability fixes from the graphic designer's review of 1.1.22, and engine checks that no longer fail now and then.

Windows and Linux stay an unsigned beta, with no stable automatic update: download the new version by hand. What this version adds has not been tried on a real Windows or Linux machine. Intel Macs (x64) are still a beta, never tried on an Intel Mac.

### Added

- **Picture in Picture, a full-screen button**: the floating video window has a button (and the F key) that fills the usable area of the screen; the same button, F or Escape gives the window its place and size back.
- **Eight new videos of Lucium for the background of a space**: four in a game-room mood and four from nature (dunes, cherry trees, lavender, a waterfall), each with its own veil and text colour.

### Changed

- **Tab menu, « More »**: « Put to Sleep », « Auto Reload » and « Remind me » open as submenus instead of spreading their choices into the list; nothing is removed.
- **Tab menu, « More » order**: the groups follow the designer’s order (sleep, reload, reminder, read later; icon and site; windows; order; archive), and « Put to Sleep » has a separator before its two « keep awake » marks.
- **Site permission prompt**: « Allow » and « Deny » have the same weight (both secondary buttons), so neither answer is pushed.
- **“This Mac” on macOS**: the sentences that speak of the machine itself say “this Mac” on macOS again, and keep “this computer” on Windows and Linux.
- **Capture menu**: the menu now comes out of « Capture » in the ⋯ menu, with an icon, a one-line help and the shortcut keys shown one by one for each action, a note on what comes next, and a new « Open the Screenshots Folder » entry; the full page is greyed out on a PDF, with the reason written.
- **Resources ring**: the panel fits the sidebar, with a one-line title, each tab's site under its name, sleep and close only on hover, and no thin bar.
- **Shorter “More” menu on a tab**: the archive entries now sit under “Archive ›” and the ways of opening a page under “Open In ›”. No command is removed.

### Fixed

- **Engine checks that failed now and then**: the checks of the locked windows, of the media player bubble and of the private Markdown export now wait for the real state of the window (the page it shows, the moment the pointer was seen, the keyboard held by the bar) instead of its title or a fixed delay.
- **Text in small windows**: the Settings, About, call, floating video and mini windows lower their text by up to 3 px when they are made smaller than their opening size (never under 11 px); at their opening size nothing changes.
- **Annotation timer**: the delay of the automatic clearing is now a badge at the bottom right of the timer icon.
- **Theme panel**: it is put away when an annotation starts, instead of staying over the page.
- **Video preview in the theme panel**: a video that Lucium comes with (the synthwave road, for one) shows its picture until its first frame is drawn, instead of an empty box.
- **Window menu**: « Minimize » and « Bring All to Front » are now written in the language of the interface.
- **Launch warning**: the log no longer reports 11 listeners of the quit (MaxListenersExceededWarning); they were expected, not a leak.
- **Sidebar foot over a picture or a video**: the name of the space and the buttons at the bottom now stand on the picture, like the rest of the sidebar, so they read in light as in dark.
- **Settings footer**: « No setting changed » and « Nothing was changed in this category » are written in the secondary text instead of an almost invisible grey.
- **Bubbles of the buttons at the foot of the sidebar**: they stand above the name of the space and no longer hide it, and never go wider than the sidebar.
- **Error page**: pointing at « Try again » no longer shows an internal address in the link bubble.
- **Segmented controls in the dark theme**: the chosen segment is now the lighter one, with an edge, instead of the darker one.
- **Downloads panel**: the header stays on one line, with « Clear all » and « File library » side by side.
- **Space theme panel**: theme names are no longer cut inside a word (two lines at most, the whole name in a tooltip), and « Hue » and « Texture » are easier to read.
- **Page annotation bar**: it stands 12 px inside the page, on the side chosen in « Bar position », and no longer covers the sidebar.
- **Picture in Picture, a real progress bar and the speed**: in the floating video window, the progress bar at the foot can be clicked, dragged and moved with the arrow keys to go to any point of a recorded video, and a speed button (0.5× to 2×) joins the time. A live stream keeps « Live » and shows no progress bar.
- **Picture in Picture, a long Twitch live stream is a live stream again**: a live stream whose player reports an absurd finite duration (a stream live for hours on Twitch) is recognised as live: no ±10 s, no made-up time left, no progress bar, « Live » instead.
- **Buttons at the right of a row over a video of Lucium**: each gets a dark background of its own, from 0 to 40 % depending on the video, so that its icon reads over a bright picture.
- **Task manager in a small window**: the text now follows the width of the window instead of staying large, the filter and the buttons of the foot no longer overlap, and the process-id and space columns give way when the window is narrow.
- **Resources panel**: the "Free now" cards stay readable when there is nothing to free, the panel is up to 320 px wide, never wider than the sidebar, with its title on one line, the tab name wins over its place and address, and "Collapse all" looks like a quiet link.
- **Full-page capture**: a page taller than 16,000 px is now captured whole, in strips joined into one picture, also on a Retina screen (the strips are cut for the screen scale); only a very large safety bound (100,000 device pixels tall, 250 million pixels) still cuts it, and says so.
- **Full-page capture on a PDF**: "Capture Full Page" is now greyed out on a PDF opened from a web address, not only on the address of the viewer itself.
- **Picture in Picture, readable controls over any video**: in the floating video window, each command (−10 s, pause, +10 s, sound, buttons at the top) has its own dark ground, and the time, the title, the speed and the progress bar sit on a dark panel, so they read over a white, a yellow or a black video.
- **Picture in picture**: the « Looking for the video… » banner no longer shows over a video that is already playing in the floating window; it only shows while no video has been found yet.
- **Resources panel**: the "Free now" cards with nothing to free are no longer faded in the dark scheme; their text is at least 4.5:1 in both schemes.
- **Address field width**: the address field now fills the whole bar between the padlock and the link button, so a click anywhere in it opens the entry.

### Known limitations

- **App icon in the ⌘Tab switcher**: the icon chosen in Settings shows in the Dock, the Finder and Launchpad, but the ⌘Tab app switcher keeps the app’s original icon (macOS reads it from the signed bundle, which Lucium does not modify); Settings now says so.

## [1.1.22] - 2026-12-16

The redrawn interface reaches the rest of the window: sidebar, sheets, menus, split view, captures and floating windows. Also new: finding a page again by the text it held (off by default), ready styles and accent colors in “My Lucium”, synchronization between your Macs through a folder you choose (off by default), and the memory gauge is back. Security: with the search in page contents on, versions 1.1.6 to 1.1.21 wrote to disk the text read in private windows; this version erases it at launch.

Intel Macs (x64) are still a beta, never tried on an Intel Mac; Netflix and Touch ID are not checked there.

Windows and Linux stay an unsigned beta, with no stable automatic update: download the new version by hand. What this version adds has not been tried on a real Windows or Linux machine. If you come from 1.1.16, what the 1.1.17 to 1.1.21 sections below say about your system is new to you too.

### Added

- **Ready styles**: four styles in “My Lucium” (theme, accent color, sidebar side), your own appearance kept as a style, and a way back to the appearance you had.
- **Accent color**: six colors, readable in light and in dark.
- **Space colors**: “My Lucium” says which ones are hard to read, and a warning with “Fix” shows in the Theme panel and in “Customize Space”. On an “auto” theme, “Fix” applies to the appearance on screen and sets the theme to it; the colors Lucium gives a new space are not reported.
- **Appearance as a file**: export and import, with a preview of what changes before it is applied; nothing is sent anywhere.
- **Cookie banners refused for you**: a new profile now clicks “Reject” on known consent platforms, never “Accept”; a banner with no safe refusal button is hidden. Existing profiles keep what they did; Settings and the site panel offer Refuse for me, Hide or Leave.
- **The memory gauge is back**: the ring after Downloads and its “Resources” panel return (the heaviest pages, now with their address under their name, sleep, close, “Free up now”), with their setting in Settings › My Lucium; the gauge is on by default, as in 1.1.20.
- **Find a page again by what it said**: the command bar lists the visited pages whose text holds the words typed, and the History panel gains a “Page text” choice with space and date filters; off by default, offered at the welcome and in “What’s New”.
- **Settings of the search in pages**: excluded sites, spaces one by one, size of the index and a confirmed erasure; the text stays on this computer and goes with the history.
- **Read Later**: each page shows its estimated reading time and how far you read it, and “Mark all as read” marks the whole list.
- **Live folders**: articles you have not opened stand in bold with a dot, and the folder shows how many are new.
- **Import**: the report of an import has “Open the imported space”.
- **Offline page**: it reloads by itself when the connection comes back.
- **Reload from the Today menu**: a right-click on “Today” offers to reload the tabs of this space, or all the tabs of all spaces.
- **Synchronize your Macs through a folder**: in Settings › Downloads and files › Synchronization, each Mac writes an encrypted file into the folder you choose (spaces, folders, favorites and pinned tabs), with no connection by Lucium; off by default.

### Changed

- **Theme panel**: a row of ready themes, “All themes” for the full list, the color before the background media, and the real sidebar previews a theme under the pointer.
- **Space in the default color, in dark**: its dot and tile take a lighter purple that shows on the sidebar.
- **New look for captures and the mini window**: The capture zone, the annotation sheet and the mini window follow the new design: dimensions and keys shown while you choose an area, the date of the capture above it, and a closable archiving banner at the foot of the mini window.
- **Actions under the chosen zone**: A captured zone offers Copy, Annotate, Save… and Cancel; the annotation sheet also opens the capture in the Library.
- **Memory panel, web panel and notices**: The memory gauge says its level (normal, high from 25%, very high over 50%) in words and colour, the web panel has a row of the space’s sites, and a notice with something to read and answer appears as a card at the middle of the page.
- **Web panel, notices and memory completed**: The web panel goes back, reloads and opens in a tab, card notices are shown one by one, and the memory panel puts the listed tabs to sleep at once.
- **New look for the surfaces around the page**: Find and replace, Glance, the Markdown block picker, the full-screen notice, translation, automatic refresh, the JSON view and About follow the new design. Find and replace shows « x of y » and how many replacements « All » would make.
- **New options**: "Whole word" in Replace, reload only while the tab is visible, share of the page translated, Markdown block count (navigation and ads left out at first), "Save…" in the JSON viewer, update status in About.
- **Tab grid**: Delete or ⌫ on a card archives the tab, as ⌘W does, instead of closing it without a trace.
- **Extensions page**: it uses the width of the window, with one to three columns of cards, and the "Enabled" pill stays beside a long name.
- **Archive and history buttons**: their right click now also offers Clear Archive and Clear all, with the same confirmation as in the menu bar.
- **Caret Browsing**: it moved from the Edit menu to the View menu.
- **Index of the text of pages**: only pages served over HTTPS are kept (HTTP pages already kept are removed), and locked spaces stay out of the results.
- **Sidebar of a private window**: a “Private Browsing” card says what the window does not keep; the name of the space, which did nothing there, is gone, and “Private window” is written at the foot.
- **Welcome**: the three steps are a narrower sheet with the step shown in its header; "Next" has the keyboard focus and "Later" is a text button.
- **Error pages**: a label says what happened; the certificate page shows "Back to safety" first, "Continue anyway…" asks once more, and the certificate unfolds under "Certificate details".
- **Reading mode**: a new bar, in the colors of Lucium, with a name on every button; "Exit" is a button.
- **Extensions**: a lighter page with a titled header, state labels with icons and "Remove" in red; the menu has an illustrated empty state; the window of an extension has rounded corners.
- **Annotation bar**: shorter, with the shapes, the colors (black added, keys 1 to 6) and the thickness in menus beside it.
- **Annotation actions**: “Clear” asks before clearing every page, “Quit” is now “Done”, tooltips show the keys.
- **Annotation tip**: a bubble beside the bar, closed with “Got it”.
- The timer and the Position button each open a menu beside the bar: the delay of the automatic clearing (or off), and the edge of the window the bar goes to.
- **Linux and Windows**: on Linux the menu bar is drawn in the window, above the page (Alt still shows the system’s bar), the title of the open menu stays marked, in bold, and a narrow window adds a “»” button that holds every menu; on Windows the “≡” button opens menus drawn by Lucium.
- **Tooltips**: those of the toolbar, of the pane bar and of the folded sidebar share one style, under the button (beside a tile of the folded sidebar), after half a second and at once for the next one. The others are unchanged.
- **Site requests**: the request shows the site's name in full and the "remember" box at the foot of the card.
- **Tabs and error pages**: frozen and failed tabs wear a badge on their icon, error pages name the case more precisely, and the page of a crashed tab offers "Report a Problem…".
- **Folded sidebar**: tiles wear the asleep, frozen and error badges, their tooltip adds the domain, and screen readers announce "tab 2 of 5".
- **Guide for newcomers**: it uses two columns and its main button leads to the import.
- **Details**: the lock screen says that files are not encrypted, a drag in the sidebar shows an accent line, and long file names keep their extension in downloads and in the library.
- **Accessibility**: clearer contours with increased contrast, a shorter fade with reduced motion, and a fuller name for the memory ring of the folded sidebar.
- **Sidebar colors**: it now follows the new palette, with text kept readable on any space color.
- **Split view**: the bars of the panes now sit right under the top edge of the window.
- **Menus**: the chosen line takes a soft accent, corners are 10 px, unavailable entries are grey, and the ⋯ menu opens under its button.
- **Archive All**: “Clear Today Tabs” has a new name in the menus and the command bar, and the View menu offers both reloads (this Space, every Space), like the sidebar.
- **Mini window**: the language of the command bar, the chosen line in soft accent, and a line that says how to get suggestions.
- **Site panel**: the same tiles, in the style of the menus; “Capture” opens its submenu (area, visible part, whole page); states are pills with an icon.
- **Site panel**: in the dark scheme the action tiles stand out from the card instead of sinking into it.
- **Floating video**: redrawn controls, with back to the tab, pin, volume and close.
- **Tab overview**: cards in four columns. Closing a card now archives the tab (it can be found again in the Archive) instead of discarding it.
- **Ctrl+Tab**: a row of previews, with the title, site and space of the chosen tab.
- **Task manager**: memory first, a Space column, sleeping tabs last, and a confirmation before stopping a tab with unsent input.
- **Sidebar player**: a card with the position, −10 s and +10 s; a player paused for ten minutes is dropped.
- **Manage spaces**: the actions of a space are gathered in a “⋯” menu, with its keyboard shortcuts: rename, change the icon, the colours or the profile, duplicate.
- **Tweak editor**: fonts are named, size and case show their value, “Reset” sits at the foot of the panel.
- **Icons**: symbols of Lucium for spaces and folders, a folder colour, the picker opens under the icon of the space; “No icon” brings back the initial.
- **Renaming**: “Rename” writes directly on the row of a tab or on the space name at the head of the sidebar; the keys are written under it.
- **Call window and mobile preview**: the sidebar says where the call is, with microphone, camera and hang up when the site offers them; the mobile preview has a bar to choose the phone and turn it.
- **Work views**: a list, opened from the “+”.
- **Labels**: “Archived after …” on the mini window; “Take all” and “Exclude all” in the Markdown block picker.
- **Bookmarks, Read Later and File Library**: one line per entry, the other actions under “⋯”, filters as chips, and a clear message with “Try Again” when the files cannot be listed.
- **Passwords**: a plain screen to open the vault, search in the header, weak and reused passwords marked in words, and “New” in the foot.
- **Tidy Tabs and Dead Tabs**: one row per folder or tab, the reason written out, and the main button says what it will do.
- **Live folders and imports**: live folders show their feed, last update and “Refresh”; after an import, a report says what came in and what was left aside.
- **Read Later**: “Read” opens the page in Reader mode.
- **Dead Tabs**: “Try it” and “Try All” load the pages again; those that answer leave the list. The reason is written before the address, and Return archives.
- **Keyboard**: Tab goes through the whole sheet, the focus stays in place after an action of “⋯”, and the passwords filter takes it when the vault opens.
- **Fixes**: an import of a sidebar of spaces reports pinned tabs, not bookmarks; with the function off, a live folder is an ordinary folder again.
- **Find in page**: the bar is now a bubble, with 30 px buttons.
- **Screenshots**: the bar that chooses the area takes the buttons and surface of the new interface, and the selection takes the accent color.
- **Small surfaces**: the tooltip, the full screen notice and the Markdown block picker follow the new design, in light and dark.
- **Colors and shapes**: Settings, panels and sheets take the colors, buttons and corners of the new interface; their accent is indigo, or the one chosen in “My Lucium”.
- **Sheets**: history, notes, sessions, cookies and the other sheets now hang under the toolbar at one size, with the same header, filter pills and 44 px rows.
- **History**: under “All” the pages are grouped by day.
- **Sessions**: “Save” waits for a name, a search appears once a session is saved, and “Copy settings…” opens the settings of the automatic copies.
- **Cookies**: “Clean Up…” is now “Delete Cookies…”, and a “Keep” button adds a site to the kept list.
- **What’s New**: every heading is shown at once, with a filter at the right of the header.
- **New Space**: the preview holds on one line and the reason the button is off stands under the name.
- **Inactive buttons**: a plain ground and a readable text instead of fading.
- **File library**: what the list holds is written under it, without the information button.
- **Quit and Clear Everything**: both questions are now drawn by Lucium, like its menus, with what will be erased as a list.
- **Passphrase**: asked in the same dialog as the other questions; when you choose one, its length is counted under the field.
- **Notices**: at the middle of the foot of the page, dark in both schemes; a confirmation shows a check and leaves after 3 seconds, an action stays 10 seconds.
- **Banners**: the notice about search suggestions moves to the head of the command bar, and the contrast warning of a theme takes the same shape.
- **Locked Lucium**: no question is drawn over the lock screen any more. ⌘Q asks with the box of the system, and a request of a site or an extension is refused.
- **Downloads**: each row shows its state, the time left and one main button; “Open” and the other commands are on the right click, and a double click or Enter or Space on the name of a finished file opens it.
- **Split view**: 32 px pane headers with larger buttons, a clearer active pane, and the layout bar as a bubble.
- **Reload buttons**: “reload all” is drawn as two turning arrows, and the reload of this space as an arrow around a square, so the two are no longer confused.
- **My Lucium**: the “Appearance” page of the Settings has a new name and gathers the interface, the sidebar, the application icon and the look of websites, under a live preview of your window that stays at the top.
- **Security check**: it opens from a card at the head of “Privacy and security”, which says how many points are worth a look.
- **Easier to read Settings**: section titles without a rule, taller rows, the link to the category beside the title on “Start here”, and ⌘[ to go back from a subpage.
- **Sidebar**: the header of Today holds its commands on one line (tidy, archive all, archive), the reload buttons stay at the top of the sidebar, the tab on screen is raised, folders show their count and a chevron, and the foot groups the spaces above the tools.
- **Fold the sidebar**: its button shows a chevron towards the edge of the window, no longer the same drawing as “Hide the sidebar”.
- **Collapsed sidebar**: it now lists the Today tabs, with the reloads and “Archive all” at the top, and read later and the memory gauge at the foot.
- **Hover card of a tab**: it shows after half a second, never covers its tab, says “Pinned” beside the name and keeps its four actions; the legend of the marks and the rename hint are gone.
- **Command bar**: the chosen line is a soft tint with its key at the right, the filters are pills, “Private” keeps its word, the note about search suggestions takes one line and is shown once.
- **Empty window**: one action, New tab.
- **Keyboard focus**: the ring now has the accent color.
- **Tidy tabs**: its button has its own icon and comes first in the header of Today, where it shows under the pointer; the collapsed sidebar has it too.

### Fixed

- **Address field**: a click anywhere in it now opens the address entry, not only a click on the text of the address, in the toolbar and in the bars of a split view.
- **Certificate of a valid site**: the “Certificate” sheet of the site panel now shows who issued the certificate of an HTTPS page that loaded normally, its dates and its SHA-256 fingerprint, instead of saying it could not be read.
- **Long menu entries**: the menus drawn by Lucium now write their longest entries whole, in French and in Spanish.
- **Reordering favourites**: a favourite’s menu has “Move Up” and “Move Down” again, and ⌥↑ / ⌥↓ (Alt+↑ / Alt+↓ on Windows and Linux) move the focused tile.
- **Clear Archive in a private window**: the entry is greyed out there, and it now acts on the window in front instead of the main one.
- **Icon of a tab**: when a page declares several icons, the tab shows the one a browser would choose (the right size, else the last declared), no longer the first one by alphabetical address.
- **Passkeys and Touch ID**: signed versions create and use passkeys with Touch ID again, kept on this Mac. A private window offers a security key or a phone instead, and creates none on accounts.google.com, accounts.youtube.com or in a network frame. An empty frame made by a site can still use Touch ID: that key is lost on quit.
- **Phrase of an encrypted export**: the box that asks for it is centred on the page, like the other sheets.
- **Import from another browser**: the content of the sheet no longer touches its edges.
- **Tab on screen inside closed folders**: its row now shows under the closed folder, which stays closed and wears the grey of the current tab (same under a folded branch of the tab tree).
- **Small windows and large interface**: the smallest size of a window now follows the interface size, so the toolbar is no longer cut at 150 % or 200 %.
- **Narrow bars**: in a narrow toolbar, split pane or split view bubble, « Extensions », « More actions » and « Close this pane » stay within reach.
- **Short windows**: a confirmation dialog now scrolls, with its buttons always at its foot.
- **Docked panel**: in a small window, a side panel or web panel no longer covers the sidebar.
- **Wide sidebar**: in a narrow window it is drawn narrower (your chosen width is kept), so the toolbar buttons stay within reach, and a page that is not secure keeps its warning sign beside the site name (except in the very narrowest toolbar, a minimum window with a panel open, where there is no room for either).
- **Ultra-wide screens**: the table of the task manager no longer stretches across the whole screen.
- **Update offer while Lucium is locked**: the question is now asked in a system box instead of being lost.
- **Video background buttons**: Pause / Play and “Always play” (∞) are back at the foot of the sidebar, hidden under the video since 1.1.21; so are the address field, the favorites and the media players.
- **A question asked as a window opens**: a page’s alert or prompt shown before the window was ready is now drawn, instead of leaving the page stuck.
- **Eraser**: the whole page is no longer tinted while the pointer is over its empty ground, which a click does not erase.
- **Extensions driving a tab behind the one on screen**: their clicks and key presses now get through, and on Linux and Windows their screenshots too.
- **Extension pop-up windows on Windows**: one asked for larger than any screen stays within the limit, its frame included.
- **Native messaging on Windows**: a program an extension talks to now starts when it is registered as a `.bat` or `.cmd` file.
- **Extension notifications**: one an extension clears or replaces is taken out of its list at once, also on Linux and Windows.
- **Sidebar of a guest window**: it no longer says “Private Browsing” or “Private window”; its name, “Guest”, is at the foot again.
- **Eraser in the Tweak editor**: once a site has a saved Tweak, the « Eraser » row is no longer hidden under the foot of the editor.
- **Options page of an extension**: opened from another profile, it no longer switches the window you are in to a space of that profile; it opens in a window that already shows it, when there is one.
- **Picture of a space in the sidebar**: the picture or the letters of a space show whole at the foot of the sidebar again, instead of a thin strip.
- **Capture in Portrait Mode on Windows and Linux**: the picture is saved again. It could not be made on a screen shorter than the portrait.
- **Space picker of the mini window on Linux**: it no longer closes as soon as it opens.

### Security

- **Private windows and the search in page contents**: from 1.1.6 to 1.1.21, with that search on, text read in private windows was written to disk. No longer: Lucium erases it at launch, from the profile and from its own copies made before updates, interrupted ones included. Your own copies and backups (Time Machine) are not touched.
- **Shared Tweaks and sensitive sites**: a Tweak for a parent of a bank, mail or health site (google.com, live.com) is now warned about, sites listed with "www." are recognized, and a site written with a repeated "www." is refused.

## [1.1.21] - 2026-12-16

A redrawn interface: menus, sheets, popovers and panels drawn by Lucium itself, a Settings window with a live preview, a calmer sidebar, and a site panel that gives its page actions back as tiles. Also new: a command bar that can take up to 90 % of the window, Tweak files made by someone else that you read whole before they come in (one site each, switched off), a speaker on the sound button of a tab that plays, the certificate of a page whose certificate was refused, an .rpm package for Fedora, and a file to carry your data from one Mac to another.

Intel Macs (x64) are still a beta, never tried on an Intel Mac; Netflix and Touch ID are not checked there.

Windows and Linux stay an unsigned beta, with no stable automatic update: download the new version by hand. What this version adds has not been tried on a real Windows or Linux machine. If you come from 1.1.16, what the 1.1.17 to 1.1.20 sections below say about your system is new to you too.

Windows and Linux do not have Touch ID or the macOS keychain (the vault, contact details included, opens with its passphrase only), the system translation, the Shortcuts app and AppleScript, two of the import sources of the Mac (the browser that comes with macOS is one), the Dock icon or the glass effect, or the system share menu, and protected video (Netflix) is not expected to play there.

### Added

- **Copy Address in the command bar**: type it to copy the address of the tab on screen; the bar stays open and says the copy was made.
- **“Open Here” in the command bar**: the row of a tab open in another space has a button that opens a copy in the current space, without moving the tab or changing space or window.
- **Command bar width as a share of the window**: Settings › Appearance of the command bar › Width as % of the window (20 to 90 %), for ultra-wide screens. The text and the lines grow with it, and the bar never goes beyond the window. “Restore” gives the size the lead back.
- **Larger command bar for ultra-wide screens**: Settings › Appearance of the command bar › Size offers a new “Huge (XXL)” size, about a quarter wider than XL; the bar still never goes beyond the window.
- **Tweak files in the settings**: drop a `.lucium-boost` file on the new zone to read the whole Tweak (author, before / after, CSS, sites) before it comes in, switched off.
- **Sensitive sites warned**: a Tweak aimed at a bank, mail, health or password site says so before it is imported.
- **Imported Tweaks in the list**: they say who made them, unverified, and can be deleted from their menu.
- **Community Tweaks, the model**: Lucium reads a Tweak file made by someone else (CSS and settings only: no JavaScript, no address, one site, 200 KB at most), shows it whole, and installs it switched off. Two screens use it: the Tweak files zone of the settings and the double-click on a file.
- **A Tweak file opens with a double-click**: a `.lucium-boost` file opened with Lucium (Finder, Explorer, “Open with”, or on the command line) shows the import sheet of the settings, with the whole Tweak and its switch off. Opening a file never switches it on.
- **Download progress on the icon**: while files download, the Lucium icon in the Dock or the taskbar shows their overall progress. Downloads from private windows and tabs never appear there.
- **Forms for extensions**: `chrome.webRequest` hands a submitted form (urlencoded and multipart) to the extensions that ask for it, as `formData`.
- **Rules on the headers of a response**: the request rules of `declarativeNetRequest` can depend on the headers of the response (`responseHeaders`, `excludedResponseHeaders`).
- **Count on the extension button**: `setExtensionActionOptions` shows the count of what the rules did on a tab as the badge of the extension button.
- **Restart without extensions** now has its card in Discover Lucium.
- **Address of a hovered link**: while the pointer is on a link, its address shows in a bubble at the bottom left of the page (bottom right when the pointer is there), and goes as soon as the pointer leaves it.
- **Profile of a Space on iPhone and iPad**: you can now change it from the Space’s form. Its tabs reload with the cookies of the new profile.
- **An .rpm package for Fedora (x64)**: installed with `dnf`, it updates like the .deb (Lucium tells you, with the command, and never installs it). Tried in Fedora containers, not on a real Fedora desktop.
- **Between two Macs, with a file**: “Help › Export for Another Mac…” writes a file sealed with a passphrase you choose, and “Help › Merge from File…” merges it on the other Mac after a summary and a copy of your data. What only this Mac has is kept; nothing goes over the network. On macOS only.
- **Quit and Keep Windows**: a new entry in the Lucium menu (⌥⌘Q) quits and brings the windows back at the next launch, whatever the setting.
- **Right-click on the sidebar**: the header « Today », the « New Tab » row and the buttons at the foot now have a menu.
- **Settings from a right-click**: « Change the Archiving Delay… » and « Download Settings… » open the Settings on their line, lit for a moment.
- **Certificate of the site**: a « Certificate » button on the connection line of the site panel. For now it covers a page whose certificate was refused (to whom it was issued and by whom, its dates and fingerprints, and why it was refused) and an http page (the sheet says it has none).
- **Icon in the list of spaces**: the menu to switch space now shows the icon of each space (emoji, coloured letters or picture) before its name; the colour dot follows the name.
- **Split view proportions**: double-click the divider between two panes, or press Return, to open a picker: 50/50, 60/40, 70/30, 1/3 and “Swap sides”.
- **Proportions bubble**: while you drag the divider, a bubble shows the proportions, for example “62 / 38”.
- **Generic time zone and language**: a new option of the strict fingerprint protection mode, off by default. Protected sites read UTC time and US English, asked of the engine for the page, its frames and its dedicated workers, without rewriting any function in the page.
- **Contrast in the theme editor**: when the color of the space is too faint to read as text on its own tint, the editor says « This text lacks contrast. » and « Fix » moves it to the nearest color that reads.
- **Messages component**: the interface kit now has the message of the handoff (one line of 60 characters, three stacked at most, 5 s or 8 s with an action, bottom left of the page area), ready for the screens that still show their notice in the sidebar.
- **Windows on ARM**: a native ARM64 installer is prepared beside the x64 one; like it, it is not signed.

### Changed

- **Annotation palette of the window share**: it is now a popover without a title bar. Drag it by its header; close it with its button or with Escape (this still ends the share, and the keyboard goes back to the window you were in). It stays above the other windows and leaves the taskbar, the Window menu and Mission Control.
- **Annotation palette of the window share**: it now looks like a Lucium popover, 280 px wide, in the colours of the theme. Its controls are at least 26 px high and its texts at least 12 px. The tools fit on two rows.
- **Command bar width**: « Auto » is 46 % of the page area, between 560 and 1200 px, and a percentage chosen in the settings stops at 1200 px too. The preview column needs a bar of at least 900 px and takes 40 % of it.
- **Command bar settings**: the sizes S to XXL are a row of letters that scale the text, the width slider keeps its value in a fixed cell with « Restore » beside the label, and the « Private » button, when on, is the inverse of the window instead of the accent.
- **Commands of the command bar**: each command has an icon of its own, the « — Action » suffix is gone, and the shortcut is drawn as keys at the right of the line.
- **Page actions**: search, translate, capture, annotate, the Tweak, share, the notes and the split view are in the « More actions » menu, as a list.
- **Private window**: it comes to the front with the focus and shows its own empty state, « Private browsing », with a new private tab. Its sidebar no longer says « No tab today ».
- **Private command bar**: it leaves out the commands that have no object there: new space, empty Today, edit the space and its theme.
- **Compact mode**: the address moves up to the head of the floating sidebar, in a 28 px field under Back and Reload, with the padlock and the favourite star; the tab on screen keeps its title.
- **Confirmation boxes**: the questions of the settings and of the Tweak editor (delete, clear, restore) now use the same dialog as the rest of the interface: same ground, layer, buttons, focus and Escape.
- **Way back from « Try it » in Discover Lucium**: when « Try it » closes the panel to let you try a function, a message offers « Back to the list » for thirty seconds, and the panel opens again with one click or the keyboard.
- **Drop-down menus drawn by Lucium**: the menus of the Settings, the panels, the sheets and “Share a window” are Lucium's own, follow the theme and work fully from the keyboard (arrows, Home and End, first letter, Return, Escape). The values do not change.
- **Right-click menu in a page**: Lucium now draws it itself, with twelve entries at most (the rest under “More”), then the entries of the extensions; on macOS, “System Menu…” comes last and opens the macOS menu (AutoFill, Services, Writing Tools).
- **Menus of the sidebar and of the toolbar**: Lucium now draws them itself, like the menu of a page: twelve entries at most, the rest under “More” (which opens no submenu of its own), “Archive Tab” and “Close Tab” always on the first level.
- **Long menus**: a menu taller than the window scrolls with an arrow at the top and at the bottom, and it closes when a shortcut changes the tab.
- **Back and Forward menu**: it lists 15 pages at most, and none when there is no page to go to.
- **Extensions in the menu of a page**: the entry of an extension shows the extension’s icon.
- **One spelling for email**: English texts now write “email” everywhere.
- **Empty window**: a window with no tab shows the name of its space, « Nothing open yet. », « New tab » with its shortcut, « Import from a browser » and « Discover Lucium ».
- **First launch**: the box « Then set up the rest in a few questions » becomes the link « Set up the rest in a few questions… » of the empty window.
- **Spanish**: the texts of the empty window were written without a Spanish proofreader.
- **Extensions panel**: the rows are 36 px high, the pinned extensions come first and the others follow in alphabetical order, and the list scrolls once there are more than eight. With no extension installed, the panel says "No extension", offers a button that opens the Chrome Web Store in a tab, and keeps "Manage extensions…" at the bottom.
- **Extensions button**: one panel under the button replaces the menu and its submenu. Each extension has its own row (its icon and name): a click opens its popup, and the pin on the right adds it to the toolbar or takes it off. "Manage extensions…" is at the bottom, after a rule. A turned-off extension is dimmed.
- **First launch**: the guide is a sheet of 440 px with « Step 1 of 3 » and three segments, the browsers as cards, the appearance as a segmented selector, the colours named under their chips, and two switches for the protection (the blocker and the cookie banners).
- **Buttons of the first launch**: « Later » is on the left of the foot, « Back » and « Start » on the right. The welcome of Help › First Launch uses the same sheet.
- **Passphrase of the lock and export of a Space**: the passphrase of the lock is a sheet of 420 px with its strength gauge and its two rules read as you type, and a warning that the lock encrypts no file; exporting a Space is one sheet (encrypted or not, the passphrase twice) in place of a system question then a panel.
- **Sites that no longer respond**: the message reads « 3 sites no longer respond » with one « Show » button; a live folder that failed shows a `!` badge and the word « Error » (the cause in its bubble), and its menu offers « Try again » first.
- **Translate this page**: a sheet of 300 px with the two menus and « Cancel » / « Translate »; when the system lacks the language pair, a warning says so and « Open System Settings » becomes the main button, the other engine (Bergamot) and the models being folded below.
- **Dragging a tab onto the page**: the side or the corner aimed at takes the accent and says what the drop does (« Split right », « Make a grid »); the veil stops moving when animations are reduced.
- **Welcome window**: the three steps are calmer. Step 1 cards show a browser's name only, and the chosen one gets a thin accent outline and a round check. The window opens on its title with no focus ring on "Next", "Later" is a secondary button, and the list no longer scrolls inside the window.
- **Floating surfaces follow the window**: the command bar, sheets, popovers, menus and the site panel now take the appearance of the window they open over (its space's when the space forces light or dark, else the application's). Only Settings follows the application alone.
- **Customise the Space**: the drawn “Esc close” key cap is gone from the foot; Esc is named in the tooltip of “Done”.
- **Glance**: the main button is now called “Open in Tab”.
- **Shield panel**: the row of extensions is gone from it; they stay in the popover of the puzzle button.
- **Tweak popover**: it is 480 px wide in every view, the Style view included, so it no longer jumps when you switch.
- **Settings help**: a help of 90 characters or less stays in its line with no « i »; a longer one keeps its first sentence in the line and the rest behind the « i ».
- **Colours of the redesign, added beside the old ones**: the new colour roles and space colours are in the shared tokens; only the focus ring, the outline of a control and the help text change.
- **History: “Today · All” instead of the days column**: the History panel lists one set of pages under a “Today” / “All” choice (it opens on “All” when nothing was visited today), and its foot keeps “Clear a period…” only.
- **Very long texts**: a history search of more than 500 characters no longer suggests anything, and the address bar ignores a text of more than 65,536 characters.
- **One icon family**: the command bar and the small marks of the sidebar (close, chevrons, plus, archive, freeze, shield, download, check, warning, reload) now use the same line icons as the rest of the interface, with the same stroke in light and dark.
- **One icon family**: most of the remaining icons (Settings, sheets, panels, toolbar, find bar, mini window) now use the same line icons as the rest of the interface, with the same stroke in light and dark.
- **Markdown export errors**: the raw message from the system or the page is now introduced by “Detail:”.
- **Menu bar in twelve menus**: « Page » and « Tools » are new, « Archive » is now « History », and « File » keeps only new tabs and windows, sessions and closing. The rarer entries of « View » and « Tabs » go into submenus. No action is lost, no shortcut changes.
- **The size suggestion of the panels** now appears with the other messages, at the bottom left, and no longer in a place of its own.
- **Lucium and Help menus**: « Share Lucium » and « Privacy Policy » move to Help.
- **Help texts follow the new menus**: the help lines, the guide and the documents now name the entries by their place in the twelve menus (« Page › Capture », « Tools › Passwords… », « History › Show History »…).
- **Right-click menus of the sidebar**: the menus of a tab, a pinned tab, a favorite, a folder and a space follow the same five groups (open, copy and share, organize, customize, archive and close), with twelve entries at most and the rest in « Plus ».
- **Delete a folder**: « Delete Folder… » now asks whether to keep the tabs or delete them with the folder.
- **Notices at the bottom left of the page**: the notice that appeared at the foot of the sidebar (undo, error, progress) now draws in the message component, at the bottom left of the page area, over the page. It stays while the pointer rests on it, and its action and close button work as before.
- **Mini window**: the top bar is slimmer (32 px) and its buttons are 24 px. The main button is now “Open in Window”; its tooltip still names the space it opens in.
- **Windows and dialog boxes**: “Leave this site?”, the pairing request of an iPhone, “Clear site data”, “Cookies by site” and “Share with…” now have the same ground, veil, buttons, focus and Escape key as the other windows.
- **Windows of the same make**: « Recent notifications », « Import from another browser » and the live folder window now use the shared sheet: same ground, buttons, focus and Escape as the other windows.
- **Small editors of the same make**: the editors for a tab, a favourite, a space, the window name, the reload of a page, the QR code and the like now use the shared sheet, and those hung from an element use the shared bubble: same ground, buttons, focus and Escape as the other windows.
- **Update available**: « Lucium {version} is available » is now a sheet of Lucium (the version in use, the size of the download, three points of the news at most) with « All changes », « Later » and « Download and install ». The system box stays when another panel is open.
- **Data from a more recent version**: told in a sheet that warns, with a note about the full copy made before any change and « Show the copy in Finder » (File Explorer, folder). The path of the file is no longer written in the text. A dialog stays when the sheet cannot be shown.
- **Permissions of an extension**: a sheet of 460 px, a « Sensitive » or « Wide access » tag on the rows that need one, the profile it applies to, and « Deny » / « Allow » for a permission asked later.
- **Side panel**: its header is 36 px, follows the theme, and shows the first letter of the extension in a tile before its name, with the same close button as the rest of the interface.
- **Graphics notice (Linux)**: « Don’t show again » is the cross of the message, next to « Relaunch Lucium », instead of a second text button.
- **One-off screens, new look**: « Report a Problem », « What's new » and the shortcuts help now use the sheet of the new interface. « Report a Problem » has « Copy » and « Save… » at the left of the foot, and « Open the Community Page » as the main action; the news shows its headings as a segmented selector.
- **Discover Lucium and the downloads popover**: « Discover Lucium » is narrower, with its icon and a « Close » button in the foot. The downloads popover has the radius and the header of the other popovers, with the icons of the family and an empty state.
- **Edit a tab**: only the name and the icon remain; the address is changed in the address bar. « Name the window », « QR code », « Translate » and « Live folder » keep their own entry elsewhere. The grid shows 24 emoji, then « All emoji… » and « Choose an image… ».
- **Archive and Sessions panels**: Archive has “Empty archive…” at the foot, with a confirmation first; Sessions has an info button in its header and “Automatic copies…” at the foot, which takes you to the copies.
- **Panels**: History, Archive, Notes, Sessions, Bookmarks, Spaces and the library share one sheet frame (icon, title, plain counter, search, a foot with one “Close” button), Read later and Cookies are sheets with an empty state, and the group titles are no longer in capitals.
- **Error pages**: one template for every error page, with an icon tile, a main button, a secondary button and the technical details folded away.
- **Find in page**: a floating bar with a counter, and “No results” read aloud when nothing matches.
- **Local sites strip and sites that do not answer**: drawn with the tokens of the new interface.
- **Lock screen and shared screen picker**: drawn with the tokens of the new interface.
- **Sheets and lists**: they are dimmed by the same veil and centred on the page area, or on the window when that area is under 560 px.
- **Close button**: « Close » is a secondary button in every panel.
- **Empty states**: « No downloads », « Nothing to read later », « No files »; an action with nothing to act on, like « Clear all… », is left out.
- **Search fields**: they say « Search » alone and are at least 220 px wide.
- **Tweaks editor**: a 360 px popover, controls of 26 px or more, text of 12 px or more, and « Export… » only when there is something to export.
- **Size suggestion**: « Do the panels look too small? » never appears during the first session.
- **Light appearance**: the command bar, the site control center and the downloads window are now light in the light appearance, still tinted by the page behind them.
- **Empty states**: the icon tile is neutral, not the accent colour.
- **Passwords window**: “Passwords…” now uses the same window as the others (ground, veil, buttons, focus, Escape key). Its forms no longer sit inside one another; Enter still creates, unlocks or saves.
- **Notices about your files**: each message is translated as whole sentences, with no assembled pieces; the text shown does not change.
- **Counts in messages**: messages and buttons that count tabs, links or pages now show the number even for a single one (“1 tab archived”).
- **Proxy banner**: the banner of the proxy an extension holds your profile to now hides by itself after a few seconds and does not come back until the next launch, even if the extension changes its proxy. « Stop » works while it is shown; the proxy itself is unchanged.
- **One verb for reload**: in French, pages, tabs and the interface now say « Actualiser » everywhere.
- **Sensitive sites list**: two wrong domains of the list are corrected (the training account and the Orange mail), and a subdomain such as `login.paypal.com` now counts as its listed site, while look-alike names do not.
- **Settings window**: it opens at 920 × 760, resizes down to 720 × 520, remembers its size and place, and keeps its column at 720 px beside the navigation.
- **Optional features**: the cost tags sit beside each name, the sentence about the cost is said once, and the « i » shows only for a long help.
- **Choices and focus**: a chosen button is drawn as a relief, never as a ring, and a field shows its keyboard ring instead of its outline.
- **Settings pages**: « Restore defaults » hides when nothing changed, Tweaks has a neutral glyph, and the guide of « Start here » is one sentence.
- **Settings, redrawn page by page**: the long help of a row or of a group now sits behind a small « i » at the right of its name and opens in a popover, instead of a « Learn more » link repeated on every line.
- **Changed settings**: a setting that is not at its default carries the tag “Changed” (« Changed ») in words, next to “Restore”; the sidebar loses its dots and is 200 px wide, and « Changed settings » shows its count as plain text.
- **Profile and search in Settings**: the mark « profile “…” » under each row is replaced by one line at the head of the page, « For profile “…” ». The counts after the titles of the groups are gone, and the words found by a search are painted in the soft accent.
- **Size of the interface**: a slider of 220 px with its notches at 100, 110, 125 and 150 %.
- **Settings: the live preview replaces “See the effect”**: the rows of Appearance, Tabs and windows and Getting started no longer have a “See the effect” button; the “Live preview” card at the top of these pages shows the change as you make it.
- **“Optional features” in Settings**: each theme is a section that folds, with how many of its features are on; only the first is open at first, and what you open or close is kept.
- **Filtering the optional features**: a “Filter features” field and cost tags (No cost, Memory, Network, Disk, Timer, Process, Events) keep the lines that answer them and open the sections that have one. A line says its cost with tags, and the page says once that a feature that is off costs nothing.
- **“Live preview” in Settings**: Home, Appearance and Tabs and windows start with a small window drawn from your settings (side of the sidebar, light or dark theme, hidden bars, compact mode) that changes as you change them. A screen reader is told what it shows.
- **Settings**: the « Search » page, where the size, the shape and the width in % of the command bar are set, now shows the card « Live preview » at its top, with the bar drawn as you set it.
- **Share with a site**: the sheet no longer writes the keys of the keyboard under its buttons. The arrows, Return, Escape and typing to search work as before.
- **Tab on screen**: every tab on screen, pinned or of Today, now stands out from the sidebar in relief (its own ground, a thin ring and a small shadow) instead of a wash of color.
- **Folders in the sidebar**: an open folder is one tinted block, and every folder, open or closed, shows how many links it holds (those in the folders inside it included). A screen reader says “3 links” after the name. The keyboard ring of a folder row is Lucium’s own.
- **Pinned tab on screen**: it is raised (surface, ring and soft shadow, semi-bold title) instead of washed. The tabs of Today are unchanged.
- **Favourites**: a favourite is lit under the pointer with the same wash as a row. The name bubble and the keyboard ring are unchanged.
- **Media player**: it follows the light and the dark theme instead of the fixed navy, with the ring of the keyboard on its buttons and its slider. A screen reader reaches it as “Player: title, site”.
- **“Today” in the sidebar**: the title is written in the ordinary case (12 px, semi-bold) instead of spaced capitals, and what a folder holds is indented to line up under its name.
- **Foot of the sidebar**: two rows. Above, the name of the space (a click opens the list of the spaces, a right click its menu) and a dot per space, or a counter « 1 / 10 » beyond six spaces. Below, Archive, History, Library, Read later, Downloads and « New space ».
- **Downloads icon**: the ring is gone. The icon of the downloads fills a line under its arrow while a file comes (a small segment slides along it when the size is not known, and stands still with less motion), turns green at the end and red on a failure, and its name says how many come and how far.
- **Media player**: a row of 40 px with the thumbnail of the site, the title and the site, then previous, play or pause and next. The speed, the picture in picture, the volume and the cross stay, one row below, on the pointer or the keyboard.
- **Media player in a small window**: the row folds into a button of the foot that opens the same controls in a popover.
- **Bar in icons only**: 52 px wide, with the tile of the space, the tools and the media player's button stacked at its foot.
- **Header of Today**: it stays on one line, and “Archive all” becomes an icon only when its words no longer fit; private tabs are no longer counted there (they have their own section).
- **Foot of the sidebar**: the tools are in the order Archive, History, Read later, Library, Downloads, and Downloads comes last.
- **Menus**: no line is lit when a menu opens under the pointer, they are 200 to 320 px wide without cutting a label, and “Close Tab” is no longer red.
- **Folders**: a new folder opens its name for typing, and an empty folder shows no « 0 ».
- **Window without a tab**: the page area takes the colour of the window, not the colour of the space.
- **Sidebar measures**: the sidebar is 280 px wide by default (a width you chose is kept), its lines are 32 px high (28 in compact mode) with an icon of 16 px and a text of 13 px, the favourites are tiles of 36 px, and a thin line separates what is pinned from Today.
- **Sleeping tabs**: the title keeps its normal colour; the icon is faded and wears a small moon, and the bubble says “Asleep: reloads when opened”.
- **Buttons of a row**: always in the same order (floating video, sound, close); only the sound button shows at rest, the others come with the pointer, the keyboard focus and the tab on screen.
- **Today**: its header reads “Today” and the number of tabs, those kept in the folders of Today included, with “including 2 in folders” in the bubble; under 240 px “Archive all” is an icon button.
- **Mute button of a tab that plays sound**: the three grey bars are replaced by a speaker with sound waves, and by a crossed speaker once the tab is muted. The two states differ by their shape and their tile, and the bubble now reads « Mute this tab » / « Unmute this tab ».
- **Site panel**: the foot now shows only the state of the connection (the « Site settings… » link and the « Clear? » button are gone, both functions stay in the sections above and in Settings), and the panel is wider so that no answer of a list is cut.
- **Quick actions of the site panel**: the shield shows its page actions again as tiles at the top, above « Blocking »: search, capture, the Tweak, share, the split view and the others. The panel is 420 px wide again.
- **Site panel in the colour of the space**: the shield panel (« Info and protection of the site ») now takes the colour of the space it is opened from: its card, its tiles and the discs of the settings that are on follow that colour, in light and dark.
- **Requests from a site, new look**: when a site asks for your location, camera, microphone, notifications, to open another application or for a sign-in, the question is a popover under the address, titled « {site} wants… » with an icon for what it asks.
- **Answering a site**: « Deny » comes first and has the focus, « Allow » still waits half a second before it counts, and Escape or a click outside refuses. The page stays usable beside it, including while a sign-in is asked.
- **Boxes of a page** (`alert`, `confirm`, `prompt`): the dialog of the interface, with « {site} asks: » above the text of the page. It now reads the same for the three boxes (it used to say « {site} says: » for `alert` and `confirm`).
- **A page that does not respond**: its notice shows the address like the other error pages, and the technical details are folded at the end.
- **Colour of a space**: a space with a custom colour now gets the same four tones as the ten named colours (tint of the bar, icon of an inactive space, solid colour of the active one and what is drawn on it), worked out by the same calculation. The saved colour does not change.
- **Flat space colour**: the window and the preview of a theme paint one colour, the first colour of the space softened, instead of a gradient; a space saved with a gradient keeps its colours and is shown with the first one. The contrast of the sidebar text is measured on that colour.
- **One door to the space**: the space button in the foot opens one popover, with the spaces and the actions of the current one. The header above the tabs is hidden by default.
- **Dragging a tab onto the page**: the zone that shows where the tab will go appears only after 150 ms on the page; a tab that only crosses the page no longer opens a box on its way. With “Reduce motion”, the zone takes its place without moving.
- **Split view, new look**: the divider between two panes is a thin line, and its handle only shows under the pointer or with the keyboard. The active pane has a quiet contour instead of the accent. In the layout bar, the chosen share is no longer drawn in the accent.
- **Mini window**: « Open in » is now the main button, in the accent of the space, and the buttons of the address field are 24 px.
- **Glance**: the bar is 36 px tall and the corners are rounder.
- **Split view, the bar of each pane**: the bar above each pane is lighter (28 px). It shows the site's icon and domain, then three buttons: « Expand this pane », « More actions » and « Close this pane ». The buttons stay visible in the active pane and show under the pointer in the other one. Clicking the domain still lets you edit the address.
- No feature was removed: Back, Forward and the pages behind them, Reload, Edit Address, Annotate, All Notes, Page translation, Page contrast, Site info and settings, the extensions and Actual Size are in « More actions », with the options of the split view.
- **Split view in the light appearance**: the strip over each pane is now light, like the rest of the window.
- **Theme editor**: the window is one flat colour, so the gradient settings are gone (second and third colours, harmony, direction, strength). Themes you saved keep their data and still export the same.
- **Imported themes**: a theme pasted or imported from a file whose colour is hard to read now says once that it was adjusted to stay readable.
- **The twenty ready themes**: each one now gives its background and its accent to the roles of the redrawn interface, and the backgrounds stay those of the palette.
- **Contrast of the themes**: every text, focus ring and outline a theme draws is held to the contrast of the design (4.5:1 for a text, 3:1 for a focus ring or an outline): a colour that did not read is moved, the least that is needed.
- **Address field**: the address is now a field aligned to the left, with a padlock for a page that came over https and a warning for one that did not, the zoom and the copy button at its end, and “Private browsing” with a mask before the address of a private page.
- **Command bar**: a row of filters (All, Tabs, Bookmarks, History, Actions) that ⇥ walks through, a foot of three reminders at most, and the preview only for a calculation or a page.
- **Spaces and empty searches in the command bar**: the name of a space shows only on a tab of another space, and a sentence comes under a search that no tab, bookmark or page of the history answers.
- **Toolbar**: the row of page buttons between the address and « Extensions » is gone (Tweak, Share, Annotate, All Notes, Translate, page contrast, split view). Each action is now a tile at the top of the shield's panel (« Info and settings for the site »); the shortcuts and the menu entries are unchanged.
- **Pinned extensions in the toolbar**: their icons now stand after a rule, just before « Extensions », and an extension with no icon shows its first letter on a tile in the accent colour instead of a grey square.
- **Toolbar**: buttons are 28 px with the icons of the new family. “Reload” becomes “Stop loading” while the page loads.
- **Window opacity**: the sidebar opacity now goes from 85 % to 100 % (it went down to 40 %). Below 85 % the text contrast depended too much on the desktop behind the window. A saved lower value is brought back to 85 %; the window stays opaque unless a material is chosen.
- **One site per imported Tweak**: a Tweak file that targets every site (`*`), a wildcard (`*.example.com`) or several sites is now refused with a clear sentence, and the import sheet names the one site the Tweak changes.
- **Global shortcuts on Wayland**: on Linux under Wayland, the settings of the mini window and annotation shortcuts, the annotation bar and the window-share controls now say that the shortcut may have no effect. Not tried on a real Wayland desktop.
- **Plainer English labels**: “Appearance asked of websites” is now “Appearance websites see”, “Enable Tweaks” is now “Turn on Tweaks”, and a disabled extension shows “(off)” in the problem report.
- **Space name in the list of windows**: the Window menu, “Move to Window” and the window titles the system lists now read “Space — title”, except for private, guest and locked windows.
- **Interface font on Windows and Linux**: the screens not yet moved to the new interface also take Segoe UI Variable on Windows, and Cantarell or Noto Sans on Linux, like the others.
- **Menu button on Windows**: the « ≡ » button now starts the sidebar while the sidebar is on screen; it moves to the toolbar when the sidebar is hidden or folded into its column of icons.

### Removed

- **Memory gauge**: the grey ring after Downloads and its panel are gone, with their setting in Settings; a saved file that still holds the setting loads without it.
- **Buttons of the command bar**: « Notifications », “Copy”, “Paste” and “Shortcuts” are gone from the bar; “Recent Notifications” is still an action you can type, and the field copies and pastes with the keys of the system.

### Fixed

- **Red buttons on hover**: the text of a quiet destructive button now reaches 4.5:1 when the pointer is over it, in the light scheme as in the dark one.
- **Menus of the rows by keyboard**: the Menu key and Shift+F10 now open the menu of a tab, a split-view tab, a folder, a favourite, a space, a tab of the grid and a download, as a right click does.
- **Fields and switches you can see**: the outline of a field and the track of a switch that is off now reach 3:1 against what is around them, in the light and the dark scheme (Settings, panels, translation, site data, Tweaks).
- **Automatic reload on a tab**: the countdown digits are no longer dimmed, and the button is named with the time left, not only with its action.
- **Live folders by keyboard**: when no tab is on screen, Tab now reaches the first item of a live folder.
- **Colour lightness by keyboard**: the theme editor has a Lightness slider next to Saturation, over the same range as the colour pad.
- **Larger interface**: above 125 %, the 16 px icons are drawn at 20 px.
- **Tab whose call is in the mini window**: the wording is the design's, and the two buttons keep their look on hover.
- **Capture of a whole page**: a page that scrolls inside a block is now captured from the top of that block, with what only loads once it is in view.
- **Command bar centred on the page**: the bar now sits in the middle of the page area, not of the whole window, whether the sidebar is open, closed or at the right.
- **Command bar**: the « Private » button is drawn with its glasses again on a narrow card; it was an empty grey square. It is still named « Private » for a screen reader.
- **Command bar over a private tab**: when you click the address of a private tab, the “Private” button of the bar now shows as on, so you can tell the tab is private. It used to open unchecked.
- **Command bar text size**: with the width set as a share of the window, the text and the lines now follow the “Size” setting (S to XXL) instead of growing with the width of the window.
- **Discover Lucium fits the window**: the panel no longer goes past the bottom edge, its « Try it » and « Adjust » buttons have the same size, and the steps of the path line up with their boxes.
- **Downloads with several windows**: the box that asks where to save a file, or whether to keep one that can run, now opens on the window of the page that started the download.
- **Extension sign-in and password manager**: `chrome.identity.getAuthToken` and the other account calls now answer with a clear error (Lucium has no browser account) instead of a crash, and an extension that tries to turn off the password manager is told plainly that it cannot.
- **Extension keywords**: with the setting on, what you type after the keyword of an extension is no longer sent to the search engine for suggestions.
- **Extension proxy warning**: it now says that the private tabs, private windows and containers are those of the profile, and that the address kept is your IP address.
- **Mute from a favorite**: “Mute” in the menu of a favorite tile now works while the favorite has a page open, and turns into “Unmute” once it is muted.
- **File library in a narrow window**: file names are shown in full, the size sits under them and the note at the foot of the list is short.
- **Find in page**: the blue rectangle that still showed around the search field inside the rounded pill is gone. A general keyboard-focus rule was drawing it on the field itself; now only the pill shows the focus, and forced-colours mode keeps its outline.
- **First-launch guide**: the guide, the welcome or the news of an update could sometimes never open at launch.
- **High contrast**: the active favorite, the current split view line, the current profile, the selected card and the focus rings stay visible.
- **Counts and errors in your language**: the engine log and the visible tabs now say “1 line” and “1 tab” instead of “1 lines”, and the refusal of an extension that asks for the history while that switch is off is written in the language of the interface.
- **Tooltips of icon buttons**: outside the Settings and the bars, the tooltip of an icon button now says what a screen reader reads, followed at most by its shortcut: the note to delete, the tab to archive or close, the Space to move, the colour of a theme and its code.
- **Tooltips of the toolbar and the mini window**: Back, Forward, Reload, Annotate the page, Page Contrast, Page translation, the Spaces dots, the copy of the address and the folding of the Spaces list now show the name a screen reader says, and the shortcut after it.
- **Intel Mac package**: the application for Intel Macs no longer carries a component meant for Apple silicon.
- **Synchronisation on iPhone and iPad**: when it changes the profile of a Space, its open tabs reload with the cookies of the new profile, no longer with those of the old one.
- **Leaving a site**: in English, the button that leaves a page asking for confirmation now says “Leave” instead of “Quit”.
- **Local Network request on a Mac**: macOS now shows the sentence in French, English or Spanish, following the language of the Mac, instead of French only.
- **Mini window**: three texts that called it a “small window” now use its name.
- **Mobile preview on a zoomed page**: the note and the button that leave the preview stay beside the phone instead of going under it.
- **The right words on Windows and Linux**: on Windows, the menu of a download now says “Move to Recycle Bin”. On Windows and Linux, the synchronization message no longer speaks of a keychain.
- **Mobile preview in a split view**: each pane in preview now shows its note and the button that leaves the preview, when there is room beside the phone.
- **Popups**: the help line of « Sites that no longer answer » keeps its margin, the confirmation and the rename of a tweak in the site panel are drawn, and the two buttons of the share palette wrap instead of overflowing its 280 px.
- **Extension keywords over a private tab**: what is typed after a keyword is no longer sent to the extension with ↩ while a private tab is on screen, and the command bar no longer offers that line there.
- **Private browsing**: an address from a private window or tab no longer opens in a normal mini window.
- **Proxy banner**: the line "Proxy: … Stop" above the space button is centred in its row and aligned on the margins of the foot of the sidebar, with "Stop" and the fold button keeping a target of 24 px.
- **Accessibility of the new interface**: with « Increase contrast » the lines and the faintest text of the new components take the stronger values and the focus ring gets thicker; with « Reduce motion » menus, sheets and messages fade in without moving.
- **High contrast**: menus, sheets, dialogues, switches and the chosen states keep an edge or a mark.
- **Glass window**: switching on « Reduce transparency » or « Increase contrast » in Lucium's own accessibility settings makes the window opaque, whatever material and opacity are chosen.
- **Large interface sizes**: the header and foot of sheets, dialogues and popovers wrap instead of being cut.
- **Screen readers**: the button that stops an extension from capturing a tab's sound now has the same name and tooltip, and says who is capturing in its description.
- **Search fields in panels**: the second blue rectangle around the text in the rounded search field (Read later, Cookies, Shortcuts, Features) is gone. Only the rounded field now shows the focus, and its outline stays in forced-colours mode.
- **Easier to see fields in Settings**: the text fields of Settings now have the white fill of the other fields, where their outline stands out better in light mode.
- **Live preview of the Settings**: the window in the card now follows the size of the interface, the border, the opacity and the hairline of the window, and the command bar card (its size, shape and width in percent), not only the sidebar, the toolbar and the theme.
- **Sheets opened from Settings**: the « Lock phrase » sheet and the confirmation boxes are now drawn above the page: the rows of Settings no longer show through them, and the page behind is dimmed.
- **Settings window size**: on a large screen the Settings window is no longer enlarged by « Automatic » in « Window and panel size »; it stays at 100% unless you choose a size for the screen.
- **Sheets and dialogs centred on the page**: confirmations, sheets and questions now sit in the middle of the page area, not of the whole window, whether the sidebar is open, closed or at the right.
- **Shield panel and Settings**: the tiles of the panel are all the same height (« Find in Page » no longer makes its row taller), and the width slider of the command bar reads « Auto » so the row no longer shifts when « Reset » appears.
- **Sidebar over a picture or a video**: the picture shows sharp, as before the redesign. No automatic veil, no blur and no dark fade over it any more; a veil you set yourself in the Fond panel is kept. The buttons of a video lost their blur too.
- **High contrast in the sidebar**: under the pointer, the name of a favourite and the number of links of a folder now read at 4.5:1 on every space colour, Sand and Pink in the dark appearance included.
- **Menus of the sidebar from the keyboard**: the menu of « Today », of « New Tab » and of the buttons at the foot of the sidebar now opens with the Menu key and Shift+F10, as the right click does.
- **Open folder in the sidebar**: an open folder no longer sits in a grey panel; its tabs are back on the ground of the sidebar, indented 16 px, as before.
- **Site information on a small screen**: the panel no longer goes past the bottom of the window; its list scrolls and its foot stays in view.
- **“Space” in English**: the Spaces of Lucium now take a capital everywhere in the interface.
- **Split view bar**: the command bar opened for the second pane of a split view is now centred like the other bars, instead of sitting against the right edge of the window.
- **Split view and mini window, contrast**: the text of the chosen share stays readable, the focus ring of the mini window takes the accent of the space, “Open in window” deepens on hover.
- **Split view with a pinned tab or a tab of another space**: picking one in the right-pane list now opens a copy of its page in the current space, beside the page on screen, and leaves the original where it is. A page that cannot be split now says so.
- **Submenus of the menus**: « Split view with… », « Move to the space », « Move to the window » and the others now open beside their line, at the left when the right has no room, instead of under the menu.
- **Toolbar, the address field**: the field now fills the row between the buttons on the left and the ones on the right, with a margin on each side; it can no longer cover a button.
- **Toolbar colour**: the address bar keeps the colour of your Lucium theme and no longer turns white or black with the page you visit (its declared theme colour). The same colour holds in the light, dark and forced schemes, and the text stays readable.
- **Shortcuts in the toolbar tooltips on Windows and Linux**: the tooltips now say the shortcut of their command, in words after the text (“Reload this page (Ctrl+R)”), as they do on macOS with keys. Nothing changes on macOS.
- **Translucent window**: the window is drawn opaque when macOS has « Reduce transparency » or « Increase contrast » on, whatever the setting of the application.
- **Notifications on Windows**: Lucium now tells Windows which application it is, with the identifier of its installed shortcuts, so that its notifications are attached to it.
- **Settings, “Start here” and Downloads**: both pages say again which profile their settings are for.
- **Media player after closing another one**: the player that slides under the pointer now unfolds at the first move, so its volume button can be reached.
- **What the Mac and Windows packages carry**: they hold the application alone again. A trial build of this version, never published, had also packed the sources, documents and tests of the project.

### Security

- **Locked spaces**: the tabs of a locked space no longer give the blocked addresses or their count.
- **Remote desktop files and Python archives**: `.rdp`, `.pyz` and `.pyzw` downloads are now treated as files that can run, so they are never opened by a remembered application or without being saved first.
- **Space backgrounds**: an image is accepted only when its content matches its type. A file renamed with the wrong extension (a PNG named `.jpg`, for example) is now refused.
- **Downloads on Windows**: the engine already marked a downloaded file as coming from the Internet; Lucium now replaces that mark with one that holds no full address (at most the name of the site, none for a private window), and puts it on while the file is still downloading.

### Known limitations

- **Generic time zone and language**: a service worker with no page of its site reads your real values; when the page that held them goes, its process reads them again for a short moment; an extension that debugs the page takes them from its frames. Measured on macOS only.

## [1.1.20] - 2026-12-12

Copy an address from the command bar, drag a download or a capture out of Lucium, and keep the full address and four tools under the sites you develop. Extensions list their suggestions in the command bar, and the import now brings the spaces of a Gecko-based browser too. Also new: copy, paste and right click given back to a site, a site muted for good, an offline copy in “Read later”, a mobile preview, a file library, and a page opened in another browser.

Intel Macs (x64) are still a beta, never tried on an Intel Mac; Netflix and Touch ID are not checked there.

Windows and Linux stay an unsigned beta, with no stable automatic update: download the new version by hand. What this version adds has not been tried on a real Windows or Linux machine. If you come from 1.1.16, what the 1.1.17 to 1.1.19 sections below say about your system is new to you too.

Windows and Linux do not have Touch ID or the macOS keychain (the vault, contact details included, opens with its passphrase only), the system translation, the Shortcuts app and AppleScript, two of the import sources of the Mac (the browser that comes with macOS is one), the Dock icon or the glass effect, or the system share menu, and protected video (Netflix) is not expected to play there.

### Added

- **Copy an address from the command bar**: on a line that stands for a page (open tab, history, bookmark, read later, archive), ⇧⌘C copies its address, and the preview column offers it as a button.
- **Open a copy here**: on an open tab, ⌘↩ and a button of the preview column open its address in a new tab of the current space, without going to the tab.
- **Drag a download or a capture out of Lucium**: a finished download, or the thumbnail of a capture being annotated, can be dragged onto a page, a folder or a mail.
- **Suggestions of an extension keyword**: after its keyword and a space, the command bar now lists what the extension suggests for your text. While the setting is on (off by default), the extension is told of that text as you type, not only on Return, and never from a private window or over a private tab.
- **Import of spaces from a Gecko-based browser**: for the one that keeps spaces and essentials, its spaces, essentials (as favorites), pinned tabs and folders come in beside bookmarks and history, with a report, and nothing is written in its profile.
- **Strip for local sites**: under a site in development (localhost, 127.0.0.1, ::1, .local, .test, or a site in Developer Mode), its full address with the port and four buttons: developer tools, reload without the cache, clear site data, copy the address. It can be switched off in Settings › Tabs and windows.
- **Mobile preview**: View › Mobile Preview shows the page of a tab at the width of a phone (390 × 844), leaving the other tabs as they are; the same entry, or the command bar, gives the whole room back.
- **File library**: downloads, screenshots and exports in one list, to open or show in their folder (Archive menu, command bar, downloads panel). Private windows do not have it.
- **Copy, paste and right click per site**: on a site that blocks them, the “Copy, paste and right click” row of the site info and settings panel restores them; off by default, remembered for that site only.
- **One more browser in the import**: on macOS, a browser built on Chromium that keeps its profiles one folder deeper than the others is now found on its own, under the name of its application, with its bookmarks and history.
- **Mute a site for good**: "Mute This Site", in the menu of a tab or in the site panel, cuts the sound of its open tabs and of the next ones, until you undo it there or in Settings. Private browsing does not follow that list.
- **Open in Another Browser**: from the File menu or a tab’s menu, the address of the page goes to another browser installed on your computer, for a site that refuses Lucium; a private tab is asked about first.
- **Offline copy in “Read later”**: an optional setting keeps the text of the article on your computer, to read it without a network. No copy of a private tab or locked space.

### Changed

- **What’s new window**: redesigned, with a summary of the version and one tab per heading (added, fixed, security…) listing all its changes.

### Fixed

- **Profile copy before an update**: pages indexed just before the update are now in the copy.
- **Extension rules on the content of a page**: a button that an extension shows only where a page holds some element (`declarativeContent` with `css`) is now active on those pages only, and follows the page as it changes. The extension is told nothing of the page. Elements inside frames are not looked at.
- **First-launch guide on a slow machine**: the guide, or the news of an update, is no longer lost when the interface takes longer than usual to be ready.

## [1.1.19] - 2026-12-11

Screen sharing now asks for a stricter authorization: please update. And extensions work better: AdBlock and Adblock Plus start, a VPN extension can drive the proxy of a profile if you allow it, and a call mini window keeps your call above the other windows.

Intel Macs (x64) are still a beta, never tried on an Intel Mac; Netflix and Touch ID are not checked there.

Windows and Linux stay an unsigned beta, with no stable automatic update: download the new version by hand. What this version adds has not been tried on a real Windows or Linux machine. If you come from 1.1.16, what the 1.1.17 and 1.1.18 sections below say about your system is new to you too.

Windows and Linux do not have Touch ID or the macOS keychain (the vault, contact details included, opens with its passphrase only), the system translation, the Shortcuts app and AppleScript, two of the import sources of the Mac (the browser that comes with macOS is one), the Dock icon or the glass effect, or the system share menu, and protected video (Netflix) is not expected to play there.

### Added

- **Call mini window**: File › Call mini window, or the menu of the tab, puts the whole page of a call (participants and the site’s own buttons) in a small window above the others; closing it does not hang up. Not in a private window.
- **Extensions**: an extension can ask for a full copy of a page (`pageCapture`), or to turn JavaScript off and on for a site (`contentSettings`). Lucium asks you every time.
- **Extension rules that show a button**: an extension can now make its toolbar button active only on the pages it names (`declarativeContent`).
- **VPN extensions**: you can let an extension drive the proxy of a profile, when you install it (ticked box) or on its card (Allow). Private windows and containers of that profile go through it too, the other profiles do not, and the sidebar says when a proxy is on.
- **Extensions**: the font list, web search, speech with the voices of your computer, the cookie partition of a page and the read-later list now answer an extension that declares the matching permission.
- **New tab**: an extension can show its own page on a new tab, once you turn it on in its details.
- **User scripts**: an extension such as Tampermonkey can run your scripts once you turn on “Allow user scripts” in its details; the switch is off by default, and nothing runs in private windows.
- **Proxy banner**: fold it to an icon at the bottom of the sidebar, the proxy staying on. A proxy error opens it again.

### Changed

- **Picture in Picture and calls**: a tab that was given the camera, the microphone or the screen no longer floats a video by itself when you leave it, and “Picture in Picture” opens the call mini window for it.

### Fixed

- **AdBlock and Adblock Plus**: both extensions now start.
- **Extensions and logins**: an extension you allowed to answer login requests (password manager, VPN) now does so when a page or a proxy asks for credentials.
- **History and favorites followed by extensions**: they are now told of visits, removals and changes.
- **Older extensions (Manifest V2)**: they learn of their installation, receive their events and the result of the scripts they run.
- **Side panel of an extension**: it can now close it and know which side it is on.
- **Tab groups**: a group just made now also tells extensions its title and color.
- **Answers given to extensions**: duplicating a tab works, and notifications, the toolbar button and the frames of a page answer with the real value instead of an empty or made-up one.
- **Switching off another extension**: an extension that asks for it is now told no, instead of seeming to succeed.
- **Tab order seen by extensions**: it is now the order of the sidebar, and extensions are told when a tab moves.
- **Buttons switched off by their extension**: they are greyed and a click does nothing.
- **Sign-in asked in an extension's popup or page**: the login the extension gives is now sent to the server.
- **Back and forward asked by an extension**: they now say when there is no page to go to.
- **1Password and Grammarly**: these extensions now start without an error when no page is open yet.
- **VPN extensions**: two sign-ins asked at the same instant no longer leave a page waiting until Lucium asks you.
- **VPN extensions**: Surfshark no longer stops on “Something went wrong” when you press Connect.
- **Extensions**: they now hear when the tab on show changes, when the zoom changes, when a window is moved or resized, when you leave Lucium and come back, when a page fails to load, and when only the part after `#` of an address changes.
- **Space of a mini window**: opened from a favourite or an error page of another window, it now takes the Space of that window; closed after a change of Space, its page is archived in the Space it was made for.
- **Search in the content of pages**: a page indexed while Lucium is quitting is now saved, even when the system forces it to end (macOS and Linux).
- **Search in the content of pages**: saving the index no longer freezes Lucium for a moment while you browse.
- **HTTPS proxy**: signing in to it no longer warns of an unencrypted connection.
- **VPN extensions**: at launch the sign-in waits for the extension, and a proxy error page names it.
- **Chrome Web Store**: the button reads “Add to Lucium”, and content scripts are complete from the first install.
- **Reopened tab**: at launch it waits for the extensions, so it no longer stays blank or misses user scripts.
- **Reopened tab under a VPN extension**: a tab brought back waits for the proxy of its session, so its first request no longer leaves by your own address.
- **Windows**: shutting down, restarting or signing out while Lucium is open now saves what was still in memory (spaces and tabs, history, search in the content of pages).
- **Windows seen by extensions**: the list of windows an extension reads now gives the address and title of the tabs opened since, instead of empty ones.
- **Closing a tab from an extension**: an extension can now close a tab whose page was put to sleep; it no longer stays in the sidebar.

### Security

- **Consents of extensions**: restoring a state file can no longer allow an extension (user scripts, new tab, tab sound capture, proxy), and uninstalling an extension takes back its agreement to drive the proxy without the pages going out directly again.
- **While a VPN extension is connected**, search engine detection is held back, and the package of an extension installed in that profile is downloaded through the proxy.
- **Side panels**: an extension can open its panel only just after a click or a key press of yours.
- **No silent way back**: if the proxy cannot be reached or the extension stops, pages fail instead of using your own address, until you stop it.
- **Private per profile**: each profile has its private session; with a VPN, a container may keep cookies per profile.
- **Code in pages**: a user script can read and change everything you see and type on the sites the extension has access to, passwords included; only allow scripts you trust.
- **Extension windows under the lock**: the popup of an extension button and the sign-in window an extension opens now close when Lucium or their Space locks, and none opens under the lock.
- **Annotation of a locked Space**: it stops, with its bar, when the Space its window shows locks.
- **Mini window of a locked Space**: it now closes when its Space locks, and none opens for a locked Space; a link sent by another application then goes to a tab of that Space.
- **Clearing a profile** also empties its container sessions.
- **Restoring a file** no longer switches on an extension switched off on this computer.
- **Screen sharing**: it now asks for a stricter authorization. Update.

### Known limitations

- **Screen capture**: no extension receives a picture of your screen (`desktopCapture`). Screen recorders shipped as extensions do not work.
- **Frames**: user scripts run in the top frame of a page only, not in the frames it holds.

## [1.1.18] - 2026-12-08

Your contact details filled on request, a private mode in the command bar, marks and a notebook in Discover Lucium, and fixes, many of them for Windows and Linux.

For the Mac, this version also brings two things that the Mac builds of 1.1.17 did not have: the notice about a mini window shortcut taken elsewhere, and the list, in a profile copy, of the files the system refused to read.

Intel Macs (x64) are still a beta, never tried on a real Intel Mac; Netflix and Touch ID are not verified there.

On 8 December 2026, the Windows and Linux beta of 1.1.17 had not been offered for download or update: if you come from 1.1.16, what the 1.1.17 section below says about your system is new to you too.

Windows and Linux stay an unsigned beta. They do not have Touch ID or the macOS keychain (the vault, contact details included, opens with its passphrase only), the system translation, the Shortcuts app and AppleScript, two of the import sources of the Mac (the browser that comes with macOS is one), the Dock icon or the glass effect, or the system share menu, and protected video (Netflix) is not expected to play there. What this version adds has not been tried on a real Windows or Linux machine.

### Added

- **Fill your contact details**: off by default (Settings › Privacy and security › Passwords); needs the password manager on. One record (name, address, phone, email), encrypted in its vault, written on right-click into declared, visible fields, after you confirm. Erasable. An older version that rewrites the vault drops it.
- **Private mode in the command bar** (macOS, Windows, Linux): a “Private” button opens what you type in a private tab, and ⇧⌘↵ (Ctrl+Shift+Enter) opens the selected line privately. Nothing is saved or sent for suggestions while it is on. Not offered in a private or mini window, in split view, or if private tabs are off.
- **Discovery marks and notebook** (off by default): in Discover Lucium, cards can say “Tried” or “Known”, two filters sort them, and a notebook of 30 cards in six families fills as you go, with a title per family. Only the list of those cards is kept, on this computer, with no date.

### Changed

- **Faster first search in page contents**: with “Search in page contents” on, the first search after a launch freezes Lucium much less with a large index. The results are the same.

### Fixed

- **Annotation shortcut taken elsewhere**: when the system refuses ⌥⌘M (Ctrl+Alt+M on Windows and Linux) for use from any app, Settings › Keyboard and mouse now says so instead of announcing that it annotates the page. The setting stays on.
- **Keys shown by the right-click menus** (Windows and Linux beta): the menus of a tab and of the sidebar show the shortcuts of your system, and no longer a macOS key that did nothing there or something else. Not tried on a real machine.
- **Import refused by the system** (Windows, Linux beta): the sheet no longer speaks of macOS or offers System Settings; it says that access to the folder is refused and offers to choose the file.
- **Browser names in the import** (Windows beta): the sheet now shows each browser by the name its program gives itself, instead of a generic label. Not tried on a real machine.
- **Extensions that add to `browser`**: an extension such as Wanteeed no longer stops at start with “Cannot read properties of undefined (reading 'onClicked')”. What it adds to `browser` is now kept.
- **Annotation bar on Windows and Linux** (beta): it names the keys of your system, Ctrl+Alt+Backspace now clears the page (with Shift, every page), and the first-use tip has more room.
- **Pre-release channels and forks in the import** (Windows, Linux beta): beta, nightly, dev and canary versions of browsers, and several derived browsers, are now offered when their profile is found; on Linux they take their own name when their menu entry is found. Not tried on a real machine.
- **Import message in a short window**: why an import was refused is no longer hidden under the buttons.
- **Private tab in the light appearance**: the title of a private tab in a normal window, the active one above all, is readable again.
- **Settings search**: the row of the mini window shortcut is no longer written one word a line over its link.
- **Text typed in a page that is slow to answer**: Lucium no longer reloads by itself a page that did not say whether something is being typed in it ("Reload all tabs" and automatic reload). The tab is left as it is, and the notice of "Reload all tabs" counts it.

## [1.1.17] - 2026-12-07

A Spanish interface, a copy of your profile before an update, private browsing from the sidebar, a CSV export of the history, a restart without extensions, and a first beta for Intel Macs.

The Mac builds come from the tag `v1.1.17`. The Windows and Linux beta of the same number is built later, from the tag `winlinux-1.1.17`: it also holds what the lines marked Windows or Linux add, and two things that the Mac builds of 1.1.17 do not have: the notice about a mini window shortcut taken elsewhere, and the list, in a profile copy, of the files the system refused to read.

### Added

- **Open files with Lucium** (Windows, Linux beta): “Open with” now offers it for HTML, PDF and pictures. The Linux .deb also declares them and lucium:// addresses (refused while the setting is off). The AppImage registers nothing by itself.
- **“Open with…” on Windows and Linux** (not tried on a real machine): open a download with an .exe or an installed .desktop app. Refused: files that can run, cmd, PowerShell and other script hosts, downloaded .exe files, linked entries, a missing gio.
- **Unread pages badge** (Windows, Linux): the setting now works there: a dot on the taskbar button on Windows, the number on Linux docks compatible with Unity.
- **Drawing without the graphics card** (Windows, Linux): Lucium now says so there too, once per run, with “Restart Lucium” — never by itself.
- **Copy of your profile before an update** (not the .deb): before Lucium installs an update, it keeps a dated copy of your data here (two kept, caches out, 2 GB max). Taken while open: cookies and site storage may be incomplete; files the system holds are listed as missing. See Settings › About.
- **Private browsing in one click**: the sidebar’s “+” menu offers “New Private Window” (⇧⌘N) and “New Private Tab”. Not shown in a private window; the tab entry follows “Allow private tabs”. Nothing is saved.
- **Spanish interface**: Settings › Start here › Language now offers Español (neutral Spanish, “tú”), and “Automatic” picks it when the Mac is in Spanish. The catalogue was written and read by agents, not yet by a native speaker: wording corrections are welcome (see [docs/community/translations.md](docs/community/translations.md)).
- **History export**: File › Export History… writes the visited pages of the window’s profile (title, address, visit count, last visit) to a CSV file you choose, in plain text. Not available in a private window; pages visited only in a locked space are left out.
- **Restart without extensions**: Help › Troubleshooting › Restart Without Extensions opens Lucium for one session with no extension loaded, to find out whether one of them causes a problem. Your extensions and their settings are untouched.
- **Intel Macs, beta** (x64): a first separate build for Intel Macs. It has not been tried on a real Intel Mac, and protected video (Netflix) is not verified there.

### Changed

- **What differs between systems**: the Mac version comes first, Windows and Linux follow under the same number. Intel Mac: beta, Netflix and Touch ID not verified. Windows and Linux: unsigned beta, no Touch ID, protected video not expected to play.
- **Moon button removed**: the button added in 1.1.16 beside the memory ring of the sidebar is gone; the panel the ring opens offers the same action.
- **High contrast and click targets**: with forced colours, the main surfaces now have an edge and selected items a mark; several small controls are at least 24 × 24 pixels.

### Fixed

- **Sidebar video that stayed paused**: a background video paused because of the load now starts again after two minutes under the upper mark, even when many tabs keep the browser busy.
- **Bars that stopped following the page**: with “Block cookie banners” on and the lists not ready, sticky headers and the JSON viewer’s bar scrolled away, and keyboard scrolling failed on some old pages. Now only a page with a known cookie banner is unlocked.
- **History export warning** (Windows, Linux): before asking where to save, Lucium now says the CSV file holds the titles and addresses of visited pages in plain text, not encrypted, and lets you cancel. macOS already said it in the save dialog.
- **Translation models download again**: the public catalogue of translation models renamed the fields that name the languages, so Lucium answered that it had no model for any pair. It now reads the new names.
- **No more settings without effect** (Windows, Linux): window glass, Dock, Touch ID, system translation and app icon are no longer offered. A “Touch ID at every fill” left on no longer blocks filling: the vault stays behind its phrase.
- **Battery saver** (Windows): the charge of the battery is now read, so the mode can come on by itself when it is low.
- **Downloads** (Linux): two files whose names differ only in case no longer get a needless “(1)”.
- **Linux AppImage, restart**: “Restart Without Extensions” closed Lucium without bringing it back. It now starts again, with the same options.
- **Browser names in the import** (Linux): the import sheet and its report now call each browser what the system calls it (its `.desktop` file), instead of a generic label such as “Chromium-based browser (2)”. A browser with no such file keeps the label.
- **Mini window shortcut taken elsewhere**: when another application owns the keys of the system-wide shortcut, Settings › Keyboard and mouse now says so instead of announcing that it opens a mini window. The setting stays on.
- **Shortcuts on Windows and Linux**: mini windows and web apps now answer to Ctrl+O, Ctrl+R and the other Ctrl keys, developer tools included. Settings › Shortcuts finds clashes with this system’s defaults. A recent-tab shortcut you recorded with Ctrl now works.

## [1.1.16] - 2026-12-05

Security fix: the Chromium engine closes CVE-2026-125350, a flaw already exploited. Also: notes for a whole site, playback speed, more gestures and many fixes.

### Added

- **Notes for a whole site, with captures**: a note can be tied to a site, with a notice when one of its pages opens (can be switched off), and can hold up to five page captures. All stays on this computer, never in a private window. An earlier Lucium sets the new notes file aside.
- **Page notifications**: clicking a page’s notification now brings its tab to the front (not for private or locked tabs).
- **Dock badge** (macOS, off by default): the number of pages with something unread on Lucium’s Dock icon.
- **iPhone as a webcam** (macOS): Lucium now declares Continuity Camera.
- **Playback speed**: the media player of the sidebar sets the speed of a tab, from 0.5× to 2×.
- **More mouse gestures**: each of the six shapes can be given another action, including closing the other Today tabs, pinning the tab and finding in the page; the shortest stroke can be set from 12 to 64 pixels.
- **Caret browsing**: a cursor in the text of pages, moved with the keyboard; off by default, turned on with F7 or in Settings, without restarting.
- **Selection menu**: “Copy Link to Selection” copies a link that opens the page at the selected text; “Translate Selection” translates it on this computer in a bubble, without changing the page.
- **Free up now in one click**: a button beside the memory ring of the sidebar puts the hidden tabs to sleep at the Medium level and opens the panel with the result and “Undo”.
- **Saving pages**: “Save Page As…” can write a single MHTML file; “Save as PDF with Address” has settings for margins and page backgrounds.
- **Drawing without the graphics card**: on macOS, Lucium now says when the engine has given up graphics acceleration (it can then be slow), once per run, with “Restart Lucium” — never by itself. “State of Lucium” and its report show the state.
- **Five new Lucium videos**: pixel art tavern, floating island, synthwave road, rainy bedroom and sailing ship at sunset join a space's Background panel, on macOS and Linux.

### Changed

- **Logo and icons**: the drawing of the logo and the icons made from it are now under the GPL-3.0-or-later; the name and the logo stay reserved as marks for the official builds (`TRADEMARKS.md`).
- **Windows, background videos**: the Windows version no longer includes the videos of Lucium for a space’s background (they are under no free licence). A space set to one of them shows its colour; your own pictures and videos work as before. macOS and Linux do not change.

### Fixed

- **Extension permission sheet, “Allow”**: when an installed extension asks for one more permission, the button is now greyed during the half second in which a yes is not taken, instead of looking ready.
- **Extension popup leaving its extension**: when the popup of an extension’s icon sent itself to a web address, the page was shown in that bare window, with no address bar. The popup now stays on the pages of its extension; after a click, the web address opens in a tab. The hidden page Lucium keeps for an extension cannot leave it either.
- **Extensions stuck on their first screen**: an extension that asked for sites it already had (some VPN extensions) was refused, and its window closed. As in the extension platform, the path written in a site permission no longer counts.
- **Extensions and tab screenshots**: as in the extension platform, an extension can capture a tab only with `<all_urls>` or after a click (`activeTab`); access to every site written another way (`https://*/*`, `*://*/*`) is no longer enough. An extension that already has every site and asks for `<all_urls>` now brings up the question.
- **Extensions, access granted earlier**: An `<all_urls>` permission granted earlier under such a pattern is no longer held after the update; the extension’s page says so.
- **Windows opened by an extension**: a link or `window.open` in the popup of an extension’s icon (or in the background page of an older extension) opened a bare window with no address bar. A web link, or a page of that extension, now opens in a tab after a click; anything else is refused.
- **“Leave” that did not leave**: on a page that asks before being left, an answer given before the page had finished refusing could leave you on it; the navigation you asked for now starts once the page is done.
- **Links opened through an empty window**: on some shops, clicking a product opened an empty tab that closed at once and nothing else happened. The page now gets the window it opened, and the tab stays until the page sends it to its address.
- **Permission asked from an extension’s window**: the sheet opened under that window, which hid “Allow”. The window now steps aside while you answer and comes back with the answer, and “Allow” does not count in the first half second.
- **Windows and Linux, “Check for Updates…” with nothing published**: instead of “The check failed: Response 404”, Lucium now says that no update is published for this installation and offers the Download page.
- **Windows, data that could not be saved**: when another program (an antivirus, for instance) held one of Lucium’s files open for a moment, the save failed and was announced; it now waits for the file.
- **Changed settings on a new profile**: the note about the size of the panels no longer counts as a setting you changed, and “Restore Defaults” no longer brings it back.
- **Cancel on the http password warning**: on a page that sends its fields from its own script when the form is submitted, “Cancel” showed but the password still left. A refused submission now reaches neither the page’s script nor the offer to save the password. Sends the page makes without submitting the form are still not seen.
- **Blank page before the Chrome Web Store or YouTube**: with “Block cookie banners” on, the consent page shown first was hidden, so the site behind it could not be reached. The form now shows and you answer it yourself; on Windows, Linux and macOS.
- **Linux `.deb` dependencies**: on a minimal Ubuntu or Debian, `apt` installed the package and Lucium did not start (`libasound.so.2` missing). The package now declares the libraries it needs.
- **JSON viewer, selecting in “Raw”**: “Select All” takes only the JSON text, no longer the words of the bar and of the foot, and the empty band under the bar is gone.
- **JSON viewer, “Raw”**: the bar stays at the top, above the text; on a long answer you no longer have to scroll to the end to go back to “Formatted”.
- **Sheet language after an update**: with the interface in English, “What’s New” (title, lead and buttons) and other sheets, such as “Leave this site?”, could open in French until another panel had been opened.
- **Windows and Linux, downloads and sharing**: the button that shows a downloaded file no longer says “Finder” (a short label in the bubble of the mini window, where “Downloaded” is no longer cut off), and the “Share” entries, which only work on macOS, are no longer offered.
- **Windows and Linux, texts that spoke of the Mac**: texts naming the Mac, the Dock, the Finder, System Settings, Touch ID or the system translation now suit your system, settings that only act on macOS say so, and the security check no longer counts “Touch ID before every fill” as good there.
- **Closing the main window (Windows and Linux)**: it now asks “Quit Lucium?” first when “Warn before quitting” is on, and always when a download is running, instead of quitting at once with every window.

### Security

- **Chromium engine updated**: Electron 45.5.0 (Chromium 156.0.8078.109) fixes CVE-2026-125350, a flaw already exploited on the web, along with other Chromium security fixes. Fixes published upstream after this version are not included yet.

## [1.1.15] - 2026-12-04

This version adds a JSON formatter and a JSON viewer (both optional) and a new picker for screen sharing, fixes split view drop zones that could fail to open, and makes the password warning for http addresses read where the form goes. It replaces 1.1.14, which stayed on the test channel.

### Added

- **A better “Share…” picker for screen sharing**: a sheet replaces the menu (kept on Linux Wayland): pictures of screens and first windows, search, arrow keys and Return, the meeting’s window placed last, your last choice preselected. Private windows are never offered.
- **JSON formatter**: an optional function (off by default) adds File › JSON formatter… and a button in the site panel: validate, indent or compact a JSON text, then copy it. It runs on this computer and keeps nothing. Numbers are written back as they were; a mistake shows its line and column.
- **JSON viewer**: an optional function (off by default) shows a JSON page (an API answer, a `.json` file) as a foldable tree, with search and copy of a value or its path. The address does not change; “Raw” gives the text back.

### Fixed

- **Password warning for http addresses**: installed 1.1.6 to 1.1.13 lacked its script; 1.1.14 judged a form sent by its button or Return on its page’s address, so from an https page or a local file it asked nothing. The script now ships and reads where the form goes.
- **Command bar choice**: a line chosen with the arrows stays highlighted when search suggestions arrive late; Return no longer opens the suggestion that took its place.
- **Split view drag**: the drop zones now open even when the picture of a heavy page is slow to arrive; the veil waits at most 300 ms, then shows a plain card, and a refused veil is logged with its reason.
- **JSON viewer on API pages**: the viewer now appears on `application/json` answers, where Chromium’s plain text and its “Pretty-print” box stayed on screen. The box is hidden in the formatted view and comes back with “Raw”.

## [1.1.14] - 2026-12-04

Published on the test channel only, never on the stable one. Its changes reach everyone with 1.1.15 and are listed there, with the fix of the password warning for http addresses, which in 1.1.14 judged a form sent by its button or Return on its page’s address.

## [1.1.13] - 2026-12-03

Published on the test channel only, never on the stable one. Its changes reach everyone with 1.1.15 and are listed there, with the fixes of the password warning for http addresses that it lacked.

## [1.1.12] - 2026-12-02

Published on the test channel only, never on the stable one. Its changes reach everyone with 1.1.15 and are listed there, with the fix of the JSON viewer on API pages that it lacked.

## [1.1.11] - 2026-11-27

This version adds a switch to hide the unread count of a site, fixes the window that stayed on screen when its last tab was dragged out, and updates the development and build tools.

### Added

- **Message count per site**: a “Message count” row in the site panel hides the unread count and the mark on the tabs of that site, for sites whose title gives it wrongly. Other sites keep it; one click brings it back. The same switch is in the right-click menu of a tab, under Customize.

### Fixed

- **Dragging the last tab out of a window**: the window it came from now closes instead of keeping its old page on screen. A window that keeps a tab stays open, and so does the main window.

## [1.1.10] - 2026-11-25

This version completes the resource panel (three strengths of “Free up now”, other processes, sort by processor, automatic pause of the background video, collapsible sections) and fixes the Windows installer left behind and the Linux AppImage that did not restart after an update.

### Added

- **Resources: other processes and sort by processor**: the panel adds an “Other processes” row (graphics, interface, unlisted tabs) so the rows add up to the total, and a Memory or Processor sort.
- **Automatic pause of the background video**: a space’s video stops by itself during a call (camera, microphone or screen) or when the Mac is heavily loaded, with a notice, and plays again afterwards. Setting in Appearance, on by default.
- **Free up memory in three strengths**: the resource panel now has Light, Medium and Strong buttons, each with the tabs it takes and the memory it frees. Strong also takes pinned tabs and kept-awake sites. Undo for 15 seconds. Calls, downloads and unsent text are always spared.
- **Resources: more tabs, and a limit per tab**: the panel can list up to ten tabs (“Show more”) to find what uses the processor, and “Free up now” no longer waits for a page that does not answer: that tab stays awake and the run goes on.
- **Free up now holds on a busy Mac**: tabs are asked, then put to sleep, four at a time, with 9 seconds per step instead of 3 for both. The result (“N of M put to sleep” and why the others stayed awake) stays in the panel when it is reopened, until you hide it.
- **Resources: collapsible sections**: in the panel, the tab list, “Other processes” and “Free up now” fold away with a chevron, or all at once; the long texts sit behind “Details”, except the warning of Strong, which shows as soon as you point at it. Kept while the window lives.

### Fixed

- **Windows, installer left behind**: after an update, the 134 MB installer stayed in the temporary folder. The new Lucium now removes it when it starts.
- **Linux AppImage, restart after an update**: after “Install and restart”, Lucium closed but did not come back, because the new AppImage died as the old one’s runtime ended. It is now started from a detached helper that waits for the old copy to end.

## [1.1.9] - 2026-11-24

This version makes bringing every window forward a setting (on by default), opens the file a launch names on Windows and Linux, and fixes the arm64 AppImage that asked for a library nobody had.

### Fixed

- **Windows and Linux, opening a file from outside Lucium**: a file named by the launch (double-click, “Open with”) now opens in a tab, and network paths (`\\server\share`) are refused; Lucium also says when it cannot tell whether it is the default browser instead of guessing.
- **Linux AppImage starts without extra packages**: the arm64 AppImage printed “error while loading shared libraries: libz.so” and showed nothing on an Ubuntu without the zlib1g-dev package. It is now packed with a static runtime that asks the system for no library.

### Added

- **Bring every window to the front, now a setting**: on macOS, “Bring every window to the front” (Settings › Tabs and windows, Other window settings) is on by default, as in 1.1.8; off, a click on the Dock or ⌘⇥ brings back only the last used window.

## [1.1.8] - 2026-11-23

This version brings every Lucium window forward when you switch to the application, improves the floating video window (no scrollbar, and it moves by its video), and brings the update of Windows from Lucium itself, off by default.

### Added

- **Windows, updates from Lucium**: “Check for Updates…” reads the signed feed of Windows; after your click Lucium downloads the installer, keeps it only if its size and SHA-256 are the signed ones, and runs it silently after a second click. Nothing runs without your clicks.
- **Windows, automatic check (off by default)**: a switch of its own in Settings › About and updates, off for everyone; switched on, Lucium asks lucium.app once a day whether a newer version exists. Nothing is downloaded without your click.
- **Linux, updates from Lucium**: an AppImage downloads its successor beside itself after your click, keeps it only if its size and SHA-256 are the signed ones, and replaces itself after a second click; a .deb is told the exact command and never installed. Same off-by-default automatic check as Windows.

### Fixed

- **Dock click or switching to Lucium brings every window forward**: on macOS, a click on Lucium's icon in the Dock brings all its windows to the front, minimized ones included; switching to Lucium with ⌘⇥ or a click raises the windows on screen too, without taking the focus.
- **Picture in Picture, no more scrollbar, and the window moves by its video**: the floating window of a YouTube or Netflix video no longer shows the page's scrollbar along its edge, and the page no longer scrolls under it. The window is now moved by holding any part of the video, not only its top strip.

## [1.1.7] - 2026-11-23

This version fixes the floating video window: it now shows one bar, Lucium's, and no longer the controls of the site's player.

### Fixed

- **Picture in Picture, a single bar**: in the floating window of a video (a Twitch live, for example) only Lucium's bar remains: pause, volume, live or position, and the button that gives the video back to its tab. The site's own controls and the header are hidden; they were shown twice before.
- **Picture in Picture, no more black window on a large Twitch page**: when the video nearly filled the window (Twitch signed in, chat folded), the floating window could stay black and the tab, once the video was given back, showed no player. The player is now only the box around the video, never the page around it.

## [1.1.6] - 2026-11-23

This version brings a safer and more private browsing (safe browsing, network protection, third-party cookies, a JavaScript switch per site, warnings before a risk), new ways to work (tab reminders, focus mode, full-text search of visited pages, tab overview, one Space exported to another Mac) and a Discover Lucium panel with a tip of the day.

### Added

- **Always on Top**: View › Always on Top keeps the window above the windows of other applications, so it stays in view while you work elsewhere. The choice is per window, unchecked at each launch, and nothing runs while it is off.
- **Reopen the last closed window**: File › Reopen Last Closed Window brings back the last window you closed, in the same place, with its name and the tab it showed. The last ten are kept in memory only, gone when Lucium quits. Private and guest windows are never kept; nothing opens while the app is locked.
- **Pick up where you left off?**: After Lucium stopped unexpectedly (crash, power cut), a sheet at the next launch lists the tabs of the day: uncheck those you do not want back, they go to the archive (“Undo” returns them). Pinned and private tabs are not offered. It never shows after a normal quit.
- **Lock for private windows**: Settings › Privacy and security › Lock options › “Lock private windows after”: Never, 1, 5, 15, 30 minutes. A private window left alone (no click or key, or in the background) covers itself with the lock screen and asks for the phrase or Touch ID. Needs a lock phrase.
- **Command-line options for windows**: With “Commands by address” on, `--new-window` opens a window with the command bar and `--private-window` a private one, from a second launch of the program or the first. With the setting off they are ignored, and a locked app opens no window.
- **Bypass tracking redirects and AMP pages**: Settings › Privacy and security › More settings › “Bypass tracking redirects and AMP pages”, off by default. A link through a tracking redirector or an AMP page opens the site’s own address, by a local calculation; no request is sent. A list of sites keeps their links as they are.
- **Clear history for a period, or keep it only for a while**: History (⌘Y) › “Clear a period…” (last hour, today, 7 days, 4 weeks, all), undoable for a few seconds. Settings › Privacy and security › History and data › “Keep history” (7, 30, 90 days, a year) forgets old pages. Off by default; local only.
- **Tab overview**: Tabs › Tab Overview (⇧⌘O) opens a grid of thumbnails of the open tabs, with search, close and move to another Space. Off by default.
- **Safe browsing**: Settings › Privacy and security › Safe browsing. Before a page opens, Lucium compares its host with a list of phishing and malware sites that comes with the application, and warns first. Off by default; the check is made on your Mac, nothing is sent or downloaded.
- **Tip of the day and “Discovery path”**: at the top of Discover Lucium, one tip a day (never twice the same day, turned off in one click) and four steps to tick to get started. Both stay on this Mac; nothing is counted or sent.
- **Clear everything in one gesture**: Archive › Clear All… and the command bar clear the cookies, storage, cache and history of the profile (or of all), sparing the sites you list; “New identity…” also closes its tabs and opens a new window. Option: clear every site at quit. Containers are not cleared.
- **Extension APIs, and a block list**: extensions can use `chrome.management.getAll`, `chrome.sessions` (recently closed tabs, never private ones; off with the extension data switch), `getMatchedRules` and the body of a request. A listed extension is refused and switched off, no network; the list ships empty.
- **Discover Lucium**: Help › Discover Lucium, the command bar and a button on “Start here”, the welcome sheet and the news sheet open a panel with every function of Lucium, by task: where to find it, its shortcut, “Try it” and “Adjust”. Nothing is counted or sent.
- **Animated demos in Discover Lucium**: eight cards (reminders, focus mode, Markdown, one-time codes, command bar, split view, captures…) show a short looping scene, with a text that says what you see and a pause button. It moves only on screen, and stays still if you ask for less motion. Nothing is downloaded.
- **More cards in Discover Lucium**: guest window, setting a space aside, naming a window, reading aloud, and the everyday commands (reopen the last closed tab, mute, pin or duplicate a tab, save as PDF, print, zoom), each with its exact menu path.
- **One Space to another Mac**: Spaces › Export This Space… saves one Space with its tabs, folders and archive to a file, sealed with a passphrase if you wish; Spaces › Import a Space… adds it on another Mac, with no server. No cookies, no passwords.
- **Scroll position restored after a relaunch**: Settings › Tabs and windows › “Restore the scroll position of tabs”, off by default. A tab comes back to where its page was scrolled. Only a number per tab and its address is kept, on your Mac; never the page, nothing for private tabs.
- **Tab reminders**: right-click a tab › Remind me › This evening, Tomorrow morning or In a week. The tab comes back then, in its space, with a notification. File › Tab reminders lists them. Off in Settings › Optional features.
- **Search the content of visited pages**: keeps the text of the pages you read on your computer, to find a page by a sentence in History (Settings › Privacy and security › More settings). Off by default; nothing is kept while History is off; never private tabs or passwords; nothing is sent.
- **Focus mode**: Settings › Optional features › Focus mode keeps a list of sites closed during a timer (25 minutes by default) or a weekly time slot. A blocked site shows a clear page with “Take a 15-minute break” as the way out. Off by default; nothing leaves your Mac.
- **Bookmark and history prefixes in the command bar**: type `*` or `^` alone or followed by a space (`* recipe`), or `@bookmarks` / `@history`, to search only your bookmarks or your history. A search such as `*.example.com` or `^2`, and a custom site search keyword that starts with `*` or `^`, stay what they were. With no text after it, the bar lists them. Everything stays on this Mac.
- **Network protection**: three new switches, all off. Block tracking pings, send other sites only the origin of the page (no path), and open HTTPS sites only, with a warning page and “Continue over HTTP”.
- **Warnings before a risk**: three switches, on by default, all decided on your Mac. A box before a program or script is saved, a warning page for a typed address one letter from a site you use, and a question before a password goes to an `http:` address.
- **Block third-party cookies**: Settings › Privacy and security › Third-party cookies. Content from another site than the tab’s neither receives your cookies nor can set its own, WebSocket included. Off by default, with a list of sites where they stay accepted. Scripts’ own `document.cookie` is not touched.
- **JavaScript switch per site**: a “JavaScript” row in the site panel turns the scripts of a site off. The page reloads without any script, and a notice or the row turns them back on in one click. Off for no site by default; Lucium’s own pages are never affected.
- **Save Page as Markdown**: File › Save Page as Markdown… and the command bar save the page’s main content in one click: a `.md` file and a `<name>-images/` folder beside it. A private tab asks first; a folder that exists is never reused (`-2`).
- **Markdown export loads lazy images**: the page is scrolled from top to bottom first, as “Page entière” does (at most 80 steps, position restored), so that images that load on scroll are fetched; the message says how many still had no address.
- **Reminders keep the container**: a tab put away with “Me le rappeler” comes back in the container it was in, while that container exists.
- **One-time codes (TOTP) in the password vault**: a login can hold the key of its two-step codes (base32 key or `otpauth://` address). The panel shows the code with its countdown and copies it, cleared after 30 seconds. The key stays encrypted in the vault and is never logged. RFC 6238, nothing filled into a page.
- **Password vault care**: weak and reused passwords are flagged; “Copy password” clears itself after 30 seconds and at lock; Touch ID can be asked at every fill; “Never offer for this site” skips chosen sites. A login also fills on its `www.` twin. Nothing leaves your Mac.
- **Find in page: case, whole words, accents**: with “Advanced find in page” on, the find bar has four buttons: case, whole words, accents and regular expression. Whole words skips “chat” inside “chatte”; accents tells e from é. Off, the bar is unchanged. Nothing is sent.
- **Search engine for private windows**: Settings › Navigation › “Engine for private windows”. Empty by default, private windows follow the other windows’ engine. Chosen, only they use it; what you type is still never sent for suggestions, and no request is added.
- **Forget permissions of unvisited sites**: Settings › Privacy and security, off by default. The camera, microphone and other answers of a site not visited for 30 to 365 days are taken back, and a notice names the sites. Only one visit day per site is kept, once a day, never in private; erasing history erases it.
- **Hosts blocked on this page**: the site panel lists, page by page, the hosts the blocker stopped (up to 100). The list lives in memory only, is emptied at each navigation, and is never kept for private tabs.
- **Urgent security notice**: when the signed update feed says a version fixes a flaw, the update notice names it and ignores its cap of three showings. Nothing more is requested, and the frequency of checks does not change.
- **Security check**: Settings › Privacy and security › Security check reads, without changing anything, your extensions, remembered permissions, protections, updates and password vault, with a shortcut to each setting. Only counts are shown; nothing is measured or sent.

### Changed

- **Picture in Picture in Lucium’s window, from the site too**: a site’s Picture in Picture button (Twitch, YouTube…) and the automatic picture open Lucium’s floating window, not the system’s. A live stream shows “LIVE”, with no progress line and no ±10 s. A switch in Settings › Tabs and windows turns it off for the site’s button.
- **Permission prompt, “Allow this time”**: with “Remember for this site” unticked, the button reads “Allow this time”. That yes was already held for the tab only and forgotten with its page, never written or sent. Private tabs keep “Allow”.

### Fixed

- **Live stream with a finite duration**: a live stream whose player reports a finite, growing duration (Twitch) is recognised as live in Lucium’s floating window, so the ±10 s buttons are hidden.
- **Command bar ranking of a lost profile**: when spaces of a missing profile go back to the default profile, the ranking of that profile's command bar is dropped with it, as it already was at the next launch.
- **Full-page capture scrolls the page**: “Page entière” now walks the page from top to bottom before shooting, so a site that scrolls in a panel of its own is captured whole, lazy images are loaded, and a fixed header shows once. A page taller than 16 000 pixels is cut there, and Lucium says so.

## [1.1.5] - 2026-11-20

Your iPhone can now synchronize with your Mac, directly and without a server, and its Today tabs can be shared. On Windows the window draws its own title bar, and Windows and Linux say that they update by hand.

### Added

- **Synchronization with your iPhone**: Settings › Downloads and files › Synchronization pairs an iPhone by QR code or typed code, with Allow or Deny on the Mac. Off by default. Once paired, the iPhone synchronizes by itself, every minute or at your pace, deletions included. Cookies and passwords are never sent.
- **Today tabs shared with your iPhone**: a “Today tabs” category of the Synchronization page, off by default and ticked on both devices. Opening or closing a Today tab on one does the same on the other at the next exchange. Addresses and titles are sent, never cookies or sign-ins.

### Changed

- **Windows and Linux, updates by hand**: these versions carry no update address and install nothing, and Lucium now says so. “Check for Updates…” and the About window offer the download page of lucium.app instead of naming a setting nobody wrote, and Settings shows a sentence in place of the automatic-check switch. macOS is unchanged
- **Windows, one title bar**: the main window, the other and private windows and the windows of a site opened as an application draw their own title bar. The three buttons of Windows lie over the toolbar, in the colours of the theme, and a ☰ button at its start opens the menu. The mini window and Settings keep the title bar of Windows.

### Fixed

- **Linux, AppImage on Ubuntu 24.04**: started from the file manager, the AppImage opened nothing: Ubuntu restricts what the sandbox needs, and Lucium, which never runs without it, only said so in a terminal. It now shows a box that says why and advises the .deb package. The sandbox is still never switched off
- **Menu bar, reopening a closed tab**: “Reopen Last Closed Tab” could stay greyed out after a tab was archived, when the menu was asked to change while it was still being built. A change asked during a rebuild is now noted, and the menu is read again once it is in.

## [1.1.4] - 2026-11-18

A tab put to sleep wakes with its Back and Forward pages, an extension made of pages only opens its popup at once, and the framing of a tall background video keeps its frame on the video. The additional permission for the App Store is added to the license.

### Added

- **License, App Store**: a second additional permission (GPL version 3, section 7) lets the maintainer hand out the iPhone and iPad application through Apple’s App Store and TestFlight, its source staying whole under the GPL. Text: `ADDITIONAL-PERMISSION-APP-STORE.txt` and `NOTICE`. The application is not published yet.

### Fixed

- **Sleeping tabs, Back and Forward**: a tab put to sleep to free its memory kept only its address, and woke without the list of the pages it had gone through. The list was read after the page was already closed. It is now read just before the close, and the tab wakes with its Back and Forward pages.
- **Windows, links under a file name**: the files Lucium writes (state, history, vault, download records) and a download that resumes are no longer opened through a link left under their name. Windows cannot make `open` refuse one, so the name is now looked at first.
- **Default browser, Windows**: Settings no longer says Lucium is the default browser while Windows opens links in another one. The state is what Windows holds for http and https, read again when you come back, and “Make Default Browser” opens Windows Settings on Lucium, where the choice is yours.
- **Spelling dictionaries, Windows and Linux**: Chromium no longer downloads the dictionary of the system language from its CDN at the first launch, with the checker off. A session starts without a language: nothing is fetched until you switch Spelling on in the Edit menu.
- **Background video, framing**: in “Customize Space…”, the still picture of “Video framing” was stretched to the width of the panel for a video taller than wide (the nine videos Lucium comes with are 9:16), and its frame came out of the video. The picture now keeps the shape of the video.
- **Extensions without a service worker**: a click on the icon of an extension made of pages only (a popup, no background worker) opens its popup at once instead of after 10 seconds, and Lucium no longer logs a failed start for it. It reads the manifest, which says there is no worker to wait for.

## [1.1.3] - 2026-11-17

A link dragged from another application opens in a new tab, “Open With” lists Lucium for PDF documents and pictures, a folder can wear an emoji, and the mini window opens centered and on top. A crafted site icon can no longer freeze Lucium, and the update box names the version that was really downloaded.

### Added

- **Links dropped on a window**: a link dragged from another application (a mail, a document, a terminal) onto a Lucium window opens in a new tab, in the Space on show. Only http and https addresses with no user name or password open, ten at most; a notice says how many were left out.
- **Open with**: “Open With” in the Finder lists Lucium for PDF documents and pictures (PNG, JPEG, GIF, WebP, SVG), never as the default application for them.
- **Folder icons**: “Change Icon…” in a folder’s menu puts one emoji on it in place of the drawing, with the picker of the Spaces, on a folder made by hand as on a live one. “Remove icon” brings the drawing back; with no emoji, nothing changes.

### Changed

- **Mini window, centered and on top**: a mini window opens in the middle of the screen the link comes from (the pointer’s screen for a link from another application) and stays above the other windows. The command bar of “New Mini Window” opens there too. It does not yet go over an application in full screen.

### Fixed

- **Site icons**: a crafted icon file, a kilobyte of comments in a row, could freeze Lucium: the check that tells a vector icon from an error page took exponential time on it. It now reads the start of the file in linear time.
- **Guest window, language**: a guest window now uses the language of the interface chosen in the main window, not the language of the system. On a Mac in English with the interface set to French, a guest window turned the menu bar and its own notices English as soon as it took the focus.
- **App icon, other profiles**: a second Lucium on another profile (a test, a capture, a measure) no longer takes the icon chosen in your profile off the application. Only the profile that put an icon takes it off, when it goes back to the default one.
- **Update, version shown and withdrawn**: after “Install”, the box and the withdrawal of a version follow the version Squirrel really downloaded, read from its release name, not the one offered earlier. A version published between the offer and the click was announced as the old one.

## [1.1.2] - 2026-11-17

The sign-in on accounts.google.com and accounts.youtube.com no longer stays on a blank page after a redirect, as it could in 1.1.1.

### Fixed

- **Account sign-in, blank page**: on accounts.google.com and accounts.youtube.com, a sign-in that went through a redirect could stay on a blank page. The engine’s identity now changes only when a navigation starts; a redirect onto these hosts, or off them, is cancelled and sent again as a navigation of its own.

## [1.1.1] - 2026-11-16

A button opens the Extensions page from the site panel, a frame picks the visible part of a background video, and a script an extension injects after a click on its icon gets chrome.runtime, chrome.storage and messages. Accounts that were refused on accounts.google.com now sign in.

### Added

- **Extensions page, one click from the site panel**: the row of the extensions in the site panel ends with a puzzle-piece button that opens the Extensions page in a tab (the one chrome://extensions stands for), beside “+” and the folder, whether or not the Web Store is on.
- **Background video, choose the visible part**: a video wider or taller than the sidebar is shown whole, in “Customize the space” and the theme editor, with a frame the shape of the sidebar. Drag it, or move it with the arrow keys, to pick the part that shows; “Center the video” goes back to the middle. Kept for each space.

### Changed

- **Public suffix list**: updated. A shared Tweak (link or file) aimed at `kawasaki.jp` or `compute.amazonaws.com`, which stand for a whole family of sites, is now refused, as one aimed at `co.uk` or `github.io` already was.

### Fixed

- **Extensions, script injected after a click**: a script an extension injects into a tab you lent it with a click on its icon (`activeTab`) now has `chrome.runtime`, `chrome.storage` and messages with its worker, as the extension API says. It had none, so such an extension had to declare the script in its manifest.
- **Extension log**: an extension page without context isolation (an offscreen document, the background page of a Manifest V2 extension) no longer fills “Errors and journal” of chrome://extensions with five warnings it did not cause: four about contextBridge, one from the extension library.
- **Account sign-in**: on accounts.google.com and accounts.youtube.com, Lucium now shows the engine’s own identity (its user agent, no `window.chrome.app`, no client hint of its own), not the ordinary browser identity of the other sites. Accounts refused there (“This browser or app may not be secure”) now sign in.

## [1.1.0] - 2026-11-13

### Added

- **Work views**: a tile after the favorites opens 2 to 4 sites chosen ahead in a split view with one click, in their places and proportions; a second click brings the view back as you left it. Save one from the menu of a tab of the split view, or the + menu; the command bar and the Dock menu offer it too.
- **Proxy of a profile, tabs that do not use it**: a tab in a container or a private tab leaves through the general proxy, never through its profile’s. When its profile has a proxy that sends the traffic another way, the tab wears a small mark with a tooltip that says why.
- **Page annotation, one-letter keys**: a switch “One-letter keys for annotating”, on by default, in Settings › Optional features. Off, the tool letters, E and X (which clears every page of the session) do nothing and the page keeps them; the bar’s buttons, ⌘Z, ⌥⌘⌫, ⇧⌥⌘⌫ and Esc stay.
- **Simpler Settings**: a search that understands your words, presets, nothing hidden. The window has a sidebar; each page shows what matters at its top and keeps the rest under “More settings”, which says what it holds.
- **Settings, Start here**: the first page gathers the choices of the first minutes (theme, size, search engine, protection, passwords, launch, sleep, archiving, downloads, language, default browser, import); they are the settings of their category, not copies. The guide “Set up in a few questions” has only one entry, here.
- **Settings, presets**: “Protection level” (Standard, Enhanced, Strict), the sleep, the launch and the links from other apps are set with one choice that writes several values, at the top of their page. A notice says how many changed, with “Undo”; “Custom” when none matches.
- **Changed settings**: a row no longer at its default has a dot and “Restore”, which also puts back every setting of a preset, and its page a dot. “Changed settings”, at the foot of the sidebar, shows them all with their controls and “Restore all”; each return to the default can be undone for 8 s.
- **Settings, Optional features**: the 29 features to add (tab tree, containers, web panels, notes, QR code…) leave their category for this page: one line each, with the first sentence of what it does, its cost said in a sentence and “Learn more”. The other rows no longer carry a cost mark.
- **Settings, subpages**: lists and editors (sites kept awake, exceptions by site, filter lists, encrypted DNS and proxy, remembered permissions, keyboard shortcuts…) open on a page of their own, from a row that tells their state (“3 sites”). Back, or Escape, returns to that row; the search still finds them.
- **Optional features, filter**: “All / On / Off”, above the catalogue, keeps only the features in one state, in the order of the themes, and says how many lines it shows; the arrow keys set it. A search result that leads to a hidden feature goes back to “All”.
- **Space background, automatic veil**: a picture or video you add gets a veil set from how bright it is, dark with light text or light with dark text, so that tab titles, sleeping ones included, stay readable (4.5:1). A setting made by hand is kept; “Back to the automatic setting” measures again.
- **Picture in Picture for video calls**: the button of a video call site that opens a small window above the others, with its buttons (microphone, camera, hang up), now opens it. It keeps the site’s session and closes with its page. Experimental and off by default (Optional features): off, the request fails as before, without a tab.
- **Extensions, blocking listeners**: the blocking `chrome.webRequest` listeners of a Manifest V2 extension loaded from a folder now act: a cancel, a redirect (to the web or its own files), headers added or removed, the credentials of a login. A request waits one second at most for them; a Manifest V3 extension’s are still only told.
- **Notes, all notes**: under the header of the panel, “This page”, “This Space” and “All” choose what the list shows, with its count and its search. The panel opens on the page when the page has notes, otherwise on all of them; each note says what it is tied to and opens without changing tabs.
- **Notes, one toolbar button**: the “New Note” button is gone; “All Notes” stays and opens the panel on “All”, where a note is made too (File › New Note and ⌥⌘E still work). A switch in Settings › Optional features, under Notes; never in a private window.
- **Files of the disk**: a page, a PDF, a picture, a text or a video opens in a tab with a double-click in the Finder, “Open With Lucium” or the icon of the Dock, and when it is dropped on a window (ten at most at a time). A type a tab would download is refused, with a notice.
- **Extensions, sound of a tab**: an extension can capture the sound of a tab (`chrome.tabCapture`), never its picture: captions for a video call, a recorder. Off for each extension until you allow it in its details; the tab goes silent for you, wears a mark and can be stopped there. A switch in Settings turns it all off.

### Changed

- **Contrast with a translucent window or a very light veil**: the help of “Window glass effect”, of “Sidebar opacity” and of a hand-set veil now says that the minimum text contrast is no longer guaranteed there. The automatic veil of a background you add keeps it.
- **Scroll bars, as the Mac says**: when “Always show scroll bars” is on (System Settings › Appearance), the lists that hide their bar (the tabs of the sidebar, the spaces, the tab switcher, the mini window’s results…) draw it. Lucium follows the setting as it changes.
- **Notices with an action, one time and one pause**: “Cancel”, “Reopen” and the like stay 8 seconds everywhere (the sidebar, the Settings, the deletions in the lists, the tab search, the task manager, the command bar after ⇧⌫; they were 5, 6 or 8), and wait while the pointer or the focus is on them, then go on with the time they had left.
- **New profiles, Enhanced protection by default**: a new profile also blocks cookie banners, removes tracking parameters from the addresses it opens and copies, and sends the Global Privacy Control signal. A profile from before keeps its choices and takes Standard as its reference: nothing there is marked “changed”, and “Restore” brings back Standard.
- **Settings, sidebar**: the band of tiles becomes a sidebar: “Start here”, eight categories (Appearance, Tabs and windows, Navigation, Privacy and security, Downloads and files, Extensions and tools, Keyboard and mouse, Profiles), “Optional features” and “About and updates”. The old addresses lead to the new page.
- **Settings, More settings**: the “Essentials / All settings” choice is gone. Each page keeps what is not at its top in one fold at its foot, “More settings”, whose line names the groups it holds: no setting is hidden any more without the page saying so.
- **Settings search**: it ignores common words (“text size”, “do not track”), looks at the start of words, reads the choices of menus (“dark mode”), understands usual phrasings in French and English, puts the best match first (Enter opens it) and says where to find what is not a setting.
- **Settings, texts**: each setting says its help in one line; the details (mechanism, limits, special cases) move behind “Learn more”, which keeps the former text whole. The notes of the groups follow the same rule, and a message that sends you to the Settings writes the path from the names of the pages.
- **Settings, names**: “Keep the history of visited pages” replaces “Never save history” and is on while the history is kept, in Profiles too. The lock, the GPC signal and pop-ups are named by what they do; two groups become “Tracking and HTTPS” and “Fingerprint and extended rules”.
- **Autoplay, one setting per site**: the switch “A setting for each site”, a setting of a setting, is gone. A site’s own choice always applies and “Site Info and Settings” always offers it; a profile that had it off gets back the choices already made, listed in Remembered permissions.
- **chrome://flags**: the address opens “Optional features”, where the features to add are, instead of “Start here”.
- **Set up in a few questions, one name**: “Quick Setup” is gone. The Help menu, the command bar, the import sheet and the first launch name the guide as its card does, “Set up in a few questions”; the search still finds it under “quick setup”.
- **Settings, the last page**: Settings… (⌘,) opens the window again on the page and the subpage it showed when it was closed, as long as Lucium stays open, and leaves it where it is when it is already open; “Start here” the first time. A menu, a link or an address always opens its own place. Nothing is written to disk.
- **Settings, side of the sidebar**: a menu “On the left / On the right”, named “Side of the sidebar”, replaces the switch “Place the sidebar on the right of the window”, in Appearance and on “Start here”. The saved setting does not change.
- **Keyboard shortcuts, “Reset” on one row**: “Undo the reset” stays offered for 8 seconds instead of 6, like “Cancel” after “Restore” in the Settings.
- **Play and pause, one drawing**: the floating video, a Space’s background video, pausing and resuming a download, and the animated card of a setting show the Play and Pause icons of the media player, instead of each drawing its own.
- **Thousands of tabs**: the command bar opens and answers each key without a wait, even with thousands of tabs in one space (it took up to a tenth of a second per key). Each change of a tab and the launch also cost less when there are many tabs, spaces and favorites.

- **Extensions page, Manifest V2 folder**: the Extensions page loads, reloads and packs a Manifest V2 folder, as Settings › Extensions already did, and warns on the card, under “Details” and when loading that the format is old and some features may be missing. The Chrome Web Store still installs Manifest V3 only.
- **Smaller application**: React is left out of `app.asar`, which the interface has in its bundles and the main process never loads (8 MB less).
- **Automatic Picture in Picture, sooner**: a video you are watching floats when you leave its tab after 2 seconds of playing instead of 3, so that a stream you just opened (a live on Twitch, say) floats at once.
- **Extensions page, in a tab**: `chrome://extensions` (also `/?id=<id>` and `/shortcuts`) opens in a tab of the window, with the same page, instead of a window of its own; a tab that already shows it is selected. Not in a private or guest window. A web page cannot open or read it, and extensions cannot reach it.

### Removed

- **Import from a sidebar browser, Tweaks**: the “Tweaks” category is gone from this import and from the first launch. That browser does not keep its site tweaks on the Mac, so it never imported anything. “Import a Tweak…” stays for Lucium’s own files.

### Fixed

- **Help › Lucium Status**: the menu opens “About and updates” on the group “Lucium status”, unfolds “More settings” and puts the focus there, instead of the group “About”. The “Show Log” button of an internal error leads there too, and a link to a group of the Settings puts the focus on its title.
- **Sites and public suffixes**: Lucium now reads the exact list of public suffixes for its own decisions (the third parties of the Standard blocker, the neighbours of the vault, the links of an application window). The compact list it used took a few ordinary domains for suffixes (`q8x.io`) and split such a site in two.
- **Windows with tabs of their own**: deleting a container also closes its tabs in the other windows; “Export Data” writes the tabs of every window; a site to erase at close is erased only when its last tab closes, in any window; an import no longer replaces a tab of another window.
- **Erase on close**: when one action empties more than twenty sites of the list (a space deleted, “Clear Today Tabs”), all of them are erased, not the first twenty.
- **Glance for links to other sites**: “Open Link in New Tab”, in the menu of a link, opens a tab, as it says, instead of a Glance when the option is on.
- **Save as PDF with the address**: the proposed name keeps the whole title of the page; a “/” or a “:” in it becomes a dash (“AC/DC” gives “AC-DC.pdf”), instead of keeping only what follows the last “/”.
- **Windows with tabs of their own, bookmarks**: “Export Bookmarks (HTML)”, with the Today tabs, writes those of every window, as “Export Data” does, no longer only those of the window that exports.
- **Windows with tabs of their own, “Manage Spaces”**: the number of tabs of each space, the one in the title and the one in the deletion notice count the tabs of every window, which deleting the space or putting it aside closes too.
- **Windows with tabs of their own, split views**: a split view one pane of which goes to another window (dragged, or pinned then unpinned elsewhere) stays with the window that keeps most of its panes, or is undone, instead of vanishing from both windows with its tabs still tied to it.
- **Extensions, `chrome.downloads`**: the end of a download (`endTime`) is the moment it ended, no longer the moment the extension asks.
- **Full-page capture**: a very wide page is cut at 16,000 pixels wide, as it already was in height, instead of a picture that could exhaust the memory.
- **Translation, language of the page**: the language of a page left before it was read is no longer taken for the next page’s, which then offered to translate from a language other than its own.
- **Keyboard, tabs and toolbars**: in the Tweak editor the arrows go from tab to tab (Style and Code, then CSS, JS and Eraser), and from button to button in the annotation bar; Tab stops on the tab shown only. The controls of the floating video are no longer announced as a toolbar: there the arrows seek the video.
- **Tweak editor, the code field**: a line under the CSS and the JavaScript says that Tab adds two spaces there, and how to leave the field (⇧Tab, or Esc to go back to Style). A screen reader reads it with the field.
- **Tweak editor, the Tweaks of the site**: the cross that deletes a Tweak is a 24-pixel target beside its name, no longer a 22-pixel one laid over the edge of the name, where a click could open the Tweak instead.
- **Media player and floating video, contrast**: the pause button of a muted tab, which still pauses, is drawn at 3:1 and no longer announced as unavailable. “LIVE” is written on a darker red (5.2:1), and the band behind the site's name stays dark down to the foot of the name, which keeps 4.5:1 over a white picture.
- **Capture of an area, from the keyboard**: an arrow shows an area in the middle of the window, the arrows move it, ⇧ and the arrows size it, Return captures it. The bar says so, and the buttons Whole page and Visible window name their keys, 2 and 3.
- **Annotating a capture, from the keyboard**: the picture is a stop of Tab. The arrows move a point on it (⇧ to go faster), Return starts a shape there and ends it, or opens the text field, and Esc drops the shape under way. A line under the picture says so.
- **Settings, coloured icons with Increase Contrast**: the blue, green, red and purple tiles of the rows take the accessible variants of these colours, as macOS draws them then; the white glyph reads at 4.4:1 or more, where it was at 2:1 to 3.6:1.
- **Settings, “Restore” from the keyboard**: after “Restore” on a row, on a page or “Restore all”, the focus goes to “Cancel” in the notice, which stays past its 8 seconds while it has the focus; the focus was left on nothing, out of reach of “Cancel”. “Cancel” brings the focus back to the row.
- **Optional features, the filter**: under “On” or “Off”, a feature switched the other way keeps its line, and the keyboard's focus on its switch, until the filter is changed. The line left at once, and the focus with it.
- **“Leave this site?”, a page that reloads itself**: a page that navigates by itself just after it was opened from the address bar is asked with the box of the system, as any page that leaves by itself; “Quit” no longer loads the typed address again in place of the page's own navigation.

- **Folders, start of Today**: a folder can be dragged to the top of Today, under the “New tab” row and above the Today tabs, or put there from its menu (“Move to Start of Today”); it stays there after a restart. A folder under the Today tabs could only go back above the Today header.

- **Extensions, offscreen document**: a request for the microphone or the camera made from an offscreen document of an extension is refused with a message instead of making Lucium quit.

### Security

- **A page in full screen**: when a page takes the whole window (a video, a game, a slideshow), a notice over it says for a few seconds which site it is and that Esc leaves full screen. A page could otherwise draw a sidebar and an address bar of its own and pass for another site.
- **User scripts, reading the code**: the long lines of a script wrap in the box that shows it before it is added and in its list, so code put after a long run of spaces no longer waits out of sight past the right edge.
- **“Leave this site?”**: after “Stay”, a page that tries to leave again by itself, with no click or key of yours in it since, stays where it is without the box. A site that reloads itself from its own handler can no longer keep the application frozen behind that box.
- **Extensions, `chrome.debugger`**: an extension’s session on a page is cut before a redirect takes the page to an address the extension may not debug (the Chrome Web Store), no longer only once the page has arrived.
- **Links to another application in a frame**: a `mailto:`, `tel:` or other application link asked for by a frame of another site than the tab (an advertisement, a widget) gets the plain question, which names that frame’s site: no “Always open…” box, and the yes kept for the page does not count for it.
- **`alert()` and `confirm()` of pages**: they go through Lucium’s box, as `prompt()` does: it names the site, and the box of a tab in the background waits until you show that tab instead of opening over the one on screen. The frames of a page and the windows that are not tabs keep the macOS sheet.
- **Client Hints on the page itself**: the request of a page and of its frames now carry `Sec-CH-UA`, `Sec-CH-UA-Mobile` and `Sec-CH-UA-Platform`, with the values Chromium already puts on their images and scripts. Comparing them, a site no longer sees a browser that no Chromium is; nothing more is sent.
- **Extensions, `activeTab`**: an extension lent a page by a click could read the page it sent the tab to next (a script asked right after `chrome.tabs.update`), which no extension may without a host permission. Each script now checks the lent origin in the page that runs it; a style sheet, as it is inserted. The flaw was already in 1.0.1, the stable version until this one: update to 1.1.0.

## [1.0.1] - 2026-11-12

### Added

- **Site Info and Settings, extensions**: beside “+”, which opens the Chrome Web Store, a folder tile loads an unpacked extension (a folder with a `manifest.json`). With many extensions, the row goes to a second line instead of cutting tiles off.
- **Site Info and Settings, menu of an extension**: a right click on its tile, its ⋯ button, the Menu key or Shift+F10 open a menu to turn it off or on, reload a folder, manage it, or remove it after a question. An extension that is off stays in the row, faded and barred; a click opens its menu.

### Changed

- **App icon**: the icon chosen in Settings › General › App icon stays in the Dock, the Finder and Launchpad when Lucium is closed; to do so, Lucium sets it on the app file. It takes it off before installing an update and puts it back at the next launch.

### Fixed

- **Site Info and Settings, extensions**: 12 px of air under the row of extension tiles, so that the line above the foot of the panel no longer touches them.
- **Site Info and Settings, foot of the panel**: a long security line (“Not secure: invalid certificate accepted”) and “Site settings…” no longer wrap and overflow their 32 px pills; the line grows with its text and the items go to a second row when they do not fit.
- **Extension loaded from a folder**: “Remove” on its folder in Settings › Tools and extensions › Extensions now unloads it at once from every profile: it leaves the toolbar, the Extensions menu and the site panel. It used to stay there until the next launch. The folder and the extension's data are not touched.
- **Tooltips**: a header, a row or a button whose name is already written no longer has a tooltip that repeats it and hides the top of the line below (“Collapse the Blocking section” over “Blocking”, in Site Info and Settings). There is also a little room between the header of a foldable section and its content.
- **Removed extensions**: an extension just taken out of a profile whose page or service worker still sends a listener no longer causes an error in the main process; the late message is dropped and written in the log.

## [1.0.0] - 2026-11-11

### Changed

- **A fresh start under the name Lucium**: this version does not read the data of a 0.2.x. It opens a new, empty data folder, you are signed out of every site, macOS asks again for its permissions (camera, microphone, screen, default browser…), and the passwords come back from a CSV export made before updating.
- **Share links**: the link of a Tweak starts with `lucboost1_` and the code of a theme with `luc1_`. Links and codes made with a 0.2.x version are no longer read: copy them again from this version.
- **Extensions**: the network rules of extensions (`declarativeNetRequest`: a content blocker, a header editor) and their `chrome.webRequest` listeners now apply, after Lucium's own protections. The Extensions page warns only under an extension that blocks from its code (`webRequestBlocking`): its answers are not applied.
- **Extensions with activeTab**: an extension that holds `activeTab` and `scripting` without a host permission can now run its script in the tab after a click on its icon, until the tab goes to another site. That script gets the page, not the `chrome.*` APIs.
- **Optional permissions of extensions**: when an extension asks for a permission its manifest lists as optional, right after a click or a key press, Lucium asks you with the sheet shown at installation. Your agreement holds for the profile, and you take it back on the Extensions page (Details). Without a click, the request is refused.
- **Extension loaded from a folder**: a folder whose manifest lists more than 512 permissions, sites or script pages is refused, like a package from the Chrome Web Store. It used to load, and the engine applied the whole list without it being shown.
- **Shortcuts of extensions**: a shortcut an extension suggests that a shortcut of Lucium or of another extension already holds is no longer shown as active in the Extensions menu, and the Extensions page says it does not respond.
- **Extensions page**: “Effacer” under the list now only forgets the lines shown there. It used to empty the journal of every extension, in every profile.
- **Connections table**: the README now says what the DRM variant sends at every launch to its engine's component update service for the Widevine module (the counting data of Chromium's update protocol; no setting stops it), and that the Chrome Web Store update check carries a session identifier until you quit.
- **Page summary**: it now only goes through a local model, Ollama (still optional, off by default). The online providers (OpenAI, Mistral, OpenRouter, Anthropic) and their keys are removed; a setting that named one falls back to off.
- **Page summary, Ollama on the local network**: the Ollama address may be the one of another computer of your local network, by its private IP address (never a public host). Settings then say that the page text leaves this Mac, unencrypted on the local network; a private page is never sent there.
- **Page summary, `.local` name and Tailscale**: the Ollama address also accepts a `.local` name (`my-mac.local`) and the range `100.64` to `100.127`. A name is checked each time something is sent: the request goes to the private address that was found, and nothing leaves if it leads elsewhere. A public host is still refused.
- **File menu, “Summarize Page”**: with Ollama on another computer, the three summary entries are greyed out when the tab on screen is private, instead of opening a tab that answered with a refusal.
- **Client certificate**: when a site asks for a certificate to identify you, Lucium says so in a notice in its window, which names the site, instead of the system notification. Lucium still presents none.
- **Going back to an earlier version**: the first time a version other than the one that saved your Spaces, tabs and settings starts, Lucium keeps a copy before touching them. An older version tells you where that copy is; back on the newer one, Help › Restore Data… brings it back.
- **A profile's proxy**: the Settings say that a profile's own proxy does not hold for its private tabs or its containers, which leave by the general proxy (or without a proxy when there is none).
- **French typography**: a line no longer starts with “?”, “:”, “;”, “!”, a closing quotation mark, a “%” or a unit. French texts get their non-breaking spaces when they are shown, and searches still find a label typed with ordinary spaces.
- **One name for each thing**: the site panel is “Site Info and Settings” everywhere; a Space is “set aside”, then “reopened”, in every panel, as in the menu; in French, « Replier la barre » replaces « Coller la barre », and “New capture” replaces “Redo capture” beside Undo and Redo.
- **Settings › General**: the “First Launch Guide” switch is removed. It decided nothing: the guide opens by itself on a new profile, which has only the default settings. The guide and Help › First Launch… stay.
- **Background of a Space**: the button says “Add Media…” and the messages speak of importing, no longer of uploading: the file does not leave the Mac.
- **Passkeys**: the README says not to count on them in Lucium and to keep another sign-in method. `docs/cles-d-acces.md` says what is established (no permission from Apple for iCloud Keychain, no window to choose an authenticator), what is still to be measured, and comes with a measuring page (`pnpm probe:passkeys`).
- **Package contents**: Electron's demonstration application (`default_app.asar`), copied with the engine of the DRM variant and never loaded, is no longer shipped.
- **Installing a build**: the build script keeps the 3 newest copies of the previous application (`lucium-app-backups`) and removes the older ones; `LUCIUM_APP_BACKUPS_KEEP` changes that number. They piled up without a limit, about 300 MB each.
- **Fingerprinting protection**: it now also applies to the frames of a page (those of another site, `about:blank` and `srcdoc` included), to its workers and to its service workers. Shared workers are not covered; only strict mode removes them. While an extension debugs a page, its frames and its workers are not protected.
- **Publication**: a version withdrawn from the test channel (`--withdraw`) no longer goes to the stable channel until the same archive is published on the test channel again; the wait starts again from that publication, and `--security-fix` does not lift the refusal.
- **Checking the application**: `pnpm verify:app` compares the signature with the team of the official builds, `9A9AUX9UHT`, which the README publishes with the command that reads it; `--team` or `LUCIUM_TEAM_ID` names another. The team is no longer read from the signature being checked; `--any-team` keeps that reading to look at a copy.
- **License, protected videos**: an additional permission (GPL version 3, section 7) allows combining and handing out Lucium with the Widevine module and the engine that loads it. Its text is in `ADDITIONAL-PERMISSION.txt` and in `NOTICE`; it awaits a lawyer's review.
- **Name and logo**: the logo is reserved for the official builds. The drawing (`scripts/logo/fan-logo.ts`) and the icons of the application are no longer under the GPL; `TRADEMARKS.md` says what stays allowed and what a modified version has to replace.
- **Background videos and music of the film**: they were generated by AI with Higgsfield. `NOTICE-MEDIA.md` says so: they are neither under the GPL nor under Creative Commons, and the project promises no right to reuse them.
- **Export of the public repository, files outside the GPL**: the export is refused when the logo, its icons or the generated media leave without the document that says their license, or when `NOTICE` does not name that document; the list of the files not read marks each of them.
- **Export of the public repository**: the control of the texts recognizes references to the internal reports of the later readings and to their hypotheses, and the run lists the binary files it exports (images, videos, fonts, PDFs, archives), which no rule reads, so that they are looked at before pushing.
- **Publication, a version already offered**: before anything is sent, the feed in place is read. A version the channel already offers with another archive is refused (its file would be replaced under the feed, and every installation would fail), and so is a version below the one offered.
- **Publication, disk image**: the image must hold the app of the archive. `make-dmg.mjs` writes a record with it (the sum of the image and of the executable it holds), and the publication refuses an image left from an earlier build of the same version, or one without its record.
- **Build record**: a file Git does not track in a folder the build reads (`src`, `resources`, `native`, `build`) now counts as a modified tree. It can be in the archive without being in the commit: the record says so, and the publication refuses the archive.
- **`verify-app`, translation helper**: the check now reads the identifier the helper is signed under and the protocol its bundle names, the two things Lucium asks before it starts it. Signed otherwise, the translation by macOS was silently unavailable for everyone.
- **Export of the public repository, first readings**: the control of the texts also recognizes a reference to an internal report whose axis it does not know and that carries no number of a reading; the names of hashes, encodings and standards of that shape are left alone.
- **Clear site data, protected video**: the site's protected video (DRM) licenses are cleared too when cookies and the four kinds of storage are selected, which is the default. The sheet says whether they go or stay, and the answer has its own line, "Protected video licenses".
- **Clear site data, subdomains**: with "Subdomains", the storage of every subdomain that holds data in the profile goes, even the ones no tab ever showed. The answer has a "Subdomains" line: how many were found, or a failure if the list could not be read.
- **Deleted containers**: the folder of a deleted container, which Lucium kept while a copy of the state made before a restore still named it, is removed at launch once nothing has been written in it for 30 days. The log records it.
- **Annotation bar**: it follows the light or the dark appearance, like the rest of the interface, instead of staying a white panel.
- **Second shortcut**: five commands whose shortcut cannot be typed as written on a French keyboard, or that macOS and websites use too, keep it and get a second one: ⌃⌘← and ⌃⌘→ (back, forward), ⌥⌘K (shortcut help), ⌃⌘X (clear this site's data), ⌃⌘1 to ⌃⌘9 (Spaces).
- **Extensions menu**: “Clear Domain Data” is removed. The entry did the same as “Clear Site Data Now” in the Archive menu (⌥⇧⌘X), which stays.
- **Withdrawn version: the app says so.** When the installed version has been withdrawn, Lucium shows "This version has been withdrawn" and names the version to install, in the update notice and in Check for Updates…. The list of withdrawn versions is read from the update feed Lucium already reads: no extra request.
- **“Readable mode” becomes “Page Contrast”**: the three-mode button that darkens or lightens a whole page has a new name, in the menus, the Settings and the command bar, where “readable mode” still finds it. Reader Mode, which shows the article alone, keeps its name. No setting is lost.
- **Sessions and Bookmarks, like the other lists**: a deleted session or bookmark leaves the list at once and comes back with “Cancel” or ⌘Z (eight seconds for a session, six for a bookmark), instead of a second click to confirm. ↑ and ↓ go from row to row, and a click on a row restores the session or opens the bookmark.
- **Annotation bar, color of the Space**: the pressed buttons of the bar and the preview of the zones where it can be dropped take the accent color of the Space shown in the annotated window, in light and in dark, instead of a fixed blue.
- **Automatic clearing of annotations**: the marks of an annotated page can fade away by themselves after 3, 5, 10, 20 or 30 seconds without a new mark or a click; ⌘Z brings them back. The timer button of the bar, before Undo, picks the delay; the setting is also in Settings › Tools and extensions. Off by default.
- **Additional permission in the app**: the file `ADDITIONAL-PERMISSION.txt` (the permission under section 7 of the GPL for the Widevine module) ships inside the app, beside `LICENSE` and `NOTICE`, which already repeated its text.

### Fixed

- **Site Info and Settings, Tweaks**: each Tweak's row has three distinct buttons, always in view: Edit (a pencil, opens the editor), Export (while Tweak sharing is on) and Delete (a bin, red under the pointer). They were drawn on top of one another. To rename, double-click the name or press F2.
- **Menus of the Settings**: a menu takes the width of the value it shows; a long value is no longer cut under the arrows ("Automatic (system language)", "Downloads", "After 12 hours"…). In Profiles, the introduction no longer touches the "Set up in a few questions" card.
- **Clear history, space put aside**: clearing the history of a profile also clears the previous pages kept with the archived tabs of a space put aside. They used to stay in the state file.
- **Private window**: a site's permission request (location, screen sharing…) opens in the window's panel again, and the answer is remembered for that window, instead of a system box that kept nothing.
- **Panel fields**: a panel with a field (Edit tab…) opened as the window starts puts the cursor in it again; what is typed at once is no longer lost.
- **Command bar**: with "Keywords with !" off, "!keyword" no longer starts a site search, even for one of your own keywords; the keyword without "!" still works.
- **Site search**: a search that a site on your machine declares over http (`localhost`, `127.0.0.1`) is kept again after "Add"; the notice said "Search added" and nothing was added.
- **License texts**: the application now carries the license of Electron, the notices of Chromium, Lucium's copyright notice and the list of its npm components with their licenses, beside the text of the GPL. The previous version was distributed without the first two.
- **Confirmation boxes in English**: the button that gives up (closing a window of several tabs, clearing the history, emptying the archive, removing an extension, choosing a device) reads "Cancel"; it read "Undo", as if the action were already done.
- **Keyboard shortcuts**: recording a shortcut keeps the letter you type, whatever the keyboard layout. On a French (AZERTY) keyboard, ⌘A was recorded as "⌘Q", the letter a US keyboard has at that place. A key that a shortcut cannot name ("ù", "$") no longer records another key's shortcut.
- **Tab switcher**: a shortcut made of ⌥ and a letter given to the tab switcher (⌃Tab by default) answers on a French (AZERTY) keyboard. ⌥A gives "æ" there: Lucium read the letter a US keyboard has at that place, and the shortcut stayed silent.
- **Tab switcher, early key**: Escape, or the release of ⌃, at the moment the ⌃Tab panel appears is no longer lost. The panel stayed up: Escape cancelled nothing, and releasing ⌃ then opened the selected tab.
- **Reserved shortcuts**: giving a command ⌘Q, ⌘C, ⌥⌘M or the shortcut of an extension is refused, with the name of what holds it. Before, nothing was said and one of the two stopped answering. ⌘⌫ and ⌘⌦ can now be recorded as shortcuts.
- **Duplicate shortcut**: when two commands keep the same shortcut, the menu gives it to the one you set last. Before, both carried it, and the one that answered was not always the one you had just set.
- **Notes under shortcuts**: Settings › Shortcuts says under a shortcut when sites use it too (⇧⌘X, ⌘/, ⌘]…), when macOS keeps it (⌃1 to ⌃9 with Mission Control) and when your keyboard does not give its key alone (⌘[ and ⌘/ on a French keyboard).
- **Shortcuts in tooltips**: the tooltips of the toolbar, of the sidebar and of the mini window, and the lines of the command bar, show the shortcut as you set it. "Capture Region" showed ⌥⌘Z, which never was its shortcut (it is ⇧⌘2).
- **Annotation**: when ⌥⌘P is already held by the other annotation function of Lucium (a page, or a shared window), the note says so, instead of "already taken by another application".
- **Launch**: closing the window within a second of the launch no longer writes an "internal error" in the log; the first-launch sheet is no longer opened on a window that is already closed.
- **Contrast**: on a site that colors the toolbar (a brand blue, red or green), the buttons and the address take a dark, readable ink; the “Site Info and Settings” panel and the downloads popover have a darker background; the main button of the first-launch guide is readable in the dark appearance.
- **Tabs opened by an extension**: a tab an extension opens in the background stays in the background. It took the place of the tab on screen, and closing it showed the next tab instead of the one you were looking at (an extension's side panel could close too).
- **Side panel of an extension**: it no longer closes when another extension sets the options of its own panel (which an extension does each time it starts again), nor when its own extension sets them for a tab you are not looking at.
- **Extension sending a tab elsewhere**: `chrome.tabs.update` with an address answers as soon as the page starts loading, as the extension API specifies. It waited for the page, and when the tab was still loading its previous page, the extension got nothing back and an error in its console.
- **Extension icons**: in a narrow window, the menu of the » button (the icons that do not fit) counts the gap between two icons; the address keeps its 180 px instead of being squeezed by icons that did not fit.
- **Private tab**: the address or the search typed in the command bar over a private tab is no longer counted in the bar's ranking, which is saved with your tabs. Nothing typed or chosen there is kept.
- **Command bar ranking per profile**: the pages you often pick in the bar move up in the profile you picked them in, and in no other. Clearing the history of a profile empties its ranking only. The former ranking, shared by every profile, starts again from nothing.
- **Forgotten page, command bar ranking**: a page forgotten in the history (⇧⌫ in the bar, the History panel, “Forget this day”) also leaves the bar's ranking, where its address stayed saved. “Undo” after ⇧⌫ puts it back in the ranking, with its rank.
- **Profile named “Private”**: it no longer takes the identifier kept for the private window. And where such a profile already exists, a private window no longer uses its search engine, its download folder or its name: it follows the default profile.
- **Search suggestions**: what you type in the command bar over a private tab, or in a private window, is no longer sent to the search engine for suggestions. What your Mac itself proposes stays: open tabs, commands, the calculator.
- **Site notifications**: a site you never allowed nor refused reads "not asked yet" again instead of "refused", and can therefore offer its notifications. After "Allow" without "Remember for this site", it reads "allowed" and its notifications are no longer refused, until the tab is closed. Nothing is kept in a private window or tab.
- **Payment or sign-in button in a frame**: a click on a button placed in a frame of another site (payment, "Sign in with…") opens its window again. It was blocked with the notice "without a click from you". A frame that was not clicked still opens nothing, and one click opens one window.
- **Fingerprint protection**: the blank window a page opens to write into (`window.open('')`) gets the same protection and the same scriptlets as the page that opened it. It got none. The frames of a page are still not covered.
- **Local translation**: the memory of the session keeps the translations site by site. A site can no longer tell, from how fast a translation comes, whether a sentence was already translated elsewhere. It is also emptied when you clear the data of a profile or of a site, or the history.
- **Passphrase asked during another question**: the passphrase request (restoring an encrypted export) is no longer lost when a page's box or an extension review goes first; it opens afterwards.
- **Summary of a private tab**: the summary opens in a private tab too. It opened in an ordinary tab, and the title of the private page was saved with your tabs.
- **Private tab and per-site settings**: the site of a private tab is no longer written in the saved settings by "Turn Off Mouse Gestures on This Site", "Always allow on this site" (blocked windows) and "Disable blocker for this site". These choices are no longer offered there.
- **Private tabs, containers and several windows**: the Glance preview of a link opens in the context of the tab the link is in (split view included), "Clear Cache and Reload" empties the cache of the tab on screen, and clearing the data of a profile reloads its tabs in every window.
- **Confirmation boxes**: Tab stays on the buttons of the box instead of reaching the settings behind it; the box grows with its message, which no longer runs under the buttons when it takes four lines.
- **Screen reader**: the button that closes the side panel and, when the toolbar is hidden, Back, Forward, Reload, the site info and the favorites star are read by their name, not by a character. In Settings, the hint and the "i" of a row are read with its control.
- **Keyboard**: the width of the side panel is set with the arrows; the "+" menu and the menu of a Tweak's title are walked with the arrows and the chosen entry is read; the "i" of Settings is reached with Tab and shows its sentence; the search field of the shortcuts shows the focus.
- **Panels**: after a bookmark or the cookies of a site are deleted, the focus comes back to the panel and Escape closes it again.
- **Media player**: from the keyboard, the title row ("Picture in Picture", "Close") opens when the focus enters the bar; Tab no longer stops on buttons that cannot be seen.
- **Sidebar contrast**: the secondary text (sleeping tabs, "New Tab", "Today", names of favorites) is measured on the real color of the space and reads on all of them, "Sand" and "Yellow" in the dark appearance included. The same for the empty page, the bar of a split view and the header of the Mini window.
- **Private window**: the address of the toolbar reads better on its blue background.
- **"Always increase contrast"**: the setting also strengthens the grays of the sidebar and the outlines of the panels and of Settings, as the macOS setting does. It only acted on part of the colors.
- **Small texts**: the place of a chosen result in the command bar, the hint of a callout in Settings, the cost marks, a shortcut that is off and the shortcut letters of the annotation bar are easier to read.
- **English interface**: the “Shortcut for this site” sheet gave its errors in French, the size button of the Tweak editor showed « Taille », and a popup with no address was titled « adresse inconnue ». All three follow the language of the interface.
- **English**: the lock and Touch ID say “passphrase” throughout, the Extensions page says “Allow in Private Windows”, and the help of a new Space no longer suggests a French word; the icons suggested from the name know English words (“vacation”, “work”, “school”).
- **Help › Getting Started**: opens the README in French when the interface is in French (it opened in English). The technical documentation of Help › Lucium Documentation stays in French, and the language setting says so.
- **Cookies by site**: the sentences agree with their number (in French, « 1 n'a pas pu l'être », « sauf 1 site gardé »); the question before removing everything is clear when the “Always keep” list is empty, and a profile with no cookie no longer shows “no cookies across 0 sites.”.
- **Settings › Filter lists**: the note on the filter syntax is one sentence; it was cut into three columns around `##+js(…)`.
- **Shortcut for this site**: the sheet only shows once the existing shortcuts are known; saving too early would have replaced the whole list.
- **Sleep**: a tab that wakes gets its Back and Forward pages again. Before, the sleep that frees the memory (the default mode) and closing the main window emptied the Back and Forward buttons. The list is kept in memory only: after Lucium is relaunched, a tab starts again from its address alone.
- **Tab containers**: after Help › Restore Data…, a container made since the export keeps its cookies and storage for as long as the copy made before the restoration exists. Before, the next launch erased them, and putting that copy back gave an empty container.
- **History and cookies by site**: switching space while the panel is open no longer makes "Forget", "Forget this day" or "Clean up" act on another profile than the one whose list is shown. The panel reads the list of the new profile again, and the "Clear browsing data" confirmation closes.
- **Notes**: a note that holds a `mailto:` link with a malformed `%` (an address pasted from a Latin-1 page, an imported `.md`) opens again. Before, it could no longer be read, edited or exported, only deleted.
- **Clearing a profile's data**: its tabs reload in every window, not only in the one the erasure is asked from. Before, another window went on showing a page that was still signed in.
- **Background of a space**: "Delete" leaves on disk the picture or video that a session copy, a copy made before a restoration or another space still names, so that restoring that copy finds its background again. The file goes at a later launch, once nothing names it.
- **Extensions, performance**: with an extension installed, each web page no longer reads twice the script that gives extensions their APIs (it now runs in their pages only), and that script weighs 18 KB instead of 952 KB: extension workers and pages start without reading the texts of the interface.
- **Page Contrast, background images**: in Dark or Light, a background image declared by a stylesheet kept in another folder than the page (`url(../img/x.png)`) is looked for from the address of that stylesheet, no longer from the page's: the image was missing, and the site received a request for a file that does not exist.
- **IPv6 in the official build**: the README no longer says that the official build turns IPv6 off and that a site answering only over IPv6 does not load in it. The switch set for that (`--disable-ipv6`) is no longer read by Chromium: it changed nothing, and it is removed.
- **Questions from sites**: keeping the screen on during a call or a video, keeping offline data and sending it once the network is back are no longer asked about. The other requests are asked in plain words (cookies inside an embedding page, local network, fonts, audio output…), no longer by their technical name.
- **Links to another application**: an “Open in the app” link (Zoom, Teams, Slack, VS Code, Spotify…) no longer does nothing. Lucium asks whether the site may open the application, naming the kind of link (`zoommtg:`), each time; if no application answers, a notice says so.
- **Links to another application, “Always open”**: after a click on such a link, the question offers the box “Always open links of this type from this site”. The yes holds for that site and that kind of link only, never for a private tab, and is removed in Settings › Privacy and security, with the site permissions.
- **Report a problem**: the report fits in the form of the site's Community page (16,000 characters at most; the form takes 20,000 and no file). When the log is full, the newest lines are kept and the report says how many older ones were left out.
- **Installing an extension**: in the sheet that lists what the extension asks for, Tab stays between "Cancel" and the button that adds it. It reached the controls of the window left under the dimmed layer, where Space acted on what cannot be seen.
- **Question left unanswered**: opening a panel (the command bar, the downloads…) over a permission request, a login a server asks for, the review of an extension or a passphrase no longer makes it vanish. It comes back when the panel closes; before, the page waited forever.
- **Tab that was moved or went to another site**: "Create a shortcut for this site" offers the site the tab shows, no longer the one it was opened on. A link that opens a tab and "Search for the selection" open it in the space the tab is in, no longer the one it was created in.
- **Downloads of a private tab or a container**: "Open Without Saving" no longer keeps the file for good there, "Ask where to save each file" asks its question, and the file goes to the downloads folder of the profile of the space. These three settings were not applied there.
- **Private tab in the command bar**: ⌘↩ on the line of a private tab opens its page in a new private tab. It opened in an ordinary tab, and its address went into the saved state and the history.
- **Undo after forgetting a page in the command bar**: after ⇧⌫ on a page of the history, the bar offers “Undo” for five seconds (the button, or ⌘Z). The page goes back in the history as it was, with its title, its visits and its date.
- **Glance**: "Copy address" removes the tracking parameters when the setting "Remove tracking parameters from copied links" is on, like the other copies of an address. If the copy fails, a notice says so.
- **Customize Space**: "Revert" also puts back the background of the space (the picture or the video, its veil, the color of the text) as it was when the panel opened, and takes away a background added to a space that had none. The button comes on when only the background changed.
- **Search in a site**: in the command bar, what you type after the pill of a site ("YouTube", a keyword of yours) is no longer sent letter by letter to the default search engine for its suggestions. Only the chosen site gets the search, when you send it.
- **Bookmarks**: editing a bookmark with an address that is refused (not a web page, or already that of another bookmark) leaves the form open and says why under the address field, which screen readers read with it. Before, the form closed and the change was lost without a message.
- **Theme editor**: Escape and "Reset" take away the background added to a space that had none when the panel opened. The background stayed.
- **Resources panel**: while the pointer is on the list, the rows keep their places and only the figures change. They were sorted again every 2 s, and ☾ or ✕ could act on another tab than the one aimed at.
- **Import from another browser**: while it reads, the browser, the profile and the tick boxes can no longer be changed. The preview that came back could no longer match what was ticked, and "Confirm Import" brought in something else than what the sheet showed.
- **Global Privacy Control**: the `Sec-GPC: 1` header also goes with the opening of a WebSocket connection. It went only with the http and https requests of a page.
- **Global Privacy Control, Lucium's own requests**: with the setting on, `Sec-GPC: 1` also goes with what Lucium asks for itself: the versions, the filter lists, the icons of sites, the translation catalogue and the Chrome Web Store. Only pages carried it.
- **Automatic copies**: the "On close" copy is also made when the Mac shuts down and Lucium has to stop without waiting. It was missing in that case; your tabs themselves were saved.
- **Interface that stopped responding**: when the interface stops several times in a row and is no longer reloaded, a notification of the Mac says so and reminds you that your tabs are saved. The window stayed blank, without a word.
- **Local translation**: a model placed by hand and then replaced translates again the texts already seen, instead of serving those of the old model until you quit. In a models folder you chose, a subfolder named like a pair of languages that is not a model is no longer deleted: it is put aside.
- **Export data**: the panel also says what the export does not contain (user scripts, filter lists, pictures and backgrounds of Spaces), that notes are in it only if their feature is on, and that the settings name sites. The README says what clearing a site leaves (protected video).
- **Interface texts**: about a hundred sentences reread, in French and in English: agreements and plurals (“12 unread messages”), unclear sentences rewritten, words of the code removed, the panes of macOS named as the system writes them, example addresses on example.org.
- **Menus**: “Print…”, “Save Page As…” and “New Profile…” carry their ellipsis, and “Clear Today's Tabs” says what it does.
- **View menu**: “Cast”, which could only say that the function does not exist, is removed with its dialog. To show a page on another display, use the screen mirroring of macOS; the help says so. “Recent Notifications” is no longer in the middle of the reload commands.
- **Screen reader, language**: the mini window, the bars of the annotation and of the window share, and the shared view now say their language. With the interface in English, they were read with the French voice.
- **Screen reader, names and states**: the globe icon of a page without an icon is no longer read before the title; the loading mark and the unread badge of a tab are announced; two rows of the site panel are switches; the sheet “Shortcut for this site” is a named dialog.
- **Keyboard**: in the shortcut sheet, Tab no longer stops on each of the thirty rows; in the floating video, Space on a button reached with the keyboard presses that button (“Close” closes) instead of pausing.
- **Contrast**: the letter that stands for a missing icon, the texts of an extension that is off, the detail of the chosen row in the mini window and in the tab search, and the keys of the tooltips reach 4.5:1.
- **Screen reader, repeated buttons**: in the Settings and the history, “Remove”, “Edit”, “Forget” or “Uninstall” say what they act on (“Remove example.org”). In the list of buttons, they all had the same name.
- **Screen reader, names**: the filter of “Read Later” has a name, the swatches of the veil and of the text of a Space background are named by their color and not by a code, the log of the Engine pane is announced. “Show”, “Play” and “Pause” are no longer read as “pressed”.
- **Lock screen**: during a wait, the message is read once. It was read again at every second of the countdown.
- **Refused fields**: in five forms (sites never blocked, sites kept when cookies are cleaned, address of a search engine…), the field in error is tied to its message, which is read again when the focus comes back to the field.
- **Command bar**: the number of results is announced to a screen reader, and ⇧Tab leaves the field even when a site search is on offer.
- **Keyboard, continued**: ⇧F10 on “Back” or “Forward” opens the list of the pages of the tab; the arrows move through the groups of choices (application icon, veil, harmony of a theme, icon of a tab); Esc closes a tooltip; at first launch, the title of the step shown takes the focus.
- **Launch**: the leftovers of an import cut short are cleaned thirty seconds after the launch, no longer before the first window is shown.
- **Protected videos**: when the Widevine module arrives after the two-minute wait (a slow connection), a second notice says the videos now play, instead of leaving the first one announce a failure that is over.
- **Traces in pages**: the link hints of the Vim keys, the Eraser, the floating video, a failing user script and the error that stops a blocked script no longer leave in the page a tag, a variable, an attribute or a message bearing the name of the browser. A site could use them to recognize Lucium.
- **Mouse gesture trail**: a style rule of the page can no longer hide or move it.
- **Clearing a profile's data**: the cookies of the session of the interface go too, with the icons. Nothing in Settings erased them.
- **Client certificate**: when a server asks for one (mTLS, smart card), a notification says that Lucium presents none and that the connection may fail, once for each server. Only the log recorded it.
- **Extensions**: `Object.defineProperty`, held back while an extension without some permissions loads, is always given back intact, even when the extension library stops halfway.
- **English interface**: the English texts were reread. Turns of phrase copied from French are rewritten, a thing keeps one word (“log”, “backup”, “turned off”, “Picture in Picture”), menus and commands are in title case, tooltips and the buttons of error pages in sentence case.
- **One name per thing, continued**: “Copy Address” replaces “Copy URL”, the menus say “Back” and “Forward” where they said “Previous Page” and “Next Page”, and the bar of a split view says “Synchronized scrolling” like the menu. The French texts get the same pass.
- **Keys and gestures in the texts**: “⇧-click”, “⌥⌘-click”, “⌘Z” and “⇧F10” are written with the signs of the Mac keyboard, in the order of the menus (“⌃⇧Tab”), instead of “Shift + click”, “Cmd/Ctrl+Z” or “Menu key”, which a Mac does not have.
- **Sentences that agree with their count**: the “Empty the archive?” and “Delete the Space” boxes, the question asked before restoring data and three notices agree the sentence with the number. They said “1 tab(s) will be closed”.
- **Task manager**: the share of a processor is written in the language of the interface, “6.4%” in English and “6,4 %” in French. It read “6.4 %” in both.
- **Sizes, percentages and dates in English**: with the interface in English, a download reads “3.4 MB” and “12 KB/s” (not « 3,4 Mo »), the zoom of a site, the size of a Tweak and the size of the interface read “110%”, and the date of a live folder item and the one at the foot of a saved PDF are in English.
- **Automatic name of a session, in English**: it writes the month as a word, “Session from 10 Nov 2026 at 14:32”. “10/11/2026” read as November 10 or October 11 depending on the reader. The French name does not change.
- **One name per thing, continued again**: in English, the tabs of the day are “Today tabs” everywhere (no longer “tabs of the day”), the tooltip of the arrows says “Back” and “Forward” as the menu does, and a French sentence used in two places has one translation. In French, the update notes say « cette version », not « cette build ».
- **Shortcut for a site**: the “Create Shortcut for This Site…” sheet states the rule of the keyword and that of the address with the sentences of the Settings. The two forms refused the same entry with two rules worded differently.
- **Permissions of an extension**: the installation sheet says “Read your favorites and pinned tabs” for the bookmarks API, which changes nothing in Lucium. It said “Read and change your bookmarks”.
- **Update offer**: the notes are no longer cut in the middle of a word, but after a whole title. With the interface in English they are in English, and “Download Manually” opens the English download page. They were in French for everyone.
- **Session backups**: a backup made with “Back Up Now” and the one made before a restore are no longer deleted by the automatic backups that follow. They are counted separately: the ten most recent stay. The number in Settings applies to automatic backups only.
- **State file set aside**: the automatic backups of the lost session are no longer pushed out by those of the fresh state. The launch notice sends you to them: they stay in File › Sessions… for as long as the set-aside file exists.
- **Picture of a Space or a tab**: it is no longer deleted from the disk while a session backup or the copy made before a restore names it. Putting that copy back brings the picture back; before, the Space came back with its emoji.
- **Missing profile**: before putting the Spaces back on the default profile, Lucium copies the state file, and the box names that copy. If the folder of the profile comes back, Help › Restore Data… puts each Space back on its profile.
- **Restore Data**: the question says what an export does not hold (history, cookies, passwords, user scripts, the rules of your filter lists, the pictures and backgrounds of Spaces).
- **Emoji of a Space**: a state file edited by hand or an import can no longer put a word in place of the emoji of a Space. One emoji, one letter or one digit is kept; anything else becomes ✨.
- **IPv6 sites**: a site opened by its IPv6 address (`http://[::1]:3000`) can be added to the sites kept awake and to the sites without blocking. The address was refused as invalid.
- **Extensions from the store**: their folder, in Lucium’s data, is no longer readable by the other accounts of this Mac, like the rest of the folder.
- **Automatic appearance**: a Glance, the theme editor, the mini window and the “New Space” sheet follow macOS going from light to dark while they are open. They kept the appearance they opened with until something else drew them again.
- **Background of a Space**: the preview shows the file the Space has now. After two changes of background close together, the reading of the first file, answering late, could replace the preview of the second.
- **Extensions, blocking listener**: an extension that registers a `blocking` `webRequest` listener is warned in its console, and Lucium's log notes it: the listener is told about the requests, but what it answers is not applied. Nothing said so.
- **Accepted update of an extension**: if the new version cannot be put in place (full disk, protected folder), the installed version is loaded again at once and a message says so. The extension stayed stopped until the next launch, with no explanation.
- **Page Contrast**: on a page that keeps changing a color by script, the engine no longer writes one more rule at each value. At 5,000 rules it stops reading the elements (the recolored sheets stay), and its memories of colors and pictures are bounded.
- **Resuming downloads, finished file**: a download that ends while the window closes no longer leaves its record behind, and a file as long as the whole download is never cut or removed (on resume, when its row is removed, after 72 hours, when the setting goes off). It could be taken for a partial file and deleted.
- **Resuming downloads, record file**: a write that fails leaves no `download-resume.json.tmp` beside the file, and turning the setting off removes one left earlier. That copy kept the addresses of the downloads, tokens included.
- **Icon of a private tab**: an icon larger than 256 KB is refused before it is read whole, and a slow icon no longer lands on the page the tab went to meanwhile.
- **Sign-in window of an extension**: its repeated dialogs can be silenced, and it plays no sound without a gesture, even hidden. ⌘W closes that window and ⌘R reloads it, instead of acting on the tab behind.
- **Markdown export, notice**: the line that says a content was not converted follows the language of the interface. It was always in French.
- **Watched pages**: the text is read out of the page's reach and cut at 200,000 characters by Lucium itself. A page could hand over tens of megabytes at every look.
- **Web Store extensions, manifest**: when Lucium adds its script to an extension's content scripts, the manifest is replaced in one move, and one cut short is made again from the copy kept beside it. A crash in the middle left an extension that no longer loaded until it was installed again.
- **Find by regular expression**: a page that hands over more text than a search reads (4 million characters) is refused before the expression runs.
- **Local translation, page left**: a translation that waited its turn, or that was asking macOS about the languages, no longer runs once the tab has gone to another page or its original was asked. The other page was translated with the wrong languages, and its sentences kept under the first site.
- **Local translation, “Stop”**: “Stop” while a model is loading now stops the load at once. The panel answered “busy” and the other translations waited until the model had loaded, up to two minutes.
- **Shortcuts of extensions, key names**: a suggested key named like a member every object has (`constructor`, `toString`) is no longer taken for a key. The Extensions menu and Settings received a shortcut that meant nothing; the menu now only takes a modifier and one key.
- **Texts in English**: with the interface in English, four texts stayed in French: the favorites folder given to extensions, the name of a tab group with no title, the default name of a live folder, and the “Action” detail of automatic reload in the command bar.
- **HTTP sign-in without encryption**: with the Digest scheme over a connection in the clear, the panel now warns that the connection is not encrypted, in words of its own: the password itself is not sent, but what is sent can be enough to find it.
- **Pasting into a note**: pasting a block of code made of tens of thousands of empty lines followed by one character no longer freezes the window. The block is first cut to the size of a paste, and its extra line ends are removed without a regular expression.
- **Unreadable session copy**: when the repair of a session copy or of a file to restore fails, the reason is written to the log, and the copy is set aside for that reason. Before, the error vanished and the copy was said to have “no usable space or tab list”.
- **Folders nested by the thousand**: a state file, an export or a session copy where thousands of folders each sit inside the previous one is read without a stack error; the folders are brought back to four levels. Lucium reads at most 5,000 folders from a file, the first ones.
- **Tweaks with a script**: the script you type is kept as you type as a draft apart: nothing is lost if Lucium closes, and no page runs a half-typed script. Pages run the last saved script (“Save Script”); “Run Preview” tries the draft once in the page shown.
- **Eraser**: a change made in the panel of the Tweak while the Eraser is on no longer removes the elements you have just hidden.
- **Back and Forward**: a right click or a ⌃-click on these buttons no longer arms the long press. The menu of the pages can no longer open a second time after it was closed.
- **Settings, animated cards**: the drawing of a card is hidden from screen readers, which read its words one after the other (a fake address, key caps, the “before” and “after” states). The name of the card and its caption say the effect.
- **Sound of a tab**: for a screen reader, the button is named “Mute Tab” and says whether it is pressed. It carried the name of the state (“Muted”), without saying that a press brings the sound back.
- **Settings › Web tools**: the title “Page summary by a local model” is no longer written twice in a row.
- **Ollama connection test**: when the request does not come back, the button returns and the row says the failure. It stayed greyed on “Testing connection…” until the pane was opened again.
- **Mini window and web app, in English**: with the interface in English, the header of a site opened as an application, the Space picker and the downloads tray of the mini window no longer stay in French, and a screen reader no longer reads them with the French voice.
- **Read Later, deletions you can take back**: a deleted page, or the emptied list, comes back for six seconds with “Cancel”, as in the notes. When “Clear All” asks to confirm, “Cancel” takes the place of the first button: a double click no longer empties anything.
- **Read Later, folders from the keyboard**: two buttons move a page up and down in its folder (only drag and drop could), and the “New Folder” field has a name for screen readers.
- **Notes, text given up**: a note left with unsaved text (Escape, “Cancel”, “Done”) comes back for six seconds. “Done” first gives the note up and leaves the panel open; a second click closes it.
- **Cookies of a site, translation model**: “Delete” for the cookies of a site and “Remove” for a translation model ask for a second click, as “Clean Up” already does.
- **Encrypted DNS, “Other address”**: the address is saved when you leave the field or press Return, no longer at each keystroke: the addresses made on the way (`https://d/`, another domain) are no longer put in service. A refused address says why, and that the previous one stays in use.
- **Requests that fail**: the task manager says why its list is empty or why a process could not be ended; the “New Space” sheet no longer stays on “Creating…”; “Make Default Browser” of the welcome no longer stays greyed; “Find and Replace” says that a replacement failed.
- **Texts and sorting**: in English, the translation panel writes “Models folder:” with no space before the colon; the extensions of the Settings and the Spaces of the task manager are sorted in the language of the interface.
- **Command bar, ⇧⌫**: the key forgets a page of the history only when its line was chosen with the arrows; while typing, it deletes a letter. The bar says that the page is forgotten, and also says when forgetting it or reading the history fails.
- **Passwords, generator**: the length can be typed. It was held between 8 and 128 at each key (“3” gave 8, then “2” gave 82); it is now held when the field is left or on “Generate”.
- **Passwords, too many tries**: the wait is counted down on screen and “Unlock” stays off until it is over. The number stayed as it was, and a try made too early was sent only to be refused.
- **Passwords, locking**: what was typed while the vault was open (current, new, export or deletion phrase, generated password) is cleared from the page as soon as the vault is locked.
- **Error messages**: “Clear Site Data”, Settings › Locking and the extensions page show the sentence of the error, without the technical prefix “Error invoking remote method…” and the name of the channel.
- **First launch**: during the import, “Later”, Escape and a click outside the sheet no longer close it: the report and “Undo the import” are no longer lost. Two quick clicks start one import, and choices that could not be saved are said.
- **Resources panel**: “Tab put to sleep” and “Tab closed” are said only once it is done. For a tab that is refused or a request that is lost, the panel says that the tab could not be put to sleep or closed.
- **Annotated window share**: when a request of the command window fails (list of the windows, start, stop, passage mode, tool), it says so instead of keeping “Sharing…”, and the error reaches Lucium Status.
- **Settings, Where Links Open**: when the box opens, the cursor is in the field of the site. It was on “Remove” of the first rule, which Return deleted.
- **Clear Site Data, limit**: past 20 sites, those pasted or typed in excess are refused at once, with the sentence that says so. A long list became as many tags and as many requests to count cookies.
- **Customize the Space, profile**: choosing another profile for a Space that has tabs asks for a confirmation, since all its tabs are reloaded and signed out of their sites. The choice in the menu applied at once.
- **Accessibility**: the list of the profiles is a group of buttons that say which one is shown; the confirmation of a clearing keeps the focus; the help of the boxes of “Clear Site Data”, the reason a button is off and the name of the Space of a tab in the command bar are read.
- **Failures said**: a profile that could not be created and a download folder that could not be chosen say so on screen, instead of a button that does nothing.
- **Extensions page, journal**: an open journal that receives lines scrolls only its own list, and only if you were at its end. The page no longer moves, and reading older lines is no longer interrupted.
- **Closed panels**: a closed panel is removed from the interface's memory at once. The password typed, the capture or the list it showed no longer stay until the next panel opens, and a deletion that was waiting for “Undo” (a history page, a space) is made as soon as the panel closes.
- **Panel that fails to draw**: a panel that fails to draw closes its layer, and the question it carried (a permission, a sign-in) is answered as refused. It left an empty layer over the window and a question without an answer.
- **Site Info and Settings, closing**: a panel opened right after Esc on this panel (the command bar, find in page) no longer closes by itself.
- **Settings › Shortcuts**: “Reset all” can be undone, which gives back the shortcuts you had chosen. Each key is announced with the name of its command, and the “More actions” menu is driven with the keyboard (arrows, Esc).
- **Custom filter lists**: “Remove” asks before it deletes the list and its rules. A failure to remove a list or to update the lists is said in Settings.
- **Capture annotation**: “New capture” asks first when the capture has annotations, as “Discard” does. A click next to “Redo” no longer loses the drawing.
- **History, “Forget this day”**: every page of the day is forgotten, not only the ones the panel had loaded. The panel says when it shows only the 500 most recent pages.
- **Edit Tab**: opening “QR code”, “Translate”, “Name Window” or “Live Folder” no longer sends the tab to the address typed in the field; only “Save” does. An address that cannot be loaded, the tab being asleep, is reported.
- **Import**: the sheet no longer closes while the import is being written, by its button, by Esc or by a click outside. Closing it stopped nothing and lost the “Undo the import” button.
- **Site Info and Settings, keyboard**: the button that clears the site's data is named so for a screen reader (it was called “More”), the confirmation takes the focus, and “Cancel” on the deletion of a Tweak gives it back to its bin. “Automatic Picture in Picture” says it applies to all sites.
- **Reported failures**: when the main process fails, the theme editor (copy, paste, apply to all spaces, site color), the spaces panel (set aside) and adding an extension from the site panel say so, instead of a button that does nothing.
- **Screen reader**: “This page doesn’t declare a color”, in the theme editor, is announced, and the time of the floating video has its name.
- **User scripts**: “Remove” asks for a second click and says the code cannot be recovered. Before, a single click, right next to “Show code”, erased the script for good, even a script pasted by hand that existed nowhere else.
- **Space background, “Delete”**: the file is no longer erased at once. In the theme editor, Escape or “Reset” put the Space back on a file that was gone: an empty background that could not be read. The file is deleted at a later launch, once nothing names it.
- **Live folder**: “Live folder source” opens with the source, what is followed and the name of the folder. The sheet opened empty and everything had to be typed again to change one field.
- **Manual proxy**: the address is saved when you leave the field or press Return, no longer at every keystroke (traffic went for a moment to `host:8`, `host:80`, `host:808`). While the proxy shown is not saved, Settings say so. A connection test that could not be run says so too.
- **Requests left unanswered**: the Sessions panel says when the list of automatic backups could not be read, when a confirmed restoration failed and when a backup could not be made; Settings › General says when Lucium could not be set as the default browser. Before, nothing happened and nothing was said.
- **Sessions, Space set aside**: while the deletion awaits its confirmation, the panel writes that the Space, its theme and its tabs go with the session. This was only said in a tooltip, which neither the keyboard nor a screen reader gets.
- **Bookmarks, large library**: the list shows the first 200 bookmarks, then the next ones on request; the search still covers the whole library. After a large import (up to 5,000 bookmarks), the panel was slow to open and the search stuttered.
- **Sidebar width from the keyboard**: the edge of the sidebar takes the focus and is set with ← and → (Shift for a larger step), Home and End; a screen reader reads the width. It could only be set with the mouse.
- **Annotated window share, typing in Japanese, Chinese or Korean**: Return while a text is being composed chooses the proposed character instead of placing the half-typed text; Escape gives the composition up without dropping the text.
- **Page annotation, typing in Japanese, Chinese or Korean**: in the text box, Return while a text is being composed chooses the proposed character, and Escape gives the composition up. The box closed and placed the half-typed text.
- **Mini window header**: the title and the address of the page show even when the window opens on a very busy Mac. The header could stay empty until the page changed. The same for the header of a site opened as an application and for the downloads tray.
- **Lucium Status, interface errors**: an error the engine gives no detail of (a `ResizeObserver` loop, a script from another origin) is written with its message and its place. The log only wrote “null”.
- **Dragging an edge, then another application**: dragging the edge of the sidebar, of a panel or of a split view stops when the window is no longer in front or when the system cancels the pointer.
- **Orphan tooltip**: the tooltip of a button goes away when the button disappears under the pointer (a button of the media player when the sound stops, the tile of a tab that closes). Such a button gets no signal that the pointer left.
- **Close tab**: “Close Tab” in the menu of a tab, of a selection or of the hover card now archives a Today tab, as ⌘W does. “Reopen Last Closed Tab” finds it.
- **Close Other Today Tabs**: the open page of a favorite and the other panes of the kept tab's split view stay open, as with “Clear Today Tabs”.
- **Windows with their own tabs**: putting a space aside also keeps the tabs the other windows have in that space, and reopens them with it. The question counts every tab that closes, when a space is put aside and when it is deleted from its menu.
- **Live folders**: a copy of a live folder made past the limit of 20 is an ordinary folder, instead of one that looks live and is never read again.
- **Restore defaults**: “Restore Defaults” in the Tools category keeps the Ollama address and model you typed. It puts the switch and the sliders back to their original values.
- **Tab tree**: a very long chain of tabs opened one from another, read from a restored file, no longer stops the sidebar from being drawn.
- **Sleeping tab under the pointer**: its title keeps a contrast of 4.5:1 on every Space color while the pointer is on its row. On several dark colors it fell to about 3.4:1.
- **Restore Data, what stays from here**: the question also says that “Watch pages”, the commands by `lucium://` address and the automatic check for updates stay on or off as they are on this installation.
- **Page annotation, eraser**: moved quickly across a stroke, it erases it. It only looked at the points where the pointer was reported, and the engine merges a quick move into one: the eraser jumped over the stroke. It now erases all along its way.
- **Panels, first frame**: a panel is drawn from its first frame with the state of its window. With the sidebar at the right, the downloads popover showed for a moment at the left, over the page, before it moved into the sidebar; a busy Mac made it last longer.
- **Locked Space, “New Folder”**: in the Tabs menu, in the Space's menu (right click or header) and in the “+” menu, the entry is greyed out while the Space is locked, and its tooltip says why. It stayed active, and a click was refused with a notice.
- **Keyboard shortcuts, “Reset” on one row**: the default shortcut comes back, and a notice offers “Undo the reset” for a few seconds to get back the one you had chosen, which was lost. ⌘Z does the same, and also takes back “Reset all” and the removal of conflicts while their notice shows.
- **Awake tab under the pointer**: its title keeps a contrast of 4.5:1 on every Space color while the pointer is on its row. “Sand” in dark fell to 4.46:1, and light colors chosen in dark to 4.2:1. The ground does not change: only the text gets a little stronger, where it has to.
- **Update withdrawn after its download**: when the release file lists the version already downloaded as withdrawn (read again at the next check, by “Check for Updates…” or when quitting Lucium), it is not installed: Lucium removes what it had prepared, says so in a notice and offers the version to install. It was still installed at the quit.

### Security

- **Signed update feed**: Lucium believes the file that announces a new version only when it carries a signature made with a key built into the application. Without a valid signature, on the stable channel as on the test one, no update is offered, no version is said withdrawn, and Check for Updates… says so.
- **`chrome.debugger`**: an extension can no longer simulate a drop of files onto a page (the page would then read any file of your disk), nor a key press that pastes your clipboard into the page.
- **Local page**: a page opened from a file can no longer read the answer of a web site by asking for it in another way (`fetch` in the `same-origin` or `no-cors` mode). A shared worker of a local page can no longer ask the web for anything.
- **Invalid certificate**: a site that asked for a secure connection (HSTS) is still known after Lucium restarts, for as long as it asked, so "Continue Anyway" does not come back for it. A private window keeps nothing, and "Clear data" forgets these sites.
- **Invalid certificate, on quit**: the list of the sites that require a secure connection (HSTS) is also written when Lucium quits. A site first visited in the last second is no longer forgotten at the next launch.

- **Lucium's engine**: the distributed version leaves the prerelease engine (45.0.0-alpha.14) for its stable version 45.2.1 (Chromium 156.0.8078.75), the one Lucium is tested on, with the Chromium fixes released in between. The build now refuses a prerelease engine.
- **Start-up switches**: the built application no longer starts with the test switch `--smoke`, with the remote-debugging switches (`--remote-debugging-port`, `--remote-debugging-pipe`) or with those that weaken TLS, name resolution, the keychain or the sandbox, and it ignores the test variables.
- **Address shown**: when a page goes to an address of more than 65,536 characters (a redirect is enough), the tab shows the new site, with the address cut. It kept the name and the "Secure" mark of the site it had left, above the page of another one.
- **Extension tabs**: an extension that asks for a tab at an address that does not open in a tab (`data:`, `blob:`) gets an error. It was given a tab that was already open instead, sometimes one of another profile, which it could then navigate or close.
- **Local file opened in a tab**: a page opened from a file (`file://`) no longer reads, with `fetch` or `XMLHttpRequest`, the answer of a site, of a service on your machine or on your local network, unless the server shares it with everyone. It still shows its images, styles and scripts, those of a site included, as a saved page does.
- **Developer Mode**: it accepts an invalid certificate without asking only for a site of this Mac or of the local network (`localhost`, `.local`, a private address). A site of the internet put in Developer Mode keeps its "Your connection isn't private" page and its "Continue Anyway".
- **Invalid certificate**: a site that requires a secure connection (HSTS) no longer offers "Continue Anyway". Lucium knows it for the top-level domains preloaded as a whole (`.app`, `.dev`, `.page`, `.bank`…) and for a site that asked for it with its header during the session.
- **A site's access to your files**: the question names the file or the folder, and says whether it will be read or edited, instead of "use “fileSystem”". The "Remember" box is no longer offered: a site asks again for each file or folder.
- **Files of the application**: at launch, Lucium compares the scripts it loads into pages (reading of sign-in forms, page guard, extensions) with the hashes sealed in its archive. If one of them was changed or removed, it does not start and says so.
- **Tab icon**: the icon a page declares goes through the blocker before the sidebar loads it. A page can no longer have a tracker the blocker refuses contacted by declaring it as its icon; the tab then shows its letter.
- **Icons of sites**: Lucium downloads each icon once, in the profile of the tab (its cookies, its blocker), 256 KB at most and only a picture. The sidebar shows that copy and no longer contacts any site; it used to load every icon itself, outside the profile.
- **Locking a space**: when the space on screen locks alone (its own lock, or the Mac going to sleep), the Glance preview, an extension's side panel, the search in the page and the open panel are closed. They stayed usable over the lock screen.
- **Questions from a background tab**: a permission request, a login a server asks for or a `prompt()` box no longer appears over another tab, and the tab no longer comes to the front by itself. A notice says which site is waiting; the question opens when you go to it.
- **Password vault**: nothing is filled, or offered for saving, on a page whose invalid certificate was accepted ("Continue Anyway" or Developer Mode). On a hostile network, the password went to whoever intercepted the connection.
- **Download in progress**: the file carries the macOS "downloaded from the Internet" mark from its first bytes, no longer only once it is finished. A server that left a download "in progress" forever delivered a whole file that Gatekeeper did not check.
- **Request rules of extensions**: a rule whose regular expression can take forever on an address a page chooses (a repetition inside a repetition, a look-around, a back-reference) is left out when it is read, with a line in the journal. It could freeze Lucium.
- **Side panel of an extension**: it no longer opens beside a private tab, nor in a private window, whether the extension asks for it or its icon is clicked. The extension was told the number of the private tab.
- **User scripts and Tweaks**: code with a line that changes the reading direction, or with an invisible line ending (U+2028, U+2029), is refused with the number of the line: the code you read would not be the code that runs. Another invisible character (a zero-width space, the joiner of a composed emoji) is accepted, with a warning that names the line to read again.
- **Open Without Saving**: more macOS file types are no longer opened from the temporary folder or by a remembered application: shortcuts to a server (`.afploc`, `.smbloc`, `.vncloc`), preference panes, screen savers, plug-ins, saved pages (`.webarchive`), `.xip` archives.
- **Permission request**: a click on "Allow" that lands less than half a second after the bubble appears is not taken as an answer; the bubble stays. A page can no longer have you click fast at that spot, then ask for the camera or the microphone just before the click.
- **Saving a password**: "Save" and "Ignore" stand only for the login shown when you click. If a form submitted in another tab replaced it in the meantime, nothing is saved and the panel shows the login now on offer.
- **Web panel**: the panel closes when its space is given another profile, instead of staying open with the accounts of the profile before. And when the page of the panel leaves the site it was opened for (a link, a redirect), its name is followed by the site it shows.
- **Login removed from the vault**: the copy of the vault from before the removal (`passwords.vault.bak`) is deleted at once. It kept the removed login, encrypted, until the next change of the vault.
- **Full screen of a page**: a page can no longer keep the Escape key for itself (`navigator.keyboard.lock()` is refused). A page in full screen covers the whole window, the address included: Escape always remains the way out.
- **Address shown**: a site name too long for the toolbar, the pill of the sidebar or the header of the mini window is shortened by its subdomains; the domain itself stays whole. The mini window shows the site at every width.
- **Page with no site name**: for an empty page (`about:blank`), a local file or a `data:` address, the place of the address shows what the address says, no longer the title. A page chooses its title and could write the name of another site there.
- **Page over http**: the toolbar says "Not secure" for a page that came with no encryption, as the sidebar already did. A page this Mac itself serves (`localhost`) crosses no network: it does not get these words.
- **Extension debugger**: an extension can no longer pick an account (federated sign-in) or a device for the user, nor fill a form with a saved card. The `FedCm`, `DeviceAccess`, `DigitalCredentials`, `Autofill` domains and three more are refused.
- **Extension debugger, passkeys**: `chrome.debugger` also refuses the `WebAuthn` domain. An extension can no longer plug in a virtual authenticator, which answered a page's passkey request in place of your key and handed back the private keys it had made.
- **Lock**: a mini window, an application window, the floating video, the annotation bar or a share window still open while Lucium is locked is no longer listened to. These windows close when the lock comes; the refusal now holds even if one of them stayed.
- **Page annotation**: the layer that holds your strokes and your texts now lives apart from the scripts of the site. The page can no longer read or change what you draw or write in it. A page that was already listening to its whole window before the annotation still gets the pointer and the keys, as for anything that happens on it.
- **Page annotation, key that places a text**: Enter or Escape, which closes the text box, no longer reaches the page at all. Its release came after the box had closed, and the page got it: a site that reacts to Enter could act when you placed your text.
- **Request rules of extensions**: a rule with several `*`, or a regular expression with repetitions one after the other, can no longer freeze Lucium on a long address a page chose. A filter is compared in a bounded number of steps; an expression is only tried on an address short enough for it, or the rule is left out.
- **Request rules of extensions, journal**: when a rule is not applied to a request because the address is too long for it, or because comparing them took too many steps, the journal of the extension says so, once per rule. The rule used to stop applying without a word.
- **Lucium's own requests and extensions**: the requests Lucium makes itself (reading a page again, the images of a saved page, resuming a download) no longer go through the rules and the listeners of extensions, which could block them, send them elsewhere or read them.
- **Tab lent to an extension (activeTab)**: the loan a click on an extension's icon makes of the tab ends for good when the tab goes to another site. It came back without a new click as soon as the tab returned to the site, by a link, a redirect or the Back button.
- **Extension held by two profiles**: what an extension may do in a profile is read from the version that profile loaded. When two profiles held two versions of it, the permissions of the one loaded last stood for both.
- **Script of an extension in a lent tab**: the address of the tab is read again just before each script and each style sheet, and no longer only when the request comes in. A tab that went elsewhere while the files of the extension were being read receives nothing.
- **World of an extension's scripts**: in a lent tab, each extension has its own isolated world, given once and kept. It was worked out from its id, and two extensions could land on the same one and read each other's variables.
- **Events of an extension**: the worker of an extension can no longer subscribe to the events of another extension of the profile, nor take that one's subscriptions away. Only extension pages were checked.
- **Blocker, filter lists**: a rule of a public list with several `*`, or a costly regular expression, can no longer freeze Lucium on a long address a page chose. Those rules (fewer than 200 out of 130,000) are left out when the lists are compiled, and the engine reads only the first 2,048 characters of an address.
- **Your own filter lists**: a regular expression followed by options (`/…/$3p`, `/…/$1p`) is refused like the others; it used to pass the review. A rule the engine leaves out for its cost (two `*` with no host name) is counted among the rules it does not recognize instead of being kept to no effect.
- **Scriptlets of the blocker**: a regular expression with two repetitions one after the other (`a*a*b`, `a{0,99}a{0,99}b`) is refused; it could freeze a page for seconds. `remove-attr` no longer removes `sandbox`, `integrity`, `nonce`, `csp` or `referrerpolicy`.
- **User scripts**: `/payment`, `/pay`, `/billing`, `/signup`, `/password`, `/login;…`, `/%6cogin` and `www.login.…` are recognized as sign-in or payment pages. The text says those pages are recognized by their address, and no longer that they are "never touched".
- **Importing Tweaks**: reading the CSS of a Tweaks file no longer slows down on nested parentheses; a crafted file could keep Lucium busy for close to a minute.
- **Extension sheet**: the install sheet and the rights that are granted now read the same entries of the manifest, 512 at most per list. Past that, the extension is refused, and an update is not applied. A permission or a site written after hundreds of filler entries was granted without being shown.
- **Extension updates**: going from one site to all its subdomains (`https://example.com/*` to `https://*.example.com/*`), from `https` to every scheme, from one path to the whole site or from one port to all of them asks for your agreement again. These wider accesses were applied without the sheet.
- **Extension sheet, every site**: a pattern over a whole public suffix (`*://*.com/*`, `*://*.co.uk/*`) or over the WebSockets of every site (`wss://*/*`) is announced as access to every site, with the warning. It was shown as the domain “com” or as “some addresses”.
- **Bookmarks export**: with “Inclure aussi les onglets du jour”, the private tabs of a normal window are no longer written to the file. From the menu, the export is refused while a Space is locked, as it is from Settings.
- **Error log, freeze**: a page can no longer freeze the windows with a very long error message. Only the first 4,000 characters of an error are read, and reducing the paths takes a time proportional to the length of the text.
- **Error log, privacy**: an address whose path holds an apostrophe or a parenthesis loses its whole path and query; a path on an external disk (`/Volumes/…`) is reduced to the file name, a `mailto:` address to its domain. These lines go into “Signaler un problème”.
- **Restoring data**: a restored file no longer chooses the download folder, the folder of the translation models, the proxy or the DNS, which stay those of this installation. It no longer grants a site any permission (camera, microphone, location): only its refusals are taken. Its `devtools:` tabs do not come back.
- **Clearing history**: the list of sites Lucium already offered to add the search of (up to 200 names of visited sites) is emptied with the history. Nothing could empty it.
- **GitHub live folder**: an address received from GitHub is compared with the repository once normalised. `https://github.com/a/b/../../other/page` began like the repository and led elsewhere.
- **Proxy test**: a host name is resolved before the test, and the address it stands for passes the same filter as one written in figures. A name that pointed to `169.254.169.254` got through.
- **Password import**: in a Bitwarden export, several addresses separated by commas are read one by one. They were read as a single site that does not exist, and the login was never offered.
- **Reader mode**: the reader closes when another page arrives in the tab. Opened while a slow navigation was under way, it kept the article of the page before on screen under the address of the new one.
- **Proxy refused**: when the engine refuses a proxy, the session has no network until the setting changes, and a message says so. It went on leaving by its previous route.
- **Markdown export, images**: an answer is kept only when its type is one of the image types listed (`constructor` passed for one), and the request names only the origin of the page to another site, and nothing from https to http. The whole address of the page was sent.
- **Media player**: the marks the player leaves on the media of a page (paused, volume) no longer carry the name of Lucium. Their names are drawn at each launch.
- **Extension switched off or removed**: Lucium forgets its manifest when it leaves a profile. A page of the extension that was still open kept being answered by the APIs Lucium provides itself; its calls are now refused, as for an extension that never had the permission.
- **Locked Space, menu actions**: “Clear Today Tabs”, resetting the pinned tabs, tidying and moving a locked Space to another profile are refused, with a message. “Empty the archive” now empties only the archive that shows: the archived tabs of a locked Space stay.
- **Locked Space, restoring**: while a Space is locked, “Restore Data…”, putting a copy of the session back and undoing an import are refused, with the reason, as an export is. They replaced or removed its tabs without the phrase.
- **Locked Space, name and look**: the name, icon, theme, background, picture and header of a locked Space no longer change without the phrase. Their menu entries are greyed out, and “Apply This Theme to All Spaces” leaves it as it is. Moving it in the list is still allowed.
- **Locked Space, new folder**: “New Folder” and “New Live Folder” are refused in a locked Space, with a message, like the other changes of that Space. The other Spaces still make folders.
- **Locked Space and `chrome.bookmarks`**: an extension no longer reads the pinned tabs or the folders of a locked Space, and nothing at all (no favorites, no Space names) while the application is locked. Until now it was given the whole tree.
- **Markdown export**: a page made of a very long run of spaces or line breaks (in a code block, bold text, a link or a table cell) no longer freezes Lucium for minutes on export. The blanks at the ends are removed by a walk, no longer by a regular expression.
- **Locked Space and task manager**: the task manager no longer lists the tabs of a locked Space. It gave their titles, grouped by Space, to whoever opened it without the phrase. A private tab is named “Private tab” there, without its title.
- **Command bar ranking**: the addresses chosen in the bar are no longer counted while history is not recorded. “Clear Browsing History” empties this ranking, and clearing the history of a site removes that site's addresses from it.
- **Containers**: “Separate from Pinned Tab” keeps the page in the pinned tab's container. It used to reload outside the container, with the profile's cookies.
- **Private tabs**: a private tab's page can no longer become a web panel, which is saved with the space. A private tab's title is no longer given to the system as the window title (Mission Control, the Dock menu).
- **Glance**: the header of the preview shows the real site of the page, without the “name@” part of an address, always keeps the main domain name visible, and says “Not secure” for a page over http.
- **Restore data**: a restored file no longer decides whether Lucium watches pages, accepts `lucium://` addresses from other applications or looks for updates. These three settings stay those of this installation.

## [0.2.15] - 2026-11-10

### Added

- **The sidebar, window by window**: each window puts its sidebar on the left or the right for itself only, or docks it to a column of icons (pinned tabs, unread counts) with “Fold the sidebar”, ⌃⌘S, a right-click or the View menu. The setting still chooses the side of new windows.
- **One-click translation**: for a page in another language, a toolbar button, “Translate to English” in the right-click menu and in the File menu translate it without a panel; “Show Original” is one click away. “Always translate French” and “Never translate this site” can be undone in Settings › Tools and extensions › Local translation.
- **Lucium's Picture in Picture**: the tab itself floats in a small window on top, without reloading, with a full bar (play, sound and volume, −10/+10 s or "LIVE", back to tab). A tab whose video floats never sleeps.
- **Notes**: a visual editor with a toolbar (headings, bold, italic, strikethrough, lists, checkboxes, quotes, code, links), Markdown still underneath ("M↓"); share through the Mac's sheet, download as .md, copy, import a .md file.
- **Size of windows and panels**: set per screen in Settings › Appearance (Automatic from the screen, Compact to Extra large, or a slider with a preview); a notice offers it the first time a very wide or very small screen is used.
- **Annotation bar where you want it**: drag the handle and the edges of the window show where it snaps (a column or a row), or let it float; or click the new Position button, or right-click, to choose. A tip says so the first time. Lucium remembers the place.
- **New logo**: "the fan of spaces", in eight color versions (Settings › General › Icon), with the new Light version as the default.

### Changed

- **Clear site data**: the sheet takes the layout of the Clear Domain Data extension: domains as tags, "Include HTTP" and "Subdomains", type tiles, Auto-close, results per domain. In Settings › Privacy and security: a confirmation, a notification when the shortcut is used and an animation on the page (seven to choose from).
- **Glyphs in color**: the pencil, the note, the control center and the split view get color inside, like the Readable mode button; their outline keeps the ink of the bar.
- **Faster page translation**: what is on screen is translated first, even in the middle of a long page; a repeated text is translated once, and “Show Original” then “Translate” comes back at once (kept for the session only, never on disk and not in private windows).

### Fixed

- **Sidebar and extensions**: the sidebar's edge can be grabbed again (drag to resize); "New profile…" puts the cursor in the name field; an extension that opens its side panel on an icon click also opens it from the extensions menu when its icon is hidden.
- **QR code**: the panel draws a readable code again (its modules were blurred by the line style of the panel's icons).
- **Small fixes**: the automatic name of a session follows the interface language; searching Settings for "export" or "backup" lands on the export buttons; texts that named Chromium now say "the engine".
- **Appearance**: Lucium's appearance and the appearance asked of websites are two settings; asking websites for Dark no longer turns Lucium dark while the Mac is light. If you had forced Light or Dark for the whole app, choose it again under "Lucium appearance".
- **Translate This Page**: the panel no longer opens on the same language on both sides; it offers another language and says why. The notice that Apple may count this use no longer comes with every translation: it stays in the panel and shows once, the first time macOS translates.
- **Unread badge**: it no longer blinks with a title that keeps changing; Slack's "!" and "*" marks show it too.
- **Picture in Picture and sleep**: a tab whose video floats, even from an embedded player, is no longer put to sleep.
- **Interface crash**: the sidebar, the overlay or Settings load again instead of staying blank (at most three times a minute).
- **Annotation bar in a short window**: the top of the column is no longer lost out of reach.
- **Tracker blocking**: “Block ads and trackers” could show on while nothing was filtered; requests, hiding, page protection and the counters now follow the switch.

### Security

- **Extensions kept apart**: a page of one extension can no longer receive the events of another extension (tab addresses and titles, cookies, menu clicks) by naming it.
- **Extension debugger**: a DevTools protocol domain Lucium does not know is refused.

## [0.2.14] - 2026-11-09

### Changed

- **Readable mode button**: each click moves to the next mode, Original, Dark, Light, then Original again; the original has its own icon, a palette; the three icons have their color (dots of paint, a bluish moon, an amber sun), their outline keeping the ink of the bar. Right click still lists every mode.

## [0.2.13] - 2026-11-08

### Added

- **Readable mode, site by site**: Original, Dark (a light page turns dark) or Light (a dark page turns light), with a setting for every other site, including Automatic. In the site control center, View › Appearance, the command bar and Settings › Appearance. Replaces forced dark mode, whose settings are carried over.
- **Recolored, not inverted**: in Dark or Light, each color keeps its hue, text reaches at least a 4.5:1 contrast (3:1 for large text), images and videos keep their colors. A page the recoloring cannot handle is inverted as before.
- **Readable mode button**: in the toolbar, before the site control center, it shows the mode of the page (Original, Dark, Light); a click turns a page dark or light and back to the original, a right click lists every mode. Settings › Appearance › Display can hide it.

## [0.2.12] - 2026-11-08

### Added

- **A look for each Lucium video**: each video comes with a veil on the text side, white text and its shadow, the strength set by how bright the picture is. The Background panel puts the veil (None takes it away) before the text, and Veil Shape is always offered.
- **Two update channels**: stable by default; Settings › General › Receive Test Versions follows the test channel. Moving to an older channel installs nothing.
- **A guide after an import**: after importing from your former sidebar browser, a sheet says once where to find what you knew, with a button to each place; the Help menu opens it again.
- **Report a Problem…** (Help): a plain-text report (version, macOS, extensions, features on, log) to read, copy or save; nothing is sent.
- **A page that stops responding**: Lucium says so, with Reload and Wait; the message goes away as soon as the page responds.
- **Glance and mini window in the history**: their pages join it like a tab's, never for a private tab or a container.
- **Command bar**: Home and End reach the first and last result from the edge of the text.

### Fixed

- **Battery saver**: it pauses the background video, Always Play included, and the button says so.
- **Forced dark mode**: a PDF is no longer inverted, whatever its address.
- **Glance and mini window**: "another site" means the same domain for both.
- **Command bar**: no more site-search row that Tab cannot open.
- **Eraser**: only the selectors it writes itself are kept.
- **Accessibility**: the items of a live folder can be reached with the keyboard, like tabs.
- **Glance › Split View**: with four panes already open, a notice says so. The sweep notice says frozen for a frozen tab.
- **Quotation marks**: texts built in code follow the language: « » in French, “ ” in English.
- **Texts**: custom block lists (a file or pasted rules, never an address), what the plain export keeps, and what the browser trace holds.

### Security

- **Touch ID for the vault**: the key travels through an XPC service of Lucium that checks the caller's signature on every message; a local program posing as Lucium can no longer receive it.
- **Master phrase**: wrong phrases are counted on disk and by every check; relaunching no longer gives three fresh tries. The wait goes from 1 to 30 s and never locks the owner out.
- **Internal messages**: the router itself refuses any sender that is not one of Lucium's surfaces, before any handler runs.
- **Clearing history or a site**: the previous pages kept with archived tabs go too, automatic copies included.
- **Entitlements per piece**: the renderer and GPU helpers check the libraries they load again; only the main process and the helpers protected playback needs keep the exception.
- **Private tabs**: no Tweaks and no user scripts, like a private window (except the scripts you allowed there).
- **Reader mode**: the article's HTML is sanitized before it is shown; the Lucium Status log keeps only file names and sites.

## [0.2.11] - 2026-11-07

### Added

- **Veil shape**: in the Background panel, “Text side” darkens the background under the tabs and fades it towards the right edge, where the video or image shows almost bare. “Even” keeps the veil as before.

### Fixed

- **Text shadow**: wider around the words, it reaches the folders, Today and New Tab. With a chosen text color, sleeping tabs fade less (85%): the list reads over a bright video.

## [0.2.10] - 2026-11-06

### Fixed

- **Lucium videos**: the thumbnails of the Background panel show; they appeared broken.
- **Image background**: an image or a GIF as a space's background shows again, in the sidebar and in the preview of the Background panel.

## [0.2.9] - 2026-11-06

### Added

- **Lucium videos**: nine background videos ship with Lucium, one click away in a space's Background panel: northern lights, temple in the mist, firefly greenhouse, snowy village, forest, mountains, neon city, jellyfish and space porthole. Made for Lucium, they weigh 12 MB in all.
- **Background video**: two small buttons above the sidebar footer when the space has a video behind it: Pause / Play, and “Always play” (∞), which plays the video and keeps it going even when Lucium is not in front. A minimized window still stops it.
- **Tab icon from an image**: “Choose an Image…” in Edit Tab. The image replaces the emoji and the site's icon; a shrunk copy is kept in the profile, like a space's image. “Use the Site’s Icon” takes it away.
- **Command bar**: a “Notifications” button, beside Copy and Paste, opens the recent notifications.

### Fixed

- **Background video**: it no longer stops at each click in a page. Only another window or application in front stops it, unless “Always play” is on.
- **Edit Tab**: the “Save” button is no longer cut off at the right of the bubble.
- **Background video**: the Pause and ∞ buttons sit on a dark pill, readable over a bright video.

## [0.2.8] - 2026-11-06

### Added

- **Sleeping folder**: a folder marked “Never Wake Automatically” carries a small moon at the end of its row, so you can spot it at a glance.

### Fixed

- **Loading at launch**: with “Load All Tabs at Launch”, the pages open in small batches, a few seconds apart, instead of all at once. Dozens of pages made in the same instant came on screen as black rectangles until they were reloaded.
- **Reload All Tabs**: the pages open in the other windows are reloaded too. Until now only the window that was clicked was, and the notice said something like “4 tabs reloaded” while dozens of pages stood still.

## [0.2.7] - 2026-11-06

### Added

- **Recent notifications**: View › Recent Notifications (or “Recent Notifications” in the command bar) lists the last 30 notices of the window, with their time, so a notice that went by too fast can be read again. Nothing is saved: they are gone when the window closes.
- **“Never wake” folders**: the “Never Wake Automatically” tick in a folder's menu keeps its tabs asleep: neither “Reload All Tabs” nor the launch wakes them.

### Changed

- **Sites that no longer answer**: each row has its own “Close” button (“Remove” for a pinned tab) to get rid of one site without ticking; the tab goes to the archive like the others, and the “Undo” notice brings it back.
- **End of a reload**: the notice that says how many tabs were reloaded, which were left as they were and why, stays 15 seconds instead of 5.

### Fixed

- **Extensions**: uBlock Origin Lite starts again. An extension that reads `browser.commands` (or any other `browser.…`) found an empty object, crashed at start, and its worker never ran.

## [0.2.6] - 2026-11-06

### Fixed

- **Video calls**: the video of a call floats in picture-in-picture again when you switch tabs. Lucium measured the video after hiding it and found it too small.

## [0.2.5] - 2026-11-06

### Changed

- **Freeze icon**: the snowflake of a frozen tab is larger and crisper; it keeps its meaning and its place.
- **What's New**: the sheet is wider and its list shows more lines at once, so the text reads without scrolling.

## [0.2.4] - 2026-11-05

### Changed

- **Loading ring of the tabs**: a sharp stroke, a pale track and a turning arc, instead of blurred dots; a tab that “Reload All Tabs” will reload shows the same track, without the arc.

## [0.2.3] - 2026-11-05

This version fixes what a full audit of Lucium found before the beta: windows, sleep, private pages, certificates, local files and profiles.

### Fixed

- **Closing the last window (macOS)**: Lucium stays open like any Mac app, and a click on the Dock, ⌘N, a link from another app or “Check for Updates…” opens the window again with your spaces and tabs, instead of an error at every click.
- **Video calls**: the video of a call floats by itself again when you switch tabs, even though the page mutes it.
- **Sleep without loss**: a tab whose site asks to confirm before leaving stays awake instead of losing what it holds, and text typed in an editor in a frame or boxes ticked in a form not sent keep it awake too.
- **Reload All Tabs**: the tabs of a locked space stay asleep, and a frozen page in which you typed text not sent is no longer reloaded.
- **Interface that does not show**: a screen offers “Reload the Interface” instead of an empty window; your tabs and pages stay intact.
- **Internal errors**: an unexpected error no longer opens alert after alert; it is written to Settings › General › Lucium Status, and a notice says so once.
- **Malformed address**: an unreadable address typed in the bar says “This address is not valid” instead of doing nothing.
- **Archiving and several windows**: automatic archiving and “Clear Today” no longer archive the tab shown in another window; when each window has its own tabs, the tabs of the other windows are archived too once the delay has passed.
- **Profile of a space**: changing it reloads its tabs with the data of the new profile in every window, not only in the one where you changed it.
- **Mini window**: opened from a tab, it takes the profile of that tab's space (its logins), and is archived in that space.
- **Deleting a profile**: “Delete Profile and Its Data” also removes the extensions installed in it and their data, and a profile created again under the same name starts from scratch.
- **Bookmarks file import**: a malformed or hostile HTML bookmarks file no longer freezes Lucium; a megabyte of it took about three seconds, it now takes a few milliseconds.
- **What's New after an update**: the header of the sheet says the update is installed, instead of claiming nothing was downloaded.

### Security

- **Invalid certificates**: `localhost`, a `.local` name or a private address are no longer accepted silently. Only the sites put in Developer Mode (⌃D) go through without asking, and a page opened despite an invalid certificate says “Not secure” instead of the padlock.
- **HTTPS first**: an invalid certificate no longer opens the page over HTTP by itself; the certificate page shows and offers “Open over HTTP (Not Secure)”, on your click only.
- **Local files**: an HTML file opened from your Mac can no longer read other files of the disk; it still shows the images, styles and scripts of its own folder, and local PDFs open as before.
- **Page summary**: a private or guest window never sends its page to a cloud provider or to Ollama on another computer any more, like a private tab; the menu entry is no longer offered there. Ollama on this Mac still summarizes it.
- **HTTP authentication**: a frame of another site inside a page can no longer open the login panel in the tab; only the page itself and its own site can.
- **Icons of private tabs**: a private tab is never looked up by the icon resolver any more, whose answer then went through the disk cache of the interface.
- **Watch This Page**: refused for a private tab, whose address would have been saved and read again with the profile’s cookies.
- **Translation off**: no page reads its language any more, and the page menu no longer offers “Translate This Page…”. On, the language is read in an isolated world the page cannot see.
- **`chrome.debugger`**: an extension can no longer read or rewrite another extension’s scripts on the page, the page’s heap, or the storage of a framed site (the `Debugger`, `DOMDebugger`, `HeapProfiler`, `Memory`, `DOMStorage`, `IndexedDB`, `CacheStorage` and `Database` domains are refused).
- **Sidebar icons**: they no longer carry or receive cookies, since nothing erases the session of the interface; they carry `Sec-GPC` while Global Privacy Control is on.
- **Ollama on another computer**: the connection test and the reading of the models also wait until you confirm its address.
- **Release file**: Lucium reads no more than 64 KB of it; a larger feed is refused without being read to the end.
- **Clear a site's data**: the panel says that clearing cookies also forgets the HTTP authentication credentials of the whole profile, and the README says which User-Agent Lucium's own requests carry.

## [0.2.2] - 2026-11-05

Lucium now tells you by itself that a new version exists; it downloads it only when you ask.

### Added

- **Update notice**: at launch, then once a day, Lucium checks without cookies whether a newer version exists; a notice at the foot of the sidebar offers “Install” or “Later”. Nothing is downloaded before your click, and Settings › General › “Check for updates automatically” turns the check off.
- **New Note button**: in the toolbar, next to “Annotate”, to write a note in one click.
- **Notes in Markdown**: the text takes its look as you type (headings, lists, checkboxes, quotes, bold, italic, code, links) and is still saved as Markdown.
- **Split view in a grid**: four panes in 2 × 2, or three with one along a whole side; dragging a tab onto a split view shows the exact cell it will take, an edge or a corner, and the menu of the view switches between Side by Side, In a Column and Grid.

### Changed

- **Reload All Tabs**: the sidebar buttons reload everything, sleeping tabs included. The button turns during the run, each row shows its turn, and the notice says “12 of 135” with a bar and the time left. Eight sleeping tabs load at once, fewer when memory is short.

### Fixed

- **About window**: the note under “Check for updates” says the button looks right away, whether the automatic check is on or not.
- **Sites that no longer respond**: pinned tabs are listed too, in a group of their own, and go to the archive, from which they come back pinned. The list comes during a long reload, grows while it is open, and Escape no longer hides its tabs for 30 days.

## [0.2.1] - 2026-11-05

Lucium now updates itself, when you ask, and this version fixes what real use brought up.

### Added

- **Updates from the application**: Lucium › Check for Updates… downloads the new version, installs it and restarts Lucium, only when you ask.
- **Unfreeze a tab**: a button on the row of a frozen tab, and an entry in its menu; the page goes on without being reloaded.
- **Sites that no longer respond**: after “Reload All Tabs”, a window lists the tabs whose site cannot be found, to close the ones you check.
- **New Note (⌥⌘E)**: a note tied to the page in one key, also from the command bar.

### Fixed

- **Reload All Tabs** shows its progress from the click, can be stopped, and no longer gets stuck.
- **Split view**: dropping a tab on a view of two or three panes adds one, up to four.
- **Automatic picture in picture**: only for a video you are watching, with sound.
- **Extensions** receive the events of the tabs again.
- **Texts**: the English interface no longer shows French words, the page summary follows the language of the interface, and the settings say what each option really does.

## [0.2.0] - 2026-11-04

The first public version of Lucium: an alpha for macOS on Apple silicon.

### Added

- **A sidebar browser**: a vertical sidebar with spaces (each with its own profile, session and theme), favorites, pinned tabs, nested folders, “Today” tabs with automatic archiving, drag and drop and multiple selection.
- **Command bar (⌘T, ⌘L)**: addresses, search, open and archived tabs, actions, site search shortcuts, inline completion and a calculator.
- **Split View, Glance, mini windows and Tweaks**: two to four panes side by side, a preview of a link, small windows for links opened from other applications, and Tweaks (CSS, JavaScript, elements hidden with the Eraser, colors) that can be shared by file or by link.
- **Extensions (Manifest V3)**: loaded unpacked or installed from the Chrome Web Store, with the side panel, native messaging and extension shortcuts; each API exists only for an extension that declares its permission.
- **Ad and tracker blocker**: on by default, with per-site exceptions, a Standard and a Strict mode, and your own lists.
- **Tab sleep and freeze**: per tab or per site, with the reasons that keep a tab awake (audio, Picture in Picture, a download, unsent input…), a cap of tabs awake in the background and a resource gauge in the sidebar.
- **Privacy without an account**: no account, no synchronization, no telemetry; a private window, private tabs and tab containers, clearing of a site's data (⇧⌘X), HTTPS first, encrypted DNS, a proxy, and the list of every connection Lucium makes by itself in the README.
- **Password manager and lock (off by default)**: an encrypted vault on this Mac, filled on request, with Touch ID, and a lock of the interface or of a space.
- **Import**: from your previous browser, its spaces, tabs, folders, themes, favorites and Tweaks, or its bookmarks and history (Chromium-based and Gecko-based browsers, the browser that comes with macOS), or a bookmarks file.
- **Reading and pages**: reader mode, PDF viewer, per-site zoom, Markdown export, read later, quick notes, and page translation on this Mac (Bergamot models or the translation of macOS 26).
- **Space themes**: a theme editor, twenty ready-made themes, and themes shared as a code.
- **Page summary (off by default)**: from a local Ollama, or from a provider that you allow by name (OpenAI, Mistral, OpenRouter, Anthropic), with your own key.
- **Set up in a few questions**: each category of the Settings can be set by a few questions written in advance, with a summary before anything changes and an Undo; the quick setup asks them all.
- **Settings for every feature**: optional features can be switched off one by one, and the Settings window searches every setting.

### Known limitations

Only macOS on Apple silicon is tested (Windows, Linux and Intel packages are configured but have not been built). The DRM variant, the one releases offer, is signed with Developer ID and notarized by Apple; the standard build (`pnpm package`) is not. There is no automatic update, only a version check against a feed you configure. Extension APIs are partial: Electron implements subsets of them. Protected videos play through Widevine (castLabs' build of Electron, [docs/drm.md](docs/drm.md)); Netflix has been checked, other services have not. Impossible in Electron: Cast, a real background blur behind the command bar, the camera and microphone indicator, haptic feedback.

