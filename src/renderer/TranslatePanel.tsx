// Page › Traduire cette page… : translate the text of the page on screen on this computer, put the original back, and manage the models (look up what
// would be downloaded, download it on a click, register files placed by hand). Every action is a request to the main process; this panel holds nothing but
// what it shows. The addresses and the size of a download are on screen before the button that downloads.
//
// The sheet of 300 px of the handoff (§ 13): « de » and « vers » as two menus, the language recognised, one sentence on where it is translated, « Annuler » and
// « Traduire ». When the system can have the pair once installed, a banner says so and « Ouvrir Réglages Système » becomes the main button; the language models
// are folded below. No engine is offered to choose.

import { useEffect, useState } from 'react'
import { t } from '@shared/i18n'
import { formatSize, packFolder, type InstalledPack, type TranslateRequest, type TranslateView } from '@shared/translate-local'
import { OTHER_LANGUAGES, languageName, languagePhrase, neverTranslated, translateSiteOf } from '@shared/translate-quick'
import { activeTab } from '@shared/sidebar'
import { api, useSnapshot } from './api'
import './translate.css'
import { categoryOfKey } from '@shared/settings-catalog'
import { settingsPath } from '@shared/settings-path'
import { quietFocus } from './templates/useFocusScope'
import { Button, Checkbox, IconButton } from './ui/controls'
import { Select } from './ui/Select'
import { Banner, Sheet } from './ui/surfaces'

export { languageName }

/** Languages offered for the page's language when the detector does not know it, besides the ones the models already cover. */
const COMMON = OTHER_LANGUAGES

/** What a pack's engine is, as the list of models says it: the glossary, the machine translation, or the machine translation whose engine is still to download. */
export function engineNote(pack: Pick<InstalledPack, 'engine'>, view: Pick<TranslateView, 'ready'>): string {
  if (pack.engine === 'glossary') return t('translate.engine-glossary')
  return view.ready.includes(pack.engine) ? t('translate.engine-bergamot') : t('translate.engine-bergamot-missing')
}

/**
 * What the panel says when the system could translate the pair once its language is installed: the one case the person can act on. A system that
 * cannot translate at all is not mentioned (another engine of this computer does the work, and the person has nothing to choose).
 */
export function systemNote(view: Pick<TranslateView, 'system'>): string | null {
  return view.system?.status === 'supported' ? t('translate.system-not-installed') : null
}

/**
 * The pair the panel shows: what the person chose, else the pair the main process proposes for the page (`proposedPair`: never one that goes nowhere), else
 * what was recognised and the language chosen in the settings.
 */
export function shownPair(view: Pick<TranslateView, 'page' | 'proposed' | 'target'> | null, chosenFrom: string, chosenTo: string): { source: string; target: string } {
  return { source: chosenFrom || view?.proposed?.from || view?.page?.detection.language || '', target: chosenTo || view?.proposed?.to || view?.target || '' }
}

/**
 * The sentence under the two languages when the pair needs one: the same language on both sides (the button cannot be pressed: say why), a page whose own
 * `lang` names another language than its text (say where the proposal comes from), a page already in the language chosen in the settings (say why the target
 * is another one). Null when the pair speaks for itself.
 */
export function pairNote(view: Pick<TranslateView, 'page' | 'proposed' | 'target'> | null, source: string, target: string): string | null {
  const detection = view?.page?.detection
  if (source !== '' && source === target) return t('translate.same-language', { language: languageName(source) })
  if (detection?.declared !== undefined && detection.language !== null) return t('translate.declared-hint', { declared: languageName(detection.declared), language: languageName(detection.language) })
  const proposed = view?.proposed
  if (proposed && proposed.to !== view.target && source === proposed.from && target === proposed.to) return t('translate.page-in-target', { language: languageName(proposed.from) })
  return null
}

/** The call to the main process, as every action of the panel makes it; a failure is shown and logged, never swallowed. */
export function useTranslate(): { view: TranslateView | null; busy: boolean; failed: boolean; ask: (request: TranslateRequest) => Promise<void> } {
  const [view, setView] = useState<TranslateView | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const ask = async (request: TranslateRequest): Promise<void> => {
    setBusy(true)
    try {
      const next = await api().translate(request)
      setFailed(next === null)
      if (next) setView(next)
    } catch (error) {
      console.warn('[translate] the request failed:', error)
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return { view, busy, failed, ask }
}

/**
 * The host of an address the panel names (where the index is read, where the files come from). The address comes from an index read on the network:
 * one that is no address is shown as it was given rather than thrown on, which would take the whole layer of panels down with this one.
 */
export function shownHost(address: string | null | undefined): string {
  if (address == null) return ''
  return URL.canParse(address) ? new URL(address).hostname : address
}

/** The sentence of a key around the value of its one variable, for a value drawn as an element of its own (a path in `<code>`): what comes before it, and after. */
function around(sentence: (mark: string) => string): [string, string] {
  const mark = '\u0000'
  const [before = '', after = ''] = sentence(mark).split(mark)
  return [before, after]
}

export function TranslatePanel() {
  // Drawing a snapshot sets the language of the texts below.
  const snapshot = useSnapshot()
  // The models are behind the settings button of the header; a download on offer shows them.
  const [models, setModels] = useState(false)
  const { view, busy, failed, ask } = useTranslate()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  // The model whose « Supprimer » was clicked once: it is removed at the second click only (tens of megabytes to download again).
  const [removing, setRemoving] = useState<string | null>(null)
  const [beforePath, afterPath] = around((path) => t('translate.folder-path', { path }))
  useEffect(() => {
    void ask({ action: 'refresh' })
    // Once, when the panel opens.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const detected = view?.page?.detection.language ?? ''
  const { source, target } = shownPair(view, from, to)
  const note = pairNote(view, source, target)
  const known = [...new Set([detected, source, ...(view?.packs.flatMap((pack) => [pack.from, pack.to]) ?? []), target, ...COMMON].filter(Boolean))]
  const translated = view?.state === 'translated'
  const route = view?.route
  const pair = route && !route.ok ? route.missing[0] : undefined
  const readOnly = view?.readOnly === true
  const hasGlossary = view?.packs.some((pack) => pack.engine === 'glossary') === true
  const needsBergamot = view?.packs.some((pack) => pack.engine === 'bergamot' && !view.ready.includes('bergamot')) === true
  // A banner only when nothing can translate the pair: another engine doing the work leaves the person nothing to do.
  const system = view && view.using.length === 0 ? systemNote(view) : null
  const tab = snapshot ? activeTab(snapshot.state) : undefined
  // Nothing of a private window or tab is written down: no list to add to.
  const writes = tab !== undefined && snapshot?.private !== true && tab.private !== true && !readOnly
  const host = writes ? translateSiteOf(tab.url) : null
  const never =
    host !== null && snapshot ? (
      <Checkbox label={t('translate.quick-never-site')} checked={neverTranslated(snapshot.state.settings.translateNeverSites, tab!.url)} onChange={(on) => void ask({ action: 'never-site', on })} />
    ) : undefined
  // The system has the pair to install: its settings pane is the way forward, and the button that opens it is the main one (§ 13).
  const openSettings = view?.using.length === 0 && view.system?.status === 'supported' && view.system.settingsLink
  const cannotRun = !source || !target || source === target || (busy && !translated)
  const run = () => {
    // The pair stays what it was when the button was pressed: the page's text is in the other language afterwards, and the proposal would follow it.
    setFrom(source)
    setTo(target)
    void ask({ action: 'run', from: source, to: target })
  }
  const ready = Boolean(view?.page)
  // The buttons come with the page, after the sheet gave the focus to « Annuler »: it goes to the main button, which destroys nothing.
  useEffect(() => {
    if (!ready) return undefined
    // The sheet that opened without a ring stays without one: this focus is the panel's too, not the person's.
    const quiet = document.querySelector<HTMLElement>('[data-quiet-focus]')
    document.querySelector<HTMLElement>('[data-sheet="translate"] [data-autofocus]')?.focus({ preventScroll: true })
    return quiet ? quietFocus(quiet) : undefined
  }, [ready])
  const translateButton = (
    <Button autoFocus={!openSettings} variant={openSettings ? 'secondary' : 'primary'} disabled={cannotRun} busy={busy && !translated} onClick={run}>
      {busy ? t('translate.working') : t('translate.translate')}
    </Button>
  )

  return (
    <Sheet
      width={340}
      name="translate"
      icon="translate"
      title={t('translate.title')}
      onCancel={() => api().closeOverlay()}
      tools={
        <>
          {view && <IconButton icon="settings" label={t('translate.autre-moteur')} expanded={models || view.offer !== null} onClick={() => setModels(!models)} />}
          <IconButton icon="close" label={t('translate.close')} onClick={() => api().closeOverlay()} />
        </>
      }
      footStart={
        view?.page && (translated || busy) ? (
          <Button variant="text" onClick={() => void ask({ action: 'restore' })}>
            {busy ? t('translate.stop') : t('translate.show-original')}
          </Button>
        ) : (
          never
        )
      }
      actions={
        <>
          {view?.page && translateButton}
          {view?.page && openSettings && (
            <Button autoFocus variant="primary" disabled={busy} onClick={() => void ask({ action: 'system-settings' })}>
              {t('translate.system-open-settings')}
            </Button>
          )}
        </>
      }
    >
      <div className="lu-sheet-form tr-body">
        {!view && !failed && <p className="lu-help">{t('translate.working')}</p>}
        {failed &&
          (snapshot?.state.settings.translateLocal === false ? (
            <Banner gravity="attention" actions={<Button onClick={() => api().openOverlay({ panel: 'settings', pane: categoryOfKey('translateLocal') ?? undefined })}>{t('translate.ouvrir-les-reglages')}</Button>}>
              {t('translate.desactivee')}
            </Banner>
          ) : (
            <Banner
              gravity="danger"
              actions={
                <Button disabled={busy} onClick={() => void ask({ action: 'refresh' })}>
                  {t('templates.reessayer')}
                </Button>
              }
            >
              {t('translate.unavailable')}
            </Banner>
          ))}
        {view && !view.page && <Banner gravity="attention">{t('translate.msg-not-web')}</Banner>}
        {view?.page && (
          <>
            <div className="tr-pair">
              <div className="tr-field">
                <label htmlFor="translate-from" id="translate-from-label">
                  {t('translate.de')}
                </label>
                {/* No language yet: the value is empty and no row is chosen, rather than a blank row in the list. */}
                <Select id="translate-from" labelledBy="translate-from-label" value={source} onChange={setFrom} disabled={busy} options={known.map((code) => ({ value: code, label: code === detected ? t('translate.reconnue', { language: languageName(code) }) : languageName(code) }))} />
              </div>
              <div className="tr-field">
                <label htmlFor="translate-to" id="translate-to-label">
                  {t('translate.vers')}
                </label>
                <Select id="translate-to" labelledBy="translate-to-label" value={target} onChange={setTo} disabled={busy} options={known.map((code) => ({ value: code, label: languageName(code) }))} />
              </div>
            </div>
            {!detected && <p className="lu-help">{t('translate.not-detected')}</p>}
            {note && <p className="lu-help">{note}</p>}
            {writes && source !== '' && (
              <Checkbox
                label={t('translate.quick-always', { language: languagePhrase(source, 'the') })}
                checked={snapshot!.state.settings.translateAlways.includes(source)}
                onChange={(on) => void ask({ action: 'always', language: source, on })}
              />
            )}
            {(translated || busy) && never}
            {/* Where the work is done, and by which engine. The system's translation keeps its own sentence: what Apple may count has to be said. */}
            <p className="lu-help">{view.using.includes('system') ? t('translate.system-usage-note', { settingsPath: settingsPath('translateSystem') }) : view.using.includes('bergamot') ? t('translate.statut-bergamot') : t('translate.image-footer')}</p>
            {system && <Banner gravity="attention">{system}</Banner>}
          </>
        )}
        <p className="lu-help tr-message" role="status">
          {view?.message}
        </p>

        {view && (
          <div className="tr-more" hidden={!models && view.offer === null}>
            <h3>{t('translate.models')}</h3>
            {view.system?.kind === 'macos' && <p className="lu-help">{t('translate.models-other-engine')}</p>}
            {view.packs.length === 0 && <p className="lu-help">{t('translate.none-installed')}</p>}
            <ul className="translate-packs">
              {view.packs.map((pack) => (
                <li key={pack.folder}>
                  <span>
                    {languageName(pack.from)} → {languageName(pack.to)} · {formatSize(pack.bytes)} · {engineNote(pack, view)} · {pack.bundled ? t('translate.bundled') : pack.verified ? t('translate.verified') : t('translate.not-verified')}
                  </span>
                  {!readOnly && !pack.bundled && removing !== pack.folder && (
                    <button className="link-button" data-action="remove" disabled={busy} onClick={() => setRemoving(pack.folder)}>
                      {t('translate.remove')}
                    </button>
                  )}
                  {!readOnly && removing === pack.folder && (
                    <span className="row tight">
                      <button
                        className="link-button"
                        data-action="remove-confirm"
                        disabled={busy}
                        onClick={() => {
                          setRemoving(null)
                          void ask({ action: 'remove', from: pack.from, to: pack.to, engine: pack.engine })
                        }}
                      >
                        {t('translate.remove-confirm', { from: languageName(pack.from), to: languageName(pack.to) })}
                      </button>
                      {/* « Annuler » is last, where « Supprimer » was: the second click of a double click lands on it. */}
                      <button className="link-button" data-action="remove-cancel" onClick={() => setRemoving(null)}>
                        {t('confirm-box.annuler')}
                      </button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {hasGlossary && <p className="lu-help">{t('translate.glossary-note')}</p>}
            {needsBergamot && <p className="lu-help">{t('translate.no-engine-note')}</p>}

            {!readOnly && pair && !view.offer && (
              <div className="translate-step">
                <Button disabled={busy} onClick={() => void ask({ action: 'lookup', from: pair[0], to: pair[1] })}>
                  {t('translate.lookup', { from: languageName(pair[0]), to: languageName(pair[1]) })}
                </Button>
                <p className="lu-help">{t('translate.lookup-hint', { host: shownHost(view.lookupUrl) })}</p>
                <p className="lu-help">{t('translate.manual-hint', { name: packFolder(pair[0], pair[1]) })}</p>
                <Button variant="text" disabled={busy} onClick={() => void ask({ action: 'adopt', from: pair[0], to: pair[1] })}>
                  {t('translate.adopt', { name: packFolder(pair[0], pair[1]) })}
                </Button>
              </div>
            )}

            {!readOnly && view.offer && (
              <div className="translate-step" aria-label={t('translate.offer-title')}>
                <h3>{t('translate.offer-title')}</h3>
                <p className="lu-help">{t('translate.offer-from', { host: shownHost(view.offer.files[0]?.url) })}</p>
                <ul className="translate-files">
                  {view.offer.files.map((file) => (
                    <li key={file.url} title={file.url}>
                      <code>{file.url}</code> · {formatSize(file.size)}
                      {file.kind === 'engine' && ` · ${t('translate.offer-engine')}`}
                    </li>
                  ))}
                </ul>
                <p className="lu-help">{t('translate.offer-disk', { size: formatSize(view.offer.diskBytes) })}</p>
                <p className="lu-help">{t('translate.download-hint')}</p>
                <Button variant="primary" disabled={busy} onClick={() => void ask({ action: 'download', from: view.offer!.from, to: view.offer!.to })}>
                  {t('translate.download', { size: formatSize(view.offer.totalBytes) })}
                </Button>
              </div>
            )}

            <p className="lu-help">
              {beforePath}
              <code>{view.folder.path}</code>
              {afterPath}
            </p>
            {!readOnly && (
              <div className="row tight">
                <Button disabled={busy} onClick={() => void ask({ action: 'folder' })}>
                  {t('translate.folder-choose')}
                </Button>
                {!view.folder.isDefault && (
                  <Button disabled={busy} onClick={() => void ask({ action: 'folder-default' })}>
                    {t('translate.folder-default')}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        <p className="lu-help">{t('translate.footnote')}</p>
      </div>
    </Sheet>
  )
}
