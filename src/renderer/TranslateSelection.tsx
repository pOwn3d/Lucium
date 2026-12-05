// The bubble of « Traduire la sélection » (the page's menu): under way, the translated text, or why there is none. The main process fills it
// (shell/browser-translate.ts `translateSelection`); it asks for nothing and writes nothing.

import { useId, useRef } from 'react'
import { t } from '@shared/i18n'
import type { PlusAnchor } from '@shared/plus-menu'
import { AnchoredBubble } from './templates/AnchoredBubble'
import { useFocusScope } from './templates/useFocusScope'
import './templates/primitives.css'
import './translate.css'

export function TranslateSelection({ anchor, text, error }: { anchor: PlusAnchor; text?: string; error?: string }) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusScope(root, { trap: true })
  return (
    <AnchoredBubble anchor={anchor} side="bottom" align="start">
      <div ref={root} className="tk-panel translate-pop" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-autofocus>
        <header className="tp-head">
          <h2 id={titleId}>{t('translate.selection-title')}</h2>
        </header>
        {text !== undefined ? <p className="tp-selection">{text}</p> : <p className="tp-problem" role="status">{error ?? t('translate.selection-working')}</p>}
      </div>
    </AnchoredBubble>
  )
}
