// The panel of « Traduire le texte de l'image » and « Traduire une zone… »: what was read, its translation, the two copies, « Traduit » / « Original »
// over the page. The main process holds the text (translate/image-text.ts) until this panel is left.

import { useCallback, useEffect, useState } from 'react'
import { t } from '@shared/i18n'
import { OTHER_LANGUAGES, languageName } from '@shared/translate-quick'
import { AUTO, type ImageTextView } from '@shared/translate-text'
import { api } from './api'
import { Sheet } from './templates/Sheet'
import { TranslateInstall } from './TranslateInstall'
import './translate.css'

export function TranslateImagePanel() {
  const [view, setView] = useState<ImageTextView | null>(null)
  const [from, setFrom] = useState<string>(AUTO)
  const [translated, setTranslated] = useState(true)
  const [busy, setBusy] = useState(true)
  const [note, setNote] = useState('')
  const close = (): void => api().closeOverlay()

  const ask = useCallback((request: Parameters<ReturnType<typeof api>['translateText']>[0]) => {
    setBusy(true)
    setNote('')
    void api()
      .translateText(request)
      .then((reply) => {
        setView(reply as ImageTextView | null)
        setTranslated(true)
      })
      .catch((error: unknown) => {
        console.warn('[translate] the text of the picture could not be had:', error)
        setNote(t('translate.unavailable'))
      })
      .finally(() => setBusy(false))
  }, [])
  useEffect(() => ask({ action: 'image' }), [ask])

  const copy = (text: string): void => {
    void api()
      .writeClipboardText(text)
      .then((ok) => setNote(ok ? t('json-panel.copie') : t('translate.unavailable')))
      .catch((error: unknown) => {
        console.warn('[translate] the text of the picture could not be copied:', error)
        setNote(t('translate.unavailable'))
      })
  }

  const translation = view?.translation
  const text = translation?.ok ? translation.text : ''
  // Through English both halves may be missing: the installation is asked for the whole pair.
  const pairs = translation && !translation.ok ? translation.missing : undefined
  const missing = pairs?.length ? ([pairs[0]![0], pairs.at(-1)![1]] as const) : undefined
  const to = view?.target ?? ''
  const again = (nextFrom: string, nextTo: string): void => ask({ action: 'image-translate', from: nextFrom, to: nextTo })

  if (view?.state === 'empty' || view?.state === 'failed') {
    return (
      <Sheet
        title={view.state === 'empty' ? t('translate.image-empty-title') : t('translate.image-title')}
        onCancel={close}
        cancelLabel={t('translate.text-close')}
        primary={{ label: t('translate.image-another') }}
        onSubmit={() => void api().translateText({ action: 'another-zone' })}
      >
        <p>{view.state === 'empty' ? t('translate.image-empty-body') : view.message}</p>
      </Sheet>
    )
  }
  return (
    <Sheet title={t('translate.image-title')} icon="translate" onCancel={close} cancelLabel={null} primary={{ label: t('translate.text-close') }} onSubmit={close}>
      {view === null || view.state === 'reading' ? (
        <p role="status">{busy ? t('translate.image-reading') : note || t('translate.unavailable')}</p>
      ) : (
        <div className="tt-image">
          <div className="tt-pair">
            <select className="tk-field" aria-label={t('translate.text-from')} value={from} onChange={(e) => (setFrom(e.target.value), again(e.target.value, to))}>
              <option value={AUTO}>{translation?.ok && from === AUTO ? t('translate.text-detected', { language: languageName(translation.from) }) : t('translate.text-detect')}</option>
              {OTHER_LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ))}
            </select>
            <span aria-hidden="true">→</span>
            <select className="tk-field" aria-label={t('translate.text-to')} value={to} onChange={(e) => again(from, e.target.value)}>
              {(OTHER_LANGUAGES.includes(to) ? OTHER_LANGUAGES : [to, ...OTHER_LANGUAGES]).map((code) => (
                <option key={code} value={code}>
                  {languageName(code)}
                </option>
              ))}
            </select>
          </div>
          <h3>{t('translate.image-recognized')}</h3>
          <p className="tt-read">{view.recognized}</p>
          <h3>{t('translate.text-result')}</h3>
          {missing ? <TranslateInstall from={missing[0]} to={missing[1]} onInstalled={() => again(from, to)} onClose={close} /> : <p className="tt-read">{busy ? t('translate.text-working') : translation?.ok ? text : (translation?.message ?? '')}</p>}
          <div className="tt-actions">
            <button type="button" className="tk-btn" disabled={!text} onClick={() => copy(text)}>
              {t('translate.image-copy-translation')}
            </button>
            <button type="button" className="tk-btn" onClick={() => copy(view.recognized)}>
              {t('translate.image-copy-original')}
            </button>
          </div>
          {view.overlaid && (
            <div className="tt-actions" role="group" aria-label={t('translate.image-title')}>
              {[true, false].map((shown) => (
                <button
                  key={String(shown)}
                  type="button"
                  className="tk-btn"
                  aria-pressed={translated === shown}
                  onClick={() => {
                    setTranslated(shown)
                    void api().translateText({ action: 'image-show', translated: shown })
                  }}
                >
                  {shown ? t('translate.image-translated') : t('translate.image-original')}
                </button>
              ))}
            </div>
          )}
          <p className="tt-problem" role="status">
            {note}
          </p>
          <p className="tt-count">{t('translate.image-footer')}</p>
        </div>
      )}
    </Sheet>
  )
}
