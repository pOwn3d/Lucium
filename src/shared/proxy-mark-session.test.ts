import { describe, expect, it } from 'vitest'
import { proxyMarkIsDue, rememberProxyMark } from './proxy-mark-session'

describe('the banner of the proxy of an extension, once per launch', () => {
  it('is due the first time, then never again for the same profile and extension', () => {
    const seen = new Set<string>()
    expect(proxyMarkIsDue(seen, 'default', 'ext-a')).toBe(true)
    rememberProxyMark(seen, 'default', 'ext-a')
    expect(proxyMarkIsDue(seen, 'default', 'ext-a')).toBe(false)
  })

  it('is due again for another extension or another profile', () => {
    const seen = rememberProxyMark(new Set<string>(), 'default', 'ext-a')
    expect(proxyMarkIsDue(seen, 'default', 'ext-b')).toBe(true)
    expect(proxyMarkIsDue(seen, 'work', 'ext-a')).toBe(true)
  })

  it('does not mix a profile and an extension whose names join the same way', () => {
    const seen = rememberProxyMark(new Set<string>(), 'a', 'bc')
    expect(proxyMarkIsDue(seen, 'ab', 'c')).toBe(true)
  })
})
