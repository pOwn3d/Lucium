// « Aperçu mobile »: beside the phone, what the card is and the way out. The page is a native view drawn over the interface, so the note
// must be told how wide the phone really is (styles.css `.phone-note`): anything under the phone would be hidden and out of reach.

import type { CSSProperties } from 'react'
import { t } from '@shared/i18n'
import { PHONE_PREVIEW, phoneRoomWidth } from '@shared/phone-preview'
import { uiFactor } from '@shared/ui-scale'

export function PhoneNote({ zoom, uiScale, onLeave }: { zoom: number; uiScale: number; onLeave: () => void }) {
  return (
    <div className="phone-note" style={{ '--phone-width': `${phoneRoomWidth(zoom, uiFactor(uiScale))}px` } as CSSProperties}>
      <p>{t('app.apercu-mobile-taille', { ...PHONE_PREVIEW })}</p>
      <p>{t('app.apercu-mobile-le-site-voit', { width: PHONE_PREVIEW.width })}</p>
      <button type="button" onClick={onLeave}>
        {t('app.quitter-l-apercu-mobile')}
      </button>
    </div>
  )
}
