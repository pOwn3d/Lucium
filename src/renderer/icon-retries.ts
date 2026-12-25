// `UiSnapshot.iconRetries` for the icons of the rows (SidebarRows.tsx `Favicon`): read once at the root of the window that draws the sidebar,
// and handed down, so that hundreds of rows do not each follow the snapshot. Where nothing provides it, it is 0: a surface opened for a moment
// asks for its pictures anew anyway.

import { createContext, createElement, type ReactNode } from 'react'
import { useIconRetries } from './api'

export const IconRetriesContext = createContext(0)

export function IconRetries({ children }: { children: ReactNode }) {
  return createElement(IconRetriesContext.Provider, { value: useIconRetries() }, children)
}
