// The file library: downloads, captures and exports in one list (shared/file-library.ts). Read only: a row opens its file or shows it in its
// folder, nothing is renamed, moved or deleted from here. The rows are asked of the main process at each opening; nothing is kept in the interface.

import { useCallback, useEffect, useState } from 'react'
import { EMPTY_LIBRARY, LIBRARY_KINDS, filterLibrary, type LibraryEntry, type LibraryKind, type LibraryRequest, type LibraryView } from '@shared/file-library'
import { fileExtension, formatBytes } from '@shared/downloads-view'
import { formatWhen } from '@shared/engine-status'
import { t, tp } from '@shared/i18n'
import { platformOf, revealLabel } from '@shared/platform'
import { api, useSnapshot } from './api'
import { ListEmpty, ListGroup, ListPanel, ListRow, activeSpaceHue } from './templates'
import { Icon as UiIcon } from './ui/Icon'
import { FileName } from './FileName'
import { RowMore } from './ui/RowMore'
import './file-library.css'

/** The three kinds of the empty library, each with where its files come from. */
const EMPTY_CARDS = [
  { kind: 'download', icon: 'download', from: () => t('file-library.provenance-telechargements') },
  { kind: 'capture', icon: 'capture', from: () => t('file-library.provenance-captures') },
  { kind: 'export', icon: 'document', from: () => t('file-library.provenance-exports') }
] as const

const FILTER_LABELS: Record<LibraryKind | 'all', () => string> = {
  all: () => t('file-library.tout'),
  download: () => t('sidebar.telechargements'),
  capture: () => t('file-library.captures'),
  export: () => t('file-library.exports')
}

/** The icon of a row, by what the file is: a capture, a Markdown page, a document, anything else. */
export function libraryIcon(entry: Pick<LibraryEntry, 'kind' | 'name'>): string {
  const extension = fileExtension(entry.name).toLowerCase()
  if (entry.kind === 'capture') return 'capture'
  if (extension === 'md') return 'markdown'
  return ['pdf', 'txt', 'doc', 'docx', 'html'].includes(extension) ? 'document' : 'file'
}

export function FileLibrary({ initialKind = 'all' }: { initialKind?: LibraryKind | 'all' }) {
  const snapshot = useSnapshot()
  const act = api()
  const [view, setView] = useState<LibraryView | null>(null)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const [kind, setKind] = useState<LibraryKind | 'all'>(initialKind)
  const [query, setQuery] = useState('')

  const ask = useCallback(async (request: LibraryRequest) => {
    try {
      const reply = await api().fileLibrary(request)
      setView(reply.view)
      setNotice(reply.ok ? '' : (reply.message ?? ''))
      setFailed(false)
    } catch (error) {
      console.error('[library] the list could not be asked:', error)
      setFailed(true)
    }
  }, [])
  // A download that ends while the panel is open joins the list.
  const finished = (snapshot?.downloads ?? []).filter((d) => d.state === 'completed').map((d) => d.id).join()
  useEffect(() => void ask({ action: 'list' }), [ask, finished])

  if (!snapshot) return null
  const { entries, total, capturesUnreadable } = view ?? EMPTY_LIBRARY
  const shown = filterLibrary(entries, kind, query)
  const reveal = revealLabel(platformOf(snapshot.platform))
  const open = (entry: LibraryEntry) => void ask({ action: 'open', id: entry.id })

  return (
    <ListPanel
      title={t('file-library.titre')}
      icon="library"
      count={view ? shown.length : undefined}
      hue={activeSpaceHue(snapshot.state.spaces, snapshot.state.activeSpaceId)}
      className="filelibrary lined"
      search={{ value: query, onChange: setQuery, label: t('file-library.rechercher-un-fichier'), onSubmit: () => shown[0] && open(shown[0]) }}
      filtersRole="radiogroup"
      filtersLabel={t('file-library.filtrer-par-type')}
      filters={(['all', ...LIBRARY_KINDS] as const).map((id) => (
        <button key={id} type="button" role="radio" className="tk-chip" aria-checked={kind === id} tabIndex={kind === id ? 0 : -1} onClick={() => setKind(id)}>
          {FILTER_LABELS[id]()}
        </button>
      ))}
      state={view || failed ? 'ready' : 'loading'}
      statusText={t('templates.chargement')}
      footStart={
        <button type="button" className="tk-btn" onClick={() => void ask({ action: 'captures-folder' })}>
          {t('file-library.afficher-captures')}
        </button>
      }
      onDone={() => act.closeOverlay()}
    >
      {failed && (
        <div role="alert">
          <ListEmpty
            icon={<UiIcon name="warning" size={20} />}
            title={t('file-library.liste-impossible')}
            hint={t('file-library.fichiers-pas-touches')}
            action={
              <button type="button" className="tk-btn" data-action="retry" onClick={() => void ask({ action: 'list' })}>
                {t('templates.reessayer')}
              </button>
            }
          />
        </div>
      )}
      {notice && (
        <p className="tk-status error" role="alert">
          {notice}
        </p>
      )}
      {capturesUnreadable && (
        <p className="tk-status error" role="alert">
          {t('file-library.captures-illisibles')}
        </p>
      )}
      {view && entries.length === 0 && (
        <>
          <ListEmpty icon={<UiIcon name="library" size={20} />} title={t('file-library.aucun-fichier')} />
          <ul className="filelibrary-cards">
            {EMPTY_CARDS.map((card) => (
              <li key={card.kind}>
                <UiIcon name={card.icon} />
                <b>{FILTER_LABELS[card.kind]()}</b>
                <span>{card.from()}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {entries.length > 0 && shown.length === 0 && (
        <ListEmpty
          icon={<UiIcon name="search" size={20} />}
          title={t('file-library.aucun-resultat')}
          action={
            <button type="button" className="tk-btn" onClick={() => (setQuery(''), setKind('all'))}>
              {t('file-library.tout-afficher')}
            </button>
          }
        />
      )}
      {shown.length > 0 && (
        <ListGroup>
          {shown.map((entry) => {
            const size = entry.bytes === null ? undefined : formatBytes(entry.bytes)
            const about = [FILTER_LABELS[entry.kind](), size, formatWhen(entry.at)].filter(Boolean).join(' · ')
            // The folder last: the kind stays where the eye looks for it.
            const subtitle = [about, entry.folder].filter(Boolean).join(' · ')
            const named = t('file-library.action-nom', { action: reveal, name: entry.name })
            return (
              <ListRow
                key={entry.id}
                icon={<UiIcon name={libraryIcon(entry)} />}
                title={<FileName name={entry.name} />}
                subtitle={subtitle}
                hint={[entry.name, entry.folder, about].filter(Boolean).join(' · ')}
                onOpen={() => open(entry)}
                actions={
                  <>
                    <button type="button" className="lu lu-btn secondary filelibrary-reveal" title={named} aria-label={named} onClick={() => void ask({ action: 'reveal', id: entry.id })}>
                      {t('file-library.afficher')}
                    </button>
                    <RowMore label={t('file-library.actions-de-name', { name: entry.name })}>
                      <button type="button" className="tk-btn quiet" data-action="open-file" onClick={() => open(entry)}>
                        {t('file-library.ouvrir')}
                      </button>
                      <button type="button" className="tk-btn quiet" data-action="reveal-file" onClick={() => void ask({ action: 'reveal', id: entry.id })}>
                        {reveal}
                      </button>
                    </RowMore>
                  </>
                }
              />
            )
          })}
        </ListGroup>
      )}
      {total > entries.length && <p className="tk-status">{tp('file-library.plus-anciens', total - entries.length)}</p>}
      {/* What the list holds is written in the sheet, under it: no button to press to learn it. */}
      {view && entries.length > 0 && <p className="tk-status filelibrary-note">{t('file-library.ce-que-la-liste-contient')}</p>}
    </ListPanel>
  )
}
