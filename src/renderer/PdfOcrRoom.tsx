// A scanned PDF (shared/pdf-ocr.ts): the banner that proposes to read it and says how far the reading is, then the panel of the recognized text.
// The viewer of the engine is not touched: the page is laid out in the room that is left. In a pane of a split view all of it stays inside the pane;
// under 560 px the banner wraps and the text takes the place of the PDF, behind a switch.

import { useEffect, useLayoutEffect, useRef, useState, type UIEvent } from 'react'
import { getLanguage, t, tp } from '@shared/i18n'
import { isPdfOcrNarrow, PDF_OCR_GAP, PDF_OCR_LANGUAGES, PDF_OCR_LIMITS, PDF_OCR_SWITCH_HEIGHT, type PdfOcrAction, type PdfOcrState, type PdfOcrText } from '@shared/pdf-ocr'
import { api } from './api'
import './pdf-ocr.css'
import { Button, IconButton, Segmented } from './ui/controls'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'

const languageName = (code: string): string => new Intl.DisplayNames([getLanguage()], { type: 'language' }).of(code) ?? code

const IMPOSSIBLE: Partial<Record<string, Parameters<typeof t>[0]>> = {
  locked: 'pdf-ocr.protege',
  'too-large': 'pdf-ocr.trop-grand',
  'no-engine': 'pdf-ocr.moteur-absent',
  'no-windows-ocr': 'pdf-ocr.moteur-windows-absent',
  'not-kept': 'pdf-ocr.non-garde',
  'has-text': 'pdf-ocr.deja-texte'
}

export interface PdfOcrBannerProps {
  state: PdfOcrState
  run: (action: PdfOcrAction, argument?: string) => void
  /** A pane under 560 px: the banner wraps, and once read it holds the switch. */
  narrow?: boolean
  /** Pages whose text may be wrong, said here: no sheet covers the other panes. */
  unclear?: number[]
  showPage?: (page: number) => void
}

export function PdfOcrBanner({ state, run, narrow = false, unclear = [], showPage }: PdfOcrBannerProps) {
  const { step, pages, page } = state
  const banner = `pdf-ocr-banner lu${narrow ? ' narrow' : ''}`
  const more = <IconButton icon="more" label={t('toolbar.autres-actions')} onClick={() => (narrow ? run('menu', 'narrow') : run('menu'))} />
  const close = <IconButton icon="close" label={t('pdf-ocr.fermer')} onClick={() => run('dismiss')} />
  if (step === 'done') {
    if (!narrow && unclear.length === 0) return null
    return (
      <div className={`${banner} done`}>
        {narrow && (
          <div className="pdf-ocr-switch">
            <Icon name="ocr" />
            <Segmented
              label={t('pdf-ocr.vue')}
              options={[
                { value: 'pdf', label: t('pdf-ocr.vue-pdf') },
                { value: 'text', label: t('pdf-ocr.texte-reconnu') }
              ]}
              value={state.view ?? 'text'}
              onChange={(view) => run('view', view)}
            />
            {/* Only the save of a copy is left for this menu. */}
            {!state.noCopy && more}
            {close}
          </div>
        )}
        {unclear.length > 0 && (
          <div className="pdf-ocr-unclear" role="alert">
            {unclear.map((number) => (
              <p key={number}>
                {t('pdf-ocr.peu-lisible', { page: number })}{' '}
                <Button variant="text" onClick={() => showPage?.(number)}>
                  {t('pdf-ocr.voir-la-page', { page: number })}
                </Button>
              </p>
            ))}
          </div>
        )}
      </div>
    )
  }
  const impossible = IMPOSSIBLE[state.reason ?? ''] ?? 'pdf-ocr.abime'
  const title =
    step === 'impossible'
      ? t(impossible)
      : step === 'reading'
        ? t('pdf-ocr.reconnaissance')
        : step === 'confirm'
          ? t('pdf-ocr.long', { pages, minutes: Math.ceil((pages * PDF_OCR_LIMITS.secondsPerPage) / 60) })
          : step === 'failed'
            ? t(state.reason === 'empty' ? 'pdf-ocr.aucun-texte' : state.reason === 'no-language' ? 'pdf-ocr.sans-langue' : state.reason === 'no-language-data' ? 'browser.image-tesseract-sans-langue' : 'pdf-ocr.echec')
            : t(pages ? 'pdf-ocr.c-est-une-image' : 'pdf-ocr.site-titre')
  const stoppable = step === 'reading' || step === 'confirm'
  return (
    <div className={banner} role="status">
      <Icon name="ocr" />
      <p className="pdf-ocr-title">{title}</p>
      {step === 'offer' && !pages && <p className="pdf-ocr-detail">{t('pdf-ocr.site')}</p>}
      {step === 'reading' && pages > 0 && (
        <div className="pdf-ocr-detail">
          <progress max={pages} value={page ?? 1} aria-label={title} />
          <p>{t('pdf-ocr.avancement', { page: page ?? 1, pages })}</p>
        </div>
      )}
      <div className="pdf-ocr-actions">
        {stoppable ? (
          <Button onClick={() => run('stop')}>{t(step === 'reading' ? 'pdf-ocr.arreter' : 'confirm-box.annuler')}</Button>
        ) : (
          <>
            {step !== 'impossible' && more}
            {close}
          </>
        )}
      </div>
      {step !== 'reading' && step !== 'impossible' && (
        <div className="pdf-ocr-go">
          <Button variant="primary" onClick={() => run('start')}>
            {t('pdf-ocr.reconnaitre')}
          </Button>
        </div>
      )}
    </div>
  )
}

export interface PdfOcrPanelProps {
  tabId: string
  pages: number
  text: PdfOcrText
  noCopy?: boolean
  /** The whole of a narrow pane: every page one under the other, and « Copier la page » follows the one on screen. */
  narrow?: boolean
  split?: boolean
  /** The page to open on. */
  start?: number
  /** Where the panel starts, under the banner. */
  top?: number
}

/** Scrolls to the page a panel opens on. Of one identity: React calls it when the section comes, not at each render (which would undo a scroll). */
const openOn = (section: HTMLElement | null): void => {
  if (section?.parentElement) section.parentElement.scrollTop = section.offsetTop
}

export function PdfOcrPanel({ tabId, pages, text, noCopy, narrow, split, start = 1, top = 0 }: PdfOcrPanelProps) {
  const [page, setPage] = useState(start)
  const run = (action: PdfOcrAction, argument?: number | string) => api().pdfOcrAction(tabId, action, argument)
  const follow = (event: UIEvent<HTMLDivElement>): void => {
    const box = event.currentTarget
    const above = [...box.children].filter((section) => (section as HTMLElement).offsetTop <= box.scrollTop + 8)
    setPage(Math.max(1, above.length))
  }
  return (
    <aside className={`pdf-ocr-panel lu${narrow ? ' narrow' : split ? ' split' : ''}`} style={{ top }} aria-label={t('pdf-ocr.texte-reconnu')}>
      {!narrow && (
        <header>
          <h2>{t('pdf-ocr.texte-reconnu')}</h2>
          <Button variant="text" onClick={() => run('dismiss')}>
            {t('pdf-ocr.fermer')}
          </Button>
        </header>
      )}
      <p className="pdf-ocr-muted">
        {tp('pdf-ocr.pages', pages)}
        {text.language ? ` · ${languageName(text.language)}` : ''}
      </p>
      {/* Choosing a language reads the document again with it first. */}
      <Select
        id={`pdf-ocr-language${split ? `-${tabId}` : ''}`}
        labelledBy={`pdf-ocr-language-label-${tabId}`}
        value=""
        onChange={(language) => run('start', language)}
        options={PDF_OCR_LANGUAGES.map((code) => ({ value: code, label: languageName(code) }))}
      />
      <span id={`pdf-ocr-language-label-${tabId}`} className="pdf-ocr-muted">
        {t('pdf-ocr.relire-en')}
      </span>
      {narrow ? (
        <div className="pdf-ocr-pages" onScroll={follow}>
          {text.pages.map((read, index) => (
            <section key={index} ref={index > 0 && index + 1 === start ? openOn : undefined}>
              <h3>{t('pdf-ocr.page', { page: index + 1 })}</h3>
              <pre tabIndex={0}>{read}</pre>
            </section>
          ))}
        </div>
      ) : (
        <>
          {pages > 1 && (
            <Select id={`pdf-ocr-page${split ? `-${tabId}` : ''}`} labelledBy={`pdf-ocr-page-label-${tabId}`} value={String(page)} onChange={(chosen) => setPage(Number(chosen))} options={text.pages.map((_, index) => ({ value: String(index + 1), label: t('pdf-ocr.page', { page: index + 1 }) }))} />
          )}
          <span id={`pdf-ocr-page-label-${tabId}`} hidden>
            {t('pdf-ocr.page', { page })}
          </span>
          <pre tabIndex={0}>{text.pages[page - 1]}</pre>
        </>
      )}
      <Button variant="primary" onClick={() => run('copy-all')}>
        {t('pdf-ocr.copier-tout')}
      </Button>
      <Button onClick={() => run('copy-page', page)}>{t('pdf-ocr.copier-la-page', { page })}</Button>
      {noCopy ? (
        <p className="pdf-ocr-muted">{t('pdf-ocr.copie-absente')}</p>
      ) : (
        !narrow && (
          <>
            <Button onClick={() => run('save')}>{t('pdf-ocr.enregistrer')}</Button>
            <p className="pdf-ocr-muted">{t('pdf-ocr.enregistrer-aide')}</p>
          </>
        )
      )}
      <p className="pdf-ocr-muted">{t('pdf-ocr.relisez')}</p>
    </aside>
  )
}

/** `width`: the pane's in CSS pixels, in a split view; a tab on its own measures the stage. */
export function PdfOcrRoom({ tabId, state, width, split }: { tabId: string; state: PdfOcrState; width?: number; split?: boolean }) {
  const [text, setText] = useState<PdfOcrText | null>(null)
  const [own, setOwn] = useState(0)
  const [asked, setAsked] = useState({ page: 1, times: 0 })
  const root = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  const done = state.step === 'done'
  useEffect(() => {
    let current = true
    setText(null)
    setAsked({ page: 1, times: 0 })
    if (done)
      void api()
        .pdfOcrText(tabId)
        .then((read) => current && setText(read))
        .catch((error: unknown) => console.error('[pdf-ocr] the recognized text did not come:', error))
    return () => {
      current = false
    }
  }, [tabId, done])
  useEffect(() => {
    const box = root.current
    if (width !== undefined || !box) return
    const measure = () => setOwn(box.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [width])
  const room = width ?? own
  const narrow = room > 0 && isPdfOcrNarrow(room)
  // The page is a native view over the interface: the shell leaves it the room under the banner, at the height measured here (a text that wraps
  // is never cut). Once read, not before the text says whether a page is to be warned of.
  useLayoutEffect(() => {
    const height = top.current?.offsetHeight ?? 0
    if (room > 0 && (!done || text) && height !== state.height) api().pdfOcrAction(tabId, 'room', height)
  })
  const run = (action: PdfOcrAction, argument?: string) => (argument === undefined ? api().pdfOcrAction(tabId, action) : api().pdfOcrAction(tabId, action, argument))
  const showPage = (page: number): void => {
    setAsked({ page, times: asked.times + 1 })
    if (narrow && state.view === 'pdf') run('view', 'text')
  }
  const under = state.height ?? (narrow ? PDF_OCR_SWITCH_HEIGHT : 0)
  return (
    <div ref={root} className="pdf-ocr-room">
      <div ref={top} className="pdf-ocr-top">
        <PdfOcrBanner state={state} run={run} narrow={narrow} unclear={done ? text?.unclear ?? [] : []} showPage={showPage} />
      </div>
      {done && text && !(narrow && state.view === 'pdf') && (
        <PdfOcrPanel key={asked.times} tabId={tabId} pages={state.pages} text={text} noCopy={state.noCopy} narrow={narrow} split={split} start={asked.page} top={under ? under + PDF_OCR_GAP : 0} />
      )}
    </div>
  )
}
