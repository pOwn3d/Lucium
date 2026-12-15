// @vitest-environment happy-dom
// A .lucium-boost dropped on the zone of the settings is read by the zone itself: with the real lock of the document, nothing opens in a tab.

import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { TAKES_FILES_ATTRIBUTE, lockDocumentDrops } from './surface'

const bridge = {
  pathOfDroppedFile: vi.fn(() => '/Users/x/calme.lucium-boost'),
  openLocalFiles: vi.fn(),
  boostShare: vi.fn(() => new Promise(() => {})),
  dispatch: () => Promise.resolve(),
}
vi.mock('./api', () => ({ api: () => bridge }))

import { CommunityDropZone } from './CommunityImport'

async function mount() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  lockDocumentDrops(document, () => bridge as never)
  const root = createRoot(host)
  await act(async () => root.render(createElement(CommunityDropZone, { disabled: false })))
  // The zone asks once for a file the system opened, as it appears; what the test checks is what a drop asks.
  expect(bridge.boostShare).toHaveBeenCalledWith({ kind: 'take-opened-file' })
  bridge.boostShare.mockClear()
  return host.querySelector('.ci-drop') as HTMLElement
}

describe('the community drop zone', () => {
  it('takes the files dropped on it itself', async () => {
    const zone = await mount()
    expect(zone.hasAttribute(TAKES_FILES_ATTRIBUTE)).toBe(true)
  })

  it('opens the import and no tab when a file is dropped, with the real lock of the document', async () => {
    const zone = await mount()
    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files: [{ name: 'calme.lucium-boost' }], dropEffect: 'none', getData: () => '' } })
    await act(async () => void zone.dispatchEvent(event))
    expect(bridge.boostShare).toHaveBeenCalledExactlyOnceWith({ kind: 'read-community-file', path: '/Users/x/calme.lucium-boost' })
    expect(bridge.openLocalFiles).not.toHaveBeenCalled()
  })
})
