// A scanned PDF (shared/pdf-ocr.ts): the banner that proposes to read it and says how far the reading is, then the panel of the recognized text.
// The viewer of the engine is not touched: the page is laid out in the room that is left.

import { useEffect, useState } from 'react'
import { getLanguage, t, tp } from '@shared/i18n'
import { PDF_OCR_LANGUAGES, PDF_OCR_LIMITS, type PdfOcrAction, type PdfOcrState, type PdfOcrText } from '@shared/pdf-ocr'
import { api } from './api'
import './pdf-ocr.css'
import { Button } from './ui/controls'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'

const languageName = (code: string): string => new Intl.DisplayNames([getLanguage()], { type: 'language' }).of(code) ?? code

export function PdfOcrBanner({ state, run }: { state: PdfOcrState; run: (action: PdfOcrAction) => void }) {
  const { step, pages, page } = state
  const impossible = state.reason === 'locked' ? 'pdf-ocr.protege' : state.reason === 'too-large' ? 'pdf-ocr.trop-grand' : 'pdf-ocr.abime'
  const message =
    step === 'impossible'
      ? t(impossible)
      : step === 'reading'
      ? `${t('pdf-ocr.reconnaissance')} ${t('pdf-ocr.avancement', { page: page ?? 1, pages })}`
      : step === 'confirm'
        ? t('pdf-ocr.long', { pages, minutes: Math.ceil((pages * PDF_OCR_LIMITS.secondsPerPage) / 60) })
        : step === 'failed'
          ? t(state.reason === 'empty' ? 'pdf-ocr.aucun-texte' : 'pdf-ocr.echec')
          : t('pdf-ocr.c-est-une-image')
  return (
    <div className="pdf-ocr-banner lu" role="status">
      <Icon name="ocr" />
      <p title={message}>{message}</p>
      {step === 'reading' || step === 'confirm' ? (
        <Button onClick={() => run('stop')}>{t(step === 'reading' ? 'pdf-ocr.arreter' : 'confirm-box.annuler')}</Button>
      ) : (
        <Button variant="text" onClick={() => run('dismiss')}>
          {t(step === 'impossible' ? 'pdf-ocr.fermer' : 'pdf-ocr.ne-plus-proposer')}
        </Button>
      )}
      {step !== 'reading' && step !== 'impossible' && (
        <Button variant="primary" onClick={() => run('start')}>
          {t('pdf-ocr.reconnaitre')}
        </Button>
      )}
    </div>
  )
}

export function PdfOcrPanel({ tabId, pages, text }: { tabId: string; pages: number; text: PdfOcrText }) {
  const [page, setPage] = useState(1)
  const [seen, setSeen] = useState(false)
  const run = (action: PdfOcrAction, argument?: number | string) => api().pdfOcrAction(tabId, action, argument)
  return (
    <aside className="pdf-ocr-panel lu" aria-label={t('pdf-ocr.texte-reconnu')}>
      <header>
        <h2>{t('pdf-ocr.texte-reconnu')}</h2>
        <Button variant="text" onClick={() => run('dismiss')}>
          {t('pdf-ocr.fermer')}
        </Button>
      </header>
      <p className="pdf-ocr-muted">
        {tp('pdf-ocr.pages', pages)}
        {text.language ? ` · ${languageName(text.language)}` : ''}
      </p>
      {/* Choosing a language reads the document again with it first. */}
      <Select
        id="pdf-ocr-language"
        labelledBy="pdf-ocr-language-label"
        value=""
        onChange={(language) => run('start', language)}
        options={PDF_OCR_LANGUAGES.map((code) => ({ value: code, label: languageName(code) }))}
      />
      <span id="pdf-ocr-language-label" className="pdf-ocr-muted">
        {t('pdf-ocr.relire-en')}
      </span>
      {pages > 1 && (
        <Select id="pdf-ocr-page" labelledBy="pdf-ocr-page-label" value={String(page)} onChange={(chosen) => setPage(Number(chosen))} options={text.pages.map((_, index) => ({ value: String(index + 1), label: t('pdf-ocr.page', { page: index + 1 }) }))} />
      )}
      <span id="pdf-ocr-page-label" hidden>
        {t('pdf-ocr.page', { page })}
      </span>
      <pre tabIndex={0}>{text.pages[page - 1]}</pre>
      {text.unclear.length > 0 && !seen && (
        <div className="pdf-ocr-unclear" role="alert">
          <h3>{t('pdf-ocr.peu-lisible-titre')}</h3>
          {text.unclear.map((number) => (
            <p key={number}>
              {t('pdf-ocr.peu-lisible', { page: number })}{' '}
              <Button variant="text" onClick={() => setPage(number)}>
                {t('pdf-ocr.voir-la-page', { page: number })}
              </Button>
            </p>
          ))}
          {text.unclear.length < pages && <p>{t('pdf-ocr.autres-pages')}</p>}
          <Button onClick={() => setSeen(true)}>{t('pdf-ocr.continuer')}</Button>
        </div>
      )}
      <Button variant="primary" onClick={() => run('copy-all')}>
        {t('pdf-ocr.copier-tout')}
      </Button>
      <Button onClick={() => run('copy-page', page)}>{t('pdf-ocr.copier-la-page', { page })}</Button>
      <Button onClick={() => run('save')}>{t('pdf-ocr.enregistrer')}</Button>
      <p className="pdf-ocr-muted">{t('pdf-ocr.enregistrer-aide')}</p>
      <p className="pdf-ocr-muted">{t('pdf-ocr.relisez')}</p>
    </aside>
  )
}

export function PdfOcrRoom({ tabId, state }: { tabId: string; state: PdfOcrState }) {
  const [text, setText] = useState<PdfOcrText | null>(null)
  const done = state.step === 'done'
  useEffect(() => {
    let current = true
    setText(null)
    if (done)
      void api()
        .pdfOcrText(tabId)
        .then((read) => current && setText(read))
        .catch((error: unknown) => console.error('[pdf-ocr] the recognized text did not come:', error))
    return () => {
      current = false
    }
  }, [tabId, done])
  if (!done) return <PdfOcrBanner state={state} run={(action) => api().pdfOcrAction(tabId, action)} />
  return text ? <PdfOcrPanel tabId={tabId} pages={state.pages} text={text} /> : null
}
