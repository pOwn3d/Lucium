import type { KeyboardEvent, MouseEvent } from 'react'
import type { Folder } from '@shared/model'
import { liveItemDate, type LiveFolder } from '@shared/live-folders'
import { hostOf } from '@shared/url'
import { api } from './api'
import { focusSibling } from './SidebarRows'
import './live-folders.css'
import { t, tp } from '@shared/i18n'

/**
 * What a live folder holds: the latest items of its feed or repository, one row each, like the pinned tabs of a folder (the same row, so the
 * sidebar keeps its cotes). A click opens the page in a new tab, ⌘-click in the background. Only drawn while the function is on; with it off the
 * folder is an ordinary, empty one and this component is not rendered at all.
 *
 * The row is not a button for assistive technology, it holds one (as a tab row does): Return and Space click that button, the click reaches the row,
 * and the arrows move between the rows of the sidebar, these ones included (`focusSibling` walks the `.tab > .tab-main` buttons).
 *
 * `tabbable`: the sidebar has no tab row to stop the Tab key on (`tabStop` is null: every tab is in a closed folder, or the space has none). The arrows
 * can only start from a row that has the focus, so the first item of the folder is a stop of its own then; otherwise the items could not be reached.
 */
export function LiveItems({ folder, tabbable = false }: { folder: Folder & { live: LiveFolder }; tabbable?: boolean }) {
  const act = api()
  const { items, failure, checkedAt, source } = folder.live
  const open = (url: string, background: boolean) => {
    if (items.some((item) => item.url === url && item.unread)) void act.dispatch({ type: 'livefolder/read', id: folder.id, url })
    void act.dispatch({ type: 'tab/open', url, ...(background ? { background: true } : {}) })
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    focusSibling(e.currentTarget, e.key === 'ArrowDown' ? 1 : -1)
  }
  const onClick = (url: string) => (e: MouseEvent<HTMLDivElement>) => open(url, e.metaKey || e.ctrlKey)
  return (
    <>
      {items.map((item, index) => (
        <div key={item.url} className={`tab live-item ${item.unread ? 'unread' : 'read'}`} data-live-item={folder.id} onClick={onClick(item.url)} onAuxClick={(e) => e.button === 1 && open(item.url, true)}>
          <button type="button" className="tab-main" tabIndex={tabbable && index === 0 ? 0 : -1} aria-label={item.unread ? t('live-rows.non-lu-title', { title: item.title }) : undefined} title={`${item.title}\n${hostOf(item.url)}${item.at ? ` · ${liveItemDate(item.at)}` : ''}`} onKeyDown={onKey}>
            {/* The place of the dot, kept when there is none so that the titles stand in one column. */}
            <span className="tab-icon live-glyph" aria-hidden="true">
              {item.unread && <i className="live-dot" />}
            </span>
            <span className="tab-title">{item.title}</span>
          </button>
        </div>
      ))}
      {items.length === 0 && (
        <div className="live-status" role="status" data-live-status={folder.id}>
          {failure ? t('live-rows.lecture-impossible-error', { error: failure }) : checkedAt === undefined ? t('live-rows.premiere-lecture-en-cours') : t('live-rows.rien-a-afficher-pour-le-moment')}
        </div>
      )}
      {items.length > 0 && (
        <div className="live-foot" data-live-foot={folder.id}>
          <span>
            {tp('live-rows.derniers-articles', items.length)} · {source.kind === 'feed' ? t('live-rows.flux-rss') : source.kind === 'github' ? t('live-rows.depot-github') : t('live-rows.gitlab')}
          </span>
          <button type="button" className="live-refresh" onClick={() => void act.dispatch({ type: 'livefolder/refresh', id: folder.id })}>
            {t('live-rows.actualiser')}
          </button>
        </div>
      )}
      {items.length > 0 && failure && (
        <div className="live-status" role="status" data-live-status={folder.id} title={failure}>
          {t('live-rows.derniere-lecture-impossible-error', { error: failure })}
        </div>
      )}
    </>
  )
}
