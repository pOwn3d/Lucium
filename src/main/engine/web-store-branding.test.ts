// The library puts the name of the application in place of « Chrome » on the buttons of the store's pages (patches/electron-chrome-web-store): the
// installed function is run here over stand-ins of the page.

import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const preload = readFileSync(createRequire(import.meta.url).resolve('electron-chrome-web-store/preload'), 'utf8')

function branded(label: string): string {
  const source = /function updateBranding\(appName\) \{[\s\S]*?\n {2}\}\n/.exec(preload)?.[0]
  if (!source) throw new Error('updateBranding is not in the preload of the store any more')
  const button = { innerText: label }
  const run = new Function('document', 'requestAnimationFrame', 'setTimeout', `${source}\nupdateBranding('Lucium')`)
  run({ querySelectorAll: () => [button] }, (frame: () => void) => frame(), (later: () => void) => later())
  return button.innerText
}

describe('the button of the store', () => {
  it.each([
    ['Ajouter à Google Chrome', 'Ajouter à Lucium'],
    ['Add to Chrome', 'Add to Lucium'],
    ['Añadir a Chrome', 'Añadir a Lucium']
  ])('« %s » names Lucium alone', (label, wanted) => {
    expect(branded(label)).toBe(wanted)
  })
})
