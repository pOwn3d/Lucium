import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => new Proxy({}, { get: () => ({}) }))
const { applicationPicker } = await import('./download-ui')

describe('the box that chooses an application', () => {
  it('starts where each system keeps them and filters on its kind', () => {
    expect(applicationPicker('darwin')).toEqual({ defaultPath: '/Applications', extension: 'app' })
    expect(applicationPicker('win32', 'D:\\Programs')).toEqual({ defaultPath: 'D:\\Programs', extension: 'exe' })
    expect(applicationPicker('win32', '')).toEqual({ defaultPath: 'C:\\Program Files', extension: 'exe' })
    expect(applicationPicker('linux')).toEqual({ defaultPath: '/usr/share/applications', extension: 'desktop' })
  })
})
