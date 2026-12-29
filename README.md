# Lucium

**A free and open-source web browser for macOS.** A vertical sidebar, spaces, a command bar and split view, on the Chromium engine through Electron. No account, no telemetry, no AI assistant.

English · [Français](README.fr.md)

> **Status: stable on Macs with Apple silicon, and changing fast.** Lucium is used every day, it does not do everything yet, and no compatibility of your data between versions is promised: see [Known limitations](#known-limitations). The current version and what changed in each release are in the [changelog](CHANGELOG.md). Download it at [lucium.app/en/download](https://lucium.app/en/download/): a signed and notarized disk image, for Macs with Apple silicon. Windows and Linux are available as an [unsigned beta](#windows-and-linux-unsigned-beta).

![The Lucium window: the sidebar with two spaces, pinned tabs and a page](docs/images/sidebar-two-spaces.png)
![The command bar open over a page](docs/images/command-bar.png)
![Two pages side by side in a split view](docs/images/split-view.png)

## Contents

- [What Lucium is](#what-lucium-is)
- [Download and install](#download-and-install)
- [Features](#features)
- [Privacy](#privacy)
- [Using Lucium](#using-lucium)
- [Building from the sources](#building-from-the-sources)
- [Contributing](#contributing)
- [FAQ](#faq)
- [Known limitations](#known-limitations)
- [License, copyright and trademark](#license-copyright-and-trademark)

## What Lucium is

Lucium is a web browser for macOS: free software under the GPL-3.0-or-later, free of charge, with no account, no telemetry and no AI assistant. The only exception to that last point is a page summary written by a model that runs on your own computer: it is optional, and off by default.

- **Free for good.** There is no paid edition, no advertising and no affiliate link, and there will not be any.
- **No account.** Nothing to sign in to, and nothing synchronized through a server.
- **No telemetry.** Lucium sends no analytics and no usage data to anyone. Beyond the pages you open, every connection it makes by itself is listed under [Privacy](#privacy), with the switch that controls it and its default. One exception to « no usage data »: in the DRM variant, which lucium.app serves, the engine's component updater (named in the table of connections) sends update-counting data at each launch, unless you turn protected videos off.
- **No AI assistant.** No chat, no "ask" bar, no agent acting on pages. You can still install any extension you like.
- **Independent, and written for itself.** Lucium has no link to the maker of any other browser, and this repository holds no code, image, font, icon or data file of another browser or of any other proprietary product.

Lucium does not fork Chromium. It runs on [Electron](https://www.electronjs.org), so a Chromium update is an Electron version bump (Electron 45 ships Chromium 156). The [FAQ](#why-electron-and-not-a-fork-of-chromium) says why, and [docs/architecture.md](docs/architecture.md) (in French) explains how it is built.

## Download and install

**What you need:** a Mac with Apple silicon (M1 or later) and macOS 13 Ventura or later. For Windows and Linux, see the [unsigned beta](#windows-and-linux-unsigned-beta) below; the rest of this section is about the Mac, except where it says otherwise.

1. Download the disk image from [lucium.app/en/download](https://lucium.app/en/download/): `Lucium-<version>-arm64.dmg`.
2. Open it and drag Lucium to the Applications folder.
3. Open Lucium. A guide offers to import the tabs and bookmarks of your current browser.

**lucium.app is the reference channel.** The disk image holds the official build: built by the maintainer, signed with an Apple Developer ID and notarized by Apple, so macOS opens it without a warning. The [Releases page](https://github.com/pOwn3d/Lucium/releases) of this repository carries the notes of each version and the SHA-256 sums of the disk image and of the update archive. It holds no Mac application: lucium.app is the only place that serves it. The only applications attached to that page are those of the Windows and Linux beta below.

### Windows and Linux (unsigned beta)

**Beta, unsigned.** The files of the beta are attached to the Release of their version on the [Releases page](https://github.com/pOwn3d/Lucium/releases) (the Release notes say which one carries them), and the [download page](https://lucium.app/en/download/) links to them. The file names carry the version:

- Windows, x64: `Lucium-Setup-<version>-x64-beta-unsigned.exe`;
- Linux, x64 and arm64: `Lucium-<version>-linux-<arch>-beta-unsigned.deb` or `.AppImage`, and `.rpm` (x64, since 1.1.27);
- the SHA-256 sums: `SHA256SUMS.txt`. Compare them before you run a file.

Supported systems: Windows 10 and 11 (x64 and arm64); Linux: the libraries of the `.deb` are checked in CI on Ubuntu 22.04 and 24.04 and Debian 12 and 13, the `.rpm` on the current Fedora; other distributions are not tried. On Ubuntu 24.04 and later the AppImage does not start as it is: take the `.deb`.

Nothing is signed: Windows shows a SmartScreen warning at each install (**More info**, then **Run anyway**). An antivirus may also block or quarantine an unsigned installer: check its SHA-256 before you allow it. **Updates are done by hand**: there is no stable update feed for these systems (the test channel has one for Windows x64 and the AppImage), so download the newer files and install them over the old version.

**Code signing policy.** Windows builds are not code-signed and no application is under way; other free options are being looked at. See the [code signing policy](docs/community/code-signing-policy.md).

The beta is built by GitHub Actions. No real machine has been used: the installer was not tried on a real Windows x64 PC, and the Linux packages were built and tested in CI and in virtual machines. Protected video and music are not expected to play (no Widevine module; Lucium says so when a page asks for it, and offers to open it in another browser), and some features are for the Mac only; the download page lists them and the install commands ([docs/plateformes.md](docs/plateformes.md), in French).

### Check the download

**The SHA-256 sum.** The download page shows the sum of the disk image and serves a `.sha256` file next to it. With both files in the same folder:

```bash
shasum -a 256 -c Lucium-<version>-arm64.dmg.sha256
# Lucium-<version>-arm64.dmg: OK
```

**The signature and the notarization.** macOS checks them when you open the application; you can ask for the same checks yourself:

```bash
# The disk image: signed with a Developer ID and notarized
spctl -a -t open --context context:primary-signature -v Lucium-<version>-arm64.dmg
# ... accepted
# source=Notarized Developer ID

# The application, once in /Applications: the signature is intact, and Gatekeeper accepts it
codesign --verify --deep --strict --verbose=2 /Applications/Lucium.app
# ... valid on disk
# ... satisfies its Designated Requirement
spctl --assess --type execute -vv /Applications/Lucium.app
# ... accepted
# source=Notarized Developer ID

# Who signed it
codesign -dv --verbose=2 /Applications/Lucium.app 2>&1 | grep -E '^(Identifier|TeamIdentifier|Authority=Developer ID Application)'
# Identifier=app.lucium.browser
# Authority=Developer ID Application: ConsilioWEB (9A9AUX9UHT)
# TeamIdentifier=9A9AUX9UHT
```

`9A9AUX9UHT` is the Apple developer team of the maintainer, ConsilioWeb: every official build is signed by it, from one version to the next. An application named Lucium that shows another team, or none, is not an official build. From a copy of the repository, `pnpm verify:app /Applications/Lucium.app --no-launch` checks the whole bundle against that team and opens nothing (run it from the tag of the version you installed: it compares the version too).

If one of these commands answers anything else, do not open the application, and report it as [SECURITY.md](SECURITY.md) says.

### Updates

On macOS the official build looks for a newer version 20 seconds after launch, then once a day, and tells you at the foot of the sidebar when there is one. Nothing is downloaded or installed before you click "Install", unless you switch on *Install updates without a click* (under the same switch, **off by default**; on macOS, Windows and the AppImage): the version found is then downloaded, checked and installed when you quit Lucium. On macOS the check is the developer signature; on Windows and for the AppImage it is the signature of the release file, then the size and the SHA-256 of the download, read again just before it is installed. A `.deb` or `.rpm` is never installed by Lucium. Once a newer version was found, the About window names it, even after the notice is gone. An update is installed only if it is signed by the same developer and is not older than the version you have. *Settings › About and updates › Updates* (“Check for updates automatically”) turns the check off; *Lucium › Check for Updates…* asks on demand. What this check sends is in the [table of connections](#connections-lucium-makes-by-itself).

Windows and Linux have no stable update file yet: the [beta](#windows-and-linux-unsigned-beta) is updated by hand. The test channel has one for Windows x64 and for the AppImage (none for the `.deb` and `.rpm` packages), which only a copy set to receive test versions reads. The two paragraphs below describe what the code does with such a file.

**On Windows** the same signed file names the installer of the system (`win32-x64`, or `win32-arm64` for a copy built for Windows on ARM). By default Lucium never looks by itself there: *Lucium › Check for Updates…* (or the button of the About window) is the only look. *Settings › About and updates › Updates* has a switch of its own for Windows, “Check for updates automatically”, **off by default** (the macOS switch decides nothing there): switched on, Lucium reads the signed file 20 seconds after launch, then once a day, with one request to lucium.app, and says so in a notice at the foot of the sidebar. After your click on “Download and Install” the installer is downloaded to a temporary folder of Lucium and kept only if its size and its SHA-256 are the ones the signed file gives; it is run, silently, only after a second click on “Install and Relaunch” (or when Lucium quits, with *Install updates without a click*, off by default), once the file and the signed file have been checked again (a version withdrawn meanwhile is not run). The first installation still shows the SmartScreen warning: the installer has no code-signing certificate yet.

**On Linux** the signed file depends on how Lucium is installed: one file for the AppImage and one for the .deb package, each in a folder of its own on lucium.app, and a copy reads only its own. An **.rpm** package for Fedora (x64) is also built by CI; it is offered with the beta downloads since 1.1.27, and behaves like the .deb, with `sudo dnf install`. The switch is the same as on Windows (“Check for updates automatically”, **off by default**; *Check for Updates…* looks when you ask). An **AppImage** is downloaded next to the file you run, only after your click, and kept only if its size and its SHA-256 are the ones the signed file gives; it replaces the running file only after a second click on “Install and Relaunch” (or when Lucium quits, with *Install updates without a click*, off by default) (the file it replaces is kept until the new one has started). Where the folder of the AppImage cannot be written, Lucium only points to the download page. A **.deb** is never installed by Lucium, because installing a package needs administrator rights and Lucium never raises its own: the notice and the box give the version, the SHA-256 and the exact command (`sudo apt install ./Lucium-<version>-linux-<arch>.deb`), and “Download the package” puts the checked file in your Downloads folder. A copy that is neither (a run from the sources) reads nothing and says where to download the latest version.

### Uninstall

Removing the application keeps your data. To remove everything, quit Lucium, remove the application, then delete what is below.

- **macOS**: drag Lucium from Applications to the Trash, then delete `~/Library/Application Support/Lucium` (profile, history, cookies, vault, extensions), `~/Library/Application Support/lucium-profile-backups` (the dated copies of the profile), `~/Library/Caches/app.lucium.browser`, `~/Library/Caches/app.lucium.browser.ShipIt`, `~/Library/HTTPStorages/app.lucium.browser`, `~/Library/Preferences/app.lucium.browser.plist`, `~/Library/Preferences/ByHost/app.lucium.browser.ShipIt.*.plist` and `~/Library/Saved Application State/app.lucium.browser.savedState`. In Keychain Access, delete the items "Lucium Safe Storage" and, if you turned Touch ID on for the vault, the key of the vault. `brew uninstall --zap --cask lucium` moves the folders and files to the Trash, not the keychain items.
- **Windows**: *Apps › Installed apps › Lucium › Uninstall*, in the settings of Windows, keeps the profile; then delete `%APPDATA%\Lucium` and `%APPDATA%\lucium-profile-backups`.
- **Linux**: `sudo apt remove lucium`, `sudo dnf remove lucium`, or delete the AppImage; then delete `~/.config/Lucium` and `~/.config/lucium-profile-backups`.

If you used folder synchronization, delete the file Lucium wrote into the folder you chose. Your downloads stay where they are.

## Features

The reference is [docs/fonctions.md](docs/fonctions.md) (in French): every optional feature with its setting, its default, what it costs while it is on and what switching it off really frees. The [roadmap](docs/roadmap.md) (in French) says what is planned and what is excluded. The main ones:

**The window**

- A frameless window with a **vertical sidebar**: a grid of favorites, pinned tabs, nested folders and the tabs of the day, which are archived by themselves after 12 hours without use (a setting) and found again in the Archive.
- **Spaces**; a space can have its own profile (cookies, storage and history kept apart), and shares the common one unless you choose so and its own theme, made in a theme editor or picked among ready-made themes.
- A **command bar** (⌘T, ⌘L): addresses, search, open and archived tabs, actions, search inside a site by keyword, and a calculator.
- **Split view**, from 2 to 4 pages side by side, also by dragging a tab onto the page.
- **Glance**: Shift-click a link to preview it without leaving the page. **Mini windows** for the links that come from other applications.
- **Picture in Picture**, media controls in the sidebar, and captures of a region, of the visible area or of the whole page.
- A **file library**: downloads, screenshots and exports in one list, to open or show in their folder. It renames, moves and deletes nothing. Screenshots are read from the Pictures/Lucium folder; downloads are those of the downloads list, which keeps the last 50 finished ones from one launch to the next (name, place, date and address without what follows “?”, in a file of the profile folder; never from a private window, nor for a profile that keeps no history; “Clear the list” and clearing the history take them out); exports are those made since launch; what comes from a private window or tab is not added to it during that launch.
- A Settings window (⌘,) with a search that understands your words and presets ([guide to the Settings](docs/reglages.md), in French), keyboard shortcuts you can change, rules that send a site to a space, several windows.

**Pages**

- **Tweaks**: your own CSS and JavaScript for a site, and elements hidden with the Eraser. A Tweak or a theme can be shared as a file or a link, with no server; a script that comes in is stored switched off until you have read and enabled it. A Tweak file received from someone else (CSS and settings only) opens with a double-click in a sheet that shows it whole, and comes in switched off.
- **Reader mode**, a built-in **PDF viewer**, a zoom level remembered per site, and **Page Contrast**, which darkens or lightens a site while keeping its hues.
- **Open in Another Browser** (Page menu, or right-click a tab): sends the address of a page to another browser installed on the computer, for a site that refuses Lucium. A private tab is asked about first.
- **Translation of a page on your Mac**: by the translation of macOS (macOS 26 and later) or by local models: French and English come with the application, other languages are downloaded on request. No online translation service is involved ([docs/traduction-locale.md](docs/traduction-locale.md), in French).
- **Text of an image**: right-click an image to copy its text, read on your computer; nothing is sent. macOS and Windows use the system's recognition; Linux uses the Tesseract you installed (`/usr/bin` or `/usr/local/bin`), which Lucium neither ships nor downloads. On Windows and Linux, not yet tried on a machine.
- **Tab sleep**: an inactive tab frees its memory after 30 minutes (a setting); "Freeze" keeps a page in memory and stops its activity.
- Quick notes, a read-later list, named sessions of tabs, and automatic local copies of your spaces and tabs.

**Privacy and security**

- An **ad and tracker blocker**, on by default, with exceptions per site and your own filter lists. Cookie banners have their own choice of three: **Refuse for me** (the default of a new profile: Lucium clicks the refusal button of a known consent platform, never “Accept”, and only hides a banner it cannot refuse), **Hide** (what an existing profile keeps) or **Leave**. A site can have its own choice.
- A **private window** (⇧⌘N): nothing is written to disk, and no extension runs in it. Private tabs inside a normal window, and optional tab containers.
- **HTTPS first**, Global Privacy Control, the blocking of third-party cookies and the removal of tracking parameters from the addresses opened and copied, on for a new profile (the protection level “Enhanced”; a profile made before keeps its own choices). A sign-in or an embedded player that needs third-party cookies gets an exception for its site; the cookies a script reads or writes itself are not covered. Off by default: encrypted DNS with a server you choose, an HTTP or SOCKS proxy, and a reduction of the digital fingerprint.
- **Clear the data of one site** (⇧⌘X): cookies, cache and storage of that site only (and its history, when you tick it), on demand or each time its last tab closes. The network cache is that of the files the site serves itself (those from a CDN stay), and the copies of the profile made before an update keep what was erased. The sheet can also forget what you chose for the site (zoom, permissions, language, blocking…); an erasure without the sheet never does. The site's protected video (DRM) licenses go too when cookies and the four kinds of storage are selected (the default): the engine can only erase them with all the storage of the site.
- **Find a page again by what it said** (off by default): the text of the pages you visit is kept on your computer, with the history, and searched from the command bar and the History panel. Never private windows nor pages without HTTPS; sites and spaces can be left out. No connection.
- A **password manager** kept on your Mac (off by default): an encrypted vault, filled on request, with Touch ID as an option. A **lock** for the application or for a space (off by default).
- An **encrypted export** of your data, to move a profile to another Mac without any service.

**Extensions and import**

- **Manifest V3 extensions**, installed from the Chrome Web Store or loaded unpacked, with the side panel. Coverage is partial: see the [FAQ](#which-extensions-work-and-what-are-the-limits).
- **Import** from your current browser: bookmarks and history, and the spaces, tabs, folders and themes when it has them. Cookies and saved browser passwords cannot be imported from the other browser; the password vault imports a CSV file you export yourself. **Export** of the bookmarks as an HTML file.

**Optional, and off until you turn it on**

- **Page summary by a local model** ([Ollama](https://ollama.com) on your computer, and on no other). The text of a page goes to it only when you choose "Summarize Page".
- A library of bookmarks with tags, live folders (an RSS feed or a public repository), a site opened as an application, QR codes, reading aloud, page watching, mouse gestures.

**Not planned, by decision:** an AI assistant, accounts, synchronization or sharing through a server, and page translation by an online service. Some things are **impossible in Electron**: Cast, sending a video to AirPlay from a page, the camera and microphone indicator, haptic feedback. To show a page or an AirPlay video on a TV or another display, use the screen mirroring of macOS (Control Center › Screen Mirroring).

## Privacy

Lucium has no account and no telemetry. What follows lists the connections it makes by itself, beyond the pages you open. If you see one that is missing, report it: it is a bug.

**Back and Forward after a relaunch.** Lucium writes, on this computer only, the web pages behind and ahead of each open tab (20 at most per tab), so that Back still works after it is reopened. Never from a private or guest window, a private tab, or a profile whose history is off; clearing the history takes them too.

**What Lucium remembers about your reading**, on this Mac only, in its own files: for a page of Read Later, the time it takes to read (worked out from its text when you save it) and how far you read it; for a live folder, which articles you have not opened yet. Nothing of it comes from a private tab or a private window, and nothing of it is sent anywhere.

On macOS, “Find tabs and bookmarks in Spotlight” (off by default) writes into the index of your Mac the title and the site name of your tabs and bookmarks, and of your recent history if you also turn that on. No address, no private tab, no space set to be locked, nothing while Lucium itself is set to be locked. Anyone using your Mac session can read these titles from Spotlight; turning the option off empties the index.

### Connections Lucium makes by itself

Nothing here carries an account, and Lucium's own code adds no identifier and no usage data to any of these connections, with one exception that you opt into: the live folders of a GitLab, in “My requests”, send the personal access token you paste in their sheet to the one GitLab host you name (the line says how it is kept). Two lines carry some that a component Lucium relies on writes, and say so: the update check of the Chrome Web Store (a random number that lasts until you quit) and, in the DRM variant, the engine's component updater (the counting data of Chromium's update protocol). Each line says what is sent and to whom, when it happens, and what stops it, with its default.

**What a new profile does without you touching anything.** The blocker is **on**, cookie banners included: at the first launch it downloads its filter lists. The warning before a dangerous site is **on**: it compares addresses with lists that come with the version, on your computer, with no connection (a profile made before keeps what it had). The icons of your favorites, pinned tabs and Today tabs are looked up on their sites, the icon of each page you load is downloaded by the tab's profile and kept on your computer. What you type in the command bar is not sent to the search engine: its suggestions are off until you turn them on. A build that carries an update address (the DRM variant built with `--update-feed`) reads the release file at that address 20 s after launch, then once a day, with no cookie: "Check for updates automatically" is **on**. The DRM variant, which is the build lucium.app serves, also contacts the component update service its engine uses, for the Widevine module that plays protected videos. **A new profile is asked first**: one sheet with two switches, both off (protected videos, updates of the extensions), and nothing they command is sent before the answer. Turned on there, Lucium restarts, the module is asked for at once, then about a minute after each launch; a profile made before the sheet existed keeps the switch « Play protected videos » on. Off, it stops the request from the next launch on (its line in the table names the service and says what is sent). Four privacy options are on as well, with no connection of their own: **HTTPS first**, **Global Privacy Control** (a header), the removal of **tracking parameters** from the addresses opened and copied, and the **local translation**, which only offers to translate a page written in another language (a toolbar button, "Translate to…" on the right click) and downloads nothing before your clicks. Everything else in the table waits for a click or a switch you turn on.

Settings are named here as the Settings window (⌘,) shows them: “Start here”, eight categories (My Lucium, Tabs and windows, Navigation, Privacy and security, Downloads and files, Extensions and tools, Keyboard and mouse, Profiles), “Optional features” and “About and updates”, then the group. Each page shows its main settings at its top; the others are in **More settings**, at the foot of the page, whose line says what it holds. A list or an editor has its subpage (“Filter lists”, “Encrypted DNS and proxy”…), which a row of its page opens. The [guide to the Settings](docs/reglages.md) (in French) explains the window in one page.

| Connection: what is sent, to whom | When | Switch: where (default) |
|---|---|---|
| **Filter lists of the blocker**: plain downloads from easylist.to, ublockorigin.github.io and filters.adtidy.org (8 lists for ads and trackers; 2 more for cookie banners); no cookie, no Referer. No list of the catalogue ships with the app: until they are compiled, a short built-in list blocks the most common ones. The rules that refuse a banner are Lucium's own code, not a list: refusing opens no connection of Lucium's, but with “Refuse for me” the banner lists let the known consent platforms load, so the page contacts them | at the **first launch** of a profile, then checked every hour and downloaded again at most every 4 days (the interval is a setting, 1 to 90 days); "Update Now" forces it | Privacy and security: every "Protection level" blocks ads and trackers (**on**; "Block ads and trackers" in Optional features, or the answer "Nothing" of "Set up with a few questions", turns it off), "Cookie banners" (**Refuse for me** for a new profile); Privacy and security › Filter lists (a subpage) for each list and the interval |
| **Icons of sites, looked up**: the home page of a favorite, pinned or Today tab that has no icon, then the icon that page names, from the site or from the host that serves it (a CDN, for instance); a session kept in memory, no cookie, no Referer; the icon found is kept in the profile's folder and goes like those of the next line | about 1.5 s after the start, then after changes to your tabs; never for a private window or a private tab | Downloads and files › More settings › Site icons: "Fetch icons for favorites and tabs without one" (**on**) |
| **Icons in the sidebar**: Lucium downloads the icon of a page you load, from the address its page gave (the site or its CDN), through the session of the tab's profile: behind its blocker, with its cookies only for the page's own host, no Referer, with `Sec-GPC: 1` while Global Privacy Control is on; 256 KB at most, and only a picture. The interface shows that copy and contacts no site | when a page that names the icon is loaded and no copy less than 7 days old is kept. The copy stays in the profile's folder and goes with the data of the site or of the profile; forgetting history (all of it, a span, a page, or the automatic purge) also removes the copies that no tab or favorite of the profile, no bookmark and no Read later page shows; the automatic purge keeps the recent ones. **Nothing is asked at launch** for a tab asleep or never loaded: its icon is that copy, or a letter; a private window, a private tab and a container go through their own session, and the icon reaches the interface as data | no switch |
| **Search suggestions**: what you type, to your profile's search engine when it offers suggestions (DuckDuckGo by default; Google, Bing and Brave Search too; none for the others); Google's go to `suggestqueries.google.com`, Bing's to `api.bing.com`; no cookie. An address (domain, IP address, `localhost`, link) is never sent | while you type in the command bar, from 2 characters; never in a private window or over a private tab | Navigation › Search engine: "Search engine suggestions while typing", per profile (**off**) |
| **Lucium's updates**: a request that reads the release file at the address built into the build (the DRM variant built with `--update-feed`, [docs/drm.md](docs/drm.md) section 12; a build also made with `--test-feed` carries a second address, the test channel's, which the "Receive test versions" setting picks instead of the first) or, with no built-in address, at the one you wrote in the `updateFeedUrl` setting of Lucium's data; no cookie, no credential. The server sees your IP address and, through the User-Agent header, the version of Lucium and of its engine; the lucium.app server counts these checks per day: it is **a counter of active installations** (a fingerprint of the address kept in memory for the day, never written; only the totals are kept, 13 months), and the downloads of the files of a version, by file name, with nothing more sent by the application. When a newer version exists, a notice says so at the foot of the sidebar, with "Install" and "Later" (a version you passed over three times is no longer announced by itself, unless it brings security fixes you do not have: that notice keeps coming, at the same rate of requests, and says so in other words when the flaw is being exploited; a dot on the sidebar's button says that a version waits); nothing is downloaded before your click, unless "Install updates without a click" is on (**off** by default): the download below then follows the check by itself, and the version is installed when Lucium quits (the signed file is read once more first). Then, if you click "Install" (or "Download and Install" after Lucium › Check for Updates…), on Windows the download of the installer named by the signed file (HTTPS, no cookie, checked against its signed SHA-256 and size, run silently only after a second click), on Linux the download of the AppImage (the same checks, put in place of the running file only after a second click) or, for a .deb, of the package into your Downloads folder (the same checks; Lucium never installs it), and on macOS the download of the new version by Electron's update module (Squirrel.Mac): it reads the file again, then downloads the archive over the macOS network stack, outside Lucium's proxy and encrypted DNS. The archive is installed only if it is signed by the same developer and is not older | **reading the file: 20 s after launch, then once a day** while Lucium stays open, and when you choose Lucium › Check for Updates… (or the button of the About window). Once a download you accepted waits, the file is read again when you quit Lucium (5 s at most), so that a version withdrawn since is not installed. A build with no built-in address reads only the address written by hand, and without one contacts no one. **On Windows and Linux, the read happens when you choose Lucium › Check for Updates… (or the button of the About window), and by itself only if you switch on “Check for updates automatically”, a switch of its own for these two systems that is off by default: then 20 s after launch and once a day, one request to lucium.app each time (on Linux, the file of your package: AppImage or .deb).** **The download: only when you accept it, or by itself with "Install updates without a click" (off by default)** | About and updates › Updates: "Check for updates automatically" (**on** on macOS; on Windows and Linux a switch of their own, **off** by default); unchecked, no request goes out by itself any more, the read at the quit included. "Receive test versions" (**off**, in “More settings”, shown by a build that carries the test address) only changes which address is read, never the number of requests. "Install updates without a click" (**off**) lets the download and the installation at the quit happen by themselves; unchecked, they start only from your click |
| **Chrome Web Store** (`clients2.google.com`, which hands the package over from `*.googleusercontent.com`, and `update.googleapis.com`): the package of the extension you add; for an update check, the identifiers of the extensions installed from the store, the Chromium version, the system and the processor, and two random numbers written by the library that makes the check: one per request, and a **session identifier** drawn at the first check and reused until you quit Lucium, so the checks of one run can be linked to each other; it is not written to disk and the next launch draws another; no cookie | when you open a store page, in a tab or in the Store tab of the Extensions page (that page is loaded from `chromewebstore.google.com`), when you click Add on it (the package is fetched, then the sheet shows what it asks for before anything is installed), when you click Check Now, or on the schedule you chose | Extensions and tools › More settings › Extensions: "Allow installing extensions from the Chrome Web Store" (on); "Chrome Web Store extension updates" (on demand; asked at the first launch of a new profile, where saying yes sets it to every day) |
| **Translation models** (Bergamot, Mozilla): the list of models from `firefox.settings.services.mozilla.com` (the request names the two languages), then the files from `firefox-settings-attachments.cdn.mozilla.net`, checked by size and SHA-256; no cookie. French to English and English to French come with the application and need no request | on your two clicks in the translation panel: look for the models, then download; or on your one click on "Install" under a text that has no model (the Translate window, an image or a region), which does both | Extensions and tools › Local translation: "Offer to translate pages written in another language" (**on**: it offers, it downloads nothing by itself) |
| **Translation by macOS** (macOS 26 and later): Lucium sends nothing itself and macOS downloads no language for it; Apple may count the use of its translation (the languages, never the text) | when a page is translated (on your click, or by itself for a language "always translated") or a selection (“Translate Selection”) and macOS can do it | Extensions and tools › More settings › Local translation: "Translate with macOS first" (on) |
| **Page summary by a local model**: the text of the page (up to 8,000 or 16,000 characters) and its address without the query or the fragment, to the Ollama that runs on this Mac (`http://localhost:11434` by default): the request stays on the computer. The address of any other computer, of your local network or of the internet, is refused, and so is a redirect | when you choose "Summarize Page", a private page included; the list of models is read when you turn Ollama on, read the models or test it, and before each summary | Optional features › Page summary by a local model: "Summarize pages" (off), then "Summarize with Ollama" (off) |
| **Synchronization with your own iPhone**, once you have paired it: your spaces, folders, favorites and pinned tabs (and, only if you tick them, a short list of settings (the reading themes you created among them, with their names), archived tabs and your Today tabs, with their addresses and titles and roughly when you last used them; closing a Today tab on one device archives it on the other), in an encrypted exchange (TLS 1.3, each device holds the other's key) **with your iPhone only, on the local network, in both directions**. Nothing goes through a server, an account or the internet; the Mac refuses any connection from an address that is not private, and passwords, cookies, sessions, automatic sign-ins to websites, locks and history are never sent; library bookmarks and Read later are not synchronized | as long as the switch is on, Lucium is unlocked and an iPhone is paired, this computer **waits for your paired iPhone on the local network, with a port open for that** (it stops when you lock Lucium, turn the switch off, quit, or forget the last iPhone; with no iPhone paired no port is open), and the iPhone connects by itself at the pace you chose; a pairing opens for 2 minutes at your click | Downloads and files › Synchronization: “Synchronize with my devices” (off) |
| **Synchronization between your Macs through a folder**: **no connection by Lucium: an encrypted file is written into the folder you choose**. Each Mac writes its own and reads the others (four Macs at most). The project lead's rule of 21 December 2026 allows the same folder between all the devices of one person (Mac, Windows, iPhone): built: the folder between Macs (and, just above, the Mac–iPhone link on the local network); written but never tried with a real PC or iPhone: the same link from Windows or Linux; written but never tried on a real PC: the folder on Windows (and Linux); planned, not built: three devices or more. Sealed with your passphrase, it carries your spaces, folders, favorites and pinned tabs (names, addresses, titles, icons, order), what you removed from them, the name of the Mac and the date; never passwords, cookies, authentication data, sessions, history, library bookmarks, Read later, extensions, Tweaks, locks, settings, Today, archived or private tabs. Whoever sees the folder sees the files, their size, date and number. What copies that folder, if anything does, is not Lucium | while the switch is on, a folder is chosen, the passphrase is given and Lucium is unlocked: at launch, every minute and 30 seconds after a change. The passphrase stays in memory, never on disk, unless you turn “Keep the passphrase” on (off by default): it is then sealed by the keychain of the machine in Lucium's data, never in the folder | Downloads and files › Synchronization: “Synchronize my Macs through a folder” (**off**; while it is off nothing is written or read) |
| **Search engine of a site**: its OpenSearch file, 64 KB at most, from the site itself; no cookie | when you click Add on the notice | Navigation › More settings › Quick search: "Offer to add a site's search" (off) |
| **Watched pages**: the page, loaded in a hidden view with the cookies of the profile | on the interval of each watch (5 min to 7 days); never for a private window, a private tab or a container | Optional features › Web pages: "Watch pages" (off) |
| **Live folders**: an RSS or Atom feed, `api.github.com` for a public repository, or, for GitLab merge requests, `api/v4` of the host you name (gitlab.com, or your own, over https only; a redirect to another host is refused). A public project sends nothing but the request. **“My requests” also sends the personal access token you paste in the folder's sheet** (header `PRIVATE-TOKEN`), to that host and no other: the token is sealed with this Mac's keychain (the “Lucium Safe Storage” item, through Electron's `safeStorage`) in a private file of the data folder, never written in your state, a log or an address, never shown again, and removed with “Remove the token” in the sheet. A session kept in memory, no cookie, no Referer | 30 s after the launch, then every 30 minutes for each folder | Optional features › Bookmarks and notes: "Live folders (RSS feeds, public GitHub repositories)" (off); with it off, no request is made and the token is never opened |
| **Interrupted downloads**: the server of the file, with the cookies of the profile | when you click Resume | Downloads and files › More settings › Downloads: "Resume downloads after a restart" (off) |
| **Markdown export with the images**: the images of the page, from their servers, with the cookies of the site and the page as Referer | when you choose to save the export with its images | no switch: only that choice |
| **Proxy test**: a DNS lookup of the proxy's name by the system, then a TCP connection to the proxy you typed, nothing else | when you click Test | Privacy and security › Encrypted DNS and proxy › Proxy: "Use an HTTP or SOCKS proxy" (off) |
| **Proxy of a VPN extension**, only if you let an extension drive the proxy of a profile: the traffic of that profile goes to the HTTPS proxy the extension chooses, with the login it gives; Lucium adds one request to `http://lucium-proxy.invalid/` (a domain that does not exist) to that proxy, to sign the profile in. The private tabs, private windows and containers of that profile go through the same proxy; the other profiles do not | while the extension is connected, and at each launch until you stop it, switch the extension off or remove it | Extensions › the extension's details: “Let it control the proxy” (off) |
| **Encrypted DNS (DoH)**: the server you chose receives the names of the sites you visit. Without it, Chromium's default ("automatic") may move to the encrypted DNS of the provider your system already uses, when that provider offers one (Electron's documented behavior, not measured) | every name to look up | Privacy and security › Encrypted DNS and proxy › Encrypted DNS: "Set up encrypted DNS myself" (off) |
| **Widevine and the component updater, DRM variant only** (the build on castLabs' Electron that plays Netflix, [docs/drm.md](docs/drm.md) section 7): the engine's Component Updater asks Google's component update service whether the Widevine module is up to date, and downloads it at the first launch, then when a newer one exists. The engine writes the request, not Lucium. In the sources after 1.1.28, its `User-Agent` header is the one the pages receive, without the name or the version of Lucium (1.1.28 sent both); established by reading the engine, **not yet measured on the network**. Chromium's update protocol (Omaha) provides for the identifier of the component and its installed version, the Chromium version, the system and the processor, and **counting data**, by which the service counts the installations in use: the day of the previous check, the date of installation, a cohort the server assigned and a random number renewed at each check; the engine keeps that state in the `Local State` file of your data folder. The server also sees your IP address. **Measured on 25 December 2026** at the first launch of an empty data folder, on Electron 45.5.0 (Chromium 156) in a macOS virtual machine, running the code of 1.1.28 on castLabs' engine without packaging it (the packaged build refuses Chromium's net log), with that log (`--log-net-log` with `--net-log-capture-mode=Everything`, which keeps the plain bytes sent over TLS) and a listing of the sockets of the whole process tree (`lsof`) every second, for 180 s: (1) after 0.3 s, a `POST` to `https://update.googleapis.com/service/update2/json` (Omaha protocol 4.0 in JSON, with the CUP signature parameters `cup2key` and `cup2hreq`, no cookie) whose body names **one single component**, Widevine (`oimompecagnajdejgnnjijobebaeigek`, version `0.0.0.0`), the language of Lucium, the system and the processor (`Mac OS X`, its version, `arm64`), the Chromium version, a few hardware fields (the memory in gigabytes, the processor's instruction-set flags) and two random identifiers, one per request and one per session (`requestid`, `sessionid`); (2) after 0.9 s, the module itself, **over plain HTTP** (port 80), from `edgedl.me.gvt1.com`, about 20 MB in 1.9 s; (3) after 3.8 s, a second `POST`, without the signature key in the address, that reports the download (its duration, its size, its address) and the installation, with the cohort the server assigned (`cohort`, `cohortname`) and the installation date; (4) after 60 s, a check over QUIC, whose body was not read. These were the only requests to Google, and no other component was named. **At the next launch, with the module installed** (measured on 17 November 2026 on 1.1.2, Electron 45.2.1, not measured again): **nothing at start-up, then one check about 60 s later**, which sends the installed version, the cohort, the installation date, the day of the previous check (`rd`) and the random number kept in `Local State` (`ping_freshness`), replaced after each check. **Not measured**: the period of the timer after that check (only the first 180 s of a launch were watched), the integrity check of the downloaded package, and what the first protected video adds. The log says `[widevine] asking Google’s component updater…`. The normal build has no such updater and contacts nothing | nothing on a new profile until you turn protected videos on; then, at the **first launch with them on**: at once (check, download and report, within 4 s), then a check about 60 s after launch; at **every later launch**: nothing at start-up, one check about 60 s after launch; then on the updater's own timer while Lucium is open (its period is not measured) | Privacy and security › Protected videos: « Play protected videos » (**asked at the first launch** of a new profile, off until you say yes; on for a profile made before). Off, taken at the next launch, Lucium sets Chromium's `--disable-component-update` before start-up and does not ask for the module: protected videos do not play. On a new profile that has not answered, the same switch is set at start-up (established by the code and its tests, **not yet measured on the network**) |
| **Spelling dictionaries**: on Windows and Linux, Chromium downloads them from its CDN (Google's) when the checker is on. The checker is off by default there, and nothing is fetched before you switch it on; on macOS it is the system's and fetches nothing | when you switch Spelling on in the Edit menu, never at launch | Edit › Spelling and Grammar |

Safe browsing (Privacy and security › Safe browsing) is not in this table because it makes no connection: its lists of dangerous sites come with each version of the application and are compared on your Mac. Three more things about these connections: the application's own requests (lists, suggestions, store, translation) follow the global proxy, not the proxy of a profile. Except those of translation, they carry the application's User-Agent header (the name and version of Lucium, the version of its Electron engine), not the one the pages send (the plain one of their Chromium version); the requests of translation (the list of models and their files) send the neutral User-Agent `model-download` instead, with no name, version or system; and an extension you install can make its own (`chrome.identity` sign-in windows, `chrome.downloads`), within the permissions you granted it.

Five things to know about privacy and security:

- **HTTPS first** (on by default) tries the `https://` version of an `http://` address and, if the site refuses the connection or has not answered after 5 seconds, loads the `http://` one and says so. An invalid certificate never loads the `http://` version by itself: its error page offers "Open over HTTP (not secure)", which acts only on your click.
- **An invalid certificate** always shows the "This site could not prove its identity" page, `localhost`, a `.local` name or a private address included. "Continue to {site} (not secure)", under "Advanced", holds for the session. Only the sites of this Mac or of the local network you put in **Developer Mode** (⌃D, for your preproductions) go through without asking. A site Lucium knows to require a secure connection (HSTS) offers no way to continue: it knows it for the names of Chromium's public preload list (some mail services, banks and whole domain extensions such as `.app` or `.dev`), even before a first visit and in a private window, and for the sites that told it during a visit with a valid certificate. The list is a dated copy that comes with Lucium, renewed when a version is prepared; nothing is downloaded. **Limit**: a name that is neither in that copy nor visited yet still offers to continue. A page opened despite an invalid certificate says **"Not secure"** in the address bar, never a padlock.
- **Who Lucium says it is**: pages, and search suggestions, are told a plain browser of their Chromium version. The sign-in pages at `accounts.google.com` are the exception: they are shown the identity of the engine, which names Lucium and Electron.
- **Global Privacy Control** (on for a new profile) sends the `Sec-GPC: 1` header, with the requests of pages and with those Lucium makes itself (versions, filter lists, icons, translation catalogue, Chrome Web Store); pages also read it as `navigator.globalPrivacyControl` (the main page only: a frame inside it gets the header alone).
- **WebRTC and proxies.** With a proxy set in Settings (or a session cut off because its proxy was refused), WebRTC may not send UDP outside of it, which can stop or slow calls. With the system's proxy, a page that uses WebRTC can learn the address of your connection. "Fingerprinting protection" hides the addresses of the machine's other interfaces from WebRTC, not the one of the default route, and no setting blocks it completely (a mode that did would stop calls).
- **Fingerprinting protection covers the page, its frames and its workers, with three limits.** Shared workers (`SharedWorker`) are not covered, because nothing can act there before their script: they stay available and read the real values of the machine. Only strict mode removes them from protected pages; a site that needs them then goes in "Sites without fingerprint protection". While an extension debugs a page (`chrome.debugger`), the frames and the workers of that page are not protected; the page itself still is. The language and the time zone are changed only by the strict mode's "Generic time zone and language" option. It hinders ordinary tracking; it does not stop a determined site from recognizing the machine ([docs/fonctions.md](docs/fonctions.md), "Limites").

### Connections of the iOS version

Lucium for iPhone and iPad is in preparation and not published ([ios/README.md](ios/README.md); the study is [docs/ios.md](docs/ios.md), in French). This table says what the code of `ios/` does today. Each connection that comes later adds its line here, in the same change as the function, off by default with its own switch, except the warning about fraudulent sites, on by decision of the project lead (`AGENTS.md`, section 5). The application has no account, no telemetry, no crash report of its own and no library that measures anything.

| Connection: what is sent, to whom | When | Switch: where (default) |
|---|---|---|
| **The pages you open**, and what they load: the address you type or follow goes to its site, and the page's own requests go to the hosts it names. With **HTTPS first**, an `http://` address is asked for as `https://` first; if that site refuses the connection or has not answered after 5 seconds, the same address is asked for over `http://` and a notice says so. An invalid certificate never falls back by itself: a message offers "Open over HTTP (not secure)", which acts only on your tap | when you navigate | gear › Privacy and blocker: "HTTPS first" (on) |
| **The Global Privacy Control signal**: `Sec-GPC: 1` is added to the request of each page you open or follow, and the page can read it as `navigator.globalPrivacyControl`. The requests a page makes by itself (images, scripts, frames) carry no header: iOS gives the application no way to add one | with each page | gear › Privacy and blocker: "Ask sites not to track me (GPC signal)" (on for a new profile) |
| **Warning about fraudulent sites** (WebKit's): the system sends information about the sites visited to the list provider it chooses (Apple's Safe Browsing) | with the pages, while on | gear › Privacy and blocker: "Warn about fraudulent sites" (**on**) |
| **Your location**, to a website that asks: the system asks you, site by site | when a site asks, while on | gear › Privacy and blocker: "Let sites ask for my location" (**off**) |
| **Links opened in other apps** (universal links): the address goes to the application that owns the site. Never from a private tab | when you follow such a link, while on | gear › Privacy and blocker: "Open links in their apps" (**off**) |
| **Filter lists of the blocker**: none. They are inside the application and change only with it (the App Store or TestFlight) | never | none |
| **Updates**: none. The App Store or TestFlight updates the application | never | none |
| **Synchronization with your own Mac**, once you have paired it: this phone's name and a random identifier, the categories you ticked (only “Spaces and folders” is ticked by default), the version of Lucium and the phone's clock, in an encrypted connection (TLS 1.3, each device holds the other's key) **with your Mac only, at a local-network address (your local network or a VPN you manage)**, in both directions: your spaces, folders, favorites and pinned tabs (and, only if you tick them, a short list of settings (the reading themes you created among them, with their names), the archived tabs and your Today tabs, with their addresses and titles and roughly when you last used them; closing a Today tab on one device archives it on the other). The application refuses any address that is not private, and declares no Bonjour service (a Mac known by its `.local` name is looked up by the system by multicast, on the network the phone is on; the address found must be a private one). No Lucium server or account is involved, and passwords, cookies, sessions, automatic sign-ins to websites, locks and history are never sent; library bookmarks and Read later are not synchronized. A space you have locked is left aside: nothing of it is sent or written meanwhile | only while the switch is on and Lucium is open on the screen, with your Mac paired: the phone connects by itself, every minute by default (30 seconds, 1, 5 or 15 minutes at your choice), more rarely when the Mac does not answer; nothing is exchanged in the background; a pairing is made when you read the Mac's code (valid 2 minutes) | gear › Synchronization (**off**) |
| **Search suggestions, site icons**: not in the iOS code yet. Each will come with its line here, its switch and its default | not yet | not yet |

Two more things about privacy on iOS. The removal of **tracking parameters** works as on the Mac: `utm_*`, `fbclid`, `gclid`… come off the addresses you open (the same fixed list, held to the Mac's code by shared test vectors). And the application asks the system to let `http://` pages load in web content (`NSAllowsArbitraryLoadsInWebContent`): without it WebKit refuses the HTTP fall back of HTTPS first. It lifts the rule for web content only; the only connection of the application's own is the synchronization with your Mac, above, off by default.

## Using Lucium

The interface is in **French**, in **English** or in **Spanish**: it follows the language of macOS, and *Settings › Start here › Language* chooses it ("Automatic (system language)" by default). The menu names below are the English ones.

| Shortcut | Action |
|---|---|
| ⌘T · ⌘L | Command bar (new tab · current address) |
| ⌘W · ⇧⌘T | Close the tab (it goes to the archive) · reopen the last closed tab |
| ⌘D · ⌘S | Pin or unpin the tab · hide or show the sidebar |
| ⌥⌘↓ / ⌥⌘↑ · ⌥⌘→ / ⌥⌘← | Next or previous tab · next or previous space |
| ⌃Tab · ⌃⇧Tab | Tabs in the order of use |
| ⌘1–9 · ⌃1–9 | Item n of the sidebar · space n |
| ⌘[ · ⌘] · ⌘R | Back · forward · reload |
| ⌘F · ⌘G / ⇧⌘G | Find in the page · next / previous match |
| ⌃⇧= · ⌥⌘N | Add a split view pane · new mini window |
| ⇧⌘N · ⇧⌘X | Private window · clear this site's data |
| ⇧⌘2 · ⌥⌘S · ⌥⇧⌘S | Capture a region · the visible area · the whole page |
| ⌘, · ⌘/ | Settings · every shortcut |
| Shift-click on a link | Glance (preview) |

Five of these commands have a second shortcut, for keyboards where the first cannot be typed as written (⌘[, ⌘] and ⌘/ on a French keyboard) and for when macOS or a website uses it too: ⌃⌘← and ⌃⌘→ (back, forward), ⌥⌘K (every shortcut), ⌃⌘X (clear this site's data), ⌃⌘1–9 (space n).

Every shortcut can be changed in *Settings › Keyboard and mouse › Keyboard shortcuts*. Right-click a tab, a space or a folder for its options. **Command line**: web addresses, one or several, given to the program open each as a link from another application would, whether Lucium is running or not (on a Mac: `open -a Lucium https://example.org https://example.com`, or `/Applications/Lucium.app/Contents/MacOS/Lucium` followed by the addresses). With *Commands by lucium:// address* on (off by default), `--new-window` opens a window and `--private-window` a private one.

To receive the links of other applications, choose *Lucium › Make Default Browser* (from the installed application only). *File › Import and Export › Import from Another Browser…* brings your data over at any time.

## Building from the sources

Anyone can build Lucium, with no account of any kind. What you build is the **standard variant**, on the official Electron pinned in `package.json`. It is the same code as the official build, with these differences:

- **Protected videos do not play.** Netflix and the other services that require the Widevine DRM refuse to play in it. The official build is the **DRM variant**: built on castLabs' Electron, signed through castLabs' service with the maintainer's account, then with the maintainer's Apple Developer ID. Nobody else can produce that build; [docs/drm.md](docs/drm.md) (in French) describes how it is made.
- **It is not signed with a Developer ID and not notarized.** Built on your Mac, it opens normally. Copied to another Mac, macOS blocks its first launch, because the signature is missing and not because something was detected: open *System Settings › Privacy & Security* and click **Open Anyway** (macOS 15 and later), or Control-click the application and choose **Open** (macOS 14 and earlier).
- **It does not update itself.** It carries no update address: to update it, pull and build again.
- **Touch ID for the password vault is unavailable**: the keychain helper needs a provisioning profile of the maintainer's developer team. The vault opens with its primary password.

**Prerequisites**

- a Mac with Apple silicon, the platform these instructions are written for;
- the Xcode Command Line Tools (`xcode-select --install`): `pnpm package` compiles six small native parts with `clang` and `swiftc` (the Shortcuts actions also need full Xcode: without it they are left out);
- Node.js 26 (see `.nvmrc`);
- pnpm 12.16.1 (the `packageManager` field of `package.json`).

**Commands**

```bash
git clone https://github.com/pOwn3d/Lucium.git
cd Lucium
pnpm install --frozen-lockfile
pnpm dev          # development, with reload
pnpm start        # build, then run the compiled application
pnpm package      # dist/mac-arm64/Lucium.app, the standard variant
```

If Electron says its binary is missing, run `node node_modules/electron/install.js` once.

**Your data.** `pnpm dev` and `pnpm start` open the same profile as an installed Lucium, on purpose: `~/Library/Application Support/Lucium`. To try something risky, give a throw-away profile after `--`:

```bash
pnpm dev -- --user-data-dir="$(mktemp -d)"
```

**Checks**, which must pass before a pull request:

```bash
pnpm typecheck    # TypeScript
pnpm lint         # oxlint, a short list of rules, no formatter
pnpm test         # unit tests (Vitest), no window
pnpm test:engine  # the engine contract in a real Electron: opens windows and takes the focus
pnpm test:e2e     # Playwright on the built application: some fifteen minutes, opens windows and takes the focus
```

[CONTRIBUTING.md](CONTRIBUTING.md#set-up-your-environment) has the details. If you hand out a build of your own, [TRADEMARKS.md](TRADEMARKS.md) lists what to change first: the name, the icon, the application identifier, the update address and the contact addresses.

## Contributing

Proposals go through issues and pull requests; the maintainer reviews them, merges them and publishes the versions. Lucium has one maintainer today.

- [CONTRIBUTING.md](CONTRIBUTING.md) ([en français](CONTRIBUTING.fr.md)): reporting a bug, proposing a feature, the environment, the conventions, commits and pull requests, and the sign-off of your contributions (DCO, no assignment of copyright).
- [GOVERNANCE.md](GOVERNANCE.md) ([en français](GOVERNANCE.fr.md)): who decides what, and the principles that are not open to a vote.
- [SECURITY.md](SECURITY.md): how to report a vulnerability in private, at `contact@lucium.app`. Never in a public issue.
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md): the rules of conduct, and where to report a problem.
- [TRADEMARKS.md](TRADEMARKS.md) ([en français](TRADEMARKS.fr.md)): what the name and the logo are reserved for, and what a modified version has to change.
- [SUPPORT.md](SUPPORT.md): where to ask a question.

You do not need a GitHub account to report a bug or ask for a feature: the [community page of the site](https://lucium.app/en/community/) takes requests too.

## FAQ

### Why Electron, and not a fork of Chromium?

Because of who maintains Lucium: one person. A fork of Chromium has to be rebuilt and repaired at every release of the engine, which is the work of a team. On Electron, following Chromium is a version bump, and the same tests are run again against the new engine ([docs/mise-a-jour-chromium.md](docs/mise-a-jour-chromium.md), in French). The price is real: Electron offers only part of what a full browser engine does. Extension support is partial, and a few functions cannot be built at all (Cast, the camera and microphone indicator).

### Which extensions work, and what are the limits?

Lucium loads **Manifest V3** extensions, installed from the Chrome Web Store (a sheet lists what the extension asks for before anything is installed) or loaded unpacked (*Extensions › Add Extension…*). On top of what Electron provides, Lucium adds the side panel (`chrome.sidePanel`), `chrome.debugger`, `chrome.identity`, `chrome.downloads`, native messaging and extension shortcuts. An API exists only for an extension that declared its permission.

The limits, plainly:

- **A Manifest V3 extension does not block from its own code**, as the extension platform has it. The network rules of extensions (`declarativeNetRequest`: a content blocker, a header editor) and their `chrome.webRequest` listeners work: Lucium applies them itself, after its own protections. What a blocking listener answers (`webRequestBlocking`) is applied only for a Manifest V2 extension loaded from a folder, which a request waits for one second at most, and an extension's script run after a click with `activeTab` alone gets the page, `chrome.runtime`, `chrome.storage` and the messages with its worker, but not the other `chrome.*` APIs. Details in `docs/extensions-compatibilite.md` (in French).
- Manifest V2 extensions are refused when installed from the Chrome Web Store. A Manifest V2 folder can be loaded unpacked (Settings or the Extensions page), with a warning that its format is old and that some features may be missing.
- `chrome.storage.sync` keeps its data on your Mac: nothing is synchronized.
- An extension cannot replace the new tab page, nor capture the screen (`chrome.desktopCapture`) or the picture of a tab (`chrome.tabCapture.capture`).
- **An extension can capture the sound of a tab, never its picture** (`chrome.tabCapture.getMediaStreamId`, then `getUserMedia` with `chromeMediaSource: 'tab'` in a page of the extension, an offscreen document for example). It is off for every extension until you switch it on in the extension's details (Extensions page, « Can capture a tab's sound »), and the whole function can be switched off in Settings. It works only on an ordinary web page of the extension's profile that you handed to the extension by a click on its icon or its shortcut, for two tabs at most at the same time. While it runs, the tab is silent for you, a mark on its row and in the bar says which extension listens, and you can stop it from that mark or from the menu of the tab. Lucium sends nothing anywhere: a small hidden page of Lucium's reads the sound of the tab and hands it to the page of the extension through the application itself, and the stream stays in memory; what the extension does with the sound is up to it. Verified in code, unit tests and the engine check (`smoke-tabcapture.ts`, recorded in the Electron 45.5.0 baseline).
- **An offscreen document of an extension cannot ask for the microphone, the camera or the screen.** Electron 45 stops (a crash or a hang) on such a request made from an offscreen document, so Lucium refuses it with a message instead (« use a popup or an options page »). An extension that needs the microphone has to ask from a popup or an options page.
- No extension runs in a private window.

[docs/extensions-compatibilite.md](docs/extensions-compatibilite.md) (in French) goes through twenty well-known extensions; it is a forecast from the code, not a test of each one. An extension that does not work is worth an issue.

### Is there a version for Windows, Linux or Intel Macs?

For Windows and Linux, yes, as an [unsigned beta](#windows-and-linux-unsigned-beta). Lucium is written and measured on macOS with Apple silicon; Windows and Linux have been tried in virtual machines and by automatic tests, not on real hardware. For Intel Macs, there is an x64 beta on the test channel of lucium.app (not on the Releases page), never tried on an Intel Mac, so protected videos such as Netflix are not verified on it ([docs/plateformes.md](docs/plateformes.md), in French). No date is promised for anything more. What is missing: a trial on a real Intel Mac.

### How does Lucium update?

The official build for macOS checks its update address once a day and tells you when a version is out (on Windows and Linux only if you switch that check on, it is off by default); it installs it only when you click, and only if the new version is signed by the same developer ([Updates](#updates)). A build you made yourself never updates itself. Security fixes go into the next version: only what the stable and test channels offer is supported ([SECURITY.md](SECURITY.md)). The engine can lag behind Chromium's security fixes by several weeks (on macOS it follows castLabs): *Settings › Privacy and security › Security check* gives its date.

### Do Netflix and other protected videos play?

In the official build, yes for Netflix, which is checked before every version. The other services have not been checked. In a build made from the sources, no: see [Building from the sources](#building-from-the-sources).

### Can I synchronize my tabs between two Macs?

Yes, with no server and no account. In *Settings › Downloads and files › Synchronization*, “Synchronize my Macs through a folder” (off by default): each Mac writes an encrypted file into the folder you choose and reads the others. By hand too: *File › Import and Export › Export for Another Mac…* then *Merge from File…*. Both carry spaces, folders, favorites and pinned tabs, nothing else: no history, no passwords, no cookies or sessions, no library bookmarks, no Read later. The folder links four Macs at most. There is no complete copy of a profile: the encrypted export of your data, read with *File › Import and Export › Restore Data…* on the other Mac, does not contain history, cookies, passwords, the lock, user scripts, your filter lists or your pictures and backgrounds (the export sheet says so). On the new Mac, expect to sign in to sites again; passwords go through their own export from the vault.

## Known limitations

- **A first stable version.** Expect rough spots, and changes from one version to the next. The format of your data is versioned, but no compatibility between versions is promised.
- **The stable version is for macOS on Apple silicon only**, macOS 13 or later. Windows and Linux are an [unsigned beta](#windows-and-linux-unsigned-beta).
- **Extensions are partial**: their network rules apply; what a blocking listener answers (`webRequestBlocking`) does only for a Manifest V2 extension (see the [FAQ](#which-extensions-work-and-what-are-the-limits)).
- **Protected videos**: only Netflix has been checked. The module is the software one (Widevine L3), which services generally limit in definition: no definition has been measured, and no 4K or HDR should be expected.
- **A few things the web can do are missing or reduced**: notifications pushed while the page is closed (Web Push), Bluetooth, parts of client certificate support, the sound of a window or of a screen on macOS, autofill of addresses and payment cards. A messaging site in a sleeping tab no longer notifies: keep it awake (Settings › Tabs and windows). The list and the reasons are in [`docs/limites-web.md`](docs/limites-web.md) (in French).
- **Page annotation**: the page reads neither the strokes nor the text you put on it, with one exception. A page that was already listening to the keyboard before the annotation started still gets the keys: the text of an annotation typed on that page can be read by it. Type nothing confidential there ([docs/fonctions.md](docs/fonctions.md), "⌥⌘M et l'annotation de la page", in French).
- **Passkeys**, as of 27 December 2026: on a Mac, in the signed builds since 1.1.22, Lucium serves the passkeys created with Touch ID; creating one and signing in with it both worked on an installed 1.1.29 (`webauthn.io`, one Mac). Those keys stay on that Mac: they follow neither iCloud Keychain, nor an export, nor a restore, and Lucium does not list them. Keys already in iCloud Keychain are not offered. A security key (USB or NFC), a phone through a QR code, two accounts on one site, the private window by hand and Windows have not been tried; on Linux there is no built-in authenticator (seen with 1.1.16 in a virtual machine on 7 December 2026), and a security key or a phone has not been tried there. In a private window, a page can still, through a few remaining ways, create a Touch ID key that is lost when Lucium closes. Keep a password or another sign-in method on the accounts you open in Lucium ([`docs/cles-d-acces.md`](docs/cles-d-acces.md), in French).
- **Signing in at `accounts.google.com`** depends on that service accepting the browser: it was tried with one account only. If it refuses, open the page in another browser.
- **The technical documentation in `docs/` is in French.** This README, the contribution guide, the governance, the trademark policy and the media notice exist in both languages; the security policy, the code of conduct and the support page are in English. Translations are welcome ([docs/community/translations.md](docs/community/translations.md)).

## License, copyright and trademark

Copyright © 2026 ConsilioWeb and contributors.

Lucium is free software under the [GNU General Public License, version 3 or later](LICENSE) (GPL-3.0-or-later). Each contributor keeps the copyright of what they contribute: contributions come in under the same license, with a Developer Certificate of Origin sign-off and no assignment. [NOTICE](NOTICE) says who holds what; [docs/licences-tierces.md](docs/licences-tierces.md) (in French) lists the third-party components, their licenses and what each requires.

**Protected videos.** The official builds play protected videos with the Widevine module, a proprietary program that the engine downloads by itself from its publisher. An additional permission under section 7 of the GPL allows combining Lucium with that module and with the engine that loads it, and handing out the result: [ADDITIONAL-PERMISSION.txt](ADDITIONAL-PERMISSION.txt). It was written by the maintainer and awaits a lawyer's review.

**The iOS version and the App Store.** Lucium for iPhone and iPad is in preparation, native on WebKit (study and foundation: [docs/ios.md](docs/ios.md), in French); nothing of it is published yet. The terms of Apple's App Store and of TestFlight put restrictions on the people who download an application that the GPL does not allow, so a second additional permission under section 7 of the GPL lets the maintainer hand out that application through them, with the full source staying under the GPL: [ADDITIONAL-PERMISSION-APP-STORE.txt](ADDITIONAL-PERMISSION-APP-STORE.txt). It covers the code of the project only, not the filter lists of other authors that the application will embed and whose licenses it will show. It was written for the maintainer and awaits a lawyer's review.

**The name and the logo.** The license covers the code. The name "Lucium" and its logo are reserved for the official builds, the ones the maintainer builds and publishes on [lucium.app](https://lucium.app). The drawing of the logo and the icons made from it (`scripts/logo/fan-logo.ts`, `build/icon.icns`, `build/icon.ico`, `resources/app-icons/`, the iOS icon) are under the GPL like the code; the reservation is about the name and the logo as marks. A modified version you hand out takes another name and another icon: [TRADEMARKS.md](TRADEMARKS.md).

**Media generated by AI.** The twenty-two background videos, their posters and the music of the presentation film were generated with Higgsfield. These media are not under the GPL nor under a Creative Commons license, and the project promises no right to reuse them: [NOTICE-MEDIA.md](NOTICE-MEDIA.md).

**Other names.** Lucium is an independent project: it is not affiliated with, endorsed by or sponsored by the maker of any other browser, nor by the authors of any product named here. macOS, Chromium, Electron and the other product and service names are trademarks or product names of their owners.

**Credits.** Lucium stands on the work of others: [Electron](https://www.electronjs.org) and [Chromium](https://www.chromium.org), [electron-chrome-extensions](https://github.com/samuelmaddock/electron-browser-shell) by Samuel Maddock, [`@ghostery/adblocker`](https://github.com/ghostery/adblocker) and the filter lists of [EasyList](https://easylist.to) and [uBlock Origin](https://github.com/uBlockOrigin/uAssets), [Readability](https://github.com/mozilla/readability), [React](https://react.dev), [Vite](https://vite.dev), [electron-vite](https://electron-vite.org), [electron-builder](https://www.electron.build) and [Vitest](https://vitest.dev).

---

A project of [ConsilioWeb](https://consilioweb.fr).
