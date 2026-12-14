// @vitest-environment happy-dom
// The preload runs in Electron's isolated world; here it runs over happy-dom's forms, sent as a person sends them (a click on a button), not only by
// script. The DOM must stay a real one: a hand-made button whose `formAction` is empty hid that a browser answers the address of the page there.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { FORM_GUARD } from '../shared/form-guard-wire'

const ipcRenderer = { sendSync: vi.fn() }
vi.mock('electron', () => ({ ipcRenderer }))

const PAGE = 'https://shop.example.com/sign-in'
let listening: unknown[][] = []
/** The last submit event, taken before the guard hears it, and what it was when it reached the end of its path. */
let sent: Event | undefined
let arrived: boolean | undefined
const first = (event: Event): void => {
  sent = event
  arrived = undefined
}
const watch = (event: Event): void => {
  arrived = event.defaultPrevented
  // The test document goes nowhere.
  event.preventDefault()
}
/** Whether the last form was stopped. A form the guard refused never reaches `watch`: the event itself says so. */
const stopped = (): boolean | undefined => arrived ?? sent?.defaultPrevented
const forget = (): void => {
  sent = undefined
  arrived = undefined
}

beforeAll(async () => {
  // Before the guard: this one only takes note of the event, so it must hear it even when the guard stops it there.
  window.addEventListener('submit', first, { capture: true })
  const add = vi.spyOn(window, 'addEventListener')
  await import('./form-guard')
  listening = add.mock.calls.map(([name, , options]) => [name, options])
  add.mockRestore()
  window.addEventListener('submit', watch)
})

afterAll(() => {
  window.removeEventListener('submit', first, { capture: true })
  window.removeEventListener('submit', watch)
})

beforeEach(() => {
  ipcRenderer.sendSync.mockReset()
  ipcRenderer.sendSync.mockReturnValue(false)
  forget()
  ;setPage(PAGE)
})

interface Fields {
  button?: string
  password?: string | null
}

function login(action: string, { button = '<button>Go</button>', password = 'hunter2' }: Fields = {}): HTMLFormElement {
  const secret = password === null ? '' : `<input type="password" name="p" value="${password}">`
  document.body.innerHTML = `<form method="post" action="${action}"><input type="text" name="u" value="me">${secret}${button}</form>`
  return document.querySelector('form')!
}
const click = (): void => document.querySelector<HTMLElement>('form button, form input[type=submit]')!.click()
/** A send with no button: a browser gives `submitter: null` there, where happy-dom's `requestSubmit()` gives the form itself. */
const sendWithoutButton = (target: Element): boolean => target.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
const setPage = (url: string): void => (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url)
const asked = (): unknown[] => ipcRenderer.sendSync.mock.calls.map(([channel, message]) => (expect(channel).toBe(FORM_GUARD.ask), message))

describe('the form guard of the page', () => {
  it('listens in the capture phase of the window, once: before every listener of the page', () => {
    expect(listening).toEqual([['submit', { capture: true }]])
  })

  it('asks when a button with no address of its own sends the form, and stops it on a no', () => {
    for (const button of ['<button>Go</button>', '<input type="submit" value="Go">']) {
      ipcRenderer.sendSync.mockClear()
      login('http://shop.example.com/in', { button })
      click()
      expect(asked(), button).toEqual([{ action: 'http://shop.example.com/in' }])
      expect(stopped(), button).toBe(true)
    }
  })

  it('asks for a form sent with no button, where the browser gives no submitter', () => {
    sendWithoutButton(login('http://shop.example.com/in'))
    expect(asked()).toEqual([{ action: 'http://shop.example.com/in' }])
    expect(stopped()).toBe(true)
  })

  it('sends the address alone, and lets the form go on a yes', () => {
    ipcRenderer.sendSync.mockReturnValue(true)
    login('http://shop.example.com/in')
    click()
    expect(asked()).toEqual([{ action: 'http://shop.example.com/in' }])
    expect(JSON.stringify(ipcRenderer.sendSync.mock.calls)).not.toContain('hunter2')
    expect(stopped()).toBe(false)
  })

  it('stops the form on any answer that is not a yes', () => {
    for (const answer of [false, undefined, null, 'true', 1]) {
      ipcRenderer.sendSync.mockReturnValue(answer)
      forget()
      login('http://shop.example.com/in')
      click()
      expect(stopped(), String(answer)).toBe(true)
    }
  })

  it('keeps a refused form from the handlers of the page, which could send the password by script', () => {
    const heard: string[] = []
    const listen = (name: string) => () => void heard.push(name)
    const form = login('http://shop.example.com/in')
    // Where a page listens: on the form, on a container (delegated, as React does), on the document and on the window, both in capture.
    const places: [EventTarget, string, boolean][] = [[form, 'form', false], [document.body, 'container', false], [document, 'document', true], [window, 'window', true]]
    const added = places.map(([target, name, capture]) => {
      const listener = listen(name)
      target.addEventListener('submit', listener, { capture })
      return () => target.removeEventListener('submit', listener, { capture })
    })
    try {
      click()
      expect(asked()).toHaveLength(1)
      expect(heard).toEqual([])
      expect(stopped()).toBe(true)
      // On a yes the page hears its own form as before.
      ipcRenderer.sendSync.mockReturnValue(true)
      forget()
      click()
      expect([...heard].sort()).toEqual(['container', 'document', 'form', 'window'])
    } finally {
      for (const remove of added) remove()
    }
  })

  it('does not ask for https, for a form with no password, or for a password field that is empty', () => {
    for (const [action, fields] of [['https://shop.example.com/in', {}], ['http://shop.example.com/in', { password: null }], ['http://shop.example.com/in', { password: '' }]] as const) {
      forget()
      login(action, fields)
      click()
      // The form was sent: the click reached the document.
      expect(stopped(), action).toBe(false)
    }
    expect(ipcRenderer.sendSync).not.toHaveBeenCalled()
  })

  it('reads the address of the button that sent the form when it has one of its own', () => {
    login('https://shop.example.com/in', { button: '<button formaction="http://other.example.net/in">Go</button>' })
    click()
    expect(asked()).toEqual([{ action: 'http://other.example.net/in' }])
    ipcRenderer.sendSync.mockClear()
    forget()
    login('http://shop.example.com/in', { button: '<button formaction="https://safe.example.net/in">Go</button>' })
    click()
    expect(stopped()).toBe(false)
    expect(ipcRenderer.sendSync).not.toHaveBeenCalled()
  })

  it('reads the address of a submit input or of an image button too', () => {
    for (const button of ['<input type="submit" formaction="http://other.example.net/in">', '<input type="image" formaction="http://other.example.net/in">']) {
      ipcRenderer.sendSync.mockClear()
      const form = login('https://shop.example.com/in', { button })
      form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter: form.querySelector<HTMLElement>('[formaction]') }))
      expect(asked(), button).toEqual([{ action: 'http://other.example.net/in' }])
    }
  })

  it('judges the scheme of the address, not an http: written further in it', () => {
    login('https://shop.example.com/in?next=http://shop.example.com/')
    click()
    expect(stopped()).toBe(false)
    expect(ipcRenderer.sendSync).not.toHaveBeenCalled()
  })

  it('is not misled by fields the page names action or elements', () => {
    const form = login('http://shop.example.com/in')
    // What a browser does for `<input name="action">`: the field takes the place of the property on the form itself.
    for (const name of ['action', 'elements']) Object.defineProperty(form, name, { configurable: true, value: form.querySelector('input') })
    click()
    expect(asked()).toEqual([{ action: 'http://shop.example.com/in' }])
    expect(stopped()).toBe(true)
  })

  it('reads the type of inputs only: a browser refuses the getter on any other field', () => {
    const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'type')!
    // happy-dom answers on any element; a browser throws "Illegal invocation".
    Object.defineProperty(HTMLInputElement.prototype, 'type', {
      ...own,
      get(this: unknown) {
        if (!(this instanceof HTMLInputElement)) throw new TypeError('Illegal invocation')
        return own.get!.call(this)
      }
    })
    try {
      login('http://shop.example.com/in', { button: '<textarea name="t"></textarea><button>Go</button>' })
      document.querySelector('form')!.prepend(document.createElement('select'))
      click()
      expect(asked()).toEqual([{ action: 'http://shop.example.com/in' }])
      expect(stopped()).toBe(true)
    } finally {
      Object.defineProperty(HTMLInputElement.prototype, 'type', own)
    }
  })

  it('takes an empty formaction for the address of the page, as the browser does', () => {
    setPage('http://shop.example.com/sign-in')
    login('https://shop.example.com/in', { button: '<button formaction="">Go</button>' })
    click()
    expect(asked()).toEqual([{ action: 'http://shop.example.com/sign-in' }])
  })

  it('does not ask about the address of an http page when the form goes to https', () => {
    setPage('http://shop.example.com/sign-in')
    login('https://shop.example.com/in')
    click()
    expect(stopped()).toBe(false)
    expect(ipcRenderer.sendSync).not.toHaveBeenCalled()
    // To another http host, the question is about that host, not the page's.
    login('http://other.example.net/in')
    click()
    expect(asked()).toEqual([{ action: 'http://other.example.net/in' }])
  })

  it('leaves what is not a form alone (a submit event a script dispatches on another element)', () => {
    // On an http page, and silently: reading a div as a form would throw, and the catch would hide it but for its line on the console.
    setPage('http://shop.example.com/sign-in')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    document.body.innerHTML = '<div><input type="password" value="hunter2"></div>'
    sendWithoutButton(document.querySelector('div')!)
    expect(stopped()).toBe(false)
    expect(ipcRenderer.sendSync).not.toHaveBeenCalled()
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('says so on the console, without the values, and does not stop the form, when the form cannot be read', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    ipcRenderer.sendSync.mockImplementation(() => {
      throw new Error('hunter2 was here')
    })
    login('http://shop.example.com/in')
    click()
    expect(warn).toHaveBeenCalledTimes(1)
    expect(String(warn.mock.calls[0])).not.toContain('hunter2')
    expect(stopped()).toBe(false)
    warn.mockRestore()
  })
})
