// @vitest-environment happy-dom
// The symbols of Lucium as a space wears them (planche A10): kept by the state, drawn by the mark, and picked under the icon of the space.

import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { createInitialState, reduce } from '@shared/sidebar'
import { choiceOf, choicePatch, spaceIconKind } from '@shared/space-icon'
import { button, click, mount, type Mounted } from './dom.test-support'

const holder = vi.hoisted(() => ({ actions: [] as unknown[], snapshot: null as unknown }))
vi.mock('./api', () => ({ api: () => ({ dispatch: (action: unknown) => (holder.actions.push(action), Promise.resolve()), spaceImage: () => Promise.resolve({ ok: false }) }), useSnapshot: () => holder.snapshot }))

import { SpaceIconPopover } from './SpaceIconPopover'
import { SpaceMark } from './SpaceMark'

const ctx = { now: 1, newId: () => 'id' }
const state = createInitialState(ctx)
const space = state.spaces[0]!
let mounted: Mounted | null = null

beforeEach(() => {
  setLanguage('fr')
  holder.actions.length = 0
  holder.snapshot = { state }
})
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the symbol of a space', () => {
  it('is worn only when it is one of the list', () => {
    const worn = reduce(state, { type: 'space/update', id: space.id, patch: { iconKind: 'symbol', iconSymbol: 'book' } }, ctx).spaces[0]!
    expect([spaceIconKind(worn), worn.iconSymbol]).toEqual(['symbol', 'book'])
    const bad = reduce(state, { type: 'space/update', id: space.id, patch: { iconKind: 'symbol', iconSymbol: '../x' } }, ctx).spaces[0]!
    expect([spaceIconKind(bad), bad.iconSymbol]).toEqual(['emoji', undefined])
    expect(choicePatch({ ...choiceOf(space), kind: 'symbol' })).toEqual({ iconKind: 'emoji' })
  })

  it('is drawn in place of the emoji', () => {
    mounted = mount(createElement(SpaceMark, { space: { ...space, iconKind: 'symbol', iconSymbol: 'book' }, className: 'header' }))
    expect(mounted.container.querySelector('.space-symbol svg')).not.toBeNull()
    expect(mounted.container.textContent).toBe('')
  })

  it('is picked under the icon of the space, and « Aucune icône » gives the initial back', async () => {
    mounted = mount(createElement(SpaceIconPopover, { spaceId: space.id, anchor: { x: 10, y: 10, width: 20, height: 20 } }))
    const box = mounted.container
    expect([...box.querySelectorAll('.ip-seg button')].map((each) => each.textContent)).toEqual([t('icon-picker.symboles'), t('icon-picker.emoji')])
    await click(button(box, t('icon-picker.symboles')))
    expect(holder.actions).toEqual([])
    await click(box.querySelector(`[aria-label="${t('icon-picker.symbole-book')}"]`)!)
    expect(holder.actions.at(-1)).toEqual({ type: 'space/update', id: space.id, patch: { iconKind: 'symbol', iconSymbol: 'book' } })
    await click(button(box, t('icon-picker.aucune-icone')))
    expect(holder.actions.at(-1)).toMatchObject({ type: 'space/update', patch: { iconKind: 'letter', iconLetter: space.name.slice(0, 1).toUpperCase() } })
  })

  // The popover has no tab for letters or a picture: it shows the emoji, offers nothing of the other two and leaves what the space wears.
  it.each([
    ['letters', { iconKind: 'letter', iconLetter: 'AC' }],
    ['a picture', { iconKind: 'image', image: '0123456789abcdef01234567.png' }]
  ] as const)('opens on the emoji for a space that wears %s, without changing it', (_name, worn) => {
    const popover = () => createElement(SpaceIconPopover, { spaceId: space.id, anchor: { x: 10, y: 10, width: 20, height: 20 } })
    const wearing = { state: { ...state, spaces: [{ ...space, ...worn }] } }
    const check = () => {
      const box = mounted!.container
      expect(box.querySelector('.ip-seg button[aria-pressed="true"]')?.textContent).toBe(t('icon-picker.emoji'))
      expect(box.querySelector('.ip-grid')).not.toBeNull()
      expect(box.querySelector('.ip-drop, .ip-letter')).toBeNull()
      expect(holder.actions).toEqual([])
    }
    holder.snapshot = wearing
    mounted = mount(popover())
    check()
    // And when the space takes it while the popover is open.
    mounted.unmount()
    holder.snapshot = { state }
    mounted = mount(popover())
    holder.snapshot = wearing
    mounted.rerender(popover())
    check()
  })
})
