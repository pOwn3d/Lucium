// The view of the card of a hovered tab (shell/tab-card-host.ts): beside the sidebar, over the page. It draws what the snapshot says (`tabCard`);
// every click, the pointer on the card and its size go back to the main process, which holds the card.

import { useEffect, useMemo, useRef } from 'react'
import { TAB_CARD } from '@shared/tab-card'
import { folderCardRows } from '@shared/folder-hover-card'
import { mountRoot } from './root'
import { api, useSnapshot } from './api'
import { useWindowScheme } from './card-scheme'
import { HoverCard } from './HoverCard'
import { FolderHoverCard } from './FolderHoverCard'
import { lockDocumentDrops } from './surface'
import './roles.css'
import './forced-colors.css'
import './tab-card.css'

lockDocumentDrops()

export function TabCardPage() {
  const snapshot = useSnapshot()
  useWindowScheme()
  const box = useRef<HTMLDivElement>(null)
  const card = snapshot?.tabCard
  const folder = card?.folder && snapshot ? snapshot.state.folders.find((entry) => entry.id === card.tabId) : undefined
  const rows = useMemo(() => (folder && snapshot ? folderCardRows(snapshot.state, folder.id) : []), [folder, snapshot])
  const tab = card && !card.folder && snapshot ? snapshot.state.tabs.find((entry) => entry.id === card.tabId) : undefined
  const tabId = tab?.id ?? folder?.id
  // The height of the card, said again at each change: the view is laid at it.
  useEffect(() => {
    const element = box.current?.firstElementChild
    if (!(element instanceof HTMLElement)) return
    const say = (): void => {
      const height = Math.min(Math.ceil(element.offsetHeight), TAB_CARD.maxHeight)
      if (height > 0) api().tabCardSize({ width: folder ? TAB_CARD.folderWidth : TAB_CARD.width, height })
    }
    say()
    const watch = new ResizeObserver(say)
    watch.observe(element)
    return () => watch.disconnect()
  }, [tabId, folder])

  // A click elsewhere takes the focus from this view: the card is not to stay for a keyboard that has left it.
  useEffect(() => {
    const left = (): void => api().tabCardBlur()
    window.addEventListener('blur', left)
    return () => window.removeEventListener('blur', left)
  }, [])

  if (!snapshot || !card) return null
  if (folder) {
    return (
      <div ref={box} className={`tab-card-box folder ${card.side}`}>
        <FolderHoverCard
          key={folder.id}
          name={folder.name}
          rows={rows}
          keyboard={card.keyboard}
          onPick={(id) => api().tabCardRun(folder.id, 'open', undefined, id)}
          onEscape={() => api().tabCardEscape()}
          onPointer={(inside) => api().tabCardPointer(inside)}
        />
      </div>
    )
  }
  if (!tab) return null
  const { settings } = snapshot.state
  return (
    <div ref={box} className={`tab-card-box ${card.side}`}>
      <HoverCard
        key={tab.id}
        tab={tab}
        runtime={snapshot.runtime.tabs[tab.id]}
        preview={settings.hoverCards}
        image={settings.hoverCards && settings.tabCardImage}
        resources={settings.showTabMemory}
        badges={settings.tabStateBadges}
        entries={card.entries}
        keyboard={card.keyboard}
        menu={card.menu}
        onRun={(command, anchor) => api().tabCardRun(tab.id, command, anchor)}
        onEscape={() => api().tabCardEscape()}
        onPointer={(inside) => api().tabCardPointer(inside)}
      />
    </div>
  )
}

mountRoot(<TabCardPage />)
