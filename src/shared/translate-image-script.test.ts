import { describe, expect, it } from 'vitest'
import { paintLinesScript, placeLines, readShare, showLinesScript } from './translate-image-script'

describe('the translation laid over a picture', () => {
  it('places the lines of a picture taken of a part of the viewport', () => {
    expect(placeLines({ x: 0.5, y: 0.5, width: 0.5, height: 0.25 }, [{ text: 'a', x: 0.5, y: 0.5, width: 0.5, height: 1 }])).toEqual([{ text: 'a', x: 0.75, y: 0.625, width: 0.25, height: 0.25 }])
  })

  it('writes the lines as data, never as markup of the script, and as text in the page', () => {
    const code = paintLinesScript([{ text: '</script><img src=x onerror=alert(1)>', x: 0, y: 0, width: 1, height: 1 }])
    expect(code).not.toContain('</script>')
    expect(code).not.toContain('<img')
    expect(code).toContain('textContent')
    expect(code).not.toContain('innerHTML')
    expect(showLinesScript(false)).toContain("'none'")
  })

  it('takes only a part of the viewport a page answers', () => {
    expect(readShare({ x: 0, y: 0, width: 0.5, height: 0.5 })).toEqual({ x: 0, y: 0, width: 0.5, height: 0.5 })
    for (const bad of [null, 'x', {}, { x: 0, y: 0, width: 0, height: 1 }, { x: 2, y: 0, width: 1, height: 1 }, { x: '0', y: 0, width: 1, height: 1 }]) expect(readShare(bad), JSON.stringify(bad)).toBeNull()
  })
})
