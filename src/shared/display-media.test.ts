import { describe, expect, it } from 'vitest'
import { defaultSettings } from './model'
import { canShareAudio, initialChoice, SHARE_THUMBNAILS_MAX, sharePickerKind, globalShortcutUncertain, thumbnailIds, SHARE_LABEL_MAX, SHARE_WINDOWS_MAX, searchChoices, shareChoices, shareRefusal, shareableTabs, shareSiteOf, shareStreams, type ShareChoice } from './display-media'

describe('shareChoices', () => {
  it('lists the displays first, then the windows in the order the system gave them', () => {
    const choices = shareChoices([
      { id: 'window:11:0', name: 'Notes' },
      { id: 'screen:1:0', name: 'Entire Screen' },
      { id: 'window:12:0', name: 'Terminal' }
    ])
    expect(choices.map((c) => [c.kind, c.label])).toEqual([['screen', 'Écran entier'], ['window', 'Notes'], ['window', 'Terminal']])
  })

  it('numbers the displays when there are several', () => {
    const choices = shareChoices([{ id: 'screen:1:0', name: 'Screen 1' }, { id: 'screen:2:0', name: 'Screen 2' }])
    expect(choices.map((c) => c.label)).toEqual(['Écran 1', 'Écran 2'])
  })

  it('drops a window with no title, which the system gives for one it will not name', () => {
    expect(shareChoices([{ id: 'window:1:0', name: '' }, { id: 'window:2:0', name: '   ' }, { id: 'window:3:0', name: 'Mail' }]).map((c) => c.label)).toEqual(['Mail'])
  })

  it('cuts a long title and turns control characters into spaces', () => {
    const [long, odd] = shareChoices([
      { id: 'window:1:0', name: 'x'.repeat(500) },
      { id: 'window:2:0', name: 'a\nb\u0007c' }
    ])
    expect(long!.label).toHaveLength(SHARE_LABEL_MAX)
    expect(long!.label.endsWith('…')).toBe(true)
    expect(odd!.label).toBe('a b c')
  })

  it('offers no more windows than a menu can hold', () => {
    const many = Array.from({ length: SHARE_WINDOWS_MAX + 20 }, (_, i) => ({ id: `window:${i}:0`, name: `Fenêtre ${i}` }))
    expect(shareChoices(many)).toHaveLength(SHARE_WINDOWS_MAX)
  })

  it('does not offer a source whose id is not one the system makes, so that the page gets exactly what was picked', () => {
    const hostile = ['file:///etc/hosts', 'screen:1', 'screen:1:0:0', 'screen:a:0', 'window:1:0 extra', 'tab:1:0', '', 'screen:99999999999:0']
    expect(shareChoices(hostile.map((id) => ({ id, name: 'Nom' })))).toEqual([])
    expect(shareChoices([{ id: 7 as unknown as string, name: 'Nom' }, { id: undefined as unknown as string, name: 'Nom' }])).toEqual([])
  })
})

describe('shareRefusal', () => {
  const ok = { url: 'https://meet.example/room', userGesture: true, videoRequested: true }

  it('lets a web page that asked for a picture, after a click, go on', () => {
    expect(shareRefusal(ok)).toBeNull()
    expect(shareRefusal({ ...ok, url: 'http://localhost:3000/' })).toBeNull()
  })

  it('refuses anything that is not a web page: a file, a page of the interface or of an extension, a frame that is gone', () => {
    for (const url of ['file:///Users/x/a.html', 'chrome-extension://abcdefghijklmnopabcdefghijklmnop/p.html', 'about:blank', 'data:text/html,x', 'devtools://devtools/x', '', 'not a url']) {
      expect(shareRefusal({ ...ok, url }), url).toBe('not-a-web-page')
    }
  })

  it('refuses a request that no user gesture explains', () => {
    expect(shareRefusal({ ...ok, userGesture: false })).toBe('no-user-gesture')
  })

  it('refuses a request that does not ask for a picture', () => {
    expect(shareRefusal({ ...ok, videoRequested: false })).toBe('no-video')
  })

  it('says the page is the reason before the gesture, so the log names the first thing that is wrong', () => {
    expect(shareRefusal({ url: 'file:///a', userGesture: false, videoRequested: false })).toBe('not-a-web-page')
  })
})

describe('shareStreams', () => {
  const screen: ShareChoice = { id: 'screen:1:0', kind: 'screen', label: 'Écran entier' }
  const window_: ShareChoice = { id: 'window:5:0', kind: 'window', label: 'Notes' }

  it('gives the page the picture of what was picked, under the name the user read', () => {
    expect(shareStreams(window_, false, 'darwin')).toEqual({ video: { id: 'window:5:0', name: 'Notes' } })
  })

  it('adds the sound of the system only when the page asked, for a whole display, and where Electron can capture it', () => {
    expect(shareStreams(screen, true, 'win32')).toEqual({ video: { id: 'screen:1:0', name: 'Écran entier' }, audio: 'loopback' })
    expect(shareStreams(screen, false, 'win32').audio).toBeUndefined()
    expect(shareStreams(window_, true, 'win32').audio).toBeUndefined()
    expect(shareStreams(screen, true, 'darwin').audio).toBeUndefined()
    expect(shareStreams(screen, true, 'linux').audio).toBeUndefined()
  })
})

describe('the setting', () => {
  it('lets sites ask to share by default; the prompt and the click are what stop a page', () => {
    expect(defaultSettings().allowScreenShare).toBe(true)
  })
})

describe('shareChoices with the context of the machine', () => {
  const sources = [
    { id: 'window:9:0', name: 'Réunion — Meet' },
    { id: 'screen:1:0', name: 'Entire Screen', displayId: '69' },
    { id: 'screen:2:0', name: 'Screen 2', displayId: '77' },
    { id: 'window:5:0', name: 'Notes' },
    { id: 'window:6:0', name: 'Navigation privée' }
  ]
  const displays = [
    { id: '69', label: 'Écran intégré', width: 1512, height: 982 },
    { id: '77', label: 'DELL U2723QE', width: 3840, height: 2160 }
  ]

  it('names a display as the system does, with its size, and numbers the ones the system does not name', () => {
    const [first, second] = shareChoices(sources, { displays })
    expect([first!.label, first!.detail]).toEqual(['Écran intégré', '1512 × 982'])
    expect([second!.label, second!.detail]).toEqual(['DELL U2723QE', '3840 × 2160'])
    const unnamed = shareChoices(sources, { displays: [{ id: '69', label: '  ', width: 0, height: 0 }] }).filter((c) => c.kind === 'screen')
    expect(unnamed.map((c) => [c.label, c.detail])).toEqual([['Écran 1', undefined], ['Écran 2', undefined]])
  })

  it('never offers a private window of Lucium, by its native number, and says nothing of it', () => {
    const labels = shareChoices(sources, { displays, excluded: new Set(['6']) }).map((c) => c.label)
    expect(labels).not.toContain('Navigation privée')
    expect(shareChoices(sources, { displays }).map((c) => c.label)).toContain('Navigation privée')
  })

  it('puts the window of the page that asks last, marked, even when it was first in the system order', () => {
    const choices = shareChoices(sources, { displays, ownId: 'window:9:0' })
    expect(choices.at(-1)).toMatchObject({ id: 'window:9:0', own: true, label: 'Réunion — Meet' })
    expect(choices.filter((c) => c.own)).toHaveLength(1)
    // Listed once: the window of the page is not also one of the windows in front.
    expect(choices.filter((c) => c.id === 'window:9:0')).toHaveLength(1)
  })

  it('keeps the window of the page even past the limit of windows, and gives it a name when the system gives none', () => {
    const many = [
      ...Array.from({ length: SHARE_WINDOWS_MAX + 5 }, (_, i) => ({ id: `window:${100 + i}:0`, name: `Fenêtre ${i}` })),
      { id: 'window:9:0', name: '' }
    ]
    const choices = shareChoices(many, { ownId: 'window:9:0' })
    expect(choices).toHaveLength(SHARE_WINDOWS_MAX + 1)
    expect(choices.at(-1)).toMatchObject({ id: 'window:9:0', own: true, label: 'Cette fenêtre' })
  })

  it('does not take a source for the window of the page unless its id is the same', () => {
    expect(shareChoices(sources, { ownId: 'window:99:0' }).some((c) => c.own)).toBe(false)
  })
})

describe('searchChoices', () => {
  const choices: ShareChoice[] = [
    { id: 'screen:1:0', kind: 'screen', label: 'Écran intégré' },
    { id: 'window:1:0', kind: 'window', label: 'Figma — Maquette app' },
    { id: 'window:2:0', kind: 'window', label: 'Terminal — zsh' }
  ]

  it('finds a name without caring for accents or case, and wants every word', () => {
    expect(searchChoices(choices, 'ECRAN').map((c) => c.id)).toEqual(['screen:1:0'])
    expect(searchChoices(choices, 'fig maq').map((c) => c.id)).toEqual(['window:1:0'])
    expect(searchChoices(choices, 'fig zsh')).toEqual([])
  })

  it('gives every choice back for an empty query, and none for a word that is nowhere', () => {
    expect(searchChoices(choices, '  ')).toHaveLength(3)
    expect(searchChoices(choices, 'zzz')).toEqual([])
  })
})

describe('initialChoice', () => {
  const choices: ShareChoice[] = [
    { id: 'window:1:0', kind: 'window', label: 'Notes' },
    { id: 'screen:1:0', kind: 'screen', label: 'Écran entier' },
    { id: 'window:2:0', kind: 'window', label: 'Mail' }
  ]

  it('starts on the first window before a display, and on the last choice only when it is of that kind', () => {
    expect(initialChoice(choices, 'window:2:0')).toBe('window:2:0')
    expect(initialChoice(choices, 'window:404:0')).toBe('window:1:0')
    expect(initialChoice(choices, null)).toBe('window:1:0')
    expect(initialChoice(choices, null, 'screen')).toBe('screen:1:0')
    expect(initialChoice([choices[0]!], null)).toBe('window:1:0')
    expect(initialChoice([], 'window:2:0')).toBeNull()
  })
})

describe('the sound and the site of the picker', () => {
  it('offers sound for a whole display, asked by the page, on Windows only', () => {
    expect(canShareAudio('screen', true, 'win32')).toBe(true)
    expect(canShareAudio('screen', false, 'win32')).toBe(false)
    expect(canShareAudio('window', true, 'win32')).toBe(false)
    expect(canShareAudio('screen', true, 'darwin')).toBe(false)
    expect(canShareAudio('screen', true, 'linux')).toBe(false)
  })

  it('leaves the sound out when the user unticked the box', () => {
    const screen: ShareChoice = { id: 'screen:1:0', kind: 'screen', label: 'Écran entier' }
    expect(shareStreams(screen, true, 'win32')).toEqual({ video: { id: 'screen:1:0', name: 'Écran entier' }, audio: 'loopback' })
    expect(shareStreams(screen, true, 'win32', false).audio).toBeUndefined()
  })

  it('names the host of the page, never its path or query, and nothing for an address that is not one', () => {
    expect(shareSiteOf('https://meet.google.com/abc-defg?authuser=2')).toBe('meet.google.com')
    expect(shareSiteOf('http://localhost:3000/x')).toBe('localhost:3000')
    expect(shareSiteOf('not a url')).toBe('')
    expect(shareSiteOf(`https://${'a'.repeat(300)}.example/`).length).toBeLessThanOrEqual(253)
  })
})

describe('sharePickerKind', () => {
  it('keeps the menu on Linux under Wayland, where the portal of the system lists one stream', () => {
    expect(sharePickerKind('linux', 'wayland')).toBe('menu')
  })

  it('gives the sheet on macOS, Windows, Linux under X11 and Linux without a session type', () => {
    expect(sharePickerKind('darwin', undefined)).toBe('sheet')
    expect(sharePickerKind('darwin', 'wayland')).toBe('sheet')
    expect(sharePickerKind('win32', undefined)).toBe('sheet')
    expect(sharePickerKind('linux', 'x11')).toBe('sheet')
    expect(sharePickerKind('linux', undefined)).toBe('sheet')
  })
})

describe('globalShortcutUncertain', () => {
  it.each([
    ['linux', 'wayland', true],
    ['linux', 'x11', false],
    ['linux', undefined, false],
    ['darwin', 'wayland', false],
    ['win32', undefined, false]
  ] as const)('%s with a %s session: %s', (platform, session, uncertain) => {
    expect(globalShortcutUncertain(platform, session)).toBe(uncertain)
  })
})

describe('thumbnailIds', () => {
  it('asks pictures for the first windows only, and always for every display and the window of the page that asks', () => {
    expect(SHARE_THUMBNAILS_MAX).toBe(12)
    const choices: ShareChoice[] = [
      { id: 'screen:1:0', kind: 'screen', label: 'Écran 1' },
      ...Array.from({ length: 15 }, (_, n): ShareChoice => ({ id: `window:${n + 10}:0`, kind: 'window', label: `Fenêtre ${n + 1}` })),
      { id: 'screen:2:0', kind: 'screen', label: 'Écran 2' },
      { id: 'window:99:0', kind: 'window', label: 'Réunion', own: true }
    ]
    const ids = thumbnailIds(choices)
    expect(ids).toEqual(['screen:1:0', ...Array.from({ length: 12 }, (_, n) => `window:${n + 10}:0`), 'screen:2:0', 'window:99:0'])
    expect(ids).not.toContain('window:22:0')
  })
})

describe('sharing one tab', () => {
  const tabs = [
    { id: 'meet', title: 'Meeting', own: true },
    { id: 'a', title: 'Workshop', icon: 'https://a.example/favicon.ico' },
    { id: 'b', title: '' }
  ]
  const sources = [{ id: 'screen:1:0', name: 'Entire Screen' }, { id: 'window:5:0', name: 'Notes' }]

  it('lists the tabs first, the tab of the meeting last and marked', () => {
    const choices = shareChoices(sources, { tabs })
    expect(choices.slice(0, 3).map((c) => [c.id, c.kind, c.own === true])).toEqual([['tab:a', 'tab', false], ['tab:b', 'tab', false], ['tab:meet', 'tab', true]])
    expect(choices[0]!.icon).toBe('https://a.example/favicon.ico')
    expect(choices[1]!.label).not.toBe('')
  })

  it('selects a tab when the sheet opens, never a screen chosen before', () => {
    const choices = shareChoices(sources, { tabs })
    expect(initialChoice(choices, null)).toBe('tab:a')
    expect(initialChoice(choices, 'screen:1:0')).toBe('tab:a')
    expect(initialChoice(choices, 'tab:b')).toBe('tab:b')
  })

  it('without a tab, selects a window before a screen', () => {
    const choices = shareChoices(sources)
    expect(initialChoice(choices, null)).toBe('window:5:0')
    expect(initialChoice(choices, 'screen:1:0')).toBe('window:5:0')
  })

  it('offers the sound of a tab on every system, and asks no picture for a tab', () => {
    expect(canShareAudio('tab', true, 'darwin')).toBe(true)
    expect(canShareAudio('tab', false, 'darwin')).toBe(false)
    expect(canShareAudio('screen', true, 'darwin')).toBe(false)
    expect(canShareAudio('window', true, 'win32')).toBe(false)
    expect(thumbnailIds(shareChoices(sources, { tabs }))).toEqual(['screen:1:0', 'window:5:0'])
  })
})

describe('the tabs a page may be offered', () => {
  const tab = (id: string, patch: Partial<Parameters<typeof shareableTabs>[0][number]> = {}) => ({ id, spaceId: 's1', url: `https://${id}.example/`, title: id, lastActiveAt: 1, ...patch })
  const all = [tab('meet', { lastActiveAt: 9 }), tab('old'), tab('recent', { lastActiveAt: 5, customTitle: 'Mine' }), tab('other', { spaceId: 's2' }), tab('secret', { private: true }), tab('file', { url: 'file:///etc/hosts' }), tab('asleep')]
  const live = (id: string) => id !== 'asleep'

  it('keeps the live web tabs of the space of the page, the most recent first, the page itself marked', () => {
    expect(shareableTabs(all, 'meet', live).map((t) => [t.id, t.title, t.own === true])).toEqual([['recent', 'Mine', false], ['old', 'old', false], ['meet', 'meet', true]])
  })

  it('names the site of each tab, which the line of the sheet shows under the title', () => {
    const offered = shareableTabs(all, 'meet', live)
    expect(offered.map((t) => t.site)).toEqual(['recent.example', 'old.example', 'meet.example'])
    expect(shareChoices([], { tabs: offered })[0]!.detail).toBe('recent.example')
  })

  it('offers nothing to a private tab or to a page that is not a tab', () => {
    expect(shareableTabs(all, 'secret', live)).toEqual([])
    expect(shareableTabs(all, 'nope', live)).toEqual([])
  })
})
