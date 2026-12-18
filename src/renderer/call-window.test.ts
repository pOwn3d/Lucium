// @vitest-environment happy-dom
// The band of the call mini window and what stays in the window of the tab: their buttons ask for the right thing, the warning shows only with a share.

import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '@shared/i18n'

const asked = vi.hoisted(() => [] as unknown[][])
const main = vi.hoisted(() => ({ listener: null as null | ((state: unknown) => void) }))
vi.mock('./api', () => ({
  api: () => ({
    floatingVideoTab: (...args: unknown[]) => void asked.push(args),
    onCallWindowState: (listener: (state: unknown) => void) => {
      main.listener = listener
      return () => undefined
    }
  })
}))

const { CallBand, CallWindowBand } = await import('./CallWindowBand')
const { CallAway } = await import('./CallAway')

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const roots: Array<() => void> = []
function render(element: ReturnType<typeof createElement>): HTMLElement {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  act(() => root.render(element))
  roots.push(() => act(() => root.unmount()))
  return host
}
afterEach(() => {
  for (const unmount of roots.splice(0)) unmount()
  asked.length = 0
})

const click = (host: HTMLElement, name: string) => {
  const button = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name)!
  act(() => button.click())
}

describe('the band of the call mini window', () => {
  it('names the site, and goes back or closes', () => {
    const sent: unknown[] = []
    const host = render(createElement(CallBand, { state: { site: 'zoom.us', warning: false }, act: (command) => void sent.push(command) }))
    expect(host.textContent).toContain(t('call-window.en-cours'))
    expect(host.textContent).toContain('zoom.us')
    expect(host.textContent).not.toContain(t('call-window.partage'))
    click(host, t('floating-video.revenir-a-l-onglet'))
    click(host, t('call-window.fermer'))
    expect(sent).toEqual([{ kind: 'back' }, { kind: 'close' }])
  })

  it('heads a page that is in no call with its title and its site, and closes the floating window', () => {
    const host = render(createElement(CallBand, { state: { site: 'visio.example', warning: false, page: true, title: 'Team meeting' }, act: () => undefined }))
    expect(host.querySelector('.cw-name b')!.textContent).toBe('Team meeting')
    expect(host.querySelector('.cw-domain')!.textContent).toBe('visio.example')
    expect(host.textContent).not.toContain(t('call-window.en-cours'))
    expect(host.querySelector('.cw-close')!.getAttribute('aria-label')).toBe(t('call-window.fermer-page'))
    expect(host.querySelector('.cw-mute'), 'a page that is silent has no sound button').toBeNull()
    expect(host.querySelector('.cw-ask')).toBeNull()
  })

  it('cuts or gives back the sound of a page that plays, and asks about its site', () => {
    const sent: unknown[] = []
    const act = (command: unknown) => void sent.push(command)
    const host = render(createElement(CallBand, { state: { site: 'visio.example', warning: false, page: true, audible: true, ask: 'visio.example' }, act }))
    expect(host.querySelector('.cw-ask b')!.textContent).toBe('visio.example')
    click(host, t('ctx.couper-le-son'))
    click(host, t('floating-site.non-merci'))
    click(host, t('floating-site.toujours'))
    expect(sent).toEqual([{ kind: 'mute' }, { kind: 'no-thanks' }, { kind: 'always' }])
    click(render(createElement(CallBand, { state: { site: 'visio.example', warning: false, page: true, muted: true }, act })), t('ctx.reactiver-le-son'))
    expect(sent.at(-1)).toEqual({ kind: 'mute' })
  })

  it('warns while a screen is shared, until « Compris » is asked', () => {
    const sent: unknown[] = []
    const host = render(createElement(CallBand, { state: { site: 'zoom.us', warning: true }, act: (command) => void sent.push(command) }))
    expect(host.textContent).toContain(t('call-window.partage'))
    click(host, t('call-window.compris'))
    expect(sent).toEqual([{ kind: 'dismiss-warning' }])
  })
})

describe('the band in its window', () => {
  // The band is drawn after the first snapshot: a state sent when the page loaded would be lost, so it asks once it listens.
  it('says it is ready once it listens, and names the site it is then told', () => {
    const sent: unknown[] = []
    const host = render(createElement(CallWindowBand, { act: (command) => void (sent.push(command), main.listener?.({ site: 'zoom.us', warning: false })) }))
    expect(sent).toEqual([{ kind: 'ready' }])
    expect(host.textContent).toContain('zoom.us')
  })
})

describe('the place of the page of a call that is out', () => {
  it('brings the call back or shows the window, and always says it may be seen in a share', () => {
    const host = render(createElement(CallAway, { tabId: 'meet', onTop: true }))
    expect(host.textContent).toContain(t('call-window.partage'))
    expect(host.textContent).not.toContain(t('call-window.derriere'))
    click(host, t('call-window.ramener-ici'))
    click(host, t('call-window.montrer'))
    expect(asked).toEqual([['meet', 'back'], ['meet', 'show']])
  })

  it('is the empty state of the new interface: « Ramener l’appel ici » is the main button, « Montrer la mini-fenêtre » the second one', () => {
    const host = render(createElement(CallAway, { tabId: 'meet', onTop: true }))
    expect(host.querySelector('.lu-empty h3')?.textContent).toBe(t('call-window.dans-la-mini-fenetre'))
    const buttons = [...host.querySelectorAll('.floating-away-actions button')]
    expect(buttons.map((button) => button.textContent)).toEqual([t('call-window.ramener-ici'), t('call-window.montrer')])
    expect(buttons[0]!.className).toContain('primary')
    expect(buttons[1]!.className).not.toContain('primary')
  })

  it('names a page, not a call, at the place of a page that is in none', () => {
    const host = render(createElement(CallAway, { tabId: 'video', onTop: true, page: true }))
    expect(host.querySelector('.lu-empty h3')?.textContent).toBe(t('call-window.page-dans-la-mini-fenetre'))
    expect(host.textContent).not.toContain(t('call-window.sous-titre'))
    click(host, t('call-window.ramener-page-ici'))
    expect(asked.at(-1)).toEqual(['video', 'back'])
  })

  it('says the window may go behind where the system does not hold it on top', () => {
    expect(render(createElement(CallAway, { tabId: 'meet', onTop: false })).textContent).toContain(t('call-window.derriere'))
  })
})
