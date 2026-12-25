// Settings › Apparence › Accessibilité: the system font imposed on every page, and the sites that keep their own (shared/page-font.ts).

import { useState } from 'react'
import type { Settings } from '@shared/model'
import { t } from '@shared/i18n'
import { cleanPageFontExceptions, PAGE_FONTS } from '@shared/page-font'
import { Row, type DrawsRows } from './settings-parts'
import { Select } from './ui/Select'

export function PageFontRows({ settings, update }: { settings: Settings; update: (patch: Partial<Settings>) => void }) {
  const [typed, setTyped] = useState('')
  const [refused, setRefused] = useState(false)
  const add = () => {
    const [host] = cleanPageFontExceptions([typed])
    setRefused(host === undefined)
    if (host === undefined) return
    setTyped('')
    update({ pageFontExceptions: cleanPageFontExceptions([...settings.pageFontExceptions, host]) })
  }
  return (
    <>
      <Row settingKey="pageFont" label={t('settings.police-des-pages')} hint={t('settings.police-des-pages-aide')}>
        <Select<string>
          className="pop"
          label={t('settings.police-des-pages')}
          options={[{ value: '', label: t('settings.police-des-sites') }, ...PAGE_FONTS.map((font) => ({ value: font.id, label: font.label }))]}
          value={settings.pageFont}
          onChange={(pageFont) => update({ pageFont })}
        />
      </Row>
      <Row settingKey="pageFontExceptions" label={t('settings.sites-qui-gardent-leur-police')} hint={refused ? t('settings.adresse-de-site-non-reconnue') : t('settings.sites-qui-gardent-leur-police-aide')}>
          <input
            type="text"
            className="field"
            aria-label={t('settings.sites-qui-gardent-leur-police')}
            aria-invalid={refused}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button type="button" className="button" onClick={add}>
            {t('settings.ajouter-le-site')}
          </button>
          {settings.pageFontExceptions.map((host) => (
            <button key={host} type="button" className="button" aria-label={t('settings.retirer-le-site', { host })} onClick={() => update({ pageFontExceptions: settings.pageFontExceptions.filter((entry) => entry !== host) })}>
              {host} ✕
            </button>
          ))}
      </Row>
    </>
  )
}
;(PageFontRows as DrawsRows).rows = ['pageFont', 'pageFontExceptions']
