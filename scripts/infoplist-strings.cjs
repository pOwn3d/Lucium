// The sentences of Info.plist that macOS reads in the language of the Mac, from `<language>.lproj/InfoPlist.strings`: one source file per language
// in build/infoplist/. The text of Info.plist itself (electron-builder.yml, mac.extendInfo) is in French.
const { copyFileSync, existsSync, mkdirSync } = require('node:fs')
const { join } = require('node:path')

const INFOPLIST_SOURCE = join(__dirname, '..', 'build', 'infoplist')
// The same list as CFBundleLocalizations in electron-builder.yml.
const INFOPLIST_LANGUAGES = ['fr', 'en', 'es']

/** Copies each language's InfoPlist.strings into the resources of the application; throws before writing anything when a source is missing. */
function putInfoPlistStrings(resources, source = INFOPLIST_SOURCE) {
  const missing = INFOPLIST_LANGUAGES.map((language) => join(source, `${language}.strings`)).filter((file) => !existsSync(file))
  if (missing.length > 0) throw new Error(`after-pack: no InfoPlist.strings source: ${missing.join(', ')}`)
  for (const language of INFOPLIST_LANGUAGES) {
    mkdirSync(join(resources, `${language}.lproj`), { recursive: true })
    copyFileSync(join(source, `${language}.strings`), join(resources, `${language}.lproj`, 'InfoPlist.strings'))
  }
}

module.exports = { INFOPLIST_LANGUAGES, putInfoPlistStrings }
