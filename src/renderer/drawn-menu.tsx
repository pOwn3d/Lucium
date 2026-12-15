// The view of the menu of a page drawn by Lucium (shell/drawn-menu.ts): transparent, over the whole window while the menu is open. It draws what the main
// process sends (DrawnMenuSurface.tsx) and answers with the id chosen; nothing runs here: the main process checks the id against the menu on screen.

import { useEffect, useState } from 'react'
import { mountRoot } from './root'
import { api } from './api'
import { useWindowScheme } from './card-scheme'
import { DrawnMenuSurface } from './DrawnMenuSurface'
import type { DrawnMenuMessage } from '@shared/page-menu'
import { lockDocumentDrops } from './surface'
import './forced-colors.css'
import './drawn-menu.css'

lockDocumentDrops()

function DrawnMenuPage() {
  // Read for what it sets on the root (language, contrast, motion) and for the appearance of the window the menu opens over (SPEC § 20.1); the menu itself does not wait for it, or the cover would hold the window with nothing drawn.
  useWindowScheme()
  const [menu, setMenu] = useState<DrawnMenuMessage | null>(null)
  useEffect(() => api().onDrawnMenu(setMenu), [])
  if (!menu) return null
  return <DrawnMenuSurface key={menu.token} menu={menu} choose={(id) => api().drawnMenuChoose(menu.token, id)} close={() => api().drawnMenuClose(menu.token)} />
}

mountRoot(<DrawnMenuPage />)
