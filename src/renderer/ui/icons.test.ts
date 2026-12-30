import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Icon, iconShapes } from './Icon'

const files = import.meta.glob('./icons/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('the icons of the new interface', () => {
  // The three others are `tidy`, and `reload-all` and `reload-space`: the buttons of the two scopes must not share a drawing with each other, nor with the reload of a page.
  it('are the 136 of the handoff, the tunnel of a proxy, the two captures of the capture menu and the reloads of a space and of every space, « Ranger », « Coller et aller », « Vider le cache », the bag of the store, the frame of the text of a scanned PDF and the eye that shows a password', () => {
    expect(Object.keys(files)).toHaveLength(147)
  })

  // Icon draws the shapes of a file and nothing else: anything more in a file would be lost without a word.
  it('hold shapes only, on the 16 grid, in the colour of the text', () => {
    const wrong = Object.entries(files).filter(([, svg]) => {
      const elements = [...svg.matchAll(/<([a-zA-Z][\w:-]*)/g)].map((match) => match[1]!)
      return (
        !svg.includes('viewBox="0 0 16 16"') ||
        !svg.includes('width="16" height="16"') ||
        !svg.includes('stroke="currentColor"') ||
        !svg.includes('stroke-width="1.5"') ||
        elements.some((element) => !['svg', 'title', 'path', 'circle', 'rect'].includes(element)) ||
        /\son\w+=|href=|style=|url\(|#[0-9a-f]{3,8}\b/i.test(svg)
      )
    })
    expect(wrong.map(([name]) => name)).toEqual([])
  })

  // One family: line only. A dot (fill with stroke none) is a point of the line; a solid shape is the mark of an active state (§ 3), two icons only.
  it('are lines, but star-filled and theme-auto', () => {
    const solid = Object.keys(files)
      .map((path) => path.replace('./icons/lucium-', '').replace('.svg', ''))
      .filter((name) => iconShapes(name).some(({ props }) => props.fill === 'currentColor' && props.stroke !== 'none'))
    expect(solid.sort()).toEqual(['star-filled', 'theme-auto'])
  })

  it('are drawn whole: every shape of every file, with its attributes', () => {
    const lost = Object.entries(files).filter(([path, svg]) => iconShapes(path.replace('./icons/lucium-', '').replace('.svg', '')).length !== (svg.match(/<(path|circle|rect)\b/g) ?? []).length)
    expect(lost.map(([path]) => path)).toEqual([])
    expect(iconShapes('info').at(-1)).toEqual({ tag: 'circle', props: { cx: '8', cy: '5.4', r: '.75', fill: 'currentColor', stroke: 'none' } })
  })

  it('are drawn at the size asked, hidden from screen readers, without the French title of the file', () => {
    const markup = renderToStaticMarkup(createElement(Icon, { name: 'check', size: 20 }))
    expect(markup).toContain('width="20" height="20"')
    expect(markup).toContain('aria-hidden="true"')
    expect(markup).toContain('<path d="m3.5 8.5 3 3 6-7">')
    expect(markup).not.toContain('<title>')
  })

  // The broom chosen for « Vider le cache du site et actualiser »: handle, head, two bristles.
  it('draw « cache-clear » as a broom', () => {
    expect(iconShapes('cache-clear').map(({ props }) => props.d)).toEqual(['M8 1.75v5.5', 'M5.5 7.25h5l2 6.5h-9z', 'M6.6 13.75l.4-2.5M9.4 13.75l-.4-2.5'])
  })

  // The tunnel of the designer (mock-up PX01) for the proxy of an extension: two arches and the road. Not the shield, which is the protection of the site.
  it('draw « proxy » as a tunnel', () => {
    expect(iconShapes('proxy').map(({ props }) => props.d)).toEqual(['M2.25 13V8.5a5.75 5.75 0 0 1 11.5 0V13', 'M5.5 13V8.5a2.5 2.5 0 0 1 5 0V13', 'M1.5 13.25h13'])
  })

  it('refuse a name that has no file', () => {
    expect(() => iconShapes('nothing-of-the-kind')).toThrow('no icon named')
  })
})
