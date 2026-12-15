import { describe, expect, it } from 'vitest'
import { findMenuEntry, requestOf, submenuLabels } from './smoke-kit'

interface Entry {
  label?: string
  id?: string
  submenu?: Entry[]
}

const menu: Entry[] = [
  { label: 'Renommer…', id: 'first' },
  { label: 'Plus', submenu: [{ label: 'Mettre en veille', submenu: [{ label: 'Mettre en veille', id: 'leaf' }, {}] }, { label: 'Renommer…', id: 'under' }, { label: 'Déplacer vers la fenêtre', submenu: [] }] }
]

describe('reading a menu in the engine checks', () => {
  it('finds an entry that went into « Plus », the first level before what is under it', () => {
    expect(findMenuEntry(menu, 'Renommer…')?.id).toBe('first')
    expect(findMenuEntry(menu.slice(1), 'Renommer…')?.id).toBe('under')
    expect(findMenuEntry(menu, 'Fermer')).toBeUndefined()
  })

  it('takes the plain entry before a submenu of the same name, and a submenu when that is all there is', () => {
    expect(findMenuEntry(menu, 'Mettre en veille')?.id).toBe('leaf')
    expect(findMenuEntry(menu, 'Déplacer vers la fenêtre')?.label).toBe('Déplacer vers la fenêtre')
  })

  it('lists the labels of a submenu, and nothing for a submenu that is not there', () => {
    expect(submenuLabels(menu[1]!.submenu!, 'Mettre en veille')).toEqual(['Mettre en veille', '——'])
    expect(submenuLabels(menu, 'Renommer…')).toEqual([])
  })

  it('compares what was asked of the layer, without the page sides the main process adds', () => {
    expect(requestOf({ panel: 'tab', focus: 'name', page: { left: 280, right: 10 } })).toBe(JSON.stringify({ panel: 'tab', focus: 'name' }))
    expect(requestOf({ panel: 'tab', focus: 'icon' })).not.toBe(JSON.stringify({ panel: 'tab', focus: 'name' }))
    expect(requestOf(null)).toBe('null')
  })
})
