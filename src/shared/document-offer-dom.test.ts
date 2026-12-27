// @vitest-environment happy-dom
// The band laid on a raw Markdown file, run as the script it is sent as: what the file says is text, never markup, and only web links are links.

import { beforeEach, describe, expect, it } from 'vitest'
import { markdownOfferScript } from './document-offer'
import { EDITABLE_PROBE } from './find-replace'

const words = { said: 'Ce fichier est du Markdown.', action: 'Mettre en forme', raw: 'Texte brut', close: 'Fermer' }
const run = (script: string): unknown => new Function(`return ${script}`)()
const main = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('.lo-main')!
const click = (): void => {
  const event = new MouseEvent('click', { bubbles: true })
  Object.defineProperty(event, 'isTrusted', { value: true })
  main().dispatchEvent(event)
}
const SOURCE = '# <img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1)) [good](https://ok.test/)'

beforeEach(() => {
  document.body.innerHTML = ''
  const pre = document.createElement('pre')
  pre.textContent = SOURCE
  document.body.append(pre)
})

describe('the Markdown band', () => {
  it('shows the file laid out as text and web links only, then gives the text back', () => {
    expect(run(markdownOfferScript(words, SOURCE))).toBe(true)
    click()
    const laid = document.querySelector('.lo-md')!
    expect(laid.querySelector('img')).toBeNull()
    expect(laid.querySelector('h1')?.textContent).toBe('<img src=x onerror=alert(1)>')
    expect([...laid.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://ok.test/'])
    expect(document.querySelector('pre')!.hidden).toBe(true)
    click()
    expect(document.querySelector('.lo-md')).toBeNull()
    expect(document.querySelector('pre')!.hidden).toBe(false)
  })

  it('does nothing for a click a script made', () => {
    run(markdownOfferScript(words, SOURCE))
    main().click()
    expect(document.querySelector('.lo-md')).toBeNull()
  })
})

describe('the probe of the fields to replace in', () => {
  it('finds a field or an editable region, not a read-only one', () => {
    document.body.innerHTML = '<input readonly><input type="password"><textarea disabled></textarea>'
    expect(run(EDITABLE_PROBE)).toBe(false)
    document.body.innerHTML = '<div contenteditable="true">a</div>'
    expect(run(EDITABLE_PROBE)).toBe(true)
  })
})
