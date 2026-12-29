import { useEffect, useMemo, useRef, useState } from 'react'
import { READ_LATER_FOLDER_NAME_MAX, type ReadLaterFolder, type ReadLaterItem } from '@shared/model'
import { filterReadLater, readLaterAge, readLaterGroups, readLaterStep } from '@shared/read-later'
import { hostOf } from '@shared/url'
import { api, useSnapshot } from './api'
import { useNoticeHold } from './notice-hold'
import { useUndoQueue } from './templates/useUndoQueue'
import { Button, IconButton, SearchField } from './ui/controls'
import { Icon } from './ui/Icon'
import { Select } from './ui/Select'
import { RowMore } from './ui/RowMore'
import { Sheet, EmptyState, ListRow } from './ui/surfaces'
import './read-later.css'

/** The icon of a saved page: its favicon, or the initial of its site when it has none (or the image cannot be shown). */
function ItemIcon({ item }: { item: ReadLaterItem }) {
  const [failed, setFailed] = useState(false)
  const source = iconSource(item.faviconUrl)
  if (source && !failed) return <img className="favicon readlater-icon" src={source} alt="" draggable={false} onError={() => setFailed(true)} />
  return <span className="favicon readlater-icon fallback">{(hostOf(item.url) || item.title || '?').charAt(0).toUpperCase()}</span>
}

const minutesLabel = (minutes: number | undefined): string | undefined => (minutes === undefined ? undefined : tp('read-later.min-de-lecture', minutes))
/** « Lu » or how far the page was read; nothing for a page not begun, which shows its date. */
const progressLabel = (item: ReadLaterItem): string | undefined => (item.read ? t('read-later.lu') : item.progress === undefined ? undefined : t('read-later.lu-a', { percent: item.progress }))

/** What a drag of a page carries: its id. A type of ours, so that the surface lets it through (see surface-guard.ts). */
export const DRAG_READLATER_TYPE = 'application/x-lucium-readlater'

/** Where a dragged page would land: into a folder (null: out of all of them), before a page, or at the end of a folder. */
interface DropMark {
  key: string
  folderId: string | null
  beforeId?: string | null
}

/** What the undo queue holds while the whole list is being emptied: no page has this id. */
const CLEARED = '\u0000every-page'

/**
 * "Liste de lecture…": the pages kept with "Lire plus tard", newest first. A page is opened in a new tab (it stays in the list, as
 * in the Toolkit's list until the user deletes it); "Tout effacer" asks a second click before it empties the list. A page deleted, or the
 * list emptied, can be taken back for a few seconds as in the other lists: nothing else keeps a copy of this list. With the setting
 * "Classer la liste de lecture dans des dossiers" the pages can be put in named folders, by dragging them or with the menu of a row.
 */
export function ReadLater() {
  const snapshot = useSnapshot()
  const [filter, setFilter] = useState('')
  const [confirmClear, setConfirmClear] = useState(false)
  const [naming, setNaming] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null)
  // Return and the loss of focus both end a name being typed: whichever comes first counts, once.
  const nameEnded = useRef(false)
  const [dragged, setDragged] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  // The row that shows its actions (design handoff § 4.12): the one the pointer or the keyboard chose last. The keyboard reaches the actions by choosing the row.
  const [chosen, setChosen] = useState<string | null>(null)
  // The ages are computed once per opening of the panel: they do not need to tick while it is on screen.
  const [now] = useState(() => Date.now())
  const undo = useUndoQueue()
  const listRef = useRef<HTMLDivElement>(null)
  const classified = useRef<string | null>(null)
  useEffect(() => {
    const id = classified.current
    if (id === null) return
    classified.current = null
    const row = [...(listRef.current?.querySelectorAll<HTMLElement>('.readlater-row') ?? [])].find((one) => one.dataset['id'] === id)
    row?.querySelector<HTMLElement>('[data-action="more"]')?.focus()
  }, [snapshot?.state.readLater])
  const undoHold = useNoticeHold(undo.hold, undo.notice !== null)
  const saved = snapshot?.state.readLater
  // What is waiting to be deleted is already out of the list the person sees.
  const list = useMemo(() => (saved === undefined ? undefined : undo.hidden.has(CLEARED) ? [] : saved.filter((item) => !undo.hidden.has(item.id))), [saved, undo.hidden])
  // A folder waiting to be deleted is out of the list too (its pages show as loose ones).
  const savedFolders = snapshot?.state.readLaterFolders
  const folders = useMemo(() => savedFolders?.filter((folder) => !undo.hidden.has(folder.id)), [savedFolders, undo.hidden])
  const useFolders = snapshot?.state.settings.useReadLaterFolders === true
  const shown = useMemo(() => filterReadLater(list ?? [], filter), [list, filter])
  const groups = useMemo(() => readLaterGroups(shown, useFolders ? (folders ?? []) : []), [shown, folders, useFolders])
  const act = api()
  // The entries that have an offline copy, and the copy being read. Asked again when the list changes.
  const offline = snapshot?.state.settings.readLaterOfflineCopy === true
  const [copies, setCopies] = useState<ReadonlySet<string>>(new Set())
  const [reading, setReading] = useState<{ id: string; title: string; document: string } | null>(null)
  const [unreadable, setUnreadable] = useState<string | null>(null)
  useEffect(() => {
    if (!offline) return setCopies(new Set())
    let current = true
    api()
      .offlineCopy({ kind: 'list' })
      .then((reply) => {
        if (current && reply.ok && 'ids' in reply) setCopies(new Set(reply.ids))
      })
      .catch((error: unknown) => console.error('[offline-copy] cannot list the copies:', error))
    return () => {
      current = false
    }
  }, [offline, saved])
  if (!snapshot || !list || !folders) return null

  const readOffline = (item: ReadLaterItem) => {
    setUnreadable(null)
    act
      .offlineCopy({ kind: 'read', id: item.id })
      .then((reply) => {
        if (reply.ok && 'document' in reply) setReading({ id: item.id, title: item.title, document: reply.document })
        else if (!reply.ok) setUnreadable(reply.message)
      })
      .catch((error: unknown) => {
        console.error('[offline-copy] cannot read a copy:', error)
        setUnreadable(t('read-later.cette-copie-ne-peut-pas-etre-lue'))
      })
  }

  // A copy whose entry is gone (removed from another window) or whose setting went off is no longer shown.
  if (reading && offline && list.some((item) => item.id === reading.id)) {
    return (
      <Sheet width={880} icon="book" title={t('read-later.copie-hors-ligne-de-title', { title: reading.title })} footStart={<Button variant="text" autoFocus dataAction="back" onClick={() => setReading(null)}>{t('read-later.retour-a-la-liste')}</Button>} actions={<Button variant="secondary" onClick={() => act.closeOverlay()}>{t('templates.fermer')}</Button>} onCancel={() => act.closeOverlay()}>
        <div className="readlater readlater-reading">
          <p className="readlater-reading-note">{t('read-later.texte-seul-sans-images-ni-liens')}</p>
          {/* No script, no navigation, no network: an empty sandbox, and the document's own policy. */}
          <iframe className="readlater-copy" sandbox="" srcDoc={reading.document} title={t('read-later.copie-hors-ligne-de-title', { title: reading.title })} />
        </div>
      </Sheet>
    )
  }

  // « Lire » (planche C02): the page opens in reader mode.
  const open = (id: string) => {
    void act.dispatch({ type: 'readlater/open', id, reader: true })
    act.closeOverlay()
  }
  const filtering = filter.trim() !== ''

  const move = (id: string, folderId: string | null, beforeId?: string | null) => void act.dispatch({ type: 'readlater/move', id, folderId, beforeId })
  const dropHandlers = (mark: DropMark) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_READLATER_TYPE)) return
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
      if (over !== mark.key) setOver(mark.key)
    },
    onDrop: (e: React.DragEvent) => {
      const id = e.dataTransfer.getData(DRAG_READLATER_TYPE)
      setOver(null)
      setDragged(null)
      if (!id) return
      e.preventDefault()
      e.stopPropagation()
      move(id, mark.folderId, mark.beforeId)
    }
  })

  // The order of the pages of a folder is changed by dragging, or with these two buttons for who has no pointer.
  const stepButton = (item: ReadLaterItem, group: readonly ReadLaterItem[], direction: 'up' | 'down') => {
    const step = readLaterStep(group, item.id, direction)
    return (
      <IconButton
        icon={direction === 'up' ? 'arrow-up' : 'arrow-down'}
        label={t(direction === 'up' ? 'read-later.monter-name' : 'read-later.descendre-name', { name: item.title })}
        dataAction={direction === 'up' ? 'move-up' : 'move-down'}
        disabled={step === null}
        onClick={() => step && move(item.id, item.folderId ?? null, step.beforeId)}
      />
    )
  }

  // « Lire » and « ⋯ » are on every row (planche C02); the other commands of the row are in the card of « ⋯ ».
  const rowActions = (item: ReadLaterItem, group: readonly ReadLaterItem[]) => (
    <span className="readlater-actions">
      <Button variant="secondary" dataAction="open" ariaLabel={t('read-later.lire-name', { name: item.title })} onClick={() => open(item.id)}>
        {t('read-later.lire')}
      </Button>
      <RowMore label={t('read-later.actions-de-name', { name: item.title })}>
        {useFolders && folders.length > 0 && (
          <Select
            className="readlater-folder-select"
            dataField="classify"
            label={t('read-later.dossier-de-title', { title: item.title })}
            value={item.folderId ?? ''}
            onChange={(value) => {
              classified.current = item.id
              move(item.id, value === '' ? null : value)
            }}
            options={[{ value: '', label: t('read-later.sans-dossier') }, ...folders.map((f) => ({ value: f.id, label: f.name }))]}
          />
        )}
        {useFolders && !filtering && stepButton(item, group, 'up')}
        {useFolders && !filtering && stepButton(item, group, 'down')}
        {copies.has(item.id) && (
          <Button variant="text" dataAction="read-offline" ariaLabel={t('read-later.lire-hors-ligne-name', { name: item.title })} onClick={() => readOffline(item)}>
            {t('read-later.lire-hors-ligne')}
          </Button>
        )}
        <Button variant="text-danger" dataAction="remove" ariaLabel={t('read-later.supprimer-name', { name: item.title })} onClick={() => undo.remove(item.id, t('read-later.page-retiree-title', { title: item.title }), () => void act.dispatch({ type: 'readlater/remove', id: item.id }))}>
          {t('read-later.supprimer')}
        </Button>
      </RowMore>
    </span>
  )

  const row = (item: ReadLaterItem, _index: number, group: readonly ReadLaterItem[]) => (
    <li
      key={item.id}
      className={`readlater-row${dragged === item.id ? ' dragging' : ''}${over === `before:${item.id}` ? ' drop-before' : ''}`}
      data-id={item.id}
      title={item.url}
      draggable={useFolders && !filtering}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_READLATER_TYPE, item.id)
        e.dataTransfer.effectAllowed = 'move'
        setDragged(item.id)
      }}
      onDragEnd={() => {
        setDragged(null)
        setOver(null)
      }}
      {...(useFolders ? dropHandlers({ key: `before:${item.id}`, folderId: item.folderId ?? null, beforeId: item.id }) : {})}
    >
      <ListRow
        icon={<ItemIcon item={item} />}
        title={item.title}
        subtitle={[hostOf(item.url), minutesLabel(item.minutes)].filter(Boolean).join(' · ')}
        meta={progressLabel(item) ?? t('read-later.ajoute-age', { age: readLaterAge(item.savedAt, now) })}
        actionAlways
        selected={chosen === item.id}
        onSelect={() => setChosen(item.id)}
        onOpen={() => open(item.id)}
        action={rowActions(item, group)}
      />
    </li>
  )

  const folderBlock = (folder: ReadLaterFolder, items: ReadLaterItem[]) => {
    // A search shows what it found, folded or not.
    const folded = folder.collapsed === true && !filtering
    const editing = renaming?.id === folder.id
    const commitRename = () => {
      if (nameEnded.current) return
      nameEnded.current = true
      if (renaming && renaming.name.trim() !== '') void act.dispatch({ type: 'readlater-folder/rename', id: folder.id, name: renaming.name })
      setRenaming(null)
    }
    const beginRename = () => {
      nameEnded.current = false
      setRenaming({ id: folder.id, name: folder.name })
    }
    return (
      <li key={folder.id} className="readlater-folder" data-folder={folder.id}>
        <div className={`readlater-folder-head${over === `into:${folder.id}` ? ' drop-into' : ''}`} {...dropHandlers({ key: `into:${folder.id}`, folderId: folder.id })}>
          <button
            type="button"
            className="readlater-fold"
            data-action="fold"
            aria-expanded={!folded}
            aria-label={folded ? t('read-later.deplier-name', { name: folder.name }) : t('read-later.replier-name', { name: folder.name })}
            title={folded ? t('read-later.deplier-name', { name: folder.name }) : t('read-later.replier-name', { name: folder.name })}
            onClick={() => void act.dispatch({ type: 'readlater-folder/collapse', id: folder.id, collapsed: !folded })}
          >
            <Icon name={folded ? 'chevron-right' : 'chevron'} />
          </button>
          {editing ? (
            <input
              className="readlater-folder-name"
              aria-label={t('sidebar.nom-du-dossier')}
              autoFocus
              maxLength={READ_LATER_FOLDER_NAME_MAX}
              value={renaming.name}
              onChange={(e) => setRenaming({ id: folder.id, name: e.target.value })}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename()
                else if (e.key === 'Escape') {
                  e.stopPropagation()
                  nameEnded.current = true
                  setRenaming(null)
                }
              }}
            />
          ) : (
            <span className="readlater-folder-title" onDoubleClick={beginRename}>
              {folder.name} <span className="readlater-folder-count">{items.length}</span>
            </span>
          )}
          <Button variant="text" dataAction="rename-folder" ariaLabel={t('read-later.renommer-le-dossier', { name: folder.name })} onClick={beginRename}>
            {t('read-later.renommer')}
          </Button>
          <Button variant="text-danger" dataAction="delete-folder" ariaLabel={t('read-later.supprimer-le-dossier-name', { name: folder.name })} onClick={() => undo.remove(folder.id, t('read-later.dossier-supprime', { name: folder.name }), () => void act.dispatch({ type: 'readlater-folder/delete', id: folder.id }))}>
            {t('read-later.supprimer')}
          </Button>
        </div>
        {!folded && items.length > 0 && <ul className="readlater-list inner lu-lined">{items.map(row)}</ul>}
        {!folded && items.length === 0 && !filtering && <p className="readlater-empty folder-empty">{t('read-later.glissez-des-pages-ici')}</p>}
      </li>
    )
  }

  const createFolder = () => {
    if (nameEnded.current) return
    nameEnded.current = true
    if (naming !== null && naming.trim() !== '') void act.dispatch({ type: 'readlater-folder/create', name: naming })
    setNaming(null)
  }
  // A search hides the folders that hold nothing it found.
  const visibleFolders = groups.folders.filter((g) => !filtering || g.items.length > 0)

  // The foot (§ 9): « Tout effacer… » at the left, « Fermer » alone at the right. « Annuler » takes the place « Tout effacer… » had: the second click of a double
  // click lands on it, not on the button that empties the list.
  // An empty list has nothing to clear: the action is left out, not greyed (SPEC § 19.2).
  const clearing = list.length === 0 ? undefined : confirmClear ? (
    <span className="readlater-foot-start">
      <Button variant="text" dataAction="clear-cancel" onClick={() => setConfirmClear(false)}>
        {t('read-later.annuler')}
      </Button>
      <Button
        variant="danger"
        dataAction="clear-confirm"
        onClick={() => {
          setConfirmClear(false)
          undo.remove(CLEARED, t('read-later.liste-videe'), () => void act.dispatch({ type: 'readlater/clear' }))
        }}
      >
        {tp('read-later.retirer-les-pages', list.length)}
      </Button>
    </span>
  ) : (
    <Button variant="text-danger" dataAction="clear" onClick={() => setConfirmClear(true)}>
      {t('read-later.tout-effacer')}
    </Button>
  )

  // « Tout marquer comme lu » comes after « Tout effacer… » (the second click of a double click must land on « Annuler »), and is not there while that is asked.
  const footStart =
    !confirmClear && list.some((item) => !item.read) ? (
      <span className="readlater-foot-start">
        {clearing}
        <Button variant="text" dataAction="mark-all-read" onClick={() => void act.dispatch({ type: 'readlater/mark-all-read' })}>
          {t('read-later.tout-marquer-comme-lu')}
        </Button>
      </span>
    ) : (
      clearing
    )

  return (
    <Sheet
      width={640}
      icon="book"
      title={t('sidebar.bottom.reading-list')}
      count={filtering ? `${shown.length} / ${list.length}` : String(list.length)}
      tools={list.length > 0 ? <SearchField label={t('read-later.filtrer-la-liste')} value={filter} onChange={setFilter} autoFocus onEnter={() => shown[0] && open(shown[0].id)} /> : undefined}
      footStart={footStart}
      actions={
        <Button variant="secondary" onClick={() => act.closeOverlay()}>
          {t('templates.fermer')}
        </Button>
      }
      onCancel={() => act.closeOverlay()}
    >
      <div ref={listRef} className="readlater">
      {useFolders && (
        <div className="readlater-tools">
          {naming === null ? (
            <Button
              variant="text"
              icon="folder-plus"
              dataAction="new-folder"
              onClick={() => {
                nameEnded.current = false
                setNaming('')
              }}
            >
              {t('read-later.nouveau-dossier')}
            </Button>
          ) : (
            <input
              className="readlater-folder-name"
              data-field="new-folder"
              autoFocus
              aria-label={t('read-later.nom-du-nouveau-dossier')}
              placeholder={t('sidebar.nom-du-dossier')}
              maxLength={READ_LATER_FOLDER_NAME_MAX}
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              onBlur={createFolder}
              onKeyDown={(e) => {
                if (e.key === 'Enter') createFolder()
                else if (e.key === 'Escape') {
                  e.stopPropagation()
                  nameEnded.current = true
                  setNaming(null)
                }
              }}
            />
          )}
        </div>
      )}
      {list.length === 0 && folders.length === 0 && (
        <EmptyState icon="book" title={t('read-later.rien-a-lire-plus-tard')}>
          {t('read-later.vide-explication')}
        </EmptyState>
      )}
      {unreadable && (
        <p className="readlater-empty" role="alert">
          {unreadable}
        </p>
      )}
      {list.length > 0 && shown.length === 0 && <p className="readlater-empty">{t('manage-panels.aucun-resultat')}</p>}
      <ul className="readlater-list lu-lined">
        {useFolders ? (
          <>
            {visibleFolders.map((g) => folderBlock(g.folder, g.items))}
            {groups.loose.length > 0 && visibleFolders.length > 0 && (
              <li className={`readlater-loose-head${over === 'into:' ? ' drop-into' : ''}`} {...dropHandlers({ key: 'into:', folderId: null, beforeId: null })}>
                {t('read-later.sans-dossier')}
              </li>
            )}
            {groups.loose.map(row)}
          </>
        ) : (
          shown.map(row)
        )}
      </ul>
      {undo.notice && (
        <div className="readlater-undo" role="status" {...undoHold}>
          <span className="readlater-undo-text">{undo.notice.message}</span>
          <button type="button" className="readlater-undo-action" data-action="undo" onClick={() => undo.undo()}>
            {t('templates.annuler')}
          </button>
        </div>
      )}
      </div>
    </Sheet>
  )
}

import { t, tp } from '@shared/i18n'
import { iconSource } from '@shared/site-icon'