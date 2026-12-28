import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ clipboard: {} }))
const { leavesWebForMachine } = await import('./electron-page-scripts')

describe('a page of the web and a local file', () => {
  it('is judged by the initiator too: an about:blank window written by the web is still the web', () => {
    expect(leavesWebForMachine('about:blank', 'file:///etc/passwd', 'https://evil.example')).toBe(true)
    expect(leavesWebForMachine('about:blank', 'devtools://devtools/x', 'https://evil.example')).toBe(true)
    expect(leavesWebForMachine('file:///a.html', 'file:///b.html', 'null')).toBe(false)
    expect(leavesWebForMachine('about:blank', 'https://a.example/', 'https://evil.example')).toBe(false)
  })
})
