// What the bubble of a hovered link says and where it goes (link-bubble.ts; SPEC § 6.2 and the shape of a message, § 4.9). The view that draws it:
// main/shell/link-bubble.test.ts.

import { describe, expect, it } from 'vitest'
import { LINK_BUBBLE, linkBubbleBounds, linkBubbleMaxWidth, linkBubbleText } from './link-bubble'

describe('the text of the bubble of a hovered link', () => {
  it('is the address whole, the scheme and the host included', () => {
    expect(linkBubbleText('https://exemple.fr/article?id=4#suite')).toBe('https://exemple.fr/article?id=4#suite')
    expect(linkBubbleText('http://exemple.fr/')).toBe('http://exemple.fr/')
  })

  it('is nothing when the pointer left the link, or for what is not an address', () => {
    expect(linkBubbleText('')).toBeNull()
    expect(linkBubbleText('   ')).toBeNull()
    expect(linkBubbleText(undefined)).toBeNull()
    expect(linkBubbleText(42)).toBeNull()
  })

  it('leaves out the characters that cannot be drawn, a line break among them', () => {
    expect(linkBubbleText('https://exemple.fr/a\nb\u0007c d')).toBe('https://exemple.fr/abcd')
    expect(linkBubbleText('\u0000\u001f')).toBeNull()
  })

  it('is cut to 400 characters, the last one a « … »', () => {
    const long = `https://exemple.fr/${'a'.repeat(1000)}`
    const text = linkBubbleText(long)!
    expect(text).toHaveLength(400)
    expect(text.endsWith('…')).toBe(true)
    expect(linkBubbleText(long.slice(0, 400))).toBe(long.slice(0, 400))
  })
})

describe('the place of the bubble', () => {
  const page = { x: 300, y: 80, width: 1000, height: 700 }
  const { shadow } = LINK_BUBBLE

  it('is the bottom left of the page, 12 px from its edges, 40 px high, with the band of its shadow around it', () => {
    expect(LINK_BUBBLE).toMatchObject({ margin: 12, height: 40 })
    expect(linkBubbleBounds(page, 220)).toEqual({ x: 312 - shadow, y: 80 + 700 - 12 - 40 - shadow, width: 220 + 2 * shadow, height: 40 + 2 * shadow })
  })

  it('is never wider than half the page', () => {
    expect(linkBubbleMaxWidth(1000)).toBe(500)
    expect(linkBubbleBounds(page, 900).width).toBe(500 + 2 * shadow)
    expect(linkBubbleMaxWidth(-5)).toBe(0)
  })

  it('goes to the bottom right when the pointer is where it would be, so that it never sits under the pointer', () => {
    const top = 80 + 700 - 12 - 40
    expect(linkBubbleBounds(page, 220, { x: 320, y: top + 10 }).x).toBe(300 + 1000 - 12 - 220 - shadow)
    // A pointer above it, or beside it, leaves it at the left.
    expect(linkBubbleBounds(page, 220, { x: 320, y: top - 1 }).x).toBe(312 - shadow)
    expect(linkBubbleBounds(page, 220, { x: 312 + 220, y: top + 10 }).x).toBe(312 - shadow)
  })
})

describe('what the bubble does not let pass for the host', () => {
  it('drops the name and password written before it', () => {
    expect(linkBubbleText('https://accounts.google.com:secret@evil.example/a')).toBe('https://evil.example/a')
  })

  it('cuts a very long host by its start, keeping the domain that owns it', () => {
    const text = linkBubbleText(`https://accounts.google.com.${'a'.repeat(60)}.evil.example/x`)!
    expect(text.startsWith('https://…')).toBe(true)
    expect(text).toContain('.evil.example/x')
    expect(text).not.toContain('accounts.google.com')
  })
})
