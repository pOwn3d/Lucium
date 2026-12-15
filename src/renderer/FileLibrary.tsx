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
import { IconButton } from './ui/controls'
import { Banner } from './ui/surfaces'
import { Icon as UiIcon } from './ui/Icon'
import './file-library.css'

const KIND_LABELS: Record<LibraryKind, () => string> = {
  download: () => t('file-library.type-telechargement'),
  capture: () => t('file-library.type-capture'),
  export: () => t('file-library.type-export')
}

const FILTER_LABELS: Record<LibraryKind | 'all', () => string> = {
  all: () => t('file-library.tout'),
  download: () => t('sidebar.telechargements'),
  capture: () => t('file-library.captures'),
  export: () => t('file-library.exports')
}

const RevealGlyph = () => (
  <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="9" cy="9" r="5" />
    <path d="m13 13 4 4" />
  </svg>
)

export function FileLibrary() {
  const snapshot = useSnapshot()
  const act = api()
  const [view, setView] = useState<LibraryView | null>(null)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState('')
  const [kind, setKind] = useState<LibraryKind | 'all'>('all')
  const [query, setQuery] = useState('')
  // The explanation that used to stand under the list sits behind the ⓘ of the header (handoff § 4.6).
  const [info, setInfo] = useState(false)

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
      className="filelibrary"
      action={<IconButton icon="info" label={t('library.info.a11y')} pressed={info} onClick={() => setInfo(!info)} />}
      search={{ value: query, onChange: setQuery, label: t('file-library.rechercher-un-fichier'), placeholder: t('file-library.rechercher-un-fichier'), onSubmit: () => shown[0] && open(shown[0]) }}
      filtersRole="radiogroup"
      filtersLabel={t('file-library.filtrer-par-type')}
      filters={(['all', ...LIBRARY_KINDS] as const).map((id) => (
        <button key={id} type="button" role="radio" className="tk-chip" aria-checked={kind === id} tabIndex={kind === id ? 0 : -1} onClick={() => setKind(id)}>
          {FILTER_LABELS[id]()}
        </button>
      ))}
      state={failed ? 'error' : view ? 'ready' : 'loading'}
      statusText={failed ? t('file-library.liste-impossible') : t('templates.chargement')}
      onRetry={() => void ask({ action: 'list' })}
      footStart={
        <button type="button" className="tk-btn quiet" onClick={() => void ask({ action: 'captures-folder' })}>
          {t('file-library.ouvrir-le-dossier-des-captures')}
        </button>
      }
      onDone={() => act.closeOverlay()}
    >
      {view && info && (
        <div className="filelibrary-note">
          <Banner gravity="info">{t('file-library.ce-que-la-liste-contient')}</Banner>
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
      {view && entries.length === 0 && <ListEmpty icon={<UiIcon name="library" size={20} />} title={t('file-library.aucun-fichier')} hint={t('file-library.aucun-fichier-aide')} />}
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
            const subtitle = [KIND_LABELS[entry.kind](), entry.folder, formatWhen(entry.at)].filter(Boolean).join(' · ')
            const size = entry.bytes === null ? undefined : formatBytes(entry.bytes)
            return (
              <ListRow
                key={entry.id}
                icon={fileExtension(entry.name) || '•'}
                title={entry.name}
                subtitle={subtitle}
                meta={size}
                hint={[entry.name, subtitle, size].filter(Boolean).join(' · ')}
                onOpen={() => open(entry)}
                actions={
                  <button type="button" className="tk-btn quiet filelibrary-reveal" title={t('file-library.action-nom', { action: reveal, name: entry.name })} aria-label={t('file-library.action-nom', { action: reveal, name: entry.name })} onClick={() => void ask({ action: 'reveal', id: entry.id })}>
                    <RevealGlyph />
                  </button>
                }
              />
            )
          })}
        </ListGroup>
      )}
      {total > entries.length && <p className="tk-status">{tp('file-library.plus-anciens', total - entries.length)}</p>}
    </ListPanel>
  )
}
