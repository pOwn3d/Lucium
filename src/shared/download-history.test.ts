import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { downloadsAfterForgetting, keptDownloads, keptOrigin, readKeptDownloads } from './download-history'
import { setLanguage } from './i18n'
import type { DownloadInfo } from './model'

const row = (patch: Partial<DownloadInfo> = {}): DownloadInfo => ({ id: 'dl-1', profileId: 'default', filename: 'a.pdf', url: 'https://www.files.example/get/a.pdf?token=SECRET#x', path: '/downloads/a.pdf', state: 'completed', receivedBytes: 20, totalBytes: 0, startedAt: 1000, ...patch })
const always = () => true
const isPath = (path: string) => path.startsWith('/')

describe('the finished downloads kept for the next launch', () => {
  it('keeps the name, the place, the date and the origin, and never what follows the path of the address', () => {
    const [kept] = keptDownloads([row({ mimeType: 'application/pdf', unmarked: true })], always)
    expect(kept).toEqual({ profileId: 'default', filename: 'a.pdf', path: '/downloads/a.pdf', url: 'https://www.files.example/get/a.pdf', totalBytes: 20, startedAt: 1000, mimeType: 'application/pdf', unmarked: true })
  })

  it.each([
    ['a private row', row({ private: true })],
    ['a file opened without being kept', row({ temporary: true })],
    ['a download that still runs', row({ state: 'progressing' })],
    ['a download that stopped', row({ state: 'interrupted' })],
    ['a cancelled download', row({ state: 'cancelled' })],
    ['a row whose profile is not known', row({ profileId: undefined })]
  ])('keeps nothing of %s', (_name, one) => {
    expect(keptDownloads([one], always)).toEqual([])
  })

  it('keeps nothing of a profile whose history is off', () => {
    expect(keptDownloads([row(), row({ profileId: 'work' })], (id) => id !== 'work').map((d) => d.profileId)).toEqual(['default'])
  })

  it('gives the rows back finished, under ids of their own', () => {
    const [back] = readKeptDownloads(JSON.parse(JSON.stringify(keptDownloads([row()], always))), isPath, 50)
    expect(back).toMatchObject({ id: 'kept-1', kept: true, state: 'completed', filename: 'a.pdf', path: '/downloads/a.pdf', totalBytes: 20, startedAt: 1000 })
  })

  it('leaves out a line of the file that is not one of ours, and stops at the size of the list', () => {
    const good = keptDownloads([row()], always)[0]!
    const bad = [null, 4, {}, { ...good, path: 'a.pdf' }, { ...good, filename: '' }, { ...good, startedAt: '1000' }, { ...good, totalBytes: -1 }, { ...good, profileId: 'x'.repeat(5000) }]
    expect(readKeptDownloads(bad, isPath, 50)).toEqual([])
    expect(readKeptDownloads('text', isPath, 50)).toEqual([])
    expect(readKeptDownloads([good, good, good], isPath, 2)).toHaveLength(2)
    expect(readKeptDownloads([{ ...good, url: 'javascript:alert(1)' }], isPath, 1)[0]!.url).toBe('')
  })
})

describe('downloadsAfterForgetting', () => {
  const rows = [row({ id: 'a' }), row({ id: 'b', startedAt: 2000, url: 'https://other.example/b' }), row({ id: 'c', profileId: 'work' }), row({ id: 'd', state: 'progressing' }), row({ id: 'e', state: 'interrupted' }), row({ id: 'f', state: 'cancelled' })]
  const left = (what: Parameters<typeof downloadsAfterForgetting>[1]) => downloadsAfterForgetting(rows, what).map((d) => d.id)

  it('takes the finished rows of the profile, and leaves what still runs or can be resumed', () => {
    expect(left({ profileId: 'default' })).toEqual(['c', 'd', 'e'])
  })

  it('takes those of one site, or of one span', () => {
    expect(left({ profileId: 'default', site: { host: 'files.example', subdomains: true } })).toEqual(['b', 'c', 'd', 'e'])
    expect(left({ profileId: 'default', from: 1500, to: 2500 })).toEqual(['a', 'c', 'd', 'e', 'f'])
    expect(left({ profileId: 'default', from: 0, to: 2000 })).toEqual(['b', 'c', 'd', 'e'])
  })

  it('gives the same list back when nothing goes', () => {
    expect(downloadsAfterForgetting(rows, { profileId: 'nobody' })).toBe(rows)
  })
})

describe('keptOrigin', () => {
  beforeEach(() => setLanguage('fr'))
  afterEach(() => setLanguage('en'))
  const now = new Date(2026, 11, 29, 10, 0).getTime()
  it('says where a file of an earlier launch came from and when, and nothing of a download of this launch', () => {
    const yesterday = new Date(2026, 11, 28, 18, 0).getTime()
    expect(keptOrigin(row({ kept: true, startedAt: yesterday }), now)).toBe('files.example · hier')
    expect(keptOrigin(row({ kept: true, url: '', startedAt: yesterday }), now)).toBe('hier')
    expect(keptOrigin(row({ startedAt: yesterday }), now)).toBe('')
  })
})
