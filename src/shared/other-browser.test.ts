import { describe, expect, it } from 'vitest'
import { OTHER_BROWSER_URL_MAX, otherBrowserAddress } from './other-browser'

describe('otherBrowserAddress', () => {
  it('keeps a web address as the page has it, its query and fragment included', () => {
    expect(otherBrowserAddress('https://example.org/a?b=1&utm_source=x#c')).toBe('https://example.org/a?b=1&utm_source=x#c')
    expect(otherBrowserAddress('http://localhost:3000/')).toBe('http://localhost:3000/')
  })

  it.each(['file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'view-source:https://example.org/', 'chrome://settings', 'lucium-ui://extensions/', 'mailto:a@example.org', '--renderer-cmd-prefix=x', '', 'https://', undefined, 42])(
    'refuses %s',
    (url) => expect(otherBrowserAddress(url)).toBeNull()
  )

  it('encodes what could split the address into several arguments', () => {
    expect(otherBrowserAddress('https://example.org/a b"c?q=d e')).toBe('https://example.org/a%20b%22c?q=d%20e')
  })

  it('refuses a quote that parsing keeps, in the host name', () => {
    expect(otherBrowserAddress('https://a"b.example.org/')).toBeNull()
  })

  it('leaves out the name and password of the address', () => {
    expect(otherBrowserAddress('https://name:word@example.org/x')).toBe('https://example.org/x')
  })

  it('refuses an address too long for a command line, before and after encoding', () => {
    const base = 'https://example.org/'
    const longest = base + 'a'.repeat(OTHER_BROWSER_URL_MAX - base.length)
    expect(otherBrowserAddress(longest)).toBe(longest)
    expect(otherBrowserAddress(`${longest}a`)).toBeNull()
    expect(otherBrowserAddress(base + ' a'.repeat(OTHER_BROWSER_URL_MAX / 3))).toBeNull()
  })
})
