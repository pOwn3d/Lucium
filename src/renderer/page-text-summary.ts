// « 4 812 pages, 96 Mo »: the size of the full-text index, in the language of the interface.

import { formatLocale, t, tp } from '@shared/i18n'

export function indexSummary({ pages, bytes }: { pages: number; bytes: number }): string {
  if (pages === 0) return t('page-text.index-vide')
  const megabytes = new Intl.NumberFormat(formatLocale('en-GB'), { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(bytes / 1_000_000)
  return `${tp('page-text.count-pages', pages)}, ${megabytes}`
}
