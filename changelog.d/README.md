# Release notes, one file per change

A pull request that a user would notice adds **two files with the same name**, one per language, and does not edit `CHANGELOG.md` or `CHANGELOG.fr.md`:

- `changelog.d/en/<name>.md`
- `changelog.d/fr/<name>.md`

`<name>` is yours alone (the branch or the subject, in lower case with dashes: `import-browser-names`), so two pull requests never write to the same file.

A file holds one or more headings, each followed by its lines. A line starts with `- `, holds a bold title then a colon, and stays on one line:

```markdown
### Fixed

- **Browser names in the import**: the sheet now shows each browser by its own name.
```

```markdown
### Corrections

- **Noms des navigateurs à l’import** : la feuille montre chaque navigateur sous son propre nom.
```

Headings, English / French: `Added` / `Ajouts`, `Changed` / `Changements`, `Deprecated` / `Dépréciations`, `Removed` / `Suppressions`, `Fixed` / `Corrections`, `Security` / `Sécurité`, `Known limitations` / `Limites connues`. Both files hold the same headings, with the same number of lines under each.

At release time `node scripts/changelog-assemble.mjs` adds the lines to both changelogs and removes the files ([release process](../docs/community/release-process.md#steps-for-a-release), step 3). `pnpm test` checks the files, and refuses any other file in this folder (it would never be read). A publication refuses a version whose commit still holds one of these files.
