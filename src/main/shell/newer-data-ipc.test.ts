// « Afficher la copie » of the sheet of data written by a more recent version: the message carries nothing, the guard of the window comes first, and the main
// process shows the copy it made only while that sheet is the panel on screen.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Channel } from '@shared/ipc'

vi.mock('electron', () => ({ shell: { showItemInFolder: vi.fn() } }))

import { registerNewerDataIpc } from './newer-data-ipc'
import { reportPersistenceNotice, takePersistenceNotices } from '../persistence-notices'
import { announcePersistenceNotices } from './announce-persistence'

type Listener = (event: { sender: unknown }, ...args: unknown[]) => void

function setup(panel: string | null, allowed = true) {
  let listener: Listener | null = null
  let channel = ''
  const ipc = {
    on: (name: string, fn: Listener) => {
      channel = name
      listener = fn
    },
    handle: () => undefined
  }
  const reveal = vi.fn<(path: string) => void>()
  const guard = vi.fn(() => allowed)
  registerNewerDataIpc(ipc as never, guard, { currentPanel: () => panel as never }, reveal)
  return { channel: () => channel, send: (...args: unknown[]) => listener!({ sender: {} }, ...args), reveal, guard }
}

beforeEach(() => void takePersistenceNotices())

describe('the channel that shows the copy of a more recent version', () => {
  const remember = () => {
    const stop = announcePersistenceNotices({ isDestroyed: () => false, isVisible: () => true } as never, () => null, { whenReady: () => undefined, open: () => true })
    reportPersistenceNotice({ kind: 'older-version', file: 'state.json', copy: '/data/copy-1', writer: '2.0.0', running: '1.0.0' })
    stop()
  }

  it('is the one declared for it, and shows the copy noted by the main process while the sheet is on screen', () => {
    remember()
    const { channel, send, reveal } = setup('newerdata')
    expect(channel()).toBe(Channel.revealNewerDataCopy)
    send()
    expect(reveal.mock.calls).toEqual([['/data/copy-1']])
  })

  it('ignores what the window sends along: no path of the message is ever shown', () => {
    remember()
    const { send, reveal } = setup('newerdata')
    send('/etc/passwd', { path: '/home/someone/.ssh' })
    expect(reveal.mock.calls).toEqual([['/data/copy-1']])
  })

  it('shows nothing while another panel is on screen', () => {
    remember()
    const { send, reveal } = setup('commandbar')
    send()
    const none = setup(null)
    none.send()
    expect(reveal).not.toHaveBeenCalled()
    expect(none.reveal).not.toHaveBeenCalled()
  })

  it('asks the guard of the window first, and shows nothing when it refuses (a locked application, a page)', () => {
    remember()
    const { send, reveal, guard } = setup('newerdata', false)
    send()
    expect(guard).toHaveBeenCalledTimes(1)
    expect(reveal).not.toHaveBeenCalled()
  })
})
