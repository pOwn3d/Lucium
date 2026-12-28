// "À propos de Lucium" in a small window of its own, in the theme: the version, which can be copied for a bug report, the engine
// under the browser, a card that says whether it is up to date with « Vérifier » (it contacts nothing but the update address), the links as a list, the
// copy of the versions for a bug report, and the licence and the company at the foot (the links of the About group).
// Nothing is sent anywhere, no account: a link is a word the main process turns into a tab (or the folder of the licences).

import { useEffect, useState } from 'react'
import { ABOUT_COMPANY, ABOUT_NAME, ABOUT_ROWS, ABOUT_YEAR, aboutCheckedLine, aboutCheckNote, aboutEngineLabel, aboutFootnote, aboutReport, aboutStatusTitle, aboutVersion, aboutVersionLine, type AboutEngine, type AboutTarget, type AboutUpdateState } from '@shared/about'
import { t } from '@shared/i18n'
import { api } from './api'
// The logo, in its default version (the icon of the application): Vite gives the file of resources/app-icons its address.
import ICON_PICTURE from '../../resources/app-icons/clair.png'
import './about.css'
import { SizedIcon } from './ui/SizedIcon'

const NO_ENGINE: AboutEngine = { chromium: '', electron: '', platform: '' }
const COPIED_MS = 2000

/** The list of the window, in the order of its drawing; the company is the line at the foot. */
const LINKS: ReadonlyArray<{ target: AboutTarget; icon: string }> = [
  { target: 'news', icon: 'star' },
  { target: 'issues', icon: 'bug' },
  { target: 'source', icon: 'code' },
  { target: 'licenses', icon: 'document' }
]
const rowOf = (target: AboutTarget) => ABOUT_ROWS.find((row) => row.target === target)!
const nameOf = (target: AboutTarget) => `${rowOf(target).label} (${rowOf(target).detail})`

export function AboutWindow() {
  // null while the main process answers; '' when it gave no version (the label then says "Version inconnue").
  const [version, setVersion] = useState<string | null>(null)
  const [engine, setEngine] = useState<AboutEngine | null>(null)
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle')
  const [checking, setChecking] = useState(false)
  const [update, setUpdate] = useState<AboutUpdateState>(null)
  // Read at the opening and after each look (`checking` back to false): a look or a download may have changed it.
  useEffect(() => {
    if (checking) return
    let live = true
    api()
      .aboutUpdateState()
      .then((value) => live && setUpdate(value))
      .catch((error: unknown) => {
        console.warn('[about] the state of the updates could not be read:', error)
        if (live) setUpdate(null)
      })
    return () => {
      live = false
    }
  }, [checking])

  useEffect(() => {
    let live = true
    api()
      .aboutVersion()
      .then((value) => live && setVersion(value))
      .catch((error: unknown) => {
        console.warn('[about] the version could not be read:', error)
        if (live) setVersion('')
      })
    api()
      .aboutEngine()
      .then((value) => live && setEngine(value))
      .catch((error: unknown) => {
        console.warn('[about] the engine could not be read:', error)
        if (live) setEngine(NO_ENGINE)
      })
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    if (copy === 'idle') return
    const timer = setTimeout(() => setCopy('idle'), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copy])

  const ready = version !== null && engine !== null
  const copyReport = () => {
    if (!ready) return
    api()
      .writeClipboardText(aboutReport(version, engine))
      .then((ok) => setCopy(ok ? 'done' : 'failed'))
      .catch((error: unknown) => {
        console.warn('[about] the version could not be copied:', error)
        setCopy('failed')
      })
  }
  const check = () => {
    setChecking(true)
    // The answer is a box of the system on this window (up to date, a newer version, no feed, a failure): the button only waits for it.
    api()
      .aboutCheckUpdates()
      .catch((error: unknown) => console.warn('[about] the update check failed:', error))
      .finally(() => setChecking(false))
  }

  return (
    <main className="about-window" aria-label={t('menu.a-propos-d-lucium')}>
      <div className="about-body">
        <div className="about-icon" aria-hidden="true">
          <img src={ICON_PICTURE} alt="" width={80} height={80} draggable={false} />
        </div>
        <h1>{ABOUT_NAME}</h1>
        <div className="about-ver">{version === null ? ' ' : aboutVersionLine(version, engine)}</div>
        <div className="about-card about-update">
          <span className={`about-pill ${update?.kind ?? 'unknown'}`} aria-hidden="true">
            <SizedIcon name={update?.kind === 'current' ? 'check' : 'update'} size={14} />
          </span>
          <div className="about-card-text">
            <strong className="about-state">{aboutStatusTitle(update)}</strong>
            <span>{aboutCheckedLine(update, Date.now())}</span>
          </div>
          {update?.kind === 'ready' ? (
            <button type="button" className="about-btn primary about-restart" onClick={() => api().aboutRestartUpdate()}>
              {t('about.redemarrer')}
            </button>
          ) : (
            <button type="button" className="about-btn about-check" aria-label={t('about-window.rechercher-les-mises-a-jour')} aria-busy={checking} disabled={checking} onClick={check}>
              {checking ? t('about-window.recherche') : t('about.verifier')}
            </button>
          )}
        </div>
        {/* A copy that does not look for itself (the Microsoft Store, a run from the sources) says how it is updated. */}
        {(engine?.updatesByStore || engine?.updatesByHand) && <p className="about-note">{aboutCheckNote(engine)}</p>}
        <div className="about-card about-links">
          {LINKS.map(({ target, icon }) => (
            <button key={target} type="button" className="about-link-row" aria-label={nameOf(target)} onClick={() => api().openAbout(target)}>
              <SizedIcon name={icon} size={14} />
              <span>{target === 'news' && aboutVersion(version) ? t('about.nouveautes-de-la-version', { version: aboutVersion(version) }) : rowOf(target).label}</span>
              {/* Every link but the licences, a folder of this computer, opens a site. */}
              <SizedIcon name={target === 'licenses' ? 'chevron-right' : 'external'} size={12} />
            </button>
          ))}
        </div>
        <button type="button" className="about-btn about-copy" disabled={!ready} onClick={copyReport}>
          <SizedIcon name="copy" size={12} />
          {copy === 'done' ? t('about-window.copie') : t('about.copier-les-informations')}
        </button>
        <div className="about-engine">{engine === null ? ' ' : aboutEngineLabel(engine)}</div>
        <p className="about-status" role="status">
          {copy === 'failed' ? t('about-window.copie-impossible') : ''}
        </p>
        <p className="about-note">{aboutFootnote()}</p>
      </div>
      <footer className="about-foot">
        <button type="button" className="about-company" aria-label={nameOf('site')} onClick={() => api().openAbout('site')}>
          {t('about.logiciel-libre')} · {t('about-window.droits', { year: ABOUT_YEAR, company: ABOUT_COMPANY })}
          <br />
          {t('about.sans-garantie')}
        </button>
      </footer>
    </main>
  )
}
