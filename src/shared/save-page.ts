// « Enregistrer la page sous… »: the formats the box offers. The format is the one the chosen name asks for, so the box and the file always agree.

import { t } from './i18n'

export type SavePageFormat = 'HTMLComplete' | 'MHTML'

export const savePageFormat = (path: string): SavePageFormat => (/\.mht(ml)?$/i.test(path) ? 'MHTML' : 'HTMLComplete')

/** The first one is the box's default: the complete HTML page, as before. */
export const savePageFilters = (): Array<{ name: string; extensions: string[] }> => [
  { name: t('app.page-web-complete'), extensions: ['html', 'htm'] },
  { name: t('app.page-web-mhtml'), extensions: ['mhtml', 'mht'] }
]
