import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { certificateManagerPaths, openCertificateManager } from './certificate-manager'

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('the certificate manager of the system', () => {
  it('is Keychain Access on macOS, certmgr on Windows, and nothing on Linux', () => {
    expect(certificateManagerPaths('darwin')[0]).toMatch(/Keychain Access\.app$/)
    expect(certificateManagerPaths('win32', 'D:\\Win')).toEqual(['D:\\Win\\System32\\certmgr.msc'])
    expect(certificateManagerPaths('linux')).toEqual([])
  })

  it('tries the next place when one does not open, and stops at the one that does', async () => {
    const open = vi.fn().mockResolvedValueOnce('no such file').mockResolvedValue('')
    expect(await openCertificateManager('darwin', open)).toBe(true)
    expect(open).toHaveBeenCalledTimes(2)
  })

  it('says it could not, when nothing opens or the system throws', async () => {
    expect(await openCertificateManager('win32', async () => 'refused')).toBe(false)
    expect(await openCertificateManager('win32', () => Promise.reject(new Error('gone')))).toBe(false)
    expect(console.warn).toHaveBeenCalledTimes(2)
  })
})
