import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ Menu: { buildFromTemplate: (template: unknown) => template } }))

import { lockedMenuTemplate } from './lock-menu'

interface Entry {
  label?: string
  role?: string
  type?: string
  click?: unknown
  submenu?: Entry[]
}

const flat = (items: Entry[]): Entry[] => items.flatMap((item) => [item, ...(item.submenu ? flat(item.submenu) : [])])

describe('the menu bar of a locked application', () => {
  const template = lockedMenuTemplate() as Entry[]

  it('holds only the system’s own entries (roles): nothing of ours that could show or change what is hidden', () => {
    for (const item of flat(template)) {
      if (item.type === 'separator' || item.submenu) continue
      expect(item.role, `${item.label} is not a role of the system`).toBeDefined()
      expect(item.click, `${item.label} has an action of ours`).toBeUndefined()
    }
  })

  it('keeps quitting, hiding, editing (the phrase is typed and pasted) and the Window menu (⌘M, ⌘W)', () => {
    const roles = flat(template).map((item) => item.role)
    for (const role of ['quit', 'hide', 'paste', 'selectAll', 'window', 'minimize']) expect(roles).toContain(role)
  })

  it('names the entries of the Window menu itself: « Minimize » and « Bring All to Front » stay English when the role alone fills them in', () => {
    const windowMenu = template.find((item) => item.role === 'window')!
    expect(windowMenu.label).toBe('Fenêtre')
    expect((windowMenu.submenu ?? []).filter((item) => item.type !== 'separator').map((item) => item.label)).toEqual(['Réduire', 'Zoom', 'Tout ramener au premier plan'])
  })

  it('offers no tab, no history, no space, no settings and no new window', () => {
    const labels = flat(template).map((item) => item.label ?? '')
    for (const fragment of ['onglet', 'fenêtre privée', 'Nouvelle', 'Historique', 'Réglages', 'Espace']) {
      expect(labels.filter((label) => label.includes(fragment)), fragment).toEqual([])
    }
  })
})
