import { describe, expect, it } from 'vitest'
import { isMailHandlerTemplate, mailHandlerAddress, mailHandlerTemplate } from './mail-handler'

const SERVICE = 'https://mail.example/compose?to=%s'

describe('the address of a web mail service', () => {
  it('is https with a %s and a host of its own', () => {
    expect(isMailHandlerTemplate(SERVICE)).toBe(true)
    expect(isMailHandlerTemplate('https://mail.example/?u=%s&again=%s')).toBe(true)
  })

  it.each([
    ['http, which is not private', 'http://mail.example/?u=%s'],
    ['no %s', 'https://mail.example/compose'],
    ['a %s in the host, which would let a link choose the site', 'https://%s.example/'],
    ['a %s as the whole host', 'https://%s/'],
    ['a name and a password', 'https://me:secret@mail.example/?u=%s'],
    ['a space', 'https://mail.example/?u=%s x'],
    ['another scheme', 'javascript:alert(%s)'],
    ['nothing', ''],
    ['something that is not text', 42]
  ])('is refused with %s', (_why, value) => {
    expect(isMailHandlerTemplate(value)).toBe(false)
  })

  it('is refused when it is too long', () => {
    expect(isMailHandlerTemplate(`https://mail.example/?u=%s&${'a'.repeat(2100)}`)).toBe(false)
  })
})

describe('the choice of the user', () => {
  it('is off by default, whatever the address', () => {
    expect(mailHandlerTemplate({ mailtoWebHandler: false, mailtoWebHandlerUrl: SERVICE })).toBeNull()
  })
  it('is on only with a usable address', () => {
    expect(mailHandlerTemplate({ mailtoWebHandler: true, mailtoWebHandlerUrl: SERVICE })).toBe(SERVICE)
    expect(mailHandlerTemplate({ mailtoWebHandler: true, mailtoWebHandlerUrl: '' })).toBeNull()
    expect(mailHandlerTemplate({ mailtoWebHandler: true, mailtoWebHandlerUrl: 'http://mail.example/?u=%s' })).toBeNull()
  })
})

describe('where a mail link opens', () => {
  it('puts the whole link, percent-encoded, in place of %s', () => {
    expect(mailHandlerAddress(SERVICE, 'mailto:a@b.example?subject=Hi there&body=x%26y')).toBe(
      'https://mail.example/compose?to=mailto%3Aa%40b.example%3Fsubject%3DHi%20there%26body%3Dx%2526y'
    )
  })
  it('keeps a link from changing the host, even with characters that look like a path', () => {
    const address = mailHandlerAddress(SERVICE, 'mailto:a@evil.example/../@x.example')
    expect(new URL(address!).origin).toBe('https://mail.example')
  })
  it('is null without a service and for a link that is not a mail link', () => {
    expect(mailHandlerAddress(null, 'mailto:a@b.example')).toBeNull()
    expect(mailHandlerAddress(SERVICE, 'tel:+33123456789')).toBeNull()
  })
})
