// The catalogue of the main process, read when its language is first asked for and not before: `t()` and the change of language stay synchronous
// (shared/i18n.ts, setLanguage). Each `require` is bundled as a module that runs at that moment, so the two other catalogues are never built.

import { setCatalogueReader, type Catalogue, type Language } from '@shared/i18n'

const READERS: Record<Language, () => Catalogue> = {
  fr: () => (require('@shared/i18n-fr') as typeof import('@shared/i18n-fr')).fr,
  en: () => (require('@shared/i18n-en') as typeof import('@shared/i18n-en')).en,
  es: () => (require('@shared/i18n-es') as typeof import('@shared/i18n-es')).es
}

setCatalogueReader((language) => READERS[language]())
