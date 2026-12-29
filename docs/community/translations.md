# Translations

## Where we are

**The interface can be shown in English and in Spanish; the mechanism is in place.** Texts are looked up by key in a catalogue (`src/shared/i18n.ts`): French (`i18n-fr.ts`) is the language of origin and holds the original texts, typed with ordinary spaces (the non-breaking spaces of French typography are put in when a text is read: `src/shared/french-typography.ts`), English (`i18n-en.ts`) and Spanish (`i18n-es.ts`) have exactly the same keys. The language follows macOS by default: French when the system is in French, Spanish when it is in Spanish, English otherwise (Settings › Start here › Language, "Automatic (system language)"; choosing Français, English or Español fixes it). A text with no translation is shown in French. A test fails when a catalogue has a key more or less than the French one, or different `{variables}`.

**Covered so far**: the three catalogues have the same keys, and the whole interface reads them: menus, sidebar, toolbar, command bar, panels and every pane of the Settings window (`src/main/settings-text-scan.ts` lists the panes still pending: none today). **Not translated**: what the user or a page wrote (names of Spaces, tabs and folders, the pages themselves), the technical documentation that Help › Lucium Documentation opens (it stays in French; Help › Get to Know Lucium › Getting Started opens the README in the language of the interface), and the error messages of the system or of the engine, quoted as they are inside a translated sentence.

## Spanish: review status

**Reviewed by agents, not yet by a native speaker** (the verifiers’ pass is recorded in the pull request). `i18n-es.ts` was written by an assistant in neutral Spanish with the familiar “tú”, using public sources for its terms (the DLE of the RAE, Fundéu, glossaries of computing terminology), and is meant to be read by two independent verifiers (also agents) before it is merged. No Spanish-speaking person has read it. Until one does, wording may sound stiff or literal, and a term may differ from what Spanish-speaking users expect. A native speaker who reads it, in whole or in part, is warmly welcome: open a pull request or a discussion, and say which keys you checked. The translation stays a draft until the first reviewer chosen by the maintainer has read it (step 6 below).

Decided after the agents’ review: “credencial” for an entry of the vault (a login), “inicio de sesión” for signing in, never “acceso” for either (“acceso” means a permission); “apartar / apartado” for setting a Space aside; “cifrar”, “vincular”, “frase de contraseña”, “equipo” and “video” are kept.

Choices that a reviewer can question: “pestaña” for tab, “espacio” for Space, “pestaña de hoy” for Today tab, “miniventana” for the mini window, “bóveda” for the vault, “Vistazo” for Glance, “Retoque” for Tweak, “Ajustes” for Settings. The menu of archived Today tabs is “Archivadas”, because “Archivo” is the File menu of macOS. The paths to the system’s settings follow the Spanish of Spain (“Ajustes del Sistema”); macOS in Latin America says “Configuración del Sistema”, so those paths do not match there yet. Dates and numbers follow `es-ES` (decimal comma); quotation marks are « … ». The notes of a version (“What’s new”, the update notice) and Help › Getting Started stay in English.

## Adding a language

The mechanism is a list. Nothing but the files and lists named here knows how many languages there are; the checks in `src/shared/i18n.test.ts` hold every language of that list to the same rules.

1. Copy `src/shared/i18n-en.ts` to `src/shared/i18n-<code>.ts` and translate the values. Keep the keys and the `{variables}`; a count is a pair `key.one` / `key.other`. Translate our texts; do not copy another browser's strings (see the [no-reuse rule](../../CONTRIBUTING.md#the-no-reuse-rule)).
2. In `src/shared/i18n.ts`, add the code to `LANGUAGES`, the catalogue to `CATALOGUES` and the language's own name to `LANGUAGE_NAMES`. `LANGUAGE_SETTINGS` is built from `LANGUAGES`. `languageOfLocale` reads the system's locale for "Automatic": it knows French and Spanish and sends every other locale to English, so a new language needs its line there too. `formatLocale` and `hasDecimalComma` choose the number and date format.
3. Run `pnpm test src/shared/i18n.test.ts`. For every language of `LANGUAGES` other than French it checks that:
   - the language has a catalogue, a name and a place in the settings list;
   - the keys are exactly those of `i18n-fr.ts` (a missing or extra key is named);
   - each text has the same `{variables}` as the French one, and none is blank;
   - no sentence of five words or more is left in French or in English (`copiedSentences`, a helper of the test, run against both files: the English file is the one you copy, so an untranslated copy is caught; a short text such as "Mode" or an address may be the same in two languages);
   - the two forms of a count, `key.one` and `key.other`, are both there.
4. Some places still name the languages one by one and are not driven by the list: the options of the language menu (`src/renderer/LanguageSettings.tsx`), the labels of the settings guide (`src/shared/settings-guide.ts`) and the few places that choose between a French and an English formatting (number format, quotation marks in `quoted`). Look for `'en'` and `'fr'` with `rg -n "=== 'en'|LANGUAGE_NAMES" src` and give the new language its own case.
5. French typography (the non-breaking spaces before `: ; ? !` and inside « »; `src/shared/french-typography.ts`) is put in only for French. A text of another language is shown as typed.
6. A second speaker of the language reviews the catalogue before it is offered to users. The first reviewer is chosen by the maintainer, not by the assistant or the contributor who wrote the translation.

Texts that are not in a catalogue yet are still French in the code: please open a discussion before converting a whole file, so that two people do not do the same one.

## Writing new text

New user-visible text goes in the catalogues from the start (`t('area.key')`, French first, then English), as whole sentences, with no sentence built from pieces whose order depends on grammar and no text in images.

## What you can already translate

- **Documentation**: English versions of the French documents in `docs/` are welcome (a pull request adding `docs/en/<name>.md`, or a discussion to agree on the layout first). Keep the technical terms and file names as they are.
- **The README** in other languages: `README.<language code>.md`, kept in step with `README.md`. Tell us in a discussion first, so that the translation has someone to keep it up to date.

## Glossary

The names of Lucium's own things, as the two catalogues spell them today. A translation picks one word per notion and keeps it everywhere; `i18n.test.ts` already enforces this for "Today tabs". Where a French word has two meanings, the catalogues use two English words (for example "Annuler" is "Undo" in a menu and "Cancel" in a box).

| French (`i18n-fr.ts`) | English (`i18n-en.ts`) | Notes |
|---|---|---|
| espace | Space | Capital S in English. A group of tabs with its own colors; the name the user gives it is never translated. |
| onglet | tab | |
| onglet épinglé | pinned tab | |
| onglet du jour | Today tab | One name only: never "tab of the day" or "tab of today". |
| archive | archive | Where a Today tab goes when it is not opened. |
| dossier | folder | "Dossier en direct" is "Live Folder". |
| favori | favorite | "Favoris vivants" is "Live favorites". |
| barre latérale | sidebar | |
| barre de commandes | command bar | |
| panneau | panel | A side panel of the window. |
| anneau | ring | The ring at the foot of the sidebar that shows the memory in use (a click opens the tabs that use the most). Not "gauge". |
| mettre en veille | Put to Sleep | The block is "Veille" / "Sleep". |
| libérer | free up | "Libérer maintenant" is "Free up now". |
| coffre | vault | The encrypted local store of passwords. The page is "Mots de passe" / "Passwords". |
| coup d'œil | Glance | A name of the feature: keep it as a name. |
| retouche | Tweak | A name of the feature (a site's style and code changes). The older "Boosts" is only named in the guide for people who come from another browser. |
| fenêtre privée | private window | |
| Lire plus tard | Read Later | |
| conteneur | container | |
| Réglages | Settings | The Settings window. |

Spanish column (`i18n-es.ts`): espacio, pestaña, pestaña fijada, pestaña de hoy, archivo, carpeta (“carpeta en vivo”), favorito (“favoritos vivos”), barra lateral, barra de comandos, panel, anillo, reposo (“Poner en reposo”), liberar, bóveda, Vistazo, Retoque, ventana privada, Leer más tarde, contenedor, Ajustes, miniventana.

### Tone

- **Address.** French says "vous" (never "tu"); English says "you". Neither addresses the user in menus and buttons: those are verbs and nouns.
- **Menus and buttons.** English follows the macOS conventions: Title Case for menu items and buttons ("Reset All Pinned Tabs in This Space"), and "…" at the end when the item opens a dialog ("New Folder…"). Sentences are written as sentences, with a final full stop.
- **Plain words.** Say what happens, with no jargon and no blame. A warning says what is lost and whether it can be undone ("This can’t be undone.").
- **Quotation marks and apostrophes.** French: « … » with non-breaking spaces and the curly apostrophe ’. English: “ … ” and ’. A language that has its own marks uses them (see `quoted` in `src/shared/i18n.ts`).
- **No literal copy.** The French is not a translation of the English, nor the reverse. Translate the meaning, in whole sentences.
- **Do not translate**: the product name Lucium, file names, shortcuts spelled the macOS way (⇧⌘T; the code puts in the words of other systems), and what the user or a page wrote.

New languages add a column to this table. Every cell is read in `src/shared/i18n-*.ts` first: do not add a word that no catalogue uses.

## Still to write

How translations are credited.
