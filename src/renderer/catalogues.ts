// The catalogues of the interface, one piece of the bundle each: a surface loads the one of the language it shows (shared/i18n.ts, loadLanguage).

import { setCatalogueLoader, type Language } from '@shared/i18n'

const LOADERS = {
  fr: async () => (await import('@shared/i18n-fr')).fr,
  en: async () => (await import('@shared/i18n-en')).en,
  es: async () => (await import('@shared/i18n-es')).es
} satisfies Record<Language, unknown>

setCatalogueLoader((language) => LOADERS[language]())
