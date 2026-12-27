// Mon Lucium › Interface: the accent colour, six round swatches with their names (shared/accent.ts).

import type { CSSProperties } from 'react'
import { ACCENT_COLORS, ACCENT_IDS, accentName } from '@shared/accent'
import { t } from '@shared/i18n'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { radioGroupKeys } from './radio-keys'
import { Row, type DrawsRows } from './settings-parts'
import { SizedIcon } from './ui/SizedIcon'
import './look-settings.css'

export function AccentRow({ snapshot, update }: { snapshot: UiSnapshot; update: (patch: Partial<Settings>) => void }) {
  const chosen = snapshot.state.settings.accentColor
  return (
    <Row settingKey="accentColor" label={t('accent.title')} hint={t('accent.hint')}>
      <div className="accent-swatches" role="radiogroup" aria-label={t('accent.title')} onKeyDown={radioGroupKeys}>
        {ACCENT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === chosen}
            tabIndex={id === chosen ? 0 : -1}
            aria-label={accentName(id)}
            style={{ '--swatch': `light-dark(${ACCENT_COLORS[id].light}, ${ACCENT_COLORS[id].dark})` } as CSSProperties}
            onClick={() => update({ accentColor: id })}
          >
            {/* The colour is named under it, and the chosen one ticked: neither is left to the hue alone. */}
            <span className="accent-dot" aria-hidden="true">
              {id === chosen && <SizedIcon name="check" size={12} />}
            </span>
            <span className="accent-name">{accentName(id)}</span>
          </button>
        ))}
      </div>
    </Row>
  )
}
;(AccentRow as DrawsRows).rows = ['accentColor']
