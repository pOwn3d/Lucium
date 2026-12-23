// The button under the pointer while it is dragged (board PB01): lifted, then translucent where nothing takes it, marked « − Retirer » out of the bar.

import { createPortal } from 'react-dom'
import { t } from '@shared/i18n'
import type { ToolbarSlot } from '@shared/toolbar-layout'
import { Icon } from './ui/Icon'
import type { SlotDrag } from './use-slot-drag'
import { buttonName } from './toolbar-words'
import './toolbar-drag.css'

export const GLYPH: Partial<Record<ToolbarSlot, string>> = { reload: 'reload', purge: 'cache-clear', site: 'shield', extensions: 'puzzle', capture: 'capture', downloads: 'download', split: 'split', reader: 'reader', floating: 'mini-window', translate: 'translate', annotate: 'annotate', share: 'share' }

/** `maxY`: the page view covers what is drawn under the bar of the window, so the ghost of that bar stays inside it. */
export function ToolbarGhost({ drag, maxY }: { drag: SlotDrag | null; maxY?: number }) {
  if (!drag) return null
  const glyph = GLYPH[drag.slot]
  return createPortal(
    <div className={`lu tb-ghost ${drag.kind}`} style={{ left: drag.x, top: maxY === undefined ? drag.y : Math.min(drag.y, maxY) }} aria-hidden="true" title={buttonName(drag.slot)}>
      {glyph && <Icon name={glyph} />}
      {drag.kind === 'remove' && (
        <>
          <span className="tb-ghost-minus">−</span>
          <span className="tb-ghost-word">{t('toolbar-drag.remove')}</span>
        </>
      )}
    </div>,
    document.body
  )
}
