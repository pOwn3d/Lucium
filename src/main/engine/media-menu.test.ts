// The menu of a right click on a video or an audio player: its commands come first, then what can be done with its address, then the page's.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { setLanguage, t } from '@shared/i18n'
import { itemLabelled, makePage, settle, type BuiltItem } from './electron-page.test-support'
import { TOOL_SCRIPTS } from './electron-page-scripts'
import { FLOAT_MARK, PIP_ENTER, mediaElementScript } from './media-scripts'

vi.mock('electron', async () => (await import('./electron-page.test-support')).electronStub())
vi.mock('electron-chrome-extensions', () => ({ ElectronChromeExtensions: { fromSession: () => undefined } }))

const SRC = 'https://site.example/film.mp4'
const labels = (menu: BuiltItem[]) => menu.map((item) => item.label ?? '-')
const flags = { isPaused: false, isMuted: false, isLooping: false }

beforeEach(() => setLanguage('fr'))

const { UnsavedRequests } = await import('./download-staging')

describe('the menu of a video', () => {
  it('holds the commands of the video, then its address, then the commands of the page', async () => {
    const { wc } = await makePage({ events: { floatVideo: vi.fn() } })
    const menu = wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: flags })
    expect(labels(menu).slice(0, 10)).toEqual(['Pause', 'Couper le son', 'Fenêtre flottante', 'Plein écran', 'Lire en boucle', '-', 'Enregistrer la vidéo sous…', 'Copier l’adresse de la vidéo', '-', t('sidebar.recharger')])
    const noted = vi.spyOn(UnsavedRequests.prototype, 'expectFromMenu')
    itemLabelled(menu, 'Enregistrer la vidéo sous…')!.click!()
    expect(noted).toHaveBeenCalledExactlyOnceWith(wc.session, SRC)
    expect(wc.downloadURL).toHaveBeenCalledWith(SRC)
  })

  it('says what the player is doing', async () => {
    const { wc } = await makePage({})
    const menu = wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: { isPaused: true, isMuted: true, isLooping: true } })
    expect(labels(menu).slice(0, 2)).toEqual(['Lecture', 'Rétablir le son'])
  })

  it('has no floating window in a private window', async () => {
    const { wc } = await makePage({ events: { floatVideo: vi.fn(), menuOptions: () => ({ qrCode: false, readAloud: false, noFloatingVideo: true }) } })
    expect(itemLabelled(wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: flags }), 'Fenêtre flottante')).toBeUndefined()
  })

  it('has no floating window where none can be, and no file for a stream the page assembles', async () => {
    const { wc } = await makePage({})
    const menu = wc.rightClick({ mediaType: 'video', srcURL: 'blob:https://site.example/1', mediaFlags: flags })
    expect(itemLabelled(menu, 'Fenêtre flottante')).toBeUndefined()
    expect(itemLabelled(menu, 'Enregistrer la vidéo sous…')).toBeUndefined()
    expect(itemLabelled(menu, 'Copier l’adresse de la vidéo')).toBeUndefined()
  })

  it('names the video that was clicked before the floating window takes it', async () => {
    const floatVideo = vi.fn()
    const { wc } = await makePage({ events: { floatVideo } })
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValue(true)
    itemLabelled(wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: flags }), 'Fenêtre flottante')!.click!()
    expect(floatVideo).not.toHaveBeenCalled()
    await settle()
    expect(floatVideo).toHaveBeenCalledOnce()
    expect(JSON.stringify(wc.executeJavaScriptInIsolatedWorld.mock.calls)).toContain(FLOAT_MARK)
  })

  it('floats the video of a frame from that frame, never the page’s own', async () => {
    const floatVideo = vi.fn()
    const { wc } = await makePage({ events: { floatVideo } })
    const frame = { executeJavaScript: vi.fn(async (code: string) => (code === PIP_ENTER ? { entered: true } : true)) }
    itemLabelled(wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: flags, frame }), 'Fenêtre flottante')!.click!()
    await settle()
    const framed = floatVideo.mock.calls[0]![0] as () => Promise<unknown>
    await expect(framed()).resolves.toEqual({ ok: true })
    expect(frame.executeJavaScript).toHaveBeenLastCalledWith(PIP_ENTER, true)
  })

  it('floats nothing when the clicked video could not be named, rather than another one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const floatVideo = vi.fn()
    const { wc } = await makePage({ events: { floatVideo } })
    wc.executeJavaScriptInIsolatedWorld.mockResolvedValue(false)
    itemLabelled(wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: flags }), 'Fenêtre flottante')!.click!()
    await settle()
    const nothing = floatVideo.mock.calls[0]![0] as () => Promise<unknown>
    await expect(nothing()).resolves.toEqual({ ok: false, reason: 'no-video' })
    vi.restoreAllMocks()
  })

  it('gives the page a gesture to play or fill the screen, and for nothing else', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { wc } = await makePage({})
    const gesture = async (label: string, isPaused = false): Promise<unknown> => {
      itemLabelled(wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: { ...flags, isPaused } }), label)!.click!()
      await settle()
      return (wc.executeJavaScriptInIsolatedWorld.mock.calls.at(-1) as unknown[])[2]
    }
    expect([await gesture('Lecture', true), await gesture('Plein écran')]).toEqual([true, true])
    expect([await gesture('Pause'), await gesture('Couper le son'), await gesture('Lire en boucle')]).toEqual([false, false, false])
    vi.restoreAllMocks()
  })

  it('writes a refusal of the page in the journal', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { wc } = await makePage({})
    wc.executeJavaScriptInIsolatedWorld.mockRejectedValue(new Error('no'))
    itemLabelled(wc.rightClick({ mediaType: 'video', srcURL: SRC, mediaFlags: flags }), 'Pause')!.click!()
    await settle()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"pause" from the menu failed'), 'no')
    warn.mockRestore()
  })
})

describe('the menu of an audio player', () => {
  it('has the same commands without the floating window nor full screen', async () => {
    const { wc } = await makePage({ events: { floatVideo: vi.fn() } })
    const menu = wc.rightClick({ mediaType: 'audio', srcURL: SRC, mediaFlags: flags })
    expect(labels(menu).slice(0, 7)).toEqual(['Pause', 'Couper le son', 'Lire en boucle', '-', 'Enregistrer le son sous…', 'Copier l’adresse du son', '-'])
  })
})

class Video {
  names = new Set<string>()
  setAttribute(name: string): void {
    this.names.add(name)
  }
  removeAttribute(name: string): void {
    this.names.delete(name)
  }
}

describe('the pill put in a page', () => {
  it('names its video as the floating window looks for it', () => {
    expect(TOOL_SCRIPTS.videoPill.install('n')).toContain(`"mark":"${FLOAT_MARK}"`)
  })
})

describe('the command run on the player that was clicked', () => {
  const player = (src: string, left: number) => ({ tagName: 'VIDEO', currentSrc: src, muted: false, loop: false, getBoundingClientRect: () => ({ left, right: left + 100, top: 0, bottom: 100 }) })
  const run = (players: object[], code: string) => new Function('document', 'HTMLVideoElement', `return ${code}`)({ querySelectorAll: (selector: string) => (selector === 'video, audio' ? players : []) }, Video) as boolean

  it('goes to the player under the point, else to the first of this address, and to none of another', () => {
    const [first, second, other] = [player('a', 0), player('a', 200), player('b', 400)]
    run([first, second, other], mediaElementScript({ kind: 'mute', on: true, tag: 'VIDEO', src: 'a', point: { x: 250, y: 50 } }))
    expect([first.muted, second.muted, other.muted]).toEqual([false, true, false])
    run([first, second, other], mediaElementScript({ kind: 'loop', on: true, tag: 'VIDEO', src: 'a', point: { x: 900, y: 50 } }))
    expect([first.loop, second.loop, other.loop]).toEqual([true, false, false])
    expect(run([first], mediaElementScript({ kind: 'mute', on: true, tag: 'VIDEO', src: 'z' }))).toBe(false)
  })

  it('names the clicked video alone, and none that has nothing to float', () => {
    const video = (ended: boolean) => Object.assign(new Video(), player('a', 0), { ended, paused: false, readyState: 4, videoWidth: 640, videoHeight: 360, names: new Set<string>() })
    const [earlier, clicked, over] = [video(false), video(false), video(true)]
    earlier.names.add(FLOAT_MARK)
    const mark = mediaElementScript({ kind: 'mark', tag: 'VIDEO', src: 'a' })
    expect(run([clicked, earlier], mark)).toBe(true)
    expect([clicked.names.has(FLOAT_MARK), earlier.names.has(FLOAT_MARK)]).toEqual([true, false])
    expect(run([over, clicked], mark)).toBe(false)
    expect([over.names.has(FLOAT_MARK), clicked.names.has(FLOAT_MARK)]).toEqual([false, false])
  })
})
