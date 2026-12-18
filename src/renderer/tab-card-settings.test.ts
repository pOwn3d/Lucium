// @vitest-environment happy-dom
// Settings › « Carte de survol des onglets »: the list of the actions of the card, changed by its buttons, its keys and the drag.

import { act, createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { UiSnapshot } from '@shared/ipc'
import type { Settings } from '@shared/model'
import { createInitialState, reduce } from '@shared/sidebar'
import { setLanguage, t } from '@shared/i18n'
import { TAB_CARD_ACTIONS } from '@shared/tab-card'
import { formatMemory } from '@shared/hover-card'
import { installBridge, mount, type Mounted } from './dom.test-support'
import { TabCardSettings } from './TabCardSettings'

let n = 0
const ctx = { now: 1, newId: () => `id${++n}` }
let mounted: Mounted | null = null
beforeEach(() => {
  setLanguage('fr')
  installBridge({ tabResources: () => Promise.resolve(null) })
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

function draw(tabCardActions: string[], runtime: object = { awake: true, muted: false, audible: false }, memory = false) {
  let state = createInitialState(ctx)
  state = reduce(state, { type: 'tab/open', url: 'https://lemonde.fr/page', spaceId: state.spaces[0]!.id }, ctx)
  state = reduce(state, { type: 'settings/update', patch: { tabCardActions: tabCardActions as never, showTabMemory: memory } }, ctx)
  const update = vi.fn<(patch: Partial<Settings>) => void>()
  mounted = mount(createElement(TabCardSettings, { snapshot: { state, runtime: { tabs: { [state.tabs[0]!.id]: runtime } }, private: false, platform: 'darwin' } as unknown as UiSnapshot, update }))
  const rows = () => [...mounted!.container.querySelectorAll<HTMLElement>('li[data-action]')]
  const key = (row: number, name: string, altKey = false) => act(() => void rows()[row]!.dispatchEvent(new KeyboardEvent('keydown', { key: name, altKey, bubbles: true, cancelable: true })))
  const press = (label: string) => act(() => mounted!.container.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!.click())
  return { update, rows, key, press, container: mounted.container }
}

describe('the actions of the card, in the settings', () => {
  it('lists the chosen ones in their order, the others to add, and « Fermer » always on the right', () => {
    const { rows, container } = draw(['copy', 'pin'])
    expect(rows().map((row) => row.dataset['action'])).toEqual(['copy', 'pin'])
    expect(container.querySelectorAll('li[data-other]')).toHaveLength(TAB_CARD_ACTIONS.length - 2)
    expect(container.querySelector('li.fixed')!.textContent).toContain(t('tab-card.toujours-a-droite'))
  })

  it('moves a row with ⌥↑ and ⌥↓, within the list only, and removes it with Suppr', () => {
    const { update, key } = draw(['copy', 'pin'])
    key(0, 'ArrowUp', true)
    key(1, 'ArrowDown', true)
    key(1, 'ArrowUp')
    expect(update).not.toHaveBeenCalled()
    key(1, 'ArrowUp', true)
    expect(update).toHaveBeenLastCalledWith({ tabCardActions: ['pin', 'copy'] })
    key(0, 'Delete')
    expect(update).toHaveBeenLastCalledWith({ tabCardActions: ['pin'] })
  })

  it('draws the icon of each action on its row, chosen, to add or « Fermer »', () => {
    const { container } = draw(['copy', 'pin'])
    for (const row of container.querySelectorAll('.tab-card-list li')) expect(row.querySelector('.tab-card-list-icon svg'), row.textContent!).not.toBeNull()
  })

  it('says what a row becomes on another tab, or when it is there', () => {
    const { container } = draw(['pin', 'sleep'])
    const note = (id: string) => container.querySelector(`li[data-action="${id}"] .tab-card-list-when, li[data-other="${id}"] .tab-card-list-when`)?.textContent
    expect([note('pin'), note('sleep'), note('mute'), note('copy')]).toEqual([
      t('tab-card.note-epingler', { name: t('ctx.desepingler') }),
      t('tab-card.note-veille', { name: t('sleep.reveiller') }),
      t('tab-card.note-son'),
      undefined
    ])
  })

  it('previews the actions that apply to the tab on screen, the places counted over those', () => {
    const chosen = ['pin', 'sleep', 'copy', 'readLater', 'mute', 'remind']
    const preview = (runtime: object) => {
      const { container } = draw(chosen, runtime)
      const shown = [...container.querySelectorAll<HTMLElement>('.tab-card-preview-bar [data-command]')].map((one) => one.dataset['command'])
      mounted!.unmount()
      return shown
    }
    expect(preview({ awake: true, muted: false, audible: false })).toEqual(['pin', 'sleep', 'copy', 'readLater', 'remind', 'close'])
    expect(preview({ awake: true, muted: false, audible: true })).toEqual(['pin', 'sleep', 'copy', 'readLater', 'more', 'close'])
  })

  it('shows under the name the site and the memory, as the card does', async () => {
    installBridge({ tabResources: () => Promise.resolve({ memoryMb: 81, cpuPercent: 1 }) })
    const { container } = draw(['pin'], undefined, true)
    await act(async () => void (await Promise.resolve()))
    expect(container.querySelector('.tab-card-preview-line')!.textContent).toBe(`lemonde.fr · ${formatMemory(81)}`)
  })

  it('adds an action at the end, removes one by its button, and restores the default', () => {
    const { update, press, container } = draw(['share'])
    press(t('tab-card.ajouter-name', { name: t('ctx.dupliquer') }))
    expect(update).toHaveBeenLastCalledWith({ tabCardActions: ['share', 'duplicate'] })
    press(t('tab-card.retirer-name', { name: `${t('keybindings.partager')}…` }))
    expect(update).toHaveBeenLastCalledWith({ tabCardActions: [] })
    act(() => [...container.querySelectorAll('button')].find((button) => button.textContent === t('tab-card.retablir'))!.click())
    expect(update).toHaveBeenLastCalledWith({ tabCardActions: ['pin', 'sleep', 'copy'] })
  })

  it('moves a dragged row where it is dropped', () => {
    const { update, rows } = draw(['copy', 'pin', 'share'])
    act(() => void rows()[2]!.dispatchEvent(new Event('dragstart', { bubbles: true })))
    act(() => void rows()[0]!.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true })))
    expect(update).toHaveBeenLastCalledWith({ tabCardActions: ['share', 'copy', 'pin'] })
  })

  it('marks where the fifth place begins only beyond five', () => {
    expect(draw(['pin', 'sleep', 'copy', 'duplicate', 'reload']).container.querySelector('li.beyond')).toBeNull()
    mounted!.unmount()
    expect(draw(['pin', 'sleep', 'copy', 'duplicate', 'reload', 'share']).container.querySelector('li.beyond')!.getAttribute('data-action')).toBe('reload')
  })
})
