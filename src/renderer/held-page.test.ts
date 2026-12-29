// @vitest-environment happy-dom
// The place of a page that waits for the user at a launch: it says why, and its button asks for the page as a click on its tab does.

import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'
import { click, mount, type Mounted } from './dom.test-support'
import { HeldPage } from './HeldPage'

const dispatch = vi.hoisted(() => vi.fn(async (_action: unknown) => undefined))
vi.mock('./api', () => ({ api: () => ({ dispatch }) }))

let mounted: Mounted | null = null
afterEach(() => {
  mounted?.unmount()
  mounted = null
})

describe('the place of a held page', () => {
  it('loads nothing by itself, and asks for the page of its tab on a click', async () => {
    mounted = mount(createElement(HeldPage, { tabId: 'shown' }))
    expect(mounted.container.textContent).toContain(t('held-page.titre'))
    expect(dispatch).not.toHaveBeenCalled()
    await click(mounted.container.querySelector('button')!)
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: 'tab/select', id: 'shown' })
  })
})
