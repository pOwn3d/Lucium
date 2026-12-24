// The bubble of « Traduire la sélection » (the page's menu): under way, the translated text, or why there is none. The main process fills it
// (shell/browser-translate.ts `translateSelection`); it asks for nothing and writes nothing.

import { useId, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import { languageName } from '@shared/translate-quick'
import type { PlusAnchor } from '@shared/plus-menu'
import { api } from './api'
import { AnchoredBubble } from './templates/AnchoredBubble'
import { useFocusScope } from './templates/useFocusScope'
import './templates/primitives.css'
import './translate.css'

export function TranslateSelection({ anchor, text, error, from, to }: { anchor: PlusAnchor; text?: string; error?: string; from?: string; to?: string }) {
  const root = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useFocusScope(root, { trap: true })
  const [copied, setCopied] = useState<'idle' | 'done' | 'failed'>('idle')
  const [pageFailed, setPageFailed] = useState(false)
  const copy = (): void => {
    void api()
      .writeClipboardText(text ?? '')
      .then((ok) => setCopied(ok ? 'done' : 'failed'))
      .catch((error: unknown) => {
        console.warn('[translate] the translated selection could not be copied:', error)
        setCopied('failed')
      })
  }
  const translatePage = (): void => {
    void api()
      .translate({ action: 'quick' })
      .then((view) => (view === null || view.state === 'error' ? setPageFailed(true) : api().closeOverlay()))
      .catch((error: unknown) => {
        console.warn('[translate] the page could not be translated from the selection:', error)
        setPageFailed(true)
      })
  }
  const retry = (): void => {
    void api()
      .translate({ action: 'selection-again' })
      .catch((error: unknown) => {
        console.warn('[translate] the selection could not be tried again:', error)
        setPageFailed(true)
      })
  }
  return (
    <AnchoredBubble anchor={anchor} side="bottom" align="start">
      <div ref={root} className="tk-panel translate-pop" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-autofocus>
        <header className="tp-head">
          <h2 id={titleId}>{t('translate.selection-title')}</h2>
        </header>
        {from !== undefined && to !== undefined && (
          <div className="tp-pair">
            <span className="tp-lang">{languageName(from)}</span>
            <span aria-hidden="true">→</span>
            <span className="tp-lang">{languageName(to)}</span>
          </div>
        )}
        {text !== undefined ? <p className="tp-selection">{text}</p> : <p className="tp-problem" role="status">{error ?? t('translate.selection-working')}</p>}
        {text !== undefined && (
          <div className="tp-actions">
            <button type="button" className="tk-btn" onClick={copy}>
              {copied === 'done' ? t('json-panel.copie') : t('cmd.copier')}
            </button>
            <button type="button" className="tk-btn" onClick={translatePage}>
              {t('translate.selection-page')}
            </button>
          </div>
        )}
        {text === undefined && error !== undefined && (
          <div className="tp-actions">
            <button type="button" className="tk-btn" onClick={retry}>
              {t('templates.reessayer')}
            </button>
          </div>
        )}
        <p className="tp-problem" role="status">
          {copied === 'failed' || pageFailed ? t('translate.unavailable') : ''}
        </p>
      </div>
    </AnchoredBubble>
  )
}
