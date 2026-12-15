import { describe, expect, it } from 'vitest'
import { downloadProgress, progressBarValue } from './download-progress'
import type { DownloadInfo } from './model'

let n = 0
const row = (patch: Partial<DownloadInfo> = {}): DownloadInfo => ({ id: `dl-${++n}`, filename: 'f.zip', url: 'https://example.org/f.zip', path: '/tmp/f.zip', state: 'progressing', receivedBytes: 25, totalBytes: 100, startedAt: 1, ...patch })

describe('downloadProgress', () => {
  it('has no bar without a download', () => {
    expect(downloadProgress([])).toEqual({ fraction: null })
  })

  it('is the share received of one running download', () => {
    expect(downloadProgress([row()])).toEqual({ fraction: 0.25 })
  })

  it('adds up what is received and what is expected across downloads', () => {
    // (25 + 300) / (100 + 900), not the mean of the two shares.
    expect(downloadProgress([row(), row({ receivedBytes: 300, totalBytes: 900 })])).toEqual({ fraction: 0.325 })
  })

  it.each([0, -1])('is indeterminate when a size is unknown (%i)', (totalBytes) => {
    expect(downloadProgress([row({ totalBytes })])).toEqual({ fraction: 'indeterminate' })
    expect(downloadProgress([row(), row({ totalBytes })])).toEqual({ fraction: 'indeterminate' })
  })

  it('keeps the bar for a paused download', () => {
    expect(downloadProgress([row({ paused: true })])).toEqual({ fraction: 0.25 })
  })

  it('never counts a private download', () => {
    expect(downloadProgress([row({ private: true })])).toEqual({ fraction: null })
    expect(downloadProgress([row(), row({ private: true, receivedBytes: 100 })])).toEqual({ fraction: 0.25 })
    expect(downloadProgress([row(), row({ private: true, totalBytes: 0 })])).toEqual({ fraction: 0.25 })
  })

  it.each(['completed', 'cancelled', 'interrupted'] as const)('has no bar once a download is %s', (state) => {
    expect(downloadProgress([row({ state })])).toEqual({ fraction: null })
  })

  it('stays between 0 and 1', () => {
    expect(downloadProgress([row({ receivedBytes: 0 })])).toEqual({ fraction: 0 })
    expect(downloadProgress([row({ receivedBytes: 100 })])).toEqual({ fraction: 1 })
    expect(downloadProgress([row({ receivedBytes: 150 })])).toEqual({ fraction: 1 })
  })
})

describe('progressBarValue', () => {
  it('removes, measures or leaves the bar without a measure', () => {
    expect(progressBarValue({ fraction: null })).toBe(-1)
    expect(progressBarValue({ fraction: 0.4 })).toBe(0.4)
    expect(progressBarValue({ fraction: 'indeterminate' })).toBe(2)
  })
})
