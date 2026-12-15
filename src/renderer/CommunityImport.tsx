// The Tweaks of the community, in the settings (Extensions et outils › Partage des retouches): the zone where a file is dropped, the sheet that shows what
// the file holds before it is imported (switched off), and the menu of an imported Tweak. A file is only ever named by its path: the shell reads it,
// judges it with the community profile (no script, nothing to load, one site), and answers what the sheet draws (shared/boost-community.ts).
// Nothing here goes to the network: a file of the disk, read by the shell.

import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import { communitySampleDocument, foldTargets, type CommunityRead } from '@shared/boost-community'
import { isCommunityFilePath } from '@shared/boost-share'
import { formatLocale, t, tp } from '@shared/i18n'
import type { LuciumApi } from '@shared/ipc'
import type { Boost } from '@shared/model'
import { actionName } from './action-name'
import { api } from './api'
import { Button, IconButton, Segmented, Switch, Tag } from './ui/controls'
import { Icon } from './ui/Icon'
import { Menu } from './ui/Menu'
import { TAKES_FILES_ATTRIBUTE } from './surface'
import { Banner, Dialog, Sheet } from './ui/surfaces'
import './community-import.css'

export type Taken = { path: string; community: CommunityRead }

const failed = (): string => t('boost-share-settings.le-partage-a-echoue')

type ReadBridge = Pick<LuciumApi, 'pathOfDroppedFile' | 'boostShare'>

/**
 * First step for a file the person dropped or chose: its path only (the shell reads the file itself, within its limits, and judges it), and what the shell
 * answers is either what the sheet shows or the sentence of the banner. A file that is not a `.lucium-boost` of the disk goes no further than here.
 */
export async function readDropped(bridge: ReadBridge, file: File): Promise<{ taken: Taken } | { refusal: string }> {
  const path = bridge.pathOfDroppedFile(file)
  if (!isCommunityFilePath(path)) return { refusal: t('communityimport.ce-fichier-n-est-pas-une-retouche-lucium') }
  try {
    const reply = await bridge.boostShare({ kind: 'read-community-file', path })
    return reply.ok && reply.community ? { taken: { path, community: reply.community } } : { refusal: reply.message || failed() }
  } catch (error) {
    console.error('[boost] reading a community file failed:', error)
    return { refusal: failed() }
  }
}

/**
 * The file the system opened with Lucium (a double-click, « Ouvrir avec »), if one waits: the shell kept its path, reads it with the same limits and answers with
 * what the sheet shows, or with the sentence of the banner. `null` when nothing waits. It is the same sheet as for a dropped file, with its switch off.
 */
export async function readOpened(bridge: Pick<LuciumApi, 'boostShare'>): Promise<{ taken: Taken } | { refusal: string } | null> {
  try {
    const reply = await bridge.boostShare({ kind: 'take-opened-file' })
    if (reply.openedPath === undefined) return null
    return reply.ok && reply.community ? { taken: { path: reply.openedPath, community: reply.community } } : { refusal: reply.message || failed() }
  } catch (error) {
    console.error('[boost] reading the opened community file failed:', error)
    return { refusal: failed() }
  }
}

/** Second step, once the person said « Importer »: null when the Tweak came in, else the sentence of the banner. The shell reads the file again and checks the digest. */
export async function importTaken(bridge: Pick<LuciumApi, 'boostShare'>, taken: Taken, activate: boolean): Promise<string | null> {
  try {
    const reply = await bridge.boostShare({ kind: 'import-community-file', path: taken.path, digest: taken.community.digest, activate })
    return reply.ok ? null : reply.message || failed()
  } catch (error) {
    console.error('[boost] importing a community file failed:', error)
    return failed()
  }
}

/** True while a file (and not a text or a picture of a page) is being dragged. */
const carriesFiles = (event: DragEvent): boolean => Array.from(event.dataTransfer.types).includes('Files')

/**
 * The drop zone: 96 px, dashed at rest; a file over it draws a plain contour; a file that is refused is said in a banner under it, with its reason;
 * a file that is taken opens the import sheet. A click chooses a file too (the same path from the file, then the same two steps).
 */
export function CommunityDropZone({ disabled }: { disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [refusal, setRefusal] = useState<string | null>(null)
  const [taken, setTaken] = useState<Taken | null>(null)
  const [busy, setBusy] = useState(false)

  const take = (file: File | undefined): void => {
    setRefusal(null)
    if (!file || disabled) return
    void readDropped(api(), file).then((result) => ('taken' in result ? setTaken(result.taken) : setRefusal(result.refusal)))
  }

  // A Tweak file opened from the system: asked for when the zone appears (the window just opened on this page), and each time the window is brought forward
  // (it was already open). The shell hands the path over once.
  useEffect(() => {
    if (disabled) return
    const ask = (): void => {
      void readOpened(api()).then((result) => {
        if (result === null) return
        setRefusal(null)
        if ('taken' in result) setTaken(result.taken)
        else setRefusal(result.refusal)
      })
    }
    ask()
    window.addEventListener('focus', ask)
    return () => window.removeEventListener('focus', ask)
  }, [disabled])

  const importIt = (activate: boolean): void => {
    if (!taken || busy) return
    setBusy(true)
    void importTaken(api(), taken, activate)
      .then((refusal) => {
        setTaken(null)
        if (refusal !== null) setRefusal(refusal)
      })
      .finally(() => setBusy(false))
  }

  const dragging = (event: DragEvent): void => {
    if (disabled || !carriesFiles(event)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    setOver(true)
  }
  return (
    <>
      <div className="pref-row ci-zone-row">
        <button
          type="button"
          className="ci-drop"
          // The zone reads the dropped file itself: without this mark the document-wide drop lock would also open it in a tab.
          {...{ [TAKES_FILES_ATTRIBUTE]: '' }}
          data-over={over || undefined}
          aria-disabled={disabled || undefined}
          onClick={() => !disabled && input.current?.click()}
          onDragEnter={dragging}
          onDragOver={dragging}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false)
          }}
          onDrop={(event) => {
            if (!carriesFiles(event)) return
            event.preventDefault()
            setOver(false)
            take(event.dataTransfer.files[0])
          }}
        >
          <Icon name="download" />
          {t('community-import.drop-title')}
        </button>
        <input
          ref={input}
          className="ci-input"
          type="file"
          accept=".lucium-boost"
          tabIndex={-1}
          aria-label={t('community-import.drop-file-name')}
          onChange={(event) => {
            take(event.target.files?.[0])
            // The same file chosen twice still raises the event.
            event.target.value = ''
          }}
        />
      </div>
      {refusal !== null && (
        <div className="ci-refusal" role="alert">
          <Banner gravity="danger">{refusal}</Banner>
        </div>
      )}
      {taken && createPortal(<CommunityImportSheet read={taken.community} busy={busy} onCancel={() => setTaken(null)} onImport={importIt} />, document.body)}
    </>
  )
}

/** The sheet of the import (440 px): who made the Tweak, a preview before and after, what it changes, the whole CSS on request, the sites, and the switch (off). */
export function CommunityImportSheet({ read, busy, onCancel, onImport }: { read: CommunityRead; busy: boolean; onCancel: () => void; onImport: (activate: boolean) => void }) {
  const { preview } = read
  const [view, setView] = useState<'before' | 'after'>('after')
  const [cssShown, setCssShown] = useState(false)
  const [allSites, setAllSites] = useState(false)
  const [activate, setActivate] = useState(false)
  const folding = foldTargets(preview.targets)
  const sites = allSites ? preview.targets : folding.shown
  const sensitiveHost = preview.targets.find((target) => target.sensitive)?.host
  const frame = useMemo(
    () => communitySampleDocument(view === 'after' ? preview.previewCss : '', { title: t('community-import.sample-title'), text: t('community-import.sample-text'), link: t('community-import.sample-link'), button: t('community-import.sample-button') }),
    [view, preview.previewCss]
  )
  return (
    <Sheet
      width={440}
      name="community-import"
      icon="brush"
      title={preview.name}
      busy={busy}
      actions={
        <>
          {/* The way out takes the focus: Enter on a sheet nobody read imports nothing. */}
          <Button dataAction="cancel" autoFocus onClick={onCancel}>
            {t('confirm-box.annuler')}
          </Button>
          <Button dataAction="import" variant="primary" type="submit" busy={busy}>
            {t('import-sheet.importer')}
          </Button>
        </>
      }
      onCancel={onCancel}
      onSubmit={() => onImport(activate)}
    >
      <div className="ci-body">
        <p className="ci-by">
          <span>{t('community-import.by-author', { author: preview.about.author })}</span>
          <Tag tone="attention">{t('community-import.unverified')}</Tag>
          <span>{t('community-import.license', { license: preview.about.license })}</span>
        </p>
        <p className="ci-about">{preview.about.description}</p>

        {preview.caution !== null && (
          <Banner gravity="attention">{preview.caution === 'sensitive' ? t('community-import.caution-site', { site: sensitiveHost ?? '' }) : t('community-import.caution-broad')}</Banner>
        )}
        {preview.warnings.map((warning) => (
          <Banner key={warning} gravity="attention">
            {warning}
          </Banner>
        ))}

        <section className="ci-section" aria-label={t('community-import.preview')}>
          <div className="ci-preview-head">
            <h3>{t('community-import.preview')}</h3>
            <Segmented<'before' | 'after'>
              label={t('community-import.compare')}
              value={view}
              onChange={setView}
              options={[
                { value: 'before', label: t('community-import.before'), name: t('community-import.before') },
                { value: 'after', label: t('community-import.after'), name: t('community-import.after') }
              ]}
            />
          </div>
          {/* Sandboxed, without script, nothing to load: what the file's CSS does stays in this frame. */}
          <iframe className="ci-frame" title={t('community-import.preview')} sandbox="" srcDoc={frame} />
          <p className="ci-note">{t('community-import.sample-note')}</p>
        </section>

        <section className="ci-section">
          <h3>{t('community-import.changes-title')}</h3>
          <ul className="ci-changes">
            {preview.changes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {preview.css.trim() !== '' && (
            <>
              <div>
                <Button variant="text" onClick={() => setCssShown(!cssShown)}>
                  {cssShown ? t('community-import.hide-css') : t('community-import.show-css')}
                </Button>
              </div>
              {cssShown && (
                <pre className="ci-css" tabIndex={0} aria-label={`${t('community-import.css-title')} · ${tp('extpage.count-lignes', preview.cssLines)}`}>
                  {preview.css}
                </pre>
              )}
            </>
          )}
        </section>

        <section className="ci-section">
          <h3>{t('community-import.sites-title')}</h3>
          <ul className="ci-sites">
            {sites.map((site) => (
              <li key={site.host} className="ci-site">
                <span className="ci-site-host">{site.host}</span>
                {site.sensitive && <Tag tone="attention">{t('community-import.sensitive')}</Tag>}
              </li>
            ))}
          </ul>
          {folding.folded.length > 0 && (
            <div>
              <Button variant="text" onClick={() => setAllSites(!allSites)}>
                {allSites ? t('community-import.fold') : tp('community-import.show-others', folding.folded.length)}
              </Button>
            </div>
          )}
        </section>

        <div className="ci-switch-row">
          <div>
            <div className="ci-switch-label">{t('community-import.activate')}</div>
            <div className="ci-hint">{t('community-import.activate-hint')}</div>
          </div>
          <Switch label={t('community-import.activate')} checked={activate} onChange={setActivate} />
        </div>
      </div>
    </Sheet>
  )
}

/** « Importée le {date} · par {auteur}, non vérifié »: the line under the name of a Tweak that came from a file of the community. */
export function importedLine(imported: NonNullable<Boost['imported']>): string {
  const date = new Intl.DateTimeFormat(formatLocale('en-GB'), { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(imported.at))
  return t('community-import.imported-on', { date, author: imported.author })
}

/** The « ⋯ » menu of an imported Tweak: « Supprimer… » (danger) asks once, then removes the Tweak. The file the person dropped is not touched. */
export function ImportedMenu({ boost }: { boost: Boost }) {
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const name = actionName(t('community-import.more'), boost.name)
  return (
    <div
      ref={root}
      className="ci-more"
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node | null)) setOpen(false)
      }}
    >
      <IconButton icon="more" label={name} pressed={open} onClick={() => setOpen(!open)} />
      {open && (
        <Menu
          entries={[{ id: 'delete', label: t('community-import.delete'), icon: 'trash', danger: true }]}
          label={name}
          onChoose={() => {
            setOpen(false)
            setAsking(true)
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {asking &&
        createPortal(
          <Dialog
            gravity="danger"
            name="community-delete"
            title={t('community-import.delete-title', { name: boost.name })}
            cancelLabel={t('confirm-box.annuler')}
            confirmLabel={t('community-import.delete-confirm')}
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setAsking(false)
              void api().dispatch({ type: 'boost/delete', id: boost.id })
            }}
          >
            {t('community-import.delete-text')}
          </Dialog>,
          document.body
        )}
    </div>
  )
}
