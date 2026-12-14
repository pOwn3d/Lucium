import { describe, expect, it, vi } from 'vitest'
import type { Note } from '@shared/notes'
import { remindSiteNotes, type SiteReminderHost } from './site-note-reminder'

const note: Note = { id: 'a', text: 'x', createdAt: 1, updatedAt: 1, link: { kind: 'site', host: 'example.com' } }

function host(over: Partial<SiteReminderHost> = {}): SiteReminderHost {
  return { settings: { notes: true, notesSiteReminder: true }, privateWindow: false, read: () => [note], busy: false, reminded: new Set(), show: vi.fn(), openNotes: vi.fn(), ...over }
}

describe('the notice of the notes of a site', () => {
  it('shows once per site, with a button that opens the notes', () => {
    const window = host()
    remindSiteNotes({ url: 'https://example.com/' }, window)
    remindSiteNotes({ url: 'https://example.com/b' }, window)
    expect(window.show).toHaveBeenCalledOnce()
    const [message, action] = vi.mocked(window.show).mock.calls[0]!
    expect(message).toContain('example.com')
    action.run()
    expect(window.openNotes).toHaveBeenCalledOnce()
  })

  it('never takes the place of a notice on screen, and comes at the next page instead', () => {
    const window = host({ busy: true })
    remindSiteNotes({ url: 'https://example.com/' }, window)
    expect(window.show).not.toHaveBeenCalled()
    expect([...window.reminded]).toEqual([])
  })
})
